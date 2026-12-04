"use server";

import { db } from "@/db";
import { patients, clinicSettings } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { DEFAULT_PATHOLOGIES_CATALOG } from "@/lib/pathologiesCatalog";
import { canEditClinical, getClinicActor } from "@/lib/clinicActor";

export async function updatePatientPathologies(
  patientId: number,
  pathologiesList: string[]
) {
  const actor = await getClinicActor();
  if (!canEditClinical(actor)) return { success: false, error: "Modification du dossier clinique non autorisée." };
  const clinicId = actor!.clinicId;
  const normalized = Array.from(
    new Set(
      pathologiesList
        .map((p) => p.trim())
        .filter((p) => p.length > 0)
    )
  );

  try {
    const [updated] = await db
      .update(patients)
      .set({ pathologies: normalized })
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .returning({ id: patients.id });
    if (!updated) return { success: false, error: "Patient introuvable." };

    // Enregistrer de manière permanente toute nouvelle pathologie non présente dans le catalogue standard
    const newCustomOnes = normalized.filter(
      (p) => !DEFAULT_PATHOLOGIES_CATALOG.some((def) => def.toLowerCase() === p.toLowerCase())
    );

    if (newCustomOnes.length > 0) {
      const [settingsRow] = await db
        .select({ id: clinicSettings.id, customPathologies: clinicSettings.customPathologies })
        .from(clinicSettings)
        .where(eq(clinicSettings.clinicId, clinicId))
        .limit(1);

      if (settingsRow) {
        const existingCustom = Array.isArray(settingsRow.customPathologies)
          ? (settingsRow.customPathologies as string[])
          : [];
        const merged = Array.from(new Set([...existingCustom, ...newCustomOnes]));
        await db
          .update(clinicSettings)
          .set({ customPathologies: merged, updatedAt: new Date() })
          .where(eq(clinicSettings.id, settingsRow.id));
      }
    }

    revalidatePath("/dashboard/history");
    revalidatePath("/dashboard/consultation/[visitId]", "page");
    return { success: true, pathologies: normalized };
  } catch (err) {
    console.error("Erreur mise à jour pathologies patient:", err);
    return { success: false, error: "Erreur lors de l'enregistrement des pathologies." };
  }
}
