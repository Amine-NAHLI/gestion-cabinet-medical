"use server";

import { db } from "@/db";
import { patients, visits, prescriptions, appointments } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { ilike, or, eq, desc, and, inArray, ne, gte, lt, sql } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { getClinicSettings } from "@/actions/settings";
import { calculateAgeFromBirthDate } from "@/lib/ageUtils";
import { canAccessArea, canConsult, canEditClinical, getClinicActor, getSubstituteHistoryScope } from "@/lib/clinicActor";
import { getLocalDateIso } from "@/lib/dateUtils";
import { emitClinicEvent } from "@/lib/realtimeBus";

async function hasActiveVisitToday(clinicId: number, patientId: number): Promise<boolean> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const existing = await db
    .select({ id: visits.id })
    .from(visits)
    .where(
      and(
        eq(visits.clinicId, clinicId),
        eq(visits.patientId, patientId),
        inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
        gte(visits.createdAt, todayStart)
      )
    )
    .limit(1);
  return existing.length > 0;
}

function resolveVisitDate(visitDateStr?: string | null):
  | { ok: true; isPastDate: boolean; visitDate: Date }
  | { ok: false; error: string } {
  const clean = (visitDateStr || "").trim();
  if (!clean) return { ok: true, isPastDate: false, visitDate: new Date() };

  const todayIso = getLocalDateIso();
  if (clean === todayIso) return { ok: true, isPastDate: false, visitDate: new Date() };
  if (clean > todayIso) {
    return { ok: false, error: "Pour programmer une visite à une date future, utilisez la page Rendez-vous." };
  }

  const parsed = new Date(`${clean}T12:00:00`);
  if (isNaN(parsed.getTime())) {
    return { ok: false, error: "Date de visite invalide." };
  }
  return { ok: true, isPastDate: true, visitDate: parsed };
}

