"use server";

import { db } from "@/db";
import { visits, prescriptions, customMedications, patients, appointments, clinicSettings } from "@/db/schema";
import { eq, and, desc, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { canConsult, getClinicActor } from "@/lib/clinicActor";
import { emitClinicEvent } from "@/lib/realtimeBus";

async function requireDoctorConsultationAccess(visitId?: number) {
  const actor = await getClinicActor();
  if (canConsult(actor)) return { ok: true as const, actor: actor! };

  if (actor && actor.role === "assistant" && visitId) {
    const [settingsRow, visitRow] = await Promise.all([
      db
        .select({ retroactiveHandlerRole: clinicSettings.retroactiveHandlerRole })
        .from(clinicSettings)
        .where(eq(clinicSettings.clinicId, actor.clinicId))
        .limit(1),
      db
        .select({ isRetroactivePending: visits.isRetroactivePending })
        .from(visits)
        .where(and(eq(visits.id, visitId), eq(visits.clinicId, actor.clinicId)))
        .limit(1),
    ]);
    if (
      settingsRow[0]?.retroactiveHandlerRole === "assistant" &&
      visitRow[0]?.isRetroactivePending === true
    ) {
      return { ok: true as const, actor };
    }
  }

  return { ok: false as const, error: "Consultation non autorisée." };
}

export async function updateMedicalNotes(visitId: number, formData: FormData) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: auth.error };

  const clinicId = auth.actor.clinicId;

  const parseNumericStr = (val: FormDataEntryValue | null) => {
    const cleaned = ((val as string) || "").trim().replace(",", ".");
    if (!cleaned || isNaN(Number(cleaned))) return null;
    return cleaned;
  };

  const disease = ((formData.get("disease") as string) || "").trim() || null;
  const diagnosis = ((formData.get("diagnosis") as string) || "").trim() || null;
  const notes = ((formData.get("notes") as string) || "").trim() || null;
  const bloodPressure = ((formData.get("bloodPressure") as string) || "").trim() || null;
  const heartRateRaw = parseInt(((formData.get("heartRate") as string) || "").trim(), 10);
  const heartRate = !isNaN(heartRateRaw) ? heartRateRaw : null;
  const temperature = parseNumericStr(formData.get("temperature"));
  const weight = parseNumericStr(formData.get("weight"));
  const height = parseNumericStr(formData.get("height"));

  let customData: unknown = null;
  const customDataRaw = formData.get("customData") as string | null;
  if (customDataRaw) {
    try {
      const parsed = JSON.parse(customDataRaw);
      if (Array.isArray(parsed)) {
        customData = parsed;
      }
    } catch {
      customData = null;
    }
  }

  try {
    const [updated] = await db
      .update(visits)
      .set({
        disease,
        diagnosis,
        notes,
        bloodPressure,
        heartRate,
        temperature,
        weight,
        height,
        customData,
      })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(
            inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
            eq(visits.isRetroactivePending, true)
          )
        )
      )
      .returning({ id: visits.id });

    if (!updated) return { success: false, error: "Cette consultation est déjà clôturée ou annulée." };

    revalidatePath(`/dashboard/consultation/${visitId}`);
    revalidatePath("/dashboard/patients");
    return { success: true };
  } catch (error) {
    console.error("Erreur mise à jour notes médicales:", error);
    return { success: false, error: "Erreur lors de l'enregistrement de l'examen." };
  }
}

export interface MedicalCertificateData {
  type: string;
  durationDays?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  body: string;
  updatedAt?: string;
}

export interface ReferralRequestData {
  type: string;
  recipient?: string | null;
  requestedExam: string;
  clinicalContext?: string | null;
  urgency?: "normal" | "urgent";
  updatedAt?: string;
}

