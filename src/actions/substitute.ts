"use server";

import { db } from "@/db";
import { users, visits, patients } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { getTenantClinicId } from "@/lib/tenant";
import bcrypt from "bcryptjs";
import { getClinicActor } from "@/lib/clinicActor";
import { getLocalDateIso } from "@/lib/dateUtils";
import { emitClinicEvent } from "@/lib/realtimeBus";

export type SubstituteScope = "none" | "own" | "all";

export interface SubstitutePermissions {
  canConsult: boolean;
  canAccessAppointments: boolean;
  historyScope: SubstituteScope;
  statsScope: SubstituteScope;
  canViewHistory: boolean;
  canViewStats: boolean;
  canEditPatientClinical: boolean;
}

export interface SubstituteConfigData {
  enabled: boolean;
  name: string;
  email: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  permissions: SubstitutePermissions;
  hasExistingAccount: boolean;
}

const DEFAULT_SUB_PERMISSIONS: SubstitutePermissions = {
  canConsult: true,
  canAccessAppointments: true,
  historyScope: "all",
  statsScope: "none",
  canViewHistory: true,
  canViewStats: false,
  canEditPatientClinical: true,
};

export async function getSubstituteSettings(): Promise<SubstituteConfigData> {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return {
      enabled: false,
      name: "",
      email: "",
      startDate: "",
      endDate: "",
      permissions: DEFAULT_SUB_PERMISSIONS,
      hasExistingAccount: false,
    };
  }

  const clinicId = actor.clinicId;

  try {
    const [sub] = await db
      .select()
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.isSubstitute, true)))
      .limit(1);

    if (!sub) {
      return {
        enabled: false,
        name: "",
        email: "",
        startDate: "",
        endDate: "",
        permissions: DEFAULT_SUB_PERMISSIONS,
        hasExistingAccount: false,
      };
    }

    const formatDateInput = (d: Date | null) => {
      if (!d) return "";
      return getLocalDateIso(new Date(d));
    };

    const perms = (sub.substitutePermissions as Partial<SubstitutePermissions> | null) || DEFAULT_SUB_PERMISSIONS;
    const resolvedHistoryScope: SubstituteScope =
      perms.historyScope === "none" || perms.historyScope === "own" || perms.historyScope === "all"
        ? perms.historyScope
        : perms.canViewHistory === false
        ? "own"
        : "all";
    const resolvedStatsScope: SubstituteScope =
      perms.statsScope === "none" || perms.statsScope === "own" || perms.statsScope === "all"
        ? perms.statsScope
        : perms.canViewStats
        ? "own"
        : "none";

    return {
      enabled: sub.status === "active",
      name: sub.name || "",
      email: sub.email || "",
      startDate: formatDateInput(sub.substituteStartDate),
      endDate: formatDateInput(sub.substituteEndDate),
      permissions: {
        canConsult: perms.canConsult ?? true,
        canAccessAppointments: perms.canAccessAppointments ?? true,
        historyScope: resolvedHistoryScope,
        statsScope: resolvedStatsScope,
        canViewHistory: resolvedHistoryScope === "all",
        canViewStats: resolvedStatsScope !== "none",
        canEditPatientClinical: perms.canEditPatientClinical ?? true,
      },
      hasExistingAccount: true,
    };
  } catch (err) {
    console.error("Erreur lecture configuration remplaçant:", err);
    return {
      enabled: false,
      name: "",
      email: "",
      startDate: "",
      endDate: "",
      permissions: DEFAULT_SUB_PERMISSIONS,
      hasExistingAccount: false,
    };
  }
}

