"use server";

import { db } from "@/db";
import { clinicSettings, clinics, users, patients, visits } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import { getClinicActor } from "@/lib/clinicActor";
import { sendPlanChangeRequestNotification } from "@/lib/email";
import bcrypt from "bcryptjs";
import {
  ConsultationFieldConfig,
  PrescriptionTemplateLayout,
  DEFAULT_CONSULTATION_FIELDS,
  DEFAULT_PRESCRIPTION_LAYOUT,
  normalizeConsultationFields,
  normalizePrescriptionLayout,
} from "@/lib/consultationConfig";

async function buildDefaultSettingsForClinic(clinicId: number) {
  const clinicRows = await db.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
  const doctorRows = await db
    .select()
    .from(users)
    .where(and(eq(users.clinicId, clinicId), eq(users.role, "doctor"), eq(users.isSubstitute, false)))
    .limit(1);

  const c = clinicRows[0];
  const d = doctorRows[0];

  return {
    clinicId,
    clinicName: c?.name || "Cabinet Médical",
    doctorName: d?.name ? (d.name.toLowerCase().startsWith("dr") ? d.name : `Dr. ${d.name}`) : "",
    specialty: "Médecine Générale",
    phone: c?.phone || d?.phone || "",
    email: d?.email || "",
    address: c?.address || "",
    city: c?.city || "",
    avatarUrl: d?.avatarUrl || null,
    bio: d?.bio || "",
    orderNumber: "",
    taxId: "",
    defaultFee: "250.00",
    consultationFields: DEFAULT_CONSULTATION_FIELDS,
    prescriptionTemplateUrl: null as string | null,
    prescriptionTemplateName: null as string | null,
    prescriptionTemplateLayout: DEFAULT_PRESCRIPTION_LAYOUT,
    prescriptionPaperType: "full_blank" as string | null,
    prescriptionPaperSize: "a5" as string | null,
    retroactiveHandlerRole: "doctor" as "doctor" | "assistant",
    secretaryPermissions: {
      showVitals: true,
      showAntecedentsAllergies: true,
      showMedicalNotesDiagnosis: false,
      showPrescriptionsAndTests: false,
      showFullHistory: false,
    } as any,
  };
}

