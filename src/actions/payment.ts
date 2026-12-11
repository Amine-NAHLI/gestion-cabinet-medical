"use server";

import { db } from "@/db";
import { visits } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { canAccessArea, getClinicActor } from "@/lib/clinicActor";
import { emitClinicEvent } from "@/lib/realtimeBus";

export async function processPayment(
  visitId: number,
  amountToPay?: number,
  paymentMethod: string = "cash"
) {
  const actor = await getClinicActor();
  if (!await canAccessArea(actor, "canAccessPayments")) return { success: false, error: "Encaissement non autorisé." };
  const clinicId = actor!.clinicId;

  try {
    const [existingVisit] = await db
      .select({ status: visits.status, paymentStatus: visits.paymentStatus, amountToPay: visits.amountToPay })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (!existingVisit) {
      return { success: false, error: "Visite introuvable." };
    }
    if (existingVisit.status !== "finished") {
      return { success: false, error: "La consultation n'est pas encore clôturée par le médecin." };
    }
    if (existingVisit.paymentStatus === "paid") return { success: false, error: "Cette consultation est déjà encaissée." };
    const recordedAmount = Number(existingVisit.amountToPay);
    if (!Number.isFinite(recordedAmount) || recordedAmount < 0) return { success: false, error: "Montant à encaisser invalide." };
    if (amountToPay !== undefined && Math.abs(amountToPay - recordedAmount) > 0.001) {
      return { success: false, error: "Le montant a changé. Actualisez la page avant l'encaissement." };
    }
    if (!["cash", "card", "check", "insurance", "free"].includes(paymentMethod)) {
      return { success: false, error: "Mode de paiement invalide." };
    }
    if (paymentMethod === "free" && recordedAmount > 0) {
      return { success: false, error: "Une consultation facturée ne peut pas être encaissée comme gratuite." };
    }

    const cleanMethod = paymentMethod || "cash";
    const isFree = cleanMethod === "free";
    const updateData = {
      paymentStatus: "paid",
      paidAt: new Date(),
      paymentMethod: cleanMethod,
    };
    const [paid] = await db
      .update(visits)
      .set(updateData)
      .where(and(eq(visits.id, visitId), eq(visits.clinicId, clinicId), eq(visits.status, "finished"), eq(visits.paymentStatus, "pending")))
      .returning({ id: visits.id });
    if (!paid) return { success: false, error: "Encaissement déjà effectué ou consultation modifiée." };
    emitClinicEvent(clinicId, "sync");
    
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/payments");
    revalidatePath("/dashboard/history");
    return { success: true };
  } catch (error) {
    console.error("Erreur enregistrement encaissement:", error);
    return { success: false, error: "Erreur lors de l'encaissement." };
  }
}