export async function saveSubstituteSettings(payload: {
  enabled: boolean;
  name: string;
  email: string;
  password?: string;
  startDate: string;
  endDate: string;
  permissions: SubstitutePermissions;
}) {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Action réservée exclusivement au médecin titulaire." };
  }

  const clinicId = actor.clinicId;
  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanName = payload.name.trim() || "Médecin Remplaçant";

  if (payload.enabled) {
    if (!cleanEmail) {
      return { success: false, error: "Veuillez saisir une adresse email pour le médecin remplaçant." };
    }
    if (!payload.startDate || !payload.endDate) {
      return { success: false, error: "Veuillez sélectionner la date de début et la date de fin." };
    }
    if (new Date(payload.endDate) < new Date(payload.startDate)) {
      return { success: false, error: "La date de fin doit être postérieure ou égale à la date de début." };
    }
  }

  try {
    const [existingSub] = await db
      .select()
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.isSubstitute, true)))
      .limit(1);

    // Vérifier unicité de l'email si changé ou nouveau compte
    if (cleanEmail) {
      const [emailConflict] = await db
        .select({ id: users.id, clinicId: users.clinicId, isSubstitute: users.isSubstitute })
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);

      if (emailConflict && (!existingSub || emailConflict.id !== existingSub.id)) {
        return {
          success: false,
          error: "Cet email est déjà utilisé par un autre compte. Veuillez saisir un nouvel email.",
        };
      }
    }

    const startDt = payload.startDate ? new Date(`${payload.startDate}T00:00:00`) : null;
    const endDt = payload.endDate ? new Date(`${payload.endDate}T23:59:59`) : null;

    if (existingSub) {
      const updateData: any = {
        name: cleanName || existingSub.name,
        status: payload.enabled ? "active" : "suspended",
        substituteStartDate: startDt,
        substituteEndDate: endDt,
        substitutePermissions: payload.permissions,
      };
      if (cleanEmail) {
        updateData.email = cleanEmail;
      }
      if (payload.password && payload.password.trim().length > 0) {
        if (payload.password.trim().length < 6) {
          return { success: false, error: "Le mot de passe doit contenir au moins 6 caractères." };
        }
        updateData.password = await bcrypt.hash(payload.password.trim(), 10);
      }

      await db.update(users).set(updateData).where(eq(users.id, existingSub.id));
    } else {
      if (!payload.enabled) {
        return { success: true };
      }
      if (!payload.password || payload.password.trim().length < 6) {
        return {
          success: false,
          error: "Veuillez définir un mot de passe d'au moins 6 caractères pour créer l'accès du remplaçant.",
        };
      }

      const hashedPassword = await bcrypt.hash(payload.password.trim(), 10);
      await db.insert(users).values({
        clinicId,
        email: cleanEmail,
        password: hashedPassword,
        role: "doctor",
        name: cleanName.toLowerCase().startsWith("dr") ? cleanName : `Dr. ${cleanName}`,
        isOnboarded: true,
        status: payload.enabled ? "active" : "suspended",
        isSubstitute: true,
        substituteStartDate: startDt,
        substituteEndDate: endDt,
        substitutePermissions: payload.permissions,
      });
    }

    revalidatePath("/dashboard/settings");
    emitClinicEvent(actor.clinicId, "revoked");
    return { success: true };
  } catch (err) {
    console.error("Erreur sauvegarde remplaçant:", err);
    return { success: false, error: "Erreur lors de l'enregistrement des accès du remplaçant." };
  }
}

export interface SubstituteActivityItem {
  visitId: number;
  date: string;
  patientName: string;
  disease: string;
  amount: number;
  paymentStatus: string;
  paymentMethod: string;
  substituteName: string;
}

export interface SubstituteActivityReport {
  totalConsultations: number;
  totalBilled: number;
  totalPaid: number;
  totalPending: number;
  items: SubstituteActivityItem[];
}

export async function getSubstituteActivityReport(): Promise<SubstituteActivityReport> {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { totalConsultations: 0, totalBilled: 0, totalPaid: 0, totalPending: 0, items: [] };
  }

  const clinicId = actor.clinicId;

  try {
    const rows = await db
      .select({
        visitId: visits.id,
        date: visits.date,
        disease: visits.disease,
        amountToPay: visits.amountToPay,
        paymentStatus: visits.paymentStatus,
        paymentMethod: visits.paymentMethod,
        performedByName: visits.performedByName,
        patientFirstName: patients.firstName,
        patientLastName: patients.lastName,
      })
      .from(visits)
      .innerJoin(patients, eq(visits.patientId, patients.id))
      .where(
        and(
          eq(visits.clinicId, clinicId),
          eq(visits.isPerformedBySubstitute, true),
          eq(visits.status, "finished")
        )
      )
      .orderBy(desc(visits.date));

    let totalBilled = 0;
    let totalPaid = 0;
    let totalPending = 0;

    const allItems: SubstituteActivityItem[] = rows.map((r) => {
      const amount = Number(r.amountToPay || 0);
      totalBilled += amount;
      if (r.paymentStatus === "paid") {
        totalPaid += amount;
      } else {
        totalPending += amount;
      }
      return {
        visitId: r.visitId,
        date: new Date(r.date).toISOString(),
        patientName: `${r.patientLastName || ""} ${r.patientFirstName || ""}`.trim(),
        disease: r.disease || "Consultation",
        amount,
        paymentStatus: r.paymentStatus,
        paymentMethod: r.paymentMethod || "cash",
        substituteName: r.performedByName || "Médecin remplaçant",
      };
    });

    return {
      totalConsultations: allItems.length,
      totalBilled,
      totalPaid,
      totalPending,
      items: allItems.slice(0, 100),
    };
  } catch (err) {
    console.error("Erreur récupération bilan remplaçant:", err);
    return { totalConsultations: 0, totalBilled: 0, totalPaid: 0, totalPending: 0, items: [] };
  }
}

export async function deleteSubstituteAccount() {
  const actor = await getClinicActor();
  if (!actor || actor.role !== "doctor" || actor.isSubstitute) {
    return { success: false, error: "Action réservée au médecin titulaire." };
  }

  try {
    await db
      .delete(users)
      .where(and(eq(users.clinicId, actor.clinicId), eq(users.isSubstitute, true)));

    revalidatePath("/dashboard/settings");
    emitClinicEvent(actor.clinicId, "revoked");
    return { success: true };
  } catch (err) {
    console.error("Erreur suppression remplaçant:", err);
    return { success: false, error: "Impossible de supprimer le compte remplaçant." };
  }
}