export async function getClinicSettings(targetClinicId?: number) {
  const session = await getServerSession(authOptions);
  const userId = Number(session?.user?.id);
  if (!session?.user || !Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("Non autorisé");
  }

  // Le cabinet est résolu depuis le compte actuel en base, pas depuis le JWT
  // ni depuis un identifiant fourni par l'appelant.
  const [currentUser] = await db
    .select({ clinicId: users.clinicId, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!currentUser || currentUser.status !== "active") {
    throw new Error("Accès refusé");
  }

  if (targetClinicId !== undefined && (!Number.isSafeInteger(targetClinicId) || targetClinicId <= 0)) {
    throw new Error("Cabinet invalide");
  }

  let clinicId: number;
  if (currentUser.role === "superadmin") {
    clinicId = targetClinicId ?? currentUser.clinicId ?? 1;
  } else {
    if (!currentUser.clinicId || (targetClinicId !== undefined && targetClinicId !== currentUser.clinicId)) {
      throw new Error("Accès refusé aux paramètres de ce cabinet");
    }
    clinicId = currentUser.clinicId;
  }

  try {
    const [clinicRow] = await db
      .select({
        id: clinics.id,
        plan: clinics.plan,
        billingCycle: clinics.billingCycle,
        planPrice: clinics.planPrice,
        subscriptionExpiresAt: clinics.subscriptionExpiresAt,
        subscriptionStatus: clinics.subscriptionStatus,
        pendingPlanChange: clinics.pendingPlanChange,
      })
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .limit(1);

    // Auto-activation si une formule programmée a atteint sa date effective
    if (clinicRow?.pendingPlanChange) {
      const pending = clinicRow.pendingPlanChange as any;
      if (pending && pending.status === "scheduled" && pending.effectiveAt) {
        if (Date.now() >= new Date(pending.effectiveAt).getTime()) {
          const newPlan = pending.requestedPlan || "pro";
          const newCycle = pending.requestedCycle || "monthly";
          const newPrice = pending.requestedPrice || 250;
          const newExpiresAt = pending.newExpiresAt ? new Date(pending.newExpiresAt) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          await db
            .update(clinics)
            .set({
              plan: newPlan,
              billingCycle: newCycle,
              planPrice: newPrice,
              subscriptionExpiresAt: newExpiresAt,
              subscriptionStatus: "active",
              pendingPlanChange: null,
            })
            .where(eq(clinics.id, clinicId));

          clinicRow.plan = newPlan;
          clinicRow.billingCycle = newCycle;
          clinicRow.planPrice = newPrice;
          clinicRow.subscriptionExpiresAt = newExpiresAt;
          clinicRow.subscriptionStatus = "active";
          clinicRow.pendingPlanChange = null;
        }
      }
    }

    const subscription = {
      plan: clinicRow?.plan || "pro",
      billingCycle: clinicRow?.billingCycle || "monthly",
      planPrice: clinicRow?.planPrice || 250,
      subscriptionExpiresAt: clinicRow?.subscriptionExpiresAt ? clinicRow.subscriptionExpiresAt.toISOString() : null,
      subscriptionStatus: clinicRow?.subscriptionStatus || "active",
      pendingPlanChange: (clinicRow?.pendingPlanChange as any) || null,
      daysRemaining: clinicRow?.subscriptionExpiresAt
        ? Math.max(0, Math.ceil((new Date(clinicRow.subscriptionExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : 30,
    };

    const list = await db
      .select()
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    const [doctorUser] = await db
      .select({ avatarUrl: users.avatarUrl, bio: users.bio })
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.role, "doctor"), eq(users.isSubstitute, false)))
      .limit(1);

    if (list.length > 0) {
      const row = list[0];
      return {
        ...row,
        subscription,
        avatarUrl: doctorUser?.avatarUrl || null,
        bio: doctorUser?.bio || "",
        consultationFields: normalizeConsultationFields(row.consultationFields),
        prescriptionTemplateUrl: row.prescriptionTemplateUrl || null,
        prescriptionTemplateName: row.prescriptionTemplateName || null,
        prescriptionTemplateLayout: normalizePrescriptionLayout(row.prescriptionTemplateLayout),
        prescriptionPaperType: (row as any).prescriptionPaperType || "with_header",
        prescriptionPaperSize: (row as any).prescriptionPaperSize || "a5",
        prescriptionPrintOptions: (row as any).prescriptionPrintOptions || {
          showPatientInfo: true,
          showDateCity: true,
          showVitals: false,
          showSymptoms: false,
          showMedicines: true,
          showBiologicalTests: true,
          showRadiologicalTests: true,
          showDiagnosis: false,
          showNotes: false,
          showSignatureBox: true,
        },
        customPathologies: Array.isArray((row as any).customPathologies) ? (row as any).customPathologies : [],
        customAdditionalActs: Array.isArray((row as any).customAdditionalActs) ? (row as any).customAdditionalActs : [],
        secretaryPermissions: ({
          showVitals: true,
          showAntecedentsAllergies: false,
          showMedicalNotesDiagnosis: false,
          showPrescriptionsAndTests: false,
          showFullHistory: false,
          canAccessQueue: true,
          canAccessPayments: true,
          canAccessAppointments: true,
          canAccessDirectory: false,
          canAccessStats: false,
          canAccessSettings: true,
          ...(((row as any).secretaryPermissions as Partial<SecretaryPermissions>) || {}),
        }) as SecretaryPermissions,
      };
    }

    const defaults = await buildDefaultSettingsForClinic(clinicId);
    return {
      id: clinicId,
      ...defaults,
      subscription,
      prescriptionPaperType: "with_header",
      prescriptionPaperSize: "a5",
      prescriptionPrintOptions: {
        showPatientInfo: true,
        showDateCity: true,
        showVitals: false,
        showSymptoms: false,
        showMedicines: true,
        showBiologicalTests: true,
        showRadiologicalTests: true,
        showDiagnosis: false,
        showNotes: false,
        showSignatureBox: true,
      },
      customPathologies: [],
      customAdditionalActs: [],
      secretaryPermissions: {
        showVitals: true,
        showAntecedentsAllergies: false,
        showMedicalNotesDiagnosis: false,
        showPrescriptionsAndTests: false,
        showFullHistory: false,
        canAccessQueue: true,
        canAccessPayments: true,
        canAccessAppointments: true,
        canAccessDirectory: false,
        canAccessStats: false,
        canAccessSettings: true,
      } as SecretaryPermissions,
      updatedAt: new Date(),
    };
  } catch (e) {
    console.error("Erreur récupération paramètres cabinet:", e);
    return {
      id: clinicId,
      clinicId,
      clinicName: "Cabinet Médical",
      doctorName: "",
      specialty: "Médecine Générale",
      phone: "",
      email: "",
      address: "",
      city: "",
      orderNumber: "",
      taxId: "",
      defaultFee: "250.00",
      consultationFields: DEFAULT_CONSULTATION_FIELDS,
      prescriptionTemplateUrl: null,
      prescriptionTemplateName: null,
      prescriptionTemplateLayout: DEFAULT_PRESCRIPTION_LAYOUT,
      secretaryPermissions: {
        showVitals: false,
        showAntecedentsAllergies: false,
        showMedicalNotesDiagnosis: false,
        showPrescriptionsAndTests: false,
        showFullHistory: false,
        canAccessQueue: false,
        canAccessPayments: false,
        canAccessAppointments: false,
        canAccessDirectory: false,
        canAccessStats: false,
        canAccessSettings: false,
      } as SecretaryPermissions,
      retroactiveHandlerRole: "doctor",
      subscription: {
        plan: "standard",
        billingCycle: "monthly",
        planPrice: 0,
        subscriptionExpiresAt: null,
        subscriptionStatus: "inactive",
        daysRemaining: 0,
      },
      updatedAt: new Date(),
    };
  }
}

export async function changeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  const session = await getServerSession(authOptions);
  const userId = parseInt((session?.user as { id?: string } | undefined)?.id || "0", 10);
  if (!session || !userId) {
    return { success: false, error: "Session expirée. Veuillez vous reconnecter." };
  }

  const currentPwd = payload.currentPassword || "";
  const newPwd = (payload.newPassword || "").trim();
  if (!currentPwd) {
    return { success: false, error: "Veuillez saisir votre mot de passe actuel." };
  }
  if (newPwd.length < 6) {
    return { success: false, error: "Le nouveau mot de passe doit contenir au moins 6 caractères." };
  }

  try {
    const [user] = await db
      .select({ id: users.id, password: users.password })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      return { success: false, error: "Compte utilisateur introuvable." };
    }

    const matches = await bcrypt.compare(currentPwd, user.password);
    if (!matches) {
      return { success: false, error: "Le mot de passe actuel est incorrect." };
    }

    const hashedPassword = await bcrypt.hash(newPwd, 10);
    await db
      .update(users)
      .set({ password: hashedPassword })
      .where(eq(users.id, userId));

    return { success: true };
  } catch (error) {
    console.error("Erreur modification mot de passe:", error);
    return { success: false, error: "Impossible de modifier le mot de passe." };
  }
}

