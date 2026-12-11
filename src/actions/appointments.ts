"use server";

import { db } from "@/db";
import { appointments, visits, patients } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { eq, asc, desc, and, inArray, gte, sql } from "drizzle-orm";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { canAccessArea, getClinicActor } from "@/lib/clinicActor";
import { parseLocalDateYmd } from "@/lib/dateUtils";
import { emitClinicEvent } from "@/lib/realtimeBus";

export async function createAppointment(
  patientId: number,
  dateStr: string,
  timeStr: string = "",
  reason: string = "Consultation générale",
  phoneOverride?: string | null
) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessAppointments")) return { success: false, error: "Accès aux rendez-vous non autorisé." };
  const clinicId = actor!.clinicId;

  try {
    const [patient] = await db
      .select({ id: patients.id, phone: patients.phone })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);

    if (!patient) {
      return { success: false, error: "Patient introuvable dans ce cabinet." };
    }

    const cleanOverride = (phoneOverride || "").trim();
    const effectivePhone = cleanOverride || (patient.phone || "").trim();
    if (!effectivePhone || effectivePhone.replace(/\D/g, "").length < 8) {
      return {
        success: false,
        error: "Le numéro de téléphone du patient est obligatoire pour enregistrer un rendez-vous.",
      };
    }

    const targetDate = parseLocalDateYmd(dateStr);
    if (isNaN(targetDate.getTime())) {
      return { success: false, error: "Date de rendez-vous invalide." };
    }

    const existingSameDay = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.patientId, patientId),
          eq(appointments.status, "scheduled"),
          sql`DATE(${appointments.date}) = DATE(${targetDate})`
        )
      )
      .limit(1);

    if (existingSameDay.length > 0) {
      return {
        success: false,
        error: "Ce patient possède déjà un rendez-vous programmé pour cette date.",
      };
    }

    const create = db.insert(appointments).values({
      clinicId,
      patientId,
      date: targetDate,
      time: timeStr || "",
      reason: reason || "Consultation générale",
      status: "scheduled",
    });
    if (cleanOverride && cleanOverride !== patient.phone) {
      await db.batch([
        create,
        db.update(patients).set({ phone: cleanOverride })
          .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId))),
      ]);
    } else {
      await create;
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/appointments");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur de création de rendez-vous:", error);
    return { success: false, error: "Erreur lors de la programmation du rendez-vous." };
  }
}

export async function updateAppointmentPatientPhone(patientId: number, rawPhone: string) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessAppointments")) return { success: false, error: "Accès aux rendez-vous non autorisé." };
  const clinicId = actor!.clinicId;
  const cleanPhone = rawPhone.trim();
  if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 8) {
    return { success: false, error: "Veuillez saisir un numéro de téléphone valide." };
  }

  try {
    await db
      .update(patients)
      .set({ phone: cleanPhone })
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)));

    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard/history");
    return { success: true, phone: cleanPhone };
  } catch (error) {
    console.error("Erreur mise à jour téléphone patient:", error);
    return { success: false, error: "Impossible d'enregistrer le numéro de téléphone." };
  }
}

