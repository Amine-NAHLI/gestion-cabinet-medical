import { db } from "@/db";
import { clinicSettings, users } from "@/db/schema";
import { authOptions } from "@/lib/authOptions";
import { eq } from "drizzle-orm";
import { getServerSession } from "next-auth/next";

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

export function canConsult(actor: ClinicActor | null): boolean {
  return Boolean(actor && actor.role === "doctor" &&
    (!actor.isSubstitute || actor.substitutePermissions?.canConsult === true));
}

export function canEditClinical(actor: ClinicActor | null): boolean {
  return Boolean(actor && actor.role === "doctor" &&
    (!actor.isSubstitute || actor.substitutePermissions?.canEditPatientClinical === true));
}

export type AssistantArea = "canAccessQueue" | "canAccessPayments" | "canAccessAppointments" | "canAccessDirectory" | "canAccessStats" | "canAccessSettings";

export async function canAccessArea(actor: ClinicActor | null, area: AssistantArea): Promise<boolean> {
  if (!actor) return false;
  if (actor.role === "doctor") return !actor.isSubstitute || area !== "canAccessSettings";
  if (actor.role !== "assistant") return false;
  const [settings] = await db.select({ permissions: clinicSettings.secretaryPermissions })
    .from(clinicSettings).where(eq(clinicSettings.clinicId, actor.clinicId)).limit(1);
  const permissions = settings?.permissions as Record<string, boolean> | null;
  return permissions?.[area] !== false;
}