export async function updateClinicSettings(formData: FormData) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Action réservée exclusivement au médecin titulaire." };
  }

  const clinicId = actor.clinicId;

  const clinicName = String(formData.get("clinicName") || "").trim() || "Cabinet Médical";
  const doctorName = String(formData.get("doctorName") || "").trim();
  const specialty = String(formData.get("specialty") || "").trim() || "Médecine Générale";
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const address = String(formData.get("address") || "").trim();
  const city = String(formData.get("city") || "").trim();
  const orderNumber = String(formData.get("orderNumber") || "").trim();
  const taxId = String(formData.get("taxId") || "").trim();
  const defaultFee = String(formData.get("defaultFee") || "").trim() || "250.00";

  try {
    const list = await db
      .select()
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (list.length > 0) {
      await db
        .update(clinicSettings)
        .set({
          clinicName,
          doctorName,
          specialty,
          phone,
          email,
          address,
          city,
          orderNumber,
          taxId,
          defaultFee: defaultFee || "250.00",
          updatedAt: new Date(),
        })
        .where(eq(clinicSettings.id, list[0].id));
    } else {
      await db.insert(clinicSettings).values({
        clinicId,
        clinicName,
        doctorName,
        specialty,
        phone,
        email,
        address,
        city,
        orderNumber,
        taxId,
        defaultFee: defaultFee || "250.00",
      });
    }

    // Synchroniser aussi la table clinics (nom, ville, adresse, téléphone)
    await db
      .update(clinics)
      .set({
        name: clinicName || "Cabinet Médical",
        city: city || "",
        address: address || null,
        phone: phone || null,
      })
      .where(eq(clinics.id, clinicId));

    // Mettre à jour le profil praticien dans la table users (nom, téléphone, avatar, bio)
    const userId = actor.id;
    const avatarUrl = formData.get("avatarUrl") as string | null;
    const bio = formData.get("bio") as string | null;

    if (userId) {
      await db
        .update(users)
        .set({
          name: doctorName || undefined,
          phone: phone || undefined,
          avatarUrl: avatarUrl !== null ? (avatarUrl.trim() || null) : undefined,
          bio: bio !== null ? (bio.trim() || null) : undefined,
        })
        .where(eq(users.id, userId));
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/stats");
    revalidatePath("/dashboard/payments");
    return { success: true };
  } catch (error) {
    console.error("Erreur mise à jour paramètres:", error);
    return { success: false, error: "Erreur lors de l'enregistrement des paramètres." };
  }
}

