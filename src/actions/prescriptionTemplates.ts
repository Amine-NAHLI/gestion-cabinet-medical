"use server";

import { db } from "@/db";
import { prescriptionTemplates } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { canConsult, getClinicActor } from "@/lib/clinicActor";

export interface PrescriptionTemplateItem {
  id: number;
  name: string;
  disease?: string | null;
  diagnosis?: string | null;
  medicines: Array<{ name: string; instructions: string }>;
  biologicalTests?: Array<{ id?: string; name: string; category?: string; instructions?: string }> | null;
  radiologicalTests?: Array<{ id?: string; name: string; modality?: string; indication?: string }> | null;
  notes?: string | null;
  createdAt: string;
}

export async function getPrescriptionTemplates(): Promise<PrescriptionTemplateItem[]> {
  const actor = await getClinicActor();
  if (!canConsult(actor)) return [];
  const clinicId = actor!.clinicId;

  try {
    const list = await db
      .select()
      .from(prescriptionTemplates)
      .where(eq(prescriptionTemplates.clinicId, clinicId))
      .orderBy(desc(prescriptionTemplates.createdAt));

    return list.map((item) => ({
      id: item.id,
      name: item.name,
      disease: item.disease,
      diagnosis: item.diagnosis,
      medicines: Array.isArray(item.medicines) ? (item.medicines as any) : [],
      biologicalTests: Array.isArray(item.biologicalTests) ? (item.biologicalTests as any) : [],
      radiologicalTests: Array.isArray(item.radiologicalTests) ? (item.radiologicalTests as any) : [],
      notes: item.notes,
      createdAt: item.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error("Erreur récupération protocoles ordonnance:", error);
    return [];
  }
}

export async function createPrescriptionTemplate(payload: {
  name: string;
  disease?: string | null;
  diagnosis?: string | null;
  medicines: Array<{ name: string; instructions: string }>;
  biologicalTests?: Array<{ id?: string; name: string; category?: string; instructions?: string }> | null;
  radiologicalTests?: Array<{ id?: string; name: string; modality?: string; indication?: string }> | null;
  notes?: string | null;
}) {
  const actor = await getClinicActor();
  if (!canConsult(actor)) {
    return { success: false, error: "Réservé au médecin." };
  }

  const clinicId = actor!.clinicId;
  const trimmedName = payload.name.trim();
  if (!trimmedName) {
    return { success: false, error: "Veuillez donner un nom à ce protocole type." };
  }

  try {
    const [created] = await db
      .insert(prescriptionTemplates)
      .values({
        clinicId,
        name: trimmedName,
        disease: payload.disease?.trim() || null,
        diagnosis: payload.diagnosis?.trim() || null,
        medicines: payload.medicines,
        biologicalTests: payload.biologicalTests?.length ? payload.biologicalTests : null,
        radiologicalTests: payload.radiologicalTests?.length ? payload.radiologicalTests : null,
        notes: payload.notes?.trim() || null,
      })
      .returning({ id: prescriptionTemplates.id });

    revalidatePath("/dashboard/consultation/[visitId]", "page");
    revalidatePath("/dashboard/settings");
    return { success: true, id: created.id };
  } catch (error) {
    console.error("Erreur enregistrement protocole type:", error);
    return { success: false, error: "Erreur lors de l'enregistrement du protocole." };
  }
}

export async function deletePrescriptionTemplate(templateId: number) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Réservé au médecin." };
  }

  const clinicId = actor.clinicId;

  try {
    await db
      .delete(prescriptionTemplates)
      .where(and(eq(prescriptionTemplates.id, templateId), eq(prescriptionTemplates.clinicId, clinicId)));

    revalidatePath("/dashboard/consultation/[visitId]", "page");
    revalidatePath("/dashboard/settings");
    return { success: true };
  } catch (error) {
    console.error("Erreur suppression protocole type:", error);
    return { success: false, error: "Erreur lors de la suppression." };
  }
}