export async function createNewPatientAndAppointment(formData: FormData) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessAppointments")) return { success: false, error: "Accès aux rendez-vous non autorisé." };
  const clinicId = actor!.clinicId;

  const firstName = (formData.get("firstName") as string || "").trim();
  const lastName = (formData.get("lastName") as string || "").trim();
  const phone = (formData.get("phone") as string || "").trim();
  const age = parseInt(formData.get("age") as string) || 0;
  const mutuelle = (formData.get("mutuelle") as string || "").trim() || null;
  const cin = (formData.get("cin") as string || "").trim() || null;
  const dateStr = formData.get("date") as string;
  const timeStr = (formData.get("time") as string || "").trim();
  const reason = (formData.get("reason") as string || "Consultation générale").trim();
  const appointmentDate = parseLocalDateYmd(dateStr);
  if (isNaN(appointmentDate.getTime()) || !firstName || !lastName) {
    return { success: false, error: "Nom du patient ou date de rendez-vous invalide." };
  }

  if (!phone || phone.replace(/\D/g, "").length < 8) {
    return {
      success: false,
      error: "Le numéro de téléphone du patient est obligatoire pour enregistrer un rendez-vous.",
    };
  }

  try {
    // 1. Chercher si le patient existe déjà dans ce cabinet
    let targetPatientId: number | null = null;
    if (cin) {
      const existing = await db
        .select()
        .from(patients)
        .where(and(eq(patients.clinicId, clinicId), eq(patients.cin, cin)))
        .limit(1);
      if (existing.length > 0) targetPatientId = existing[0].id;
    }
    if (!targetPatientId && phone) {
      const existing = await db
        .select()
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.phone, phone),
            eq(patients.lastName, lastName)
          )
        )
        .limit(1);
      if (existing.length > 0) targetPatientId = existing[0].id;
    }

    if (!targetPatientId) {
      await db.execute(sql`
        WITH created AS (
          INSERT INTO patients (clinic_id, first_name, last_name, phone, age, mutuelle, cin)
          VALUES (${clinicId}, ${firstName}, ${lastName}, ${phone}, ${age}, ${mutuelle}, ${cin})
          RETURNING id
        )
        INSERT INTO appointments (clinic_id, patient_id, date, time, reason, status)
        SELECT ${clinicId}, id, ${appointmentDate}, ${timeStr}, ${reason}, 'scheduled' FROM created
      `);
    } else {
      const existingSameDay = await db
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, clinicId),
            eq(appointments.patientId, targetPatientId),
            eq(appointments.status, "scheduled"),
            sql`DATE(${appointments.date}) = DATE(${appointmentDate})`
          )
        )
        .limit(1);

      if (existingSameDay.length > 0) {
        return {
          success: false,
          error: "Ce patient possède déjà un rendez-vous programmé pour cette date.",
        };
      }

      await db.insert(appointments).values({
        clinicId, patientId: targetPatientId, date: appointmentDate,
        time: timeStr, reason, status: "scheduled",
      });
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/appointments");
    return { success: true };
  } catch (error) {
    console.error("Erreur création patient & RDV:", error);
    return { success: false, error: "Impossible de créer le rendez-vous." };
  }
}

export async function transformAppointmentToVisit(appointmentId: number, _patientId: number, isControl: boolean = false) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessQueue") || !await canAccessArea(actor, "canAccessAppointments")) {
    return { success: false, error: "Admission non autorisée." };
  }
  const clinicId = actor!.clinicId;

  try {
    const [appt] = await db
      .select({ id: appointments.id, patientId: appointments.patientId, status: appointments.status, date: appointments.date })
      .from(appointments)
      .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId)))
      .limit(1);

    if (!appt) {
      return { success: false, error: "Rendez-vous introuvable." };
    }
    if (appt.status !== "scheduled") {
      return { success: false, error: "Ce rendez-vous a déjà été admis ou clôturé." };
    }

    const patientId = appt.patientId;
    const appointmentDay = new Date(appt.date);
    appointmentDay.setHours(0, 0, 0, 0);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    if (appointmentDay < todayStart) {
      return { success: false, error: "Un rendez-vous passé ne peut pas être admis en salle d'attente." };
    }

    const activeToday = await db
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

    if (activeToday.length > 0) {
      return { success: false, error: "Ce patient est déjà dans la file d'attente aujourd'hui." };
    }

    // 1. Créer une visite dans la file d'attente d'aujourd'hui pour ce cabinet
    const admitted = await db.execute(sql`
      WITH claimed AS (
        UPDATE appointments SET status = 'admitted'
        WHERE id = ${appointmentId} AND clinic_id = ${clinicId} AND status = 'scheduled'
        RETURNING patient_id, clinic_id
      )
      INSERT INTO visits (clinic_id, patient_id, status, is_appointment, is_control)
      SELECT clinic_id, patient_id, 'waiting', true, ${Boolean(isControl)} FROM claimed
      RETURNING id
    `);
    if (admitted.rows.length === 0) return { success: false, error: "Ce rendez-vous a déjà été admis." };
    
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard/queue");
    emitClinicEvent(clinicId, "sync");
    return { success: true };
  } catch (error) {
    console.error("Erreur de transformation RDV en visite:", error);
    return { success: false, error: "Erreur lors de l'admission du rendez-vous." };
  }
}

export async function cancelAppointment(appointmentId: number) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessAppointments")) return { success: false, error: "Accès aux rendez-vous non autorisé." };
  const clinicId = actor!.clinicId;

  try {
    const [cancelled] = await db
      .update(appointments)
      .set({ status: "cancelled" })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId), eq(appointments.status, "scheduled")))
      .returning({ id: appointments.id });
    if (!cancelled) return { success: false, error: "Seul un rendez-vous programmé peut être annulé." };

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/appointments");
    return { success: true };
  } catch (error) {
    console.error("Erreur annulation RDV:", error);
    return { success: false, error: "Erreur lors de l'annulation." };
  }
}