export async function updateConsultationFields(fields: ConsultationFieldConfig[]) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Réservé au médecin titulaire du cabinet." };
  }

  const clinicId = actor.clinicId;

  if (!Array.isArray(fields) || fields.length === 0) {
    return { success: false, error: "Veuillez conserver au moins une case dans la fiche consultation." };
  }

  // Nettoyer les champs avant enregistrement
  const sanitized: ConsultationFieldConfig[] = fields.map((f) => ({
    id: f.id,
    label: (f.label || "Champ sans nom").trim(),
    type: f.type,
    section: f.section === "vitals" ? "vitals" : "clinical",
    placeholder: f.placeholder?.trim() || "",
    unit: f.unit?.trim() || "",
    options:
      f.type === "select"
        ? (f.options || []).map((o) => o.trim()).filter(Boolean)
        : undefined,
    required: Boolean(f.required),
    systemKey: f.systemKey,
  }));

  try {
    const existing = await db
      .select({ id: clinicSettings.id })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(clinicSettings)
        .set({
          consultationFields: sanitized,
          updatedAt: new Date(),
        })
        .where(eq(clinicSettings.id, existing[0].id));
    } else {
      const defaults = await buildDefaultSettingsForClinic(clinicId);
      await db.insert(clinicSettings).values({
        ...defaults,
        consultationFields: sanitized,
      });
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/consultation/[visitId]", "page");
    return { success: true };
  } catch (error) {
    console.error("Erreur sauvegarde champs consultation:", error);
    return { success: false, error: "Impossible d'enregistrer les cases de consultation." };
  }
}