export async function saveMedicalDocuments(
  visitId: number,
  payload: {
    medicalCertificate?: MedicalCertificateData | null;
    referralRequest?: ReferralRequestData | null;
  }
) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: auth.error };
  const clinicId = auth.actor.clinicId;

  try {
    const updateSet: Record<string, unknown> = {};
    if (payload.medicalCertificate !== undefined) {
      updateSet.medicalCertificate = payload.medicalCertificate;
    }
    if (payload.referralRequest !== undefined) {
      updateSet.referralRequest = payload.referralRequest;
    }
    if (Object.keys(updateSet).length === 0) return { success: true };

    const [updated] = await db
      .update(visits)
      .set(updateSet)
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(
            inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
            eq(visits.isRetroactivePending, true)
          )
        )
      )
      .returning({ id: visits.id });

    if (!updated) {
      return { success: false, error: "Cette consultation est déjà clôturée ou annulée." };
    }

    revalidatePath(`/dashboard/consultation/${visitId}`);
    return { success: true };
  } catch (error) {
    console.error("Erreur sauvegarde documents médicaux:", error);
    return { success: false, error: "Impossible d'enregistrer le document médical." };
  }
}

export async function savePrescription(
  visitId: number,
  medicines: { name: string; instructions: string }[]
) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: auth.error };

  const clinicId = auth.actor.clinicId;

  try {
    // 1. Vérifier que la visite appartient à ce cabinet
    const visitCheck = await db
      .select({
        id: visits.id,
        status: visits.status,
        isRetroactivePending: visits.isRetroactivePending,
      })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (visitCheck.length === 0) {
      return { success: false, error: "Visite introuvable dans ce cabinet." };
    }
    if (
      ["finished", "cancelled"].includes(visitCheck[0].status) &&
      !visitCheck[0].isRetroactivePending
    ) {
      return { success: false, error: "Cette consultation est déjà clôturée ou annulée." };
    }

    // 2. Enregistrer ou remplacer l'ordonnance
    await db.batch([
      db.delete(prescriptions).where(and(eq(prescriptions.visitId, visitId), eq(prescriptions.clinicId, clinicId))),
      ...(medicines.length > 0 ? [db.insert(prescriptions).values({
        clinicId,
        visitId,
        medicines,
      })] : []),
    ]);

    if (medicines.length > 0) {
      // 3. Persister les médicaments dans la base du cabinet
      try {
      for (const med of medicines) {
        if (med.name && med.name.trim().length > 1) {
          const medName = med.name.trim();
          const existing = await db
            .select()
            .from(customMedications)
            .where(and(eq(customMedications.clinicId, clinicId), eq(customMedications.name, medName)))
            .limit(1);

          if (existing.length === 0) {
            await db.insert(customMedications).values({
              clinicId,
              name: medName,
              defaultInstructions: med.instructions || null,
            }).catch(() => {});
          }
        }
      }
      } catch (catalogError) {
        console.error("Ordonnance enregistrée, catalogue médicaments non mis à jour:", catalogError);
      }
    }
    
    revalidatePath(`/dashboard/consultation/${visitId}`);
    return { success: true };
  } catch (error) {
    console.error("Erreur enregistrement ordonnance:", error);
    return { success: false, error: "Erreur lors de l'enregistrement de l'ordonnance." };
  }
}