export async function addPatientAndVisit(formData: FormData) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Admission non autorisée." };
  const clinicId = actor!.clinicId;
  const assistantSettings = actor!.role === "assistant" ? await getClinicSettings(clinicId) : null;
  const canEditMedicalFields = actor!.role !== "assistant";
  const canEditVitals = actor!.role !== "assistant" || assistantSettings?.secretaryPermissions?.showVitals !== false;

  const firstName = (formData.get("firstName") as string || "").trim();
  const lastName = (formData.get("lastName") as string || "").trim();
  const phone = (formData.get("phone") as string || "").trim();
  if (!firstName || !lastName || !phone) {
    return { success: false, error: "Le nom, le prénom et le téléphone sont obligatoires." };
  }
  const birthDate = (formData.get("birthDate") as string || "").trim() || null;
  const visitDateInput = (formData.get("visitDate") as string || "").trim() || null;
  const dateResolution = resolveVisitDate(visitDateInput);
  if (!dateResolution.ok) {
    return { success: false, error: dateResolution.error };
  }
  const { isPastDate, visitDate } = dateResolution;
  const targetVisitStatus = isPastDate ? "finished" : "waiting";
  const computedAge = calculateAgeFromBirthDate(birthDate);
  const age = computedAge !== null ? computedAge : (parseInt(formData.get("age") as string) || 0);
  const mutuelle = (formData.get("mutuelle") as string || "").trim() || null;
  const cin = (formData.get("cin") as string || "").trim() || null;
  const gender = (formData.get("gender") as string || "M").trim();
  const bloodGroup = (formData.get("bloodGroup") as string || "").trim() || null;
  const allergies = (formData.get("allergies") as string || "").trim() || null;
  const antecedents = (formData.get("antecedents") as string || "").trim() || null;
  const city = (formData.get("city") as string || "").trim() || null;
  const hasCurrentMedication = formData.get("hasCurrentMedication") === "true";
  const currentMedications = (formData.get("currentMedications") as string || "").trim() || null;
  const medicationPrescribedBy = (formData.get("medicationPrescribedBy") as string || "").trim() || null;

  // Constantes initiales optionnelles mesurées par l'assistante
  const bloodPressure = (formData.get("bloodPressure") as string || "").trim() || null;
  const heartRate = parseInt(formData.get("heartRate") as string) || null;
  const temperature = (formData.get("temperature") as string || "").trim() || null;
  const weight = (formData.get("weight") as string || "").trim() || null;
  const height = (formData.get("height") as string || "").trim() || null;
  const isControl = formData.get("isControl") === "true";

  // Documents / bilans initiaux
  let initialDocuments: any[] = [];
  const rawDocs = formData.get("documents");
  if (typeof rawDocs === "string" && rawDocs.trim()) {
    try {
      initialDocuments = JSON.parse(rawDocs);
    } catch {
      initialDocuments = [];
    }
  }

  try {
    // Vérifier si un patient existe déjà dans CE cabinet (Multi-Tenancy)
    let targetPatientId: number | null = null;
    
    if (cin) {
      const existingCin = await db
        .select()
        .from(patients)
        .where(and(eq(patients.clinicId, clinicId), eq(patients.cin, cin)))
        .limit(1);
      if (existingCin.length > 0) {
        targetPatientId = existingCin[0].id;
      }
    }

    if (!targetPatientId && phone && firstName && lastName) {
      const existingPhone = await db
        .select()
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.phone, phone),
            ilike(patients.lastName, lastName),
            ilike(patients.firstName, firstName)
          )
        )
        .limit(1);
      if (existingPhone.length > 0) {
        targetPatientId = existingPhone[0].id;
      }
    }

    // Si le patient n'existe pas dans ce cabinet, on le crée
    if (!targetPatientId) {
      const admitted = await db.execute(sql`
        WITH created AS (
          INSERT INTO patients (clinic_id, first_name, last_name, phone, age, birth_date,
            mutuelle, cin, gender, blood_group, allergies, antecedents, city,
            has_current_medication, current_medications, medication_prescribed_by)
          VALUES (${clinicId}, ${firstName}, ${lastName}, ${phone}, ${age}, ${birthDate},
            ${mutuelle}, ${cin}, ${gender}, ${canEditMedicalFields ? bloodGroup : null},
            ${canEditMedicalFields ? allergies : null}, ${canEditMedicalFields ? antecedents : null},
            ${city}, ${canEditMedicalFields && hasCurrentMedication},
            ${canEditMedicalFields ? currentMedications : null},
            ${canEditMedicalFields ? medicationPrescribedBy : null})
          RETURNING id, clinic_id
        )
        INSERT INTO visits (clinic_id, patient_id, date, created_at, status, payment_status, is_appointment, is_control, is_retroactive_pending, blood_pressure,
          heart_rate, temperature, weight, height, documents)
        SELECT clinic_id, id, ${visitDate}, ${visitDate}, ${targetVisitStatus}, 'pending', false, ${isControl}, ${isPastDate}, ${canEditVitals ? bloodPressure : null},
          ${canEditVitals ? heartRate : null}, ${canEditVitals ? temperature : null},
          ${canEditVitals ? weight : null}, ${canEditVitals ? height : null},
          ${initialDocuments.length > 0 ? JSON.stringify(initialDocuments) : null}::json
        FROM created RETURNING patient_id
      `);
      const patientId = Number(admitted.rows[0]?.patient_id);
      if (!Number.isSafeInteger(patientId)) throw new Error("Admission sans patient créé");
      revalidatePath("/dashboard", "layout");
      revalidatePath("/dashboard/queue");
      revalidatePath("/dashboard/patients");
      emitClinicEvent(clinicId, "sync");
      if (isPastDate) {
        revalidatePath("/dashboard/history");
        revalidatePath("/dashboard/payments");
        revalidatePath("/dashboard/retroactive");
      }
      return { success: true, patientId };
    }

    // Prévenir les doubles admissions le même jour (uniquement pour la file active d'aujourd'hui)
    if (!isPastDate && await hasActiveVisitToday(clinicId, targetPatientId)) {
      return { success: false, error: "Ce patient est déjà enregistré dans la file d'attente aujourd'hui." };
    }

    // Créer la visite (file d'attente du jour ou historique rétroactif)
    const admission = db.insert(visits).values({
      clinicId,
      patientId: targetPatientId,
      date: visitDate,
      createdAt: visitDate,
      status: targetVisitStatus,
      paymentStatus: "pending",
      isAppointment: false,
      isControl,
      isRetroactivePending: isPastDate,
      bloodPressure: canEditVitals ? bloodPressure : null,
      heartRate: canEditVitals ? heartRate : null,
      temperature: canEditVitals ? temperature : null,
      weight: canEditVitals ? weight : null,
      height: canEditVitals ? height : null,
      documents: initialDocuments.length > 0 ? initialDocuments : null,
    });
    await db.batch([
        admission,
        db.update(patients).set({
          phone: phone || undefined,
          age: age || undefined,
          birthDate: birthDate || undefined,
          mutuelle: mutuelle || undefined,
          cin: cin || undefined,
          allergies: canEditMedicalFields ? allergies || undefined : undefined,
          antecedents: canEditMedicalFields ? antecedents || undefined : undefined,
          city: city || undefined,
          hasCurrentMedication: canEditMedicalFields ? hasCurrentMedication : undefined,
          currentMedications: canEditMedicalFields ? currentMedications || undefined : undefined,
          medicationPrescribedBy: canEditMedicalFields ? medicationPrescribedBy || undefined : undefined,
        }).where(and(eq(patients.id, targetPatientId), eq(patients.clinicId, clinicId))),
      ]);

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    revalidatePath("/dashboard/patients");
    emitClinicEvent(clinicId, "sync");
    if (isPastDate) {
      revalidatePath("/dashboard/history");
      revalidatePath("/dashboard/payments");
      revalidatePath("/dashboard/retroactive");
    }
    return { success: true, patientId: targetPatientId };
  } catch (error) {
    console.error("Erreur lors de l'enregistrement du patient:", error);
    return { success: false, error: "Erreur lors de l'enregistrement." };
  }
}

