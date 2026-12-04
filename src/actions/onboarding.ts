"use server";

import { db } from "@/db";
import { users, onboardingRequests } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { sendNewRegistrationRequestNotification } from "@/lib/email";

export async function registerClinic(data: {
  doctorName: string;
  doctorEmail: string;
  doctorPhone: string;
  specialty: string;
  clinicName: string;
  clinicCity: string;
  clinicAddress?: string;
  assistantName: string;
  assistantEmail: string;
  selectedPlan?: "standard" | "pro";
  selectedCycle?: "monthly" | "quarterly" | "yearly";
  selectedPrice?: number;
}) {
  try {
    const cleanDoctorEmail = data.doctorEmail.trim().toLowerCase();
    const cleanAssistantEmail = data.assistantEmail.trim().toLowerCase();
    const cleanAssistantName = data.assistantName.trim();

    if (!data.doctorName.trim() || !cleanDoctorEmail) {
      return { error: "Veuillez renseigner le nom et l'email du médecin." };
    }

    if (!data.clinicName.trim() || !data.clinicCity.trim()) {
      return { error: "Veuillez renseigner le nom du cabinet et sa ville." };
    }

    // Validation obligatoire du compte Assistante
    if (!cleanAssistantName || !cleanAssistantEmail) {
      return {
        error: "Les informations de l'assistante médicale (nom et email) sont obligatoires.",
      };
    }

    if (cleanAssistantEmail === cleanDoctorEmail) {
      return {
        error: "L'adresse email de l'assistante doit être différente de celle du médecin.",
      };
    }

    // Déterminer le plan, le cycle et le montant
    const plan = data.selectedPlan === "standard" ? "standard" : "pro";
    const cycle = data.selectedCycle === "yearly" ? "yearly" : data.selectedCycle === "quarterly" ? "quarterly" : "monthly";
    const price = data.selectedPrice || (plan === "standard" ? (cycle === "yearly" ? 1900 : cycle === "quarterly" ? 550 : 200) : (cycle === "yearly" ? 2500 : cycle === "quarterly" ? 700 : 250));

    // 1. Vérifier si l'email de l'assistante existe déjà dans les utilisateurs actifs
    const existingAssistant = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanAssistantEmail))
      .limit(1);

    if (existingAssistant.length > 0) {
      return { error: "Cet email d'assistante est déjà attribué à un compte actif." };
    }

    // 2. Vérifier si l'email de l'assistante est déjà dans une demande en attente
    const pendingAssistant = await db
      .select({ id: onboardingRequests.id })
      .from(onboardingRequests)
      .where(
        and(
          eq(onboardingRequests.assistantEmail, cleanAssistantEmail),
          eq(onboardingRequests.status, "pending")
        )
      )
      .limit(1);

    if (pendingAssistant.length > 0) {
      return { error: "Une demande d'inscription avec cet email d'assistante est déjà en cours de validation." };
    }

    // 3. Vérifier si l'email du médecin existe déjà dans les utilisateurs actifs
    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanDoctorEmail))
      .limit(1);

    if (existingUser.length > 0) {
      return { error: "Un compte praticien existe déjà avec cet email." };
    }

    // 4. Vérifier si l'email du médecin est déjà dans une demande en attente
    const pendingDoctor = await db
      .select({ id: onboardingRequests.id })
      .from(onboardingRequests)
      .where(
        and(
          eq(onboardingRequests.doctorEmail, cleanDoctorEmail),
          eq(onboardingRequests.status, "pending")
        )
      )
      .limit(1);

    if (pendingDoctor.length > 0) {
      return { error: "Une demande d'inscription avec cet email praticien est déjà en cours de validation." };
    }

    // 4. Insérer dans la table des demandes
    const [insertedRequest] = await db
      .insert(onboardingRequests)
      .values({
        clinicName: data.clinicName.trim(),
        clinicCity: data.clinicCity.trim(),
        clinicAddress: data.clinicAddress?.trim() || null,
        doctorName: data.doctorName.trim(),
        doctorEmail: cleanDoctorEmail,
        // Les accès initiaux sont créés uniquement lors de l'approbation admin.
        doctorPassword: "",
        doctorPhone: data.doctorPhone.trim(),
        specialty: data.specialty.trim(),
        assistantName: cleanAssistantName || null,
        assistantEmail: cleanAssistantEmail || null,
        assistantPassword: "",
        // Colonnes historiques conservées pour les bases déjà déployées.
        // Aucun code de validation n'est généré ni utilisé.
        otpCode: "",
        expiresAt: new Date(),
        status: "pending",
        attempts: 0,
        selectedPlan: plan,
        selectedCycle: cycle,
        selectedPrice: price,
      })
      .returning({ id: onboardingRequests.id });

    // 5. Envoyer la notification par email au Super Admin avec tous les détails
    sendNewRegistrationRequestNotification({
      doctorName: data.doctorName.trim(),
      doctorEmail: cleanDoctorEmail,
      doctorPhone: data.doctorPhone.trim(),
      specialty: data.specialty.trim(),
      clinicName: data.clinicName.trim(),
      clinicCity: data.clinicCity.trim(),
      clinicAddress: data.clinicAddress?.trim() || null,
      assistantName: cleanAssistantName || null,
      assistantEmail: cleanAssistantEmail || null,
      requestId: insertedRequest.id,
      selectedPlan: plan,
      selectedCycle: cycle,
      selectedPrice: price,
    }).catch((err) => {
      console.error("[ONBOARDING ERROR] Notification email admin non bloquante :", err);
    });

    console.log(`[ONBOARDING] Nouvelle demande d'inscription créée #${insertedRequest.id} • Dr. ${data.doctorName} (${data.clinicName})`);

    return {
      success: true,
      requestId: insertedRequest.id,
      message: "Votre demande d'inscription a été envoyée avec succès.",
    };
  } catch (error: any) {
    console.error("[REGISTER CLINIC ERROR]", error);
    return {
      error: error.message || "Une erreur est survenue lors de l'enregistrement de votre demande.",
    };
  }
}