export async function updatePrescriptionTemplate(payload: {
  templateUrl: string | null;
  templateName: string | null;
  layout: PrescriptionTemplateLayout;
}) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Réservé au médecin titulaire du cabinet." };
  }

  const clinicId = actor.clinicId;

  if (payload.templateUrl && payload.templateUrl.length > 5_000_000) {
    return {
      success: false,
      error: "Le fichier est trop volumineux (max 3.5 Mo). Essayez une image ou un PDF plus léger.",
    };
  }

  const safeLayout = normalizePrescriptionLayout(payload.layout);

  try {
    const existing = await db
      .select({ id: clinicSettings.id })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(clinicSettings)
        .set({
          prescriptionTemplateUrl: payload.templateUrl,
          prescriptionTemplateName: payload.templateName,
          prescriptionTemplateLayout: safeLayout,
          updatedAt: new Date(),
        })
        .where(eq(clinicSettings.id, existing[0].id));
    } else {
      const defaults = await buildDefaultSettingsForClinic(clinicId);
      await db.insert(clinicSettings).values({
        ...defaults,
        prescriptionTemplateUrl: payload.templateUrl,
        prescriptionTemplateName: payload.templateName,
        prescriptionTemplateLayout: safeLayout,
      });
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/consultation/[visitId]", "page");
    return { success: true };
  } catch (error) {
    console.error("Erreur sauvegarde template ordonnance:", error);
    return { success: false, error: "Impossible d'enregistrer le template d'ordonnance." };
  }
}

export interface PrescriptionPrintOptions {
  showPatientInfo: boolean;
  showDateCity: boolean;
  showVitals?: boolean;
  showSymptoms?: boolean;
  showMedicines: boolean;
  showBiologicalTests?: boolean;
  showRadiologicalTests?: boolean;
  showDiagnosis: boolean;
  showNotes: boolean;
  showSignatureBox: boolean;
}

export async function updatePrescriptionPrintSettings(
  payloadOrType:
    | {
        prescriptionPaperType?: string;
        prescriptionPaperSize?: string;
        prescriptionPrintOptions?: PrescriptionPrintOptions;
      }
    | string,
  paperSizeArg?: string,
  printOptionsArg?: PrescriptionPrintOptions
) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Réservé au médecin." };
  }

  const paperType =
    typeof payloadOrType === "string"
      ? payloadOrType
      : payloadOrType.prescriptionPaperType || "with_header";
  const paperSize =
    typeof payloadOrType === "string"
      ? paperSizeArg || "a5"
      : payloadOrType.prescriptionPaperSize || "a5";
  const printOptions =
    typeof payloadOrType === "string"
      ? printOptionsArg
      : payloadOrType.prescriptionPrintOptions;

  const clinicId = actor.clinicId;

  try {
    const existing = await db
      .select({ id: clinicSettings.id })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    const updateFields: any = {
      prescriptionPaperType: paperType,
      prescriptionPaperSize: paperSize,
      updatedAt: new Date(),
    };
    if (printOptions) {
      updateFields.prescriptionPrintOptions = printOptions;
    }

    if (existing.length > 0) {
      await db
        .update(clinicSettings)
        .set(updateFields)
        .where(eq(clinicSettings.id, existing[0].id));
    } else {
      const defaults = await buildDefaultSettingsForClinic(clinicId);
      await db.insert(clinicSettings).values({
        ...defaults,
        prescriptionPaperType: paperType,
        prescriptionPaperSize: paperSize,
        prescriptionPrintOptions: printOptions || null,
      });
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/consultation/[visitId]", "page");
    return { success: true };
  } catch (error) {
    console.error("Erreur format impression ordonnance:", error);
    return { success: false, error: "Erreur enregistrement format d'impression." };
  }
}

export async function markUpdateAnnouncementSeen() {
  const session = await getServerSession(authOptions);
  const userIdStr = (session?.user as { id?: string } | undefined)?.id;
  if (!session || !userIdStr) return { success: false };

  const userId = parseInt(userIdStr, 10);
  if (!userId || isNaN(userId)) return { success: false };

  try {
    await db
      .update(users)
      .set({ hasSeenUpdateAnnouncement: true })
      .where(eq(users.id, userId));
    return { success: true };
  } catch (err) {
    console.error("Erreur marquage annonce vue:", err);
    return { success: false };
  }
}