export async function createVisitForExistingPatient(
  patientId: number,
  options?: {
    visitDate?: string | null;
    bloodPressure?: string | null;
    heartRate?: number | null;
    temperature?: string | null;
    weight?: string | null;
    height?: string | null;
    documents?: any[];
    isControl?: boolean;
  }
) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Admission non autorisée." };
  const clinicId = actor!.clinicId;

  const dateResolution = resolveVisitDate(options?.visitDate);
  if (!dateResolution.ok) {
    return { success: false, error: dateResolution.error };
  }
  const { isPastDate, visitDate } = dateResolution;

  try {
    // Vérifier que le patient appartient bien à ce cabinet
    const patientCheck = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);

    if (patientCheck.length === 0) {
      return { success: false, error: "Patient introuvable dans ce cabinet." };
    }

    if (!isPastDate && await hasActiveVisitToday(clinicId, patientId)) {
      return { success: false, error: "Ce patient est déjà enregistré dans la file d'attente aujourd'hui." };
    }

    await db.insert(visits).values({
      clinicId,
      patientId,
      date: visitDate,
      createdAt: visitDate,
      status: isPastDate ? "finished" : "waiting",
      paymentStatus: "pending",
      isAppointment: false,
      isControl: Boolean(options?.isControl),
      isRetroactivePending: isPastDate,
      bloodPressure: options?.bloodPressure?.trim() || null,
      heartRate: options?.heartRate && options.heartRate > 0 ? options.heartRate : null,
      temperature: options?.temperature?.trim() || null,
      weight: options?.weight?.trim() || null,
      height: options?.height?.trim() || null,
      documents: options?.documents && options.documents.length > 0 ? options.documents : null,
    });

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    if (isPastDate) {
      revalidatePath("/dashboard/history");
      revalidatePath("/dashboard/payments");
      revalidatePath("/dashboard/retroactive");
    }
    return { success: true };
  } catch (error) {
    console.error("Erreur mise en file du patient existant:", error);
    return { success: false, error: "Impossible de mettre le patient en file d'attente." };
  }
}

export async function archiveStaleQueueVisits() {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Action non autorisée." };
  const clinicId = actor!.clinicId;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  try {
    await db
      .update(visits)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(visits.clinicId, clinicId),
          inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
          lt(visits.createdAt, todayStart)
        )
      );

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    return { success: true };
  } catch (error) {
    console.error("Erreur archivage visites antérieures:", error);
    return { success: false, error: "Impossible de clôturer les anciennes visites." };
  }
}

