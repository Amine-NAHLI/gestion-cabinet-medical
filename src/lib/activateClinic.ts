import { db } from '@/db';
import { clinics, users, onboardingRequests, clinicSettings } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { slugifyClinic } from '@/lib/slug';

export async function activateClinicFromRequest(
  request: typeof onboardingRequests.$inferSelect,
  customSlug?: string
) {
  // Générer un slug (sous-domaine) unique
  let baseSlug = customSlug?.trim() ? slugifyClinic(customSlug) : slugifyClinic(request.clinicName);
  if (!baseSlug || baseSlug.length < 2) {
    baseSlug = slugifyClinic(request.doctorName) || `cabinet-${request.id}`;
  }
  let candidateSlug = baseSlug;
  let counter = 1;
  while (true) {
    const [existing] = await db
      .select({ id: clinics.id })
      .from(clinics)
      .where(eq(clinics.slug, candidateSlug))
      .limit(1);
    if (!existing) break;
    counter++;
    candidateSlug = `${baseSlug}-${counter}`;
  }

  // Déterminer le plan et le cycle choisis
  const plan = request.selectedPlan === "standard" ? "standard" : "pro";
  const cycle = request.selectedCycle === "yearly" ? "yearly" : request.selectedCycle === "quarterly" ? "quarterly" : "monthly";
  const price = request.selectedPrice || (plan === "standard" ? (cycle === "yearly" ? 1900 : cycle === "quarterly" ? 550 : 200) : (cycle === "yearly" ? 2500 : cycle === "quarterly" ? 700 : 250));

  // 1 semaine de test offerte (7 jours d'essai gratuit) avant le premier règlement
  const trialDays = 7;
  const subscriptionExpiresAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);

  // 1. Créer le cabinet avec sous-domaine & abonnement en période d'essai 7 jours
  const [newClinic] = await db
    .insert(clinics)
    .values({
      name: request.clinicName,
      slug: candidateSlug,
      city: request.clinicCity,
      address: request.clinicAddress,
      phone: request.doctorPhone,
      status: "active",
      plan,
      billingCycle: cycle,
      planPrice: price,
      subscriptionExpiresAt,
      subscriptionStatus: "trial",
      isCommunityMember: false,
    })
    .returning({ id: clinics.id });

  // 2. Créer l'utilisateur Médecin (isOnboarded: false pour déclencher sa configuration initiale lors de son premier accès)
  await db.insert(users).values({
    clinicId: newClinic.id,
    name: request.doctorName,
    email: request.doctorEmail,
    password: request.doctorPassword,
    role: "doctor",
    phone: request.doctorPhone,
    status: "active",
    isOnboarded: false,
  });

  // 3. Créer l'utilisateur Assistante si renseignée
  if (request.assistantEmail && request.assistantPassword) {
    await db.insert(users).values({
      clinicId: newClinic.id,
      name: request.assistantName || "Assistante",
      email: request.assistantEmail,
      password: request.assistantPassword,
      role: "assistant",
      status: "active",
      isOnboarded: false,
    });
  }

  // 4. Paramètres par défaut de la clinique
  await db.insert(clinicSettings).values({
    clinicId: newClinic.id,
    clinicName: request.clinicName,
    doctorName: request.doctorName,
    specialty: request.specialty,
    phone: request.doctorPhone,
    email: request.doctorEmail,
    city: request.clinicCity,
    address: request.clinicAddress || "",
    orderNumber: "",
    taxId: "",
    defaultFee: "250.00",
  });

  // 5. Mettre à jour le statut de la demande
  await db
    .update(onboardingRequests)
    .set({ status: "approved" })
    .where(eq(onboardingRequests.id, request.id));

  return {
    success: true,
    clinicId: newClinic.id,
    slug: candidateSlug,
    message: `Félicitations ! Le cabinet médical ${request.clinicName} a été activé avec le sous-domaine https://${candidateSlug}.toncabinet.me`,
  };
}
