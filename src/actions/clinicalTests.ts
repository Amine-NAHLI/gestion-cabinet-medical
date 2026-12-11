"use server";

import { db } from "@/db";
import { clinicSettings, customClinicalTests, visits } from "@/db/schema";
import { eq, and, desc, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { canConsult, getClinicActor } from "@/lib/clinicActor";

async function canHandleInvestigations(actor: Awaited<ReturnType<typeof getClinicActor>>) {
  if (canConsult(actor)) return true;
  if (actor && actor.role === "assistant") {
    const [row] = await db
      .select({ retroactiveHandlerRole: clinicSettings.retroactiveHandlerRole })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, actor.clinicId))
      .limit(1);
    return row?.retroactiveHandlerRole === "assistant";
  }
  return false;
}

export interface PrescribedBioTest {
  id: string;
  name: string;
  category?: string;
  instructions?: string;
}

export interface PrescribedRadioTest {
  id: string;
  name: string;
  modality?: string;
  target?: string;
  indication?: string;
}

export async function getClinicClinicalTests(type?: "biological" | "radiological") {
  const actor = await getClinicActor();
  if (!await canHandleInvestigations(actor)) return [];
  const clinicId = actor!.clinicId;

  try {
    const query = db
      .select()
      .from(customClinicalTests)
      .where(
        type
          ? and(eq(customClinicalTests.clinicId, clinicId), eq(customClinicalTests.type, type))
          : eq(customClinicalTests.clinicId, clinicId)
      )
      .orderBy(desc(customClinicalTests.createdAt));

    return await query;
  } catch (error) {
    console.error("Erreur récupération examens personnalisés:", error);
    return [];
  }
}

export async function saveCustomClinicalTest(test: {
  type: "biological" | "radiological";
  name: string;
  category?: string;
  defaultInstructions?: string;
}) {
  const actor = await getClinicActor();
  if (!await canHandleInvestigations(actor)) return { success: false, error: "Action réservée au médecin autorisé." };
  const clinicId = actor!.clinicId;
  const trimmedName = test.name.trim();
  if (!trimmedName) return { success: false, error: "Nom requis" };

  try {
    const existing = await db
      .select({ id: customClinicalTests.id })
      .from(customClinicalTests)
      .where(
        and(
          eq(customClinicalTests.clinicId, clinicId),
          eq(customClinicalTests.type, test.type),
          eq(customClinicalTests.name, trimmedName)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(customClinicalTests).values({
        clinicId,
        type: test.type,
        category: test.category?.trim() || null,
        name: trimmedName,
        defaultInstructions: test.defaultInstructions?.trim() || null,
      });
    }

    return { success: true };
  } catch (error) {
    console.error("Erreur enregistrement examen personnalisé:", error);
    return { success: false, error: "Erreur enregistrement" };
  }
}

export async function savePrescribedInvestigations(
  visitId: number,
  biologicalTests: PrescribedBioTest[],
  radiologicalTests: PrescribedRadioTest[]
) {
  const actor = await getClinicActor();
  if (!await canHandleInvestigations(actor)) return { success: false, error: "Action réservée au médecin autorisé." };
  const clinicId = actor!.clinicId;

  try {
    // 1. Mettre à jour la visite (l'assistante en mode rattrapage ne peut modifier que les visites rétroactives en attente)
    const isDoctorOrSub = canConsult(actor);
    const [updated] = await db
      .update(visits)
      .set({
        biologicalTests: biologicalTests.length > 0 ? biologicalTests : null,
        radiologicalTests: radiologicalTests.length > 0 ? radiologicalTests : null,
      })
      .where(
        and(
          eq(visits.id, visitId),
          eq(visits.clinicId, clinicId),
          isDoctorOrSub
            ? or(
                inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
                eq(visits.isRetroactivePending, true)
              )
            : eq(visits.isRetroactivePending, true)
        )
      )
      .returning({ id: visits.id });
    if (!updated) return { success: false, error: "Consultation clôturée ou annulée." };

    // 2. Sauvegarde automatique et permanente de tout nouvel examen saisi
    try {
    for (const bio of biologicalTests) {
      if (bio.name && bio.name.trim().length > 1) {
        const name = bio.name.trim();
        const existing = await db
          .select({ id: customClinicalTests.id })
          .from(customClinicalTests)
          .where(
            and(
              eq(customClinicalTests.clinicId, clinicId),
              eq(customClinicalTests.type, "biological"),
              eq(customClinicalTests.name, name)
            )
          )
          .limit(1);

        if (existing.length === 0) {
          await db
            .insert(customClinicalTests)
            .values({
              clinicId,
              type: "biological",
              category: bio.category || "Analyses personnalisées",
              name,
              defaultInstructions: bio.instructions || null,
            })
            .catch(() => {});
        }
      }
    }

    for (const rad of radiologicalTests) {
      if (rad.name && rad.name.trim().length > 1) {
        const name = rad.name.trim();
        const existing = await db
          .select({ id: customClinicalTests.id })
          .from(customClinicalTests)
          .where(
            and(
              eq(customClinicalTests.clinicId, clinicId),
              eq(customClinicalTests.type, "radiological"),
              eq(customClinicalTests.name, name)
            )
          )
          .limit(1);

        if (existing.length === 0) {
          await db
            .insert(customClinicalTests)
            .values({
              clinicId,
              type: "radiological",
              category: rad.modality || "Imagerie personnalisée",
              name,
              defaultInstructions: rad.indication || null,
            })
            .catch(() => {});
        }
      }
    }
    } catch (catalogError) {
      console.error("Examens enregistrés, catalogue non mis à jour:", catalogError);
    }

    revalidatePath(`/dashboard/consultation/${visitId}`);
    return { success: true };
  } catch (error) {
    console.error("Erreur enregistrement bilans prescrits:", error);
    return { success: false, error: "Erreur lors de la sauvegarde des bilans prescrits." };
  }
}