export async function searchPatients(query: string) {
  const actor = await getClinicActor();
  if (!actor || !await canAccessArea(actor, "canAccessDirectory") &&
      !await canAccessArea(actor, "canAccessQueue") &&
      !await canAccessArea(actor, "canAccessAppointments")) return [];

  const trimmed = query.trim();
  if (!trimmed) return [];

  const clinicId = actor.clinicId;

  try {
    const list = await db
      .select()
      .from(patients)
      .where(
        and(
          eq(patients.clinicId, clinicId),
          or(
            ilike(patients.lastName, `%${trimmed}%`),
            ilike(patients.firstName, `%${trimmed}%`),
            ilike(patients.phone, `%${trimmed}%`),
            ilike(patients.cin, `%${trimmed}%`)
          )
        )
      )
      .limit(10);

    if (actor.role !== "assistant") return list;
    const settings = await getClinicSettings(clinicId);
    if (settings.secretaryPermissions?.showAntecedentsAllergies === true) return list;
    return list.map((patient) => ({
      ...patient,
      bloodGroup: null,
      allergies: null,
      antecedents: null,
      hasCurrentMedication: false,
      currentMedications: null,
      medicationPrescribedBy: null,
      pathologies: null,
    }));
  } catch (error) {
    console.error("Erreur recherche patients:", error);
    return [];
  }
}

export async function updatePatient(patientId: number, formData: FormData) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessDirectory")) {
    return { success: false, error: "Modification du dossier non autorisée." };
  }
  const clinicId = actor!.clinicId;

  const firstName = (formData.get("firstName") as string || "").trim();
  const lastName = (formData.get("lastName") as string || "").trim();
  const phone = (formData.get("phone") as string || "").trim();
  if (!firstName || !lastName || !phone) {
    return { success: false, error: "Le nom, le prénom et le téléphone sont obligatoires." };
  }
  const birthDate = (formData.get("birthDate") as string || "").trim() || null;
  const computedAge = calculateAgeFromBirthDate(birthDate);
  const age = computedAge !== null ? computedAge : (parseInt(formData.get("age") as string) || 0);
  const mutuelle = (formData.get("mutuelle") as string || "").trim() || null;
  const cin = (formData.get("cin") as string || "").trim() || null;
  const bloodGroup = (formData.get("bloodGroup") as string || "").trim() || null;
  const allergies = (formData.get("allergies") as string || "").trim() || null;
  const antecedents = (formData.get("antecedents") as string || "").trim() || null;
  const city = (formData.get("city") as string || "").trim() || null;
  const hasCurrentMedication = formData.get("hasCurrentMedication") === "true";
  const currentMedications = (formData.get("currentMedications") as string || "").trim() || null;
  const medicationPrescribedBy = (formData.get("medicationPrescribedBy") as string || "").trim() || null;
  const address = (formData.get("address") as string || "").trim() || null;

  try {
    const userRole = actor!.role;
    let canEditMedicalFields = canEditClinical(actor);
    if (userRole === "assistant") {
      const settings = await getClinicSettings();
      canEditMedicalFields = Boolean(settings.secretaryPermissions?.showAntecedentsAllergies);
    }

    const [updated] = await db
      .update(patients)
      .set({
        firstName,
        lastName,
        phone,
        age,
        ...(birthDate ? { birthDate } : {}),
        mutuelle,
        cin,
        address,
        city,
        ...(canEditMedicalFields
          ? {
              bloodGroup,
              allergies,
              antecedents,
              hasCurrentMedication,
              currentMedications,
              medicationPrescribedBy,
            }
          : {}),
      })
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .returning({ id: patients.id });
    if (!updated) return { success: false, error: "Patient introuvable." };

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/patients");
    return { success: true };
  } catch (error) {
    console.error("Erreur mise à jour dossier patient:", error);
    return { success: false, error: "Erreur lors de la mise à jour." };
  }
}