export async function finishConsultation(
  visitId: number,
  amountToPay: number | null,
  paymentMethod: string = "cash",
  financialDetails?: {
    consultationFee?: number | null;
    consultationIsRefundable?: boolean;
    additionalActs?: Array<{ id?: string; name: string; fee: any; isRefundable: boolean }>;
  }
) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: auth.error };

  const performedByUserId = auth.actor.id;
  const performedByName = auth.actor.name;
  const isPerformedBySubstitute = auth.actor.isSubstitute;

  const clinicId = auth.actor.clinicId;

  const acts = financialDetails?.additionalActs || [];
  const fee = financialDetails?.consultationFee;
  if (fee != null && (!Number.isFinite(fee) || fee < 0) ||
      acts.some((act) => !Number.isFinite(Number(act.fee)) || Number(act.fee) < 0)) {
    return { success: false, error: "Montant de consultation invalide." };
  }
  const actsTotal = acts.reduce((sum, act) => sum + Number(act.fee), 0);
  const calculatedAmount = fee == null ? (amountToPay == null ? null : amountToPay + actsTotal) : fee + actsTotal;
  if (calculatedAmount == null || !Number.isFinite(calculatedAmount) || calculatedAmount < 0) {
    return { success: false, error: "Montant de consultation invalide." };
  }
  if (paymentMethod === "free" && calculatedAmount > 0) {
    return { success: false, error: "Une consultation gratuite ne peut pas contenir des actes facturés." };
  }

  const isFree = calculatedAmount === 0 || paymentMethod === "free";
  const finalAmount = !isFree
    ? calculatedAmount.toFixed(2)
    : "0.00";

  const consultationFeeVal = !isFree && financialDetails?.consultationFee != null && !isNaN(financialDetails.consultationFee)
    ? Math.max(0, financialDetails.consultationFee).toFixed(2)
    : finalAmount;

  try {
    const [existingVisit] = await db
      .select({
        status: visits.status,
        paymentStatus: visits.paymentStatus,
        paidAt: visits.paidAt,
        date: visits.date,
        isRetroactivePending: visits.isRetroactivePending,
      })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (!existingVisit || (existingVisit.status !== "consulting" && !existingVisit.isRetroactivePending)) {
      return { success: false, error: "La consultation doit être en cours pour être clôturée." };
    }

    const isRetroactive = Boolean(existingVisit.isRetroactivePending);

    const [finishedVisit] = await db
      .update(visits)
      .set({
        amountToPay: finalAmount,
        consultationFee: consultationFeeVal,
        consultationIsRefundable: financialDetails?.consultationIsRefundable ?? true,
        additionalActs: !isFree && financialDetails?.additionalActs && financialDetails.additionalActs.length > 0 ? financialDetails.additionalActs : null,
        status: "finished",
        isRetroactivePending: false,
        paymentStatus: isRetroactive || isFree ? "paid" : "pending",
        paymentMethod: isFree ? "free" : (paymentMethod || "cash"),
        paidAt: isRetroactive ? existingVisit.date : (isFree ? new Date() : null),
        performedByUserId,
        performedByName,
        isPerformedBySubstitute,
      })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(eq(visits.status, "consulting"), eq(visits.isRetroactivePending, true))
        )
      )
      .returning({ patientId: visits.patientId, createdAt: visits.createdAt, isAppointment: visits.isAppointment });

    if (!finishedVisit) return { success: false, error: "Cette consultation est déjà clôturée ou annulée." };
    if (finishedVisit.isAppointment) {
      // Clôturer automatiquement le rendez-vous correspondant d'aujourd'hui s'il existe
      const startOfDay = new Date(finishedVisit.createdAt);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(startOfDay);
      endOfDay.setDate(endOfDay.getDate() + 1);

      const [linkedAppointment] = await db.select({ id: appointments.id }).from(appointments)
        .where(and(eq(appointments.clinicId, clinicId), eq(appointments.patientId, finishedVisit.patientId),
          eq(appointments.status, "admitted"), sql`${appointments.date} >= ${startOfDay}`,
          sql`${appointments.date} < ${endOfDay}`))
        .orderBy(appointments.id).limit(1);
      if (linkedAppointment) await db
        .update(appointments)
        .set({ status: "completed" })
        .where(and(eq(appointments.id, linkedAppointment.id), eq(appointments.status, "admitted")));
    }
    
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard/history");
    revalidatePath("/dashboard/payments");
    revalidatePath("/dashboard/retroactive");
    revalidatePath("/dashboard/stats");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur clôture consultation:", error);
    return { success: false, error: "Erreur lors de la clôture de la consultation." };
  }
}

export async function markConsultationActive(
  visitId: number,
  options?: { skipRevalidate?: boolean }
) {
  const actor = await getClinicActor();
  if (!canConsult(actor)) return { success: false };

  const clinicId = actor!.clinicId;

  try {
    const [updated] = await db
      .update(visits)
      .set({ status: "consulting" })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(
            inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
            eq(visits.isRetroactivePending, true)
          )
        )
      ).returning({ id: visits.id });

    if (!updated) return { success: false };

    if (!options?.skipRevalidate) {
      revalidatePath("/dashboard", "layout");
    }
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur activation consultation:", error);
    return { success: false };
  }
}

