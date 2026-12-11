import { db } from "@/db";
import { clinicSettings, users } from "@/db/schema";
import { authOptions } from "@/lib/authOptions";
import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth/next";

export type SubstituteScope = "none" | "own" | "all";

export type ClinicActor = {
  id: number;
  clinicId: number;
  name: string;
  email: string;
  role: string;
  isOnboarded: boolean;
  isSubstitute: boolean;
  substitutePermissions: {
    canConsult?: boolean;
    canAccessAppointments?: boolean;
    historyScope?: SubstituteScope;
    statsScope?: SubstituteScope;
    canViewHistory?: boolean;
    canViewStats?: boolean;
    canEditPatientClinical?: boolean;
  } | null;
};

export async function getClinicActor(): Promise<ClinicActor | null> {
  const session = await getServerSession(authOptions);
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const [actor] = await db.select({
    id: users.id,
    clinicId: users.clinicId,
    name: users.name,
    email: users.email,
    role: users.role,
    isOnboarded: users.isOnboarded,
    status: users.status,
    isSubstitute: users.isSubstitute,
    substituteStartDate: users.substituteStartDate,
    substituteEndDate: users.substituteEndDate,
    substitutePermissions: users.substitutePermissions,
  }).from(users).where(eq(users.id, id)).limit(1);

  if (!actor || actor.status !== "active" || !actor.clinicId) return null;
  if (actor.isSubstitute) {
    const now = new Date();
    if (!actor.substituteStartDate || !actor.substituteEndDate ||
        now < actor.substituteStartDate || now > actor.substituteEndDate) return null;
  }
  return {
    id: actor.id,
    clinicId: actor.clinicId,
    name: actor.name,
    email: actor.email,
    role: actor.role,
    isOnboarded: actor.isOnboarded,
    isSubstitute: actor.isSubstitute,
    substitutePermissions: actor.substitutePermissions as ClinicActor["substitutePermissions"],
  };
}

export function getSubstituteHistoryScope(actor: ClinicActor | null): SubstituteScope {
  if (!actor || !actor.isSubstitute) return "all";
  const scope = actor.substitutePermissions?.historyScope;
  if (scope === "none" || scope === "own" || scope === "all") return scope;
  return actor.substitutePermissions?.canViewHistory === false ? "own" : "all";
}

export function getSubstituteStatsScope(actor: ClinicActor | null): SubstituteScope {
  if (!actor || !actor.isSubstitute) return "all";
  const scope = actor.substitutePermissions?.statsScope;
  if (scope === "none" || scope === "own" || scope === "all") return scope;
  return actor.substitutePermissions?.canViewStats ? "own" : "none";
}

export function canConsult(actor: ClinicActor | null): boolean {
  return Boolean(actor && actor.role === "doctor" &&
    (!actor.isSubstitute || actor.substitutePermissions?.canConsult !== false));
}

export function canEditClinical(actor: ClinicActor | null): boolean {
  return Boolean(actor && actor.role === "doctor" &&
    (!actor.isSubstitute || actor.substitutePermissions?.canEditPatientClinical === true));
}

export type AssistantArea = "canAccessQueue" | "canAccessPayments" | "canAccessAppointments" | "canAccessDirectory" | "canAccessStats" | "canAccessSettings";

export async function canAccessArea(actor: ClinicActor | null, area: AssistantArea): Promise<boolean> {
  if (!actor) return false;
  if (actor.role === "doctor") {
    if (!actor.isSubstitute) return true;
    if (area === "canAccessSettings") return false;
    if (area === "canAccessQueue") return actor.substitutePermissions?.canConsult !== false;
    if (area === "canAccessAppointments") return actor.substitutePermissions?.canAccessAppointments !== false;
    if (area === "canAccessDirectory") return getSubstituteHistoryScope(actor) !== "none";
    if (area === "canAccessStats") return getSubstituteStatsScope(actor) !== "none";
    return true;
  }
  if (actor.role !== "assistant") return false;
  const [settings] = await db.select({ permissions: clinicSettings.secretaryPermissions })
    .from(clinicSettings).where(eq(clinicSettings.clinicId, actor.clinicId)).limit(1);
  const permissions = settings?.permissions as Record<string, boolean> | null;
  if (area === "canAccessDirectory" || area === "canAccessStats") {
    return permissions?.[area] === true;
  }
  return permissions?.[area] !== false;
}