export async function updateWaitingVisitDetails(data: {
  visitId: number;
  patientId: number;
  phone?: string;
  age?: number;
  birthDate?: string;
  city?: string;
  cin?: string;
  mutuelle?: string;
  allergies?: string;
  antecedents?: string;
  hasCurrentMedication?: boolean;
  currentMedications?: string;
  medicationPrescribedBy?: string;
  bloodPressure?: string;
  heartRate?: number | null;
  temperature?: string;
  weight?: string;
  height?: string;
  documents?: any[];
  originalDocumentIds?: string[];
}) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue") || actor?.isSubstitute && actor.substitutePermissions?.canEditPatientClinical !== true) {
    return { success: false, error: "Modification non autorisée." };
  }
  const clinicId = actor!.clinicId;

  try {
    const settings = actor!.role === "assistant" ? await getClinicSettings(clinicId) : null;
    const canEditHistory = actor!.role !== "assistant" && (data.allergies !== undefined || data.antecedents !== undefined || data.hasCurrentMedication !== undefined);
    const canEditVitals = actor!.role !== "assistant" || settings?.secretaryPermissions?.showVitals !== false;
    const [waitingVisit] = await db.select({ patientId: visits.patientId, status: visits.status, documents: visits.documents })
      .from(visits).where(and(eq(visits.id, data.visitId), eq(visits.clinicId, clinicId))).limit(1);
    if (!waitingVisit || waitingVisit.patientId !== data.patientId || !["waiting", "calling", "ready"].includes(waitingVisit.status)) {
      return { success: false, error: "Cette visite ne correspond pas au patient ou n'est plus en attente." };
    }
    const currentIds = Array.isArray(waitingVisit.documents)
      ? waitingVisit.documents.map((doc: any) => String(doc.id)).sort() : [];
    const originalIds = Array.isArray(data.originalDocumentIds)
      ? data.originalDocumentIds.map(String).sort() : [];
    if (JSON.stringify(currentIds) !== JSON.stringify(originalIds)) {
      return { success: false, error: "Les documents ont changé depuis l'ouverture du dossier. Actualisez la page." };
    }
    const computedAge = calculateAgeFromBirthDate(data.birthDate);
    const finalAge =
      computedAge !== null
        ? computedAge
        : typeof data.age === "number" && data.age > 0
        ? data.age
        : undefined;

    const updatedRows = await db.execute(sql`
      WITH updated_visit AS (
        UPDATE visits SET
          blood_pressure = CASE WHEN ${canEditVitals} THEN ${data.bloodPressure?.trim() || null} ELSE blood_pressure END,
          heart_rate = CASE WHEN ${canEditVitals} THEN ${typeof data.heartRate === "number" && Number.isFinite(data.heartRate) ? data.heartRate : null} ELSE heart_rate END,
          temperature = CASE WHEN ${canEditVitals} THEN ${data.temperature?.trim() || null} ELSE temperature END,
          weight = CASE WHEN ${canEditVitals} THEN ${data.weight?.trim() || null} ELSE weight END,
          height = CASE WHEN ${canEditVitals} THEN ${data.height?.trim() || null} ELSE height END,
          documents = CASE WHEN ${Array.isArray(data.documents)} THEN ${JSON.stringify(data.documents || [])}::json ELSE documents END
        WHERE id = ${data.visitId} AND clinic_id = ${clinicId} AND patient_id = ${data.patientId}
          AND status IN ('waiting', 'calling', 'ready')
        RETURNING patient_id
      ), updated_patient AS (
        UPDATE patients SET
          phone = coalesce(${data.phone?.trim() || null}, patients.phone),
          age = coalesce(${finalAge || null}, patients.age),
          birth_date = coalesce(${data.birthDate?.trim() || null}, patients.birth_date),
          city = ${data.city?.trim() || null},
          cin = ${data.cin?.trim() || null},
          mutuelle = ${data.mutuelle?.trim() || null},
          allergies = CASE WHEN ${canEditHistory} THEN ${data.allergies?.trim() || null} ELSE patients.allergies END,
          antecedents = CASE WHEN ${canEditHistory} THEN ${data.antecedents?.trim() || null} ELSE patients.antecedents END,
          has_current_medication = CASE WHEN ${canEditHistory} THEN ${Boolean(data.hasCurrentMedication)} ELSE patients.has_current_medication END,
          current_medications = CASE WHEN ${canEditHistory} THEN ${data.currentMedications?.trim() || null} ELSE patients.current_medications END,
          medication_prescribed_by = CASE WHEN ${canEditHistory} THEN ${data.medicationPrescribedBy?.trim() || null} ELSE patients.medication_prescribed_by END
        FROM updated_visit
        WHERE patients.id = updated_visit.patient_id AND patients.clinic_id = ${clinicId}
        RETURNING patients.id
      )
      SELECT id FROM updated_patient
    `);
    if (!updatedRows.rows || updatedRows.rows.length === 0) {
      return { success: false, error: "Impossible d'enregistrer les modifications de cette visite." };
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    revalidatePath("/dashboard/patients");
    revalidatePath(`/dashboard/consultation/${data.visitId}`);
    return { success: true };
  } catch (error) {
    console.error("Erreur mise à jour visite d'attente:", error);
    return { success: false, error: "Erreur lors de la mise à jour." };
  }
}