export interface CustomAdditionalActItem {
  name: string;
  fee: string;
  isRefundable: boolean;
}

export async function saveClinicAdditionalActs(actsToMerge: CustomAdditionalActItem[]) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) return { success: false };
  const clinicId = actor.clinicId;
  const cleanNew = actsToMerge
    .map((a) => ({
      name: a.name.trim(),
      fee: String(parseFloat(a.fee) || 0),
      isRefundable: Boolean(a.isRefundable),
    }))
    .filter((a) => a.name.length > 0);

  if (cleanNew.length === 0) return { success: true };

  try {
    const [existing] = await db
      .select({ id: clinicSettings.id, customAdditionalActs: clinicSettings.customAdditionalActs })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing) {
      const prev = Array.isArray(existing.customAdditionalActs)
        ? (existing.customAdditionalActs as CustomAdditionalActItem[])
        : [];
      const map = new Map<string, CustomAdditionalActItem>();
      for (const item of prev) {
        if (item?.name) map.set(item.name.toLowerCase(), item);
      }
      for (const item of cleanNew) {
        map.set(item.name.toLowerCase(), item);
      }
      const merged = Array.from(map.values());
      await db
        .update(clinicSettings)
        .set({ customAdditionalActs: merged, updatedAt: new Date() })
        .where(eq(clinicSettings.id, existing.id));
      return { success: true, acts: merged };
    }
    return { success: true };
  } catch (err) {
    console.error("Erreur sauvegarde actes personnalisés:", err);
    return { success: false };
  }
}

export async function updateRetroactiveHandlerRole(handlerRole: "doctor" | "assistant") {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Action réservée au médecin titulaire." };
  }
  const clinicId = actor.clinicId;
  const cleanRole = handlerRole === "assistant" ? "assistant" : "doctor";

  try {
    const [existing] = await db
      .select({ id: clinicSettings.id })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing) {
      await db
        .update(clinicSettings)
        .set({ retroactiveHandlerRole: cleanRole, updatedAt: new Date() })
        .where(eq(clinicSettings.id, existing.id));
    } else {
      await db.insert(clinicSettings).values({
        clinicId,
        retroactiveHandlerRole: cleanRole,
      });
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/retroactive");
    return { success: true };
  } catch (err) {
    console.error("Erreur mise à jour rôle dossiers rétroactifs:", err);
    return { success: false, error: "Impossible d'enregistrer ce paramètre." };
  }
}

export async function saveCustomAntecedentOption(category: string, label: string) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) return { success: false, options: {} as Record<string, string[]> };
  const clinicId = actor.clinicId;
  const cleanCat = category.trim();
  const cleanLabel = label.trim();
  if (!cleanCat || !cleanLabel) return { success: false, options: {} as Record<string, string[]> };

  try {
    const [existing] = await db
      .select({ id: clinicSettings.id, customAntecedentOptions: clinicSettings.customAntecedentOptions })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (!existing) return { success: false, options: {} as Record<string, string[]> };

    const currentMap: Record<string, string[]> =
      existing.customAntecedentOptions && typeof existing.customAntecedentOptions === "object"
        ? { ...(existing.customAntecedentOptions as Record<string, string[]>) }
        : {};
    const prevList = Array.isArray(currentMap[cleanCat]) ? currentMap[cleanCat] : [];
    const exists = prevList.some((item) => item.toLowerCase() === cleanLabel.toLowerCase());
    currentMap[cleanCat] = exists ? prevList : [...prevList, cleanLabel];

    await db
      .update(clinicSettings)
      .set({ customAntecedentOptions: currentMap, updatedAt: new Date() })
      .where(eq(clinicSettings.id, existing.id));

    return { success: true, options: currentMap };
  } catch (err) {
    console.error("Erreur sauvegarde option d'antécédent personnalisée:", err);
    return { success: false, options: {} as Record<string, string[]> };
  }
}