export async function getActiveConsultation() {
  const actor = await getClinicActor();
  if (!canConsult(actor)) return null;
  const clinicId = actor!.clinicId;

  try {
    const activeVisits = await db
      .select({
        id: visits.id,
        createdAt: visits.createdAt,
        patientFirstName: patients.firstName,
        patientLastName: patients.lastName,
        patientAge: patients.age,
        patientPhone: patients.phone,
      })
      .from(visits)
      .innerJoin(patients, eq(visits.patientId, patients.id))
      .where(
        and(
          eq(visits.clinicId, clinicId),
          eq(visits.status, "consulting")
        )
      )
      .orderBy(desc(visits.createdAt))
      .limit(1);

    if (activeVisits.length === 0) return null;

    const active = activeVisits[0];
    return {
      visitId: active.id,
      patientName: `${active.patientLastName} ${active.patientFirstName}`,
      patientAge: active.patientAge,
      patientPhone: active.patientPhone,
      sinceTime: new Date(active.createdAt).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  } catch (error) {
    console.error("Erreur récupération consultation active:", error);
    return null;
  }
}

export interface ClinicalDocument {
  id: string;
  title: string;
  type: string;
  fileUrl?: string | null;
  fileName?: string | null;
  fileType?: string | null;
  notes?: string | null;
  createdAt: string;
}

export async function addVisitDocument(
  visitId: number,
  document: {
    title: string;
    type: string;
    fileUrl?: string | null;
    fileName?: string | null;
    fileType?: string | null;
    notes?: string | null;
  }
) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: "Ajout de document non autorisé." };
  const clinicId = auth.actor.clinicId;

  try {
    const visitRes = await db
      .select({ id: visits.id, status: visits.status, isRetroactivePending: visits.isRetroactivePending })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (visitRes.length === 0 || (["finished", "cancelled"].includes(visitRes[0].status) && !visitRes[0].isRetroactivePending)) {
      return { success: false, error: "Consultation introuvable." };
    }

    const newDoc: ClinicalDocument = {
      id: "doc_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
      title: document.title.trim() || "Document médical",
      type: document.type || "autre",
      fileUrl: document.fileUrl || null,
      fileName: document.fileName || null,
      fileType: document.fileType || null,
      notes: document.notes?.trim() || null,
      createdAt: new Date().toISOString(),
    };

    const [updated] = await db
      .update(visits)
      .set({ documents: sql`(jsonb_build_array(${JSON.stringify(newDoc)}::jsonb) || coalesce(${visits.documents}::jsonb, '[]'::jsonb))::json` })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(
            inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
            eq(visits.isRetroactivePending, true)
          )
        )
      )
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Consultation clôturée ou annulée." };

    revalidatePath(`/dashboard/consultation/${visitId}`);
    revalidatePath("/dashboard/history");
    return { success: true, document: newDoc };
  } catch (error) {
    console.error("Erreur ajout document:", error);
    return { success: false, error: "Erreur lors de l'enregistrement du document." };
  }
}

export async function deleteVisitDocument(visitId: number, documentId: string) {
  const auth = await requireDoctorConsultationAccess(visitId);
  if (!auth.ok) return { success: false, error: "Suppression de document non autorisée." };
  const clinicId = auth.actor.clinicId;

  try {
    const visitRes = await db
      .select({ id: visits.id, documents: visits.documents })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (visitRes.length === 0) {
      return { success: false, error: "Consultation introuvable." };
    }

    const currentDocs: ClinicalDocument[] = Array.isArray(visitRes[0].documents)
      ? (visitRes[0].documents as any)
      : [];

    if (!currentDocs.some((doc) => doc.id === documentId)) return { success: false, error: "Document introuvable." };
    const [updated] = await db
      .update(visits)
      .set({ documents: sql`(SELECT coalesce(jsonb_agg(item), '[]'::jsonb) FROM jsonb_array_elements(coalesce(${visits.documents}::jsonb, '[]'::jsonb)) AS item WHERE item->>'id' <> ${documentId})::json` })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          or(
            inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
            eq(visits.isRetroactivePending, true)
          )
        )
      )
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Consultation clôturée ou annulée." };

    revalidatePath(`/dashboard/consultation/${visitId}`);
    revalidatePath("/dashboard/history");
    return { success: true };
  } catch (error) {
    console.error("Erreur suppression document:", error);
    return { success: false, error: "Erreur lors de la suppression du document." };
  }
}