export async function doctorCallPatient(visitId: number) {
  const actor = await getClinicActor();
  if (!canConsult(actor)) return { success: false, error: "Appel réservé au médecin." };
  const clinicId = actor!.clinicId;

  try {
    const [updated] = await db
      .update(visits)
      .set({
        status: "calling",
        calledAt: new Date(),
      })
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId), eq(visits.status, "waiting")))
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Le patient n'est plus en attente." };

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur appel patient par le médecin:", error);
    return { success: false, error: "Erreur lors de l'appel du patient." };
  }
}

export async function assistantAcknowledgeCall(visitId: number) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "assistant" || !await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Action réservée à l'assistante." };
  const clinicId = actor.clinicId;

  try {
    const [updated] = await db
      .update(visits)
      .set({
        status: "ready",
      })
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId), eq(visits.status, "calling")))
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Aucun appel du médecin en attente." };

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur acquittement appel assistante:", error);
    return { success: false, error: "Erreur lors de la confirmation d'entrée." };
  }
}

export async function sendPatientToDoctor(visitId: number) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Action non autorisée." };
  const clinicId = actor!.clinicId;

  try {
    const [updated] = await db
      .update(visits)
      .set({ status: 'ready' })
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId), inArray(visits.status, ["waiting", "calling"])))
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Le patient n'est plus en attente." };
      
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur d'envoi au médecin:", error);
    return { success: false, error: "Erreur lors de la mise à jour du statut." };
  }
}

export async function cancelVisit(visitId: number) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue")) return { success: false, error: "Annulation non autorisée." };
  const clinicId = actor!.clinicId;

  try {
    const [updated] = await db
      .update(visits)
      .set({ status: 'cancelled' })
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId), inArray(visits.status, ["waiting", "calling", "ready"])))
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Une consultation commencée ou clôturée ne peut pas être annulée ici." };
      
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur annulation visite:", error);
    return { success: false, error: "Erreur lors de l'annulation de la visite." };
  }
}

export async function deletePatient(patientId: number) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) return { success: false, error: "Suppression réservée au médecin titulaire." };
  const clinicId = actor.clinicId;

  try {
    const [linkedVisit] = await db.select({ id: visits.id }).from(visits)
      .where(and(eq(visits.patientId, patientId), eq(visits.clinicId, clinicId))).limit(1);
    const [linkedAppointment] = await db.select({ id: appointments.id }).from(appointments)
      .where(and(eq(appointments.patientId, patientId), eq(appointments.clinicId, clinicId))).limit(1);
    if (linkedVisit || linkedAppointment) {
      return { success: false, error: "Ce patient possède un historique médical ou des rendez-vous. Sa fiche ne peut pas être supprimée." };
    }
    const deleted = await db.execute(sql`
      WITH removed AS (
        DELETE FROM patients AS patient
        WHERE patient.id = ${patientId} AND patient.clinic_id = ${clinicId}
          AND NOT EXISTS (SELECT 1 FROM visits WHERE patient_id = patient.id)
          AND NOT EXISTS (SELECT 1 FROM appointments WHERE patient_id = patient.id)
        RETURNING patient.id, patient.first_name, patient.last_name
      ), audited AS (
        INSERT INTO patient_deletion_audit (clinic_id, patient_id, patient_name, actor_id, actor_name)
        SELECT ${clinicId}, id, concat_ws(' ', first_name, last_name), ${actor.id}, ${actor.name}
        FROM removed RETURNING patient_id
      )
      SELECT patient_id FROM audited
    `);
    if (deleted.rows.length === 0) return { success: false, error: "Patient introuvable ou dossier déjà utilisé." };

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/patients");
    revalidatePath("/dashboard/queue");
    revalidatePath("/dashboard/history");
    return { success: true };
  } catch (error) {
    console.error("Erreur suppression patient:", error);
    return { success: false, error: "Erreur lors de la suppression de la fiche patient." };
  }
}