export async function saveCustomDocumentType(
  kind: "certificate" | "referral",
  label: string
) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) return { success: false, items: [] as string[] };
  const clinicId = actor.clinicId;
  const cleanLabel = label.trim();
  if (!cleanLabel) return { success: false, items: [] as string[] };

  try {
    const [existing] = await db
      .select({
        id: clinicSettings.id,
        customCertificateTypes: clinicSettings.customCertificateTypes,
        customReferralTypes: clinicSettings.customReferralTypes,
      })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (!existing) return { success: false, items: [] as string[] };

    const prevRaw =
      kind === "certificate" ? existing.customCertificateTypes : existing.customReferralTypes;
    const prev = Array.isArray(prevRaw) ? (prevRaw as string[]) : [];
    const exists = prev.some((item) => item.toLowerCase() === cleanLabel.toLowerCase());
    const merged = exists ? prev : [...prev, cleanLabel];

    await db
      .update(clinicSettings)
      .set(
        kind === "certificate"
          ? { customCertificateTypes: merged, updatedAt: new Date() }
          : { customReferralTypes: merged, updatedAt: new Date() }
      )
      .where(eq(clinicSettings.id, existing.id));

    return { success: true, items: merged };
  } catch (err) {
    console.error("Erreur sauvegarde type de document personnalisé:", err);
    return { success: false, items: [] as string[] };
  }
}

export async function deleteClinicAdditionalAct(actName: string) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) return { success: false };
  const clinicId = actor.clinicId;
  try {
    const [existing] = await db
      .select({ id: clinicSettings.id, customAdditionalActs: clinicSettings.customAdditionalActs })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing && Array.isArray(existing.customAdditionalActs)) {
      const next = (existing.customAdditionalActs as CustomAdditionalActItem[]).filter(
        (a) => a.name.toLowerCase() !== actName.trim().toLowerCase()
      );
      await db
        .update(clinicSettings)
        .set({ customAdditionalActs: next, updatedAt: new Date() })
        .where(eq(clinicSettings.id, existing.id));
      return { success: true, acts: next };
    }
    return { success: true };
  } catch (err) {
    console.error("Erreur suppression acte personnalisé:", err);
    return { success: false };
  }
}

export interface SecretaryPermissions {
  showVitals: boolean;
  showAntecedentsAllergies: boolean;
  showMedicalNotesDiagnosis: boolean;
  showPrescriptionsAndTests: boolean;
  showFullHistory: boolean;
  canAccessQueue?: boolean;
  canAccessPayments?: boolean;
  canAccessAppointments?: boolean;
  canAccessDirectory?: boolean;
  canAccessStats?: boolean;
  canAccessSettings?: boolean;
}

export async function updateSecretaryPermissions(permissions: SecretaryPermissions) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Réservé au médecin." };
  }

  const clinicId = actor.clinicId;

  try {
    const existing = await db
      .select({ id: clinicSettings.id })
      .from(clinicSettings)
      .where(eq(clinicSettings.clinicId, clinicId))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(clinicSettings)
        .set({
          secretaryPermissions: permissions,
          updatedAt: new Date(),
        })
        .where(eq(clinicSettings.id, existing[0].id));
    } else {
      const defaults = await buildDefaultSettingsForClinic(clinicId);
      await db.insert(clinicSettings).values({
        ...defaults,
        secretaryPermissions: permissions,
      });
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/queue");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Erreur permissions secrétariat:", error);
    return { success: false, error: "Erreur enregistrement permissions secrétariat." };
  }
}

