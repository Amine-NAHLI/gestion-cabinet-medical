import { getSubstituteHistoryScope } from "@/lib/clinicActor";
import { authOptions } from "@/lib/authOptions";
import { db } from "@/db";
import { visits, patients, clinics, prescriptions } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getTenantClinicId } from "@/lib/tenant";
import { getPlatformSettings } from "@/actions/platform";
import { getClinicSettings } from "@/actions/settings";
import HistoryClient from "./HistoryClient";
import { canAccessArea, getClinicActor } from "@/lib/clinicActor";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const actor = await getClinicActor();
  if (!actor || !await canAccessArea(actor, "canAccessDirectory")) {
    return <div className="p-8">Accès à l'historique non autorisé.</div>;
  }
  const role = actor.role;
  const currentUserId = actor.id;
  const isSubstitute = actor.isSubstitute;
  const subPerms = actor.substitutePermissions;
  const subHistoryScope = getSubstituteHistoryScope(actor);
  if (isSubstitute && subHistoryScope === "none") {
    return <div className="p-8 text-sm text-slate-600">L&apos;accès à l&apos;historique n&apos;est pas activé pour ce remplacement.</div>;
  }
  const clinicId = actor.clinicId;

  const [platform, clinicSettings] = await Promise.all([
    getPlatformSettings(),
    getClinicSettings(clinicId),
  ]);

  const isAssistant = role === "assistant";
  const secPerms = (clinicSettings as any)?.secretaryPermissions || {
    showVitals: true,
    showAntecedentsAllergies: false,
    showMedicalNotesDiagnosis: false,
    showPrescriptionsAndTests: false,
    showFullHistory: false,
  };

  const canAssistantSeeHistory = !isAssistant || Boolean(secPerms.showFullHistory);
  const canSeeDiagnosis = !isAssistant || Boolean(secPerms.showMedicalNotesDiagnosis);
  const canSeeRxAndTests = !isAssistant || Boolean(secPerms.showPrescriptionsAndTests);
  const canSeeVitals = !isAssistant || (secPerms.showVitals ?? true);
  const canSeeAntecedents = !isAssistant || Boolean(secPerms.showAntecedentsAllergies);

  // Récupérer le plan du cabinet
  const [clinic] = await db
    .select({
      id: clinics.id,
      name: clinics.name,
      plan: clinics.plan,
      billingCycle: clinics.billingCycle,
      subscriptionExpiresAt: clinics.subscriptionExpiresAt,
      subscriptionStatus: clinics.subscriptionStatus,
      createdAt: clinics.createdAt,
    })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .limit(1);

  const isStandard = clinic?.plan === "standard";
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const thirtyDaysAgo = new Date(now - thirtyDaysMs);

  // 1. Récupérer TOUS les patients enregistrés dans ce cabinet
  const allPatients = await db
    .select()
    .from(patients)
    .where(eq(patients.clinicId, clinicId))
    .orderBy(desc(patients.createdAt));

  // 2. Récupérer TOUTES les consultations de ce cabinet
  const allVisits = await db
    .select({
      id: visits.id,
      patientId: visits.patientId,
      amountToPay: visits.amountToPay,
      status: visits.status,
      paymentStatus: visits.paymentStatus,
      paymentMethod: visits.paymentMethod,
      paidAt: visits.paidAt,
      disease: visits.disease,
      diagnosis: visits.diagnosis,
      notes: visits.notes,
      bloodPressure: visits.bloodPressure,
      heartRate: visits.heartRate,
      temperature: visits.temperature,
      weight: visits.weight,
      height: visits.height,
      documents: visits.documents,
      customData: visits.customData,
      consultationFee: visits.consultationFee,
      consultationIsRefundable: visits.consultationIsRefundable,
      additionalActs: visits.additionalActs,
      biologicalTests: visits.biologicalTests,
      radiologicalTests: visits.radiologicalTests,
      performedByUserId: visits.performedByUserId,
      performedByName: visits.performedByName,
      isPerformedBySubstitute: visits.isPerformedBySubstitute,
      isControl: visits.isControl,
      isRetroactivePending: visits.isRetroactivePending,
      createdAt: visits.createdAt,
    })
    .from(visits)
    .where(eq(visits.clinicId, clinicId))
    .orderBy(desc(visits.createdAt));

  // 3. Récupérer toutes les ordonnances du cabinet
  const allPrescriptions = await db
    .select()
    .from(prescriptions)
    .where(eq(prescriptions.clinicId, clinicId));

  const prescriptionsByVisit = new Map<number, { name: string; instructions: string }[]>();
  for (const pr of allPrescriptions) {
    prescriptionsByVisit.set(
      pr.visitId,
      Array.isArray(pr.medicines) ? (pr.medicines as { name: string; instructions: string }[]) : []
    );
  }

  // Dictionnaire des patients pour lookup instantané
  const patientMap = new Map<number, typeof allPatients[0]>();
  for (const p of allPatients) {
    patientMap.set(p.id, p);
  }

  // Filtrage standard si applicable + restriction remplaçant si historique limité à ses consultations
  let visibleVisits = allVisits;
  if (isSubstitute && subHistoryScope !== "all") {
    visibleVisits = allVisits.filter((v) => v.performedByUserId === currentUserId);
  }
  if (!canAssistantSeeHistory) {
    visibleVisits = [];
  }

  let finishedVisits = visibleVisits.filter((v) => v.status === "finished" && !v.isRetroactivePending);
  let archivedCount = 0;
  let daysUntilReset = 30;

  if (isStandard) {
    archivedCount = finishedVisits.filter((v) => new Date(v.createdAt) < thirtyDaysAgo).length;
    finishedVisits = finishedVisits.filter((v) => new Date(v.createdAt) >= thirtyDaysAgo);
    visibleVisits = visibleVisits.filter((v) => new Date(v.createdAt) >= thirtyDaysAgo);

    if (clinic?.subscriptionExpiresAt) {
      daysUntilReset = Math.max(
        1,
        Math.ceil((new Date(clinic.subscriptionExpiresAt).getTime() - now) / (1000 * 60 * 60 * 24))
      );
    } else {
      const daysSinceCreation = Math.floor(
        (now - new Date(clinic?.createdAt || now).getTime()) / (1000 * 60 * 60 * 24)
      );
      daysUntilReset = Math.max(1, 30 - (daysSinceCreation % 30));
    }
  }

  // Formatter la liste chronologique des consultations
  const formattedVisits = finishedVisits.map((v) => {
    const p = patientMap.get(v.patientId) || {
      id: v.patientId,
      clinicId,
      firstName: "Patient",
      lastName: `#${v.patientId}`,
      phone: "",
      age: 0,
      mutuelle: null,
      cin: null,
      gender: "M",
      bloodGroup: null,
      allergies: null,
      antecedents: null,
      address: null,
      createdAt: new Date(),
    };

    return {
      id: v.id,
      patientId: v.patientId,
      amountToPay: v.amountToPay ? String(v.amountToPay) : null,
      status: v.status,
      paymentStatus: v.paymentStatus,
      paymentMethod: v.paymentMethod,
      paidAt: v.paidAt ? v.paidAt.toISOString() : null,
      disease: canSeeDiagnosis ? v.disease : null,
      diagnosis: canSeeDiagnosis ? v.diagnosis : null,
      notes: canSeeDiagnosis ? v.notes : null,
      bloodPressure: canSeeVitals ? v.bloodPressure : null,
      heartRate: canSeeVitals ? v.heartRate : null,
      temperature: canSeeVitals && v.temperature ? String(v.temperature) : null,
      weight: canSeeVitals && v.weight ? String(v.weight) : null,
      height: canSeeVitals && v.height ? String(v.height) : null,
      consultationFee: isAssistant ? null : v.consultationFee ? String(v.consultationFee) : null,
      consultationIsRefundable: v.consultationIsRefundable ?? true,
      additionalActs: isAssistant ? [] : Array.isArray(v.additionalActs) ? v.additionalActs : [],
      biologicalTests: canSeeRxAndTests && Array.isArray(v.biologicalTests) ? v.biologicalTests : [],
      radiologicalTests: canSeeRxAndTests && Array.isArray(v.radiologicalTests) ? v.radiologicalTests : [],
      performedByName: v.performedByName || null,
      isPerformedBySubstitute: Boolean(v.isPerformedBySubstitute),
      isControl: Boolean(v.isControl),
      createdAt: v.createdAt.toISOString(),
      documents: isAssistant && !canSeeRxAndTests ? [] : Array.isArray(v.documents) ? (v.documents as any) : [],
      medicines: canSeeRxAndTests ? prescriptionsByVisit.get(v.id) || [] : [],
      patient: {
        id: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        phone: p.phone,
        age: p.age,
        birthDate: "birthDate" in p ? p.birthDate : null,
        mutuelle: p.mutuelle,
        cin: p.cin,
        gender: p.gender,
        address: p.address,
        city: "city" in p ? p.city : null,
        hasCurrentMedication: canSeeAntecedents && "hasCurrentMedication" in p ? p.hasCurrentMedication : false,
        currentMedications: canSeeAntecedents && "currentMedications" in p ? p.currentMedications : null,
        medicationPrescribedBy: canSeeAntecedents && "medicationPrescribedBy" in p ? p.medicationPrescribedBy : null,
        bloodGroup: canSeeAntecedents ? p.bloodGroup : null,
        allergies: canSeeAntecedents ? p.allergies : null,
        antecedents: canSeeAntecedents ? p.antecedents : null,
        pathologies: canSeeAntecedents && Array.isArray((p as any).pathologies) ? (p as any).pathologies : [],
        createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
      },
    };
  });

  // Regrouper l'historique complet longitudinal par patient
  const visiblePatientIds = isSubstitute && subHistoryScope !== "all"
    ? new Set(visibleVisits.map((visit) => visit.patientId)) : null;
  const formattedPatients = allPatients.filter((p) => !visiblePatientIds || visiblePatientIds.has(p.id)).map((p) => {
    const patientVisits = visibleVisits
      .filter((v) => v.patientId === p.id)
      .map((v) => ({
        id: v.id,
        date: v.createdAt.toISOString(),
        disease: canSeeDiagnosis ? v.disease : null,
        diagnosis: canSeeDiagnosis ? v.diagnosis : null,
        notes: canSeeDiagnosis ? v.notes : null,
        status: v.status,
        bloodPressure: canSeeVitals ? v.bloodPressure : null,
        heartRate: canSeeVitals ? v.heartRate : null,
        temperature: canSeeVitals && v.temperature ? String(v.temperature) : null,
        weight: canSeeVitals && v.weight ? String(v.weight) : null,
        height: canSeeVitals && v.height ? String(v.height) : null,
        amountToPay: v.amountToPay ? String(v.amountToPay) : null,
        consultationFee: isAssistant ? null : v.consultationFee ? String(v.consultationFee) : null,
        consultationIsRefundable: v.consultationIsRefundable ?? true,
        additionalActs: isAssistant ? [] : Array.isArray(v.additionalActs) ? v.additionalActs : [],
        biologicalTests: canSeeRxAndTests && Array.isArray(v.biologicalTests) ? v.biologicalTests : [],
        radiologicalTests: canSeeRxAndTests && Array.isArray(v.radiologicalTests) ? v.radiologicalTests : [],
        performedByName: v.performedByName || null,
        isPerformedBySubstitute: Boolean(v.isPerformedBySubstitute),
        paymentStatus: v.paymentStatus,
        paymentMethod: v.paymentMethod,
        documents: isAssistant && !canSeeRxAndTests ? [] : Array.isArray(v.documents) ? (v.documents as any) : [],
        medicines: canSeeRxAndTests ? prescriptionsByVisit.get(v.id) || [] : [],
      }));

    const lastVisit = patientVisits.length > 0 ? patientVisits[0] : null;

    return {
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      phone: p.phone,
      age: p.age,
      birthDate: (p as any).birthDate || null,
      mutuelle: p.mutuelle,
      cin: p.cin,
      gender: p.gender,
      bloodGroup: canSeeAntecedents ? p.bloodGroup : null,
      allergies: canSeeAntecedents ? p.allergies : null,
      antecedents: canSeeAntecedents ? p.antecedents : null,
      address: p.address,
      city: p.city,
      hasCurrentMedication: canSeeAntecedents ? p.hasCurrentMedication : false,
      currentMedications: canSeeAntecedents ? p.currentMedications : null,
      medicationPrescribedBy: canSeeAntecedents ? p.medicationPrescribedBy : null,
      pathologies: canSeeAntecedents && Array.isArray((p as any).pathologies) ? (p as any).pathologies : [],
      createdAt: p.createdAt.toISOString(),
      visits: patientVisits,
      lastVisitDate: lastVisit ? lastVisit.date : null,
      totalVisits: canAssistantSeeHistory ? patientVisits.length : 0,
      finishedVisitsCount: canAssistantSeeHistory
        ? patientVisits.filter((v) => v.status === "finished").length
        : 0,
    };
  });

  return (
    <HistoryClient
      visits={formattedVisits}
      patients={isSubstitute ? [] : formattedPatients}
      role={role}
      isSubstitute={isSubstitute}
      secretaryPermissions={secPerms}
      isStandard={isStandard}
      archivedCount={archivedCount}
      daysUntilReset={daysUntilReset}
      supportWhatsapp={platform?.supportWhatsapp}
      supportWhatsappMessage={platform?.supportWhatsappMessage}
      clinicSettings={clinicSettings}
    />
  );
}