export async function getPatientMedicalHistory(patientId: number) {
  const actor = await getClinicActor();
  if (!actor) return { success: false, error: "Non autorisé" };
  if (actor.role === "assistant" && !await canAccessArea(actor, "canAccessDirectory")) {
    return { success: false, error: "Accès à l'annuaire non autorisé." };
  }
  const role = actor.role;
  const clinicId = actor.clinicId;

  let secPerms = {
    showVitals: true,
    showAntecedentsAllergies: true,
    showMedicalNotesDiagnosis: true,
    showPrescriptionsAndTests: true,
    showFullHistory: true,
  };

  if (role === "assistant") {
    const { getClinicSettings } = await import("@/actions/settings");
    const settings = await getClinicSettings(clinicId);
    const sp = (settings as any).secretaryPermissions || {};
    secPerms = {
      showVitals: sp.showVitals ?? true,
      showAntecedentsAllergies: sp.showAntecedentsAllergies ?? false,
      showMedicalNotesDiagnosis: sp.showMedicalNotesDiagnosis ?? false,
      showPrescriptionsAndTests: sp.showPrescriptionsAndTests ?? false,
      showFullHistory: sp.showFullHistory ?? false,
    };

    if (!secPerms.showFullHistory) {
      return {
        success: false,
        error: "Accès restreint : l'historique médical est confidentiel selon les paramètres du praticien.",
      };
    }
  }

  try {
    const [patient] = await db
      .select()
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);

    if (!patient) {
      return { success: false, error: "Patient introuvable" };
    }

    const pastVisits = await db
      .select()
      .from(visits)
      .where(
        and(
          eq(visits.patientId, patientId),
          eq(visits.clinicId, clinicId),
          ne(visits.status, "cancelled")
        )
      )
      .orderBy(desc(visits.createdAt));

    const historyScope = actor.isSubstitute ? getSubstituteHistoryScope(actor) : "all";
    if (historyScope === "none") {
      return { success: false, error: "Historique non accessible pendant ce remplacement." };
    }
    if (historyScope === "own" && !pastVisits.some((visit) => visit.performedByUserId === actor.id)) {
      return { success: false, error: "Historique non accessible pendant ce remplacement." };
    }
    const accessibleVisits = historyScope === "own"
      ? pastVisits.filter((visit) => visit.performedByUserId === actor.id) : pastVisits;

    const visitIds = accessibleVisits.map((v) => v.id);
    const prescriptionsList =
      visitIds.length > 0 && secPerms.showPrescriptionsAndTests
        ? await db
            .select()
            .from(prescriptions)
            .where(inArray(prescriptions.visitId, visitIds))
        : [];

    const prescriptionsMap = new Map<number, { name: string; instructions: string }[]>();
    for (const pr of prescriptionsList) {
      prescriptionsMap.set(
        pr.visitId,
        Array.isArray(pr.medicines) ? (pr.medicines as { name: string; instructions: string }[]) : []
      );
    }

    const serializedVisits = accessibleVisits.map((v) => ({
      id: v.id,
      date: v.createdAt.toISOString(),
      status: v.status,
      disease: secPerms.showMedicalNotesDiagnosis ? v.disease : null,
      diagnosis: secPerms.showMedicalNotesDiagnosis ? v.diagnosis : null,
      notes: secPerms.showMedicalNotesDiagnosis ? v.notes : null,
      bloodPressure: secPerms.showVitals ? v.bloodPressure : null,
      heartRate: secPerms.showVitals ? v.heartRate : null,
      temperature: secPerms.showVitals && v.temperature ? String(v.temperature) : null,
      weight: secPerms.showVitals && v.weight ? String(v.weight) : null,
      height: secPerms.showVitals && v.height ? String(v.height) : null,
      amountToPay: v.amountToPay ? String(v.amountToPay) : null,
      paymentStatus: v.paymentStatus,
      paymentMethod: v.paymentMethod,
      medicines: secPerms.showPrescriptionsAndTests ? prescriptionsMap.get(v.id) || [] : [],
    }));

    return {
      success: true,
      patient: {
        id: patient.id,
        firstName: patient.firstName,
        lastName: patient.lastName,
        age: patient.age,
        phone: patient.phone,
        gender: patient.gender,
        mutuelle: patient.mutuelle,
        cin: patient.cin,
        bloodGroup: secPerms.showAntecedentsAllergies ? patient.bloodGroup : null,
        allergies: secPerms.showAntecedentsAllergies ? patient.allergies : null,
        antecedents: secPerms.showAntecedentsAllergies ? patient.antecedents : null,
        address: patient.address,
        createdAt: patient.createdAt.toISOString(),
      },
      visits: serializedVisits,
      totalVisitsCount: serializedVisits.length,
    };
  } catch (error) {
    console.error("Erreur récupération historique patient:", error);
    return { success: false, error: "Erreur lors du chargement de l'historique." };
  }
}