// Export des dossiers et patients au format Excel (CSV encodé UTF-8 BOM)
export async function exportClinicPatientsData() {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Export réservé au médecin titulaire." };
  }
  const clinicId = actor.clinicId;
  const clinicPatients = await db
    .select()
    .from(patients)
    .where(eq(patients.clinicId, clinicId))
    .orderBy(desc(patients.createdAt));

  const allClinicVisits = await db
    .select()
    .from(visits)
    .where(eq(visits.clinicId, clinicId))
    .orderBy(desc(visits.createdAt));

  const header = [
    "ID Patient",
    "Nom",
    "Prénom",
    "CIN",
    "Téléphone",
    "Âge",
    "Genre",
    "Mutuelle",
    "Total Consultations",
    "Dernière Consultation",
    "Date Inscription",
  ];

  const rows = clinicPatients.map((p) => {
    const pVisits = allClinicVisits.filter((v) => v.patientId === p.id);
    const lastVisit = pVisits[0]?.createdAt
      ? new Date(pVisits[0].createdAt).toLocaleDateString("fr-FR")
      : "Aucune";
    return [
      p.id,
      `"${(p.lastName || "").replace(/"/g, '""')}"`,
      `"${(p.firstName || "").replace(/"/g, '""')}"`,
      `"${(p.cin || "").replace(/"/g, '""')}"`,
      `"${(p.phone || "").replace(/"/g, '""')}"`,
      p.age || "",
      p.gender || "",
      `"${(p.mutuelle || "").replace(/"/g, '""')}"`,
      pVisits.length,
      lastVisit,
      new Date(p.createdAt).toLocaleDateString("fr-FR"),
    ].join(";");
  });

  const csvContent = "\uFEFF" + [header.join(";"), ...rows].join("\r\n");
  const filename = `sauvegarde_cabinet_patients_${new Date().toISOString().split("T")[0]}.csv`;

  return {
    success: true,
    csv: csvContent,
    count: clinicPatients.length,
    filename,
  };
}

export async function requestSubscriptionChange(input: {
  plan: "standard" | "pro";
  cycle: "monthly" | "quarterly" | "yearly";
}) {
  try {
    const actor = await getClinicActor();
    if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
      return { error: "Action réservée au praticien titulaire du cabinet." };
    }

    const clinicId = actor.clinicId;
    const [clinic] = await db.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
    if (!clinic) {
      return { error: "Cabinet introuvable." };
    }

    const plan = input.plan === "standard" ? "standard" : "pro";
    const cycle = input.cycle === "yearly" ? "yearly" : input.cycle === "quarterly" ? "quarterly" : "monthly";

    // Tarifs officiels MonCabinet
    const price =
      plan === "standard"
        ? cycle === "yearly"
          ? 1900
          : cycle === "quarterly"
          ? 550
          : 200
        : cycle === "yearly"
        ? 2500
        : cycle === "quarterly"
        ? 700
        : 250;

    const pendingPayload = {
      requestedPlan: plan,
      requestedCycle: cycle,
      requestedPrice: price,
      requestedAt: new Date().toISOString(),
      status: "pending",
      requestedBy: actor.name || "Médecin",
    };

    await db
      .update(clinics)
      .set({
        pendingPlanChange: pendingPayload,
      })
      .where(eq(clinics.id, clinicId));

    // Envoyer la notification email à l'administrateur
    sendPlanChangeRequestNotification({
      clinicName: clinic.name,
      doctorName: actor.name || "Dr. Praticien",
      doctorEmail: actor.email || clinic.phone || "",
      doctorPhone: clinic.phone || "",
      currentPlan: clinic.plan || "standard",
      currentCycle: clinic.billingCycle || "monthly",
      requestedPlan: plan,
      requestedCycle: cycle,
      requestedPrice: price,
    }).catch((err) => console.error("[EMAIL NOTIF ERROR]", err));

    revalidatePath("/dashboard/settings");
    revalidatePath("/admin");

    return {
      success: true,
      message: "Votre demande de modification d'abonnement a été transmise à l'administrateur.",
    };
  } catch (error: any) {
    console.error("[REQUEST_SUBSCRIPTION_CHANGE_ERROR]", error);
    return { error: error.message || "Erreur lors de la demande de modification." };
  }
}