export interface LifestyleHabitsData {
  smoking?: string;
  alcohol?: string;
  physicalActivity?: string;
  other?: string;
}

export interface GynecoObstetricData {
  pregnant?: boolean;
  breastfeeding?: boolean;
  notes?: string;
}

export interface PatientClinicalTerrainPayload {
  bloodGroup?: string | null;
  allergies?: string | null;
  antecedents?: string | null;
  surgicalHistory?: string | null;
  familyHistory?: string | null;
  hasCurrentMedication?: boolean;
  currentMedications?: string | null;
  medicationPrescribedBy?: string | null;
  lifestyleHabits?: LifestyleHabitsData | null;
  gynecoObstetric?: GynecoObstetricData | null;
}

export async function updatePatientClinicalTerrain(
  patientId: number,
  payload: PatientClinicalTerrainPayload
) {
  const actor = await getClinicActor();
  let allowed = canEditClinical(actor);
  if (!allowed && actor?.role === "assistant") {
    const settings = await getClinicSettings(actor.clinicId);
    if ((settings as any)?.retroactiveHandlerRole === "assistant") {
      const [pendingRetro] = await db
        .select({ id: visits.id })
        .from(visits)
        .where(
          and(
            eq(visits.clinicId, actor.clinicId),
            eq(visits.patientId, patientId),
            eq(visits.isRetroactivePending, true)
          )
        )
        .limit(1);
      allowed = Boolean(pendingRetro);
    }
  }
  if (!allowed) {
    return { success: false, error: "Modification du terrain médical réservée au médecin." };
  }
  const clinicId = actor!.clinicId;

  try {
    const [updated] = await db
      .update(patients)
      .set({
        bloodGroup: payload.bloodGroup !== undefined ? (payload.bloodGroup?.trim() || null) : undefined,
        allergies: payload.allergies !== undefined ? (payload.allergies?.trim() || null) : undefined,
        antecedents: payload.antecedents !== undefined ? (payload.antecedents?.trim() || null) : undefined,
        surgicalHistory: payload.surgicalHistory !== undefined ? (payload.surgicalHistory?.trim() || null) : undefined,
        familyHistory: payload.familyHistory !== undefined ? (payload.familyHistory?.trim() || null) : undefined,
        hasCurrentMedication: payload.hasCurrentMedication !== undefined ? Boolean(payload.hasCurrentMedication) : undefined,
        currentMedications:
          payload.hasCurrentMedication === false
            ? null
            : payload.currentMedications !== undefined
            ? payload.currentMedications?.trim() || null
            : undefined,
        medicationPrescribedBy:
          payload.hasCurrentMedication === false
            ? null
            : payload.medicationPrescribedBy !== undefined
            ? payload.medicationPrescribedBy?.trim() || null
            : undefined,
        lifestyleHabits: payload.lifestyleHabits !== undefined ? payload.lifestyleHabits : undefined,
        gynecoObstetric: payload.gynecoObstetric !== undefined ? payload.gynecoObstetric : undefined,
      })
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .returning({ id: patients.id });

    if (!updated) {
      return { success: false, error: "Patient introuvable dans ce cabinet." };
    }

    revalidatePath("/dashboard/history");
    revalidatePath("/dashboard/patients");
    return { success: true };
  } catch (error) {
    console.error("Erreur sauvegarde terrain clinique patient:", error);
    return { success: false, error: "Impossible d'enregistrer les antécédents du patient." };
  }
}
