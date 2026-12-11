import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { redirect } from "next/navigation";
import { getClinicSettings } from "@/actions/settings";
import { getUnreadChatCount } from "@/actions/community";
import { getActiveConsultation } from "@/actions/consultation";
import { db } from "@/db";
import { users, clinics, visits } from "@/db/schema";
import { eq, and, count } from "drizzle-orm";
import DashboardShell from "@/components/DashboardShell";
import SubstituteLockedView from "@/components/SubstituteLockedView";
import { getTenantClinicId } from "@/lib/tenant";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  const userSession = session?.user as {
    id?: string;
    role?: string;
    name?: string | null;
    email?: string | null;
  } | undefined;

  let role = userSession?.role || "assistant";
  const userId = parseInt(userSession?.id || "0");
  let clinicId = await getTenantClinicId();

  // Récupérer le statut utilisateur en direct (avatar, isOnboarded, hasSeenTour)
  const [currentUser] = await db
    .select({
      id: users.id,
      clinicId: users.clinicId,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      isOnboarded: users.isOnboarded,
      role: users.role,
      status: users.status,
      isSubstitute: users.isSubstitute,
      substituteStartDate: users.substituteStartDate,
      substituteEndDate: users.substituteEndDate,
      substitutePermissions: users.substitutePermissions,
      hasSeenUpdateAnnouncement: users.hasSeenUpdateAnnouncement,
      notificationPreferences: users.notificationPreferences,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (currentUser?.status === "suspended") {
    redirect("/login?suspended=1");
  }
  if (currentUser) {
    role = currentUser.role;
    clinicId = currentUser.clinicId || clinicId;
  }

  // Vérifier validité temporelle si compte remplaçant
  let isSubstituteLockedBeforeStart = false;
  if (currentUser?.isSubstitute) {
    const now = new Date();
    if (currentUser.substituteStartDate) {
      const start = new Date(currentUser.substituteStartDate);
      start.setHours(0, 0, 0, 0);
      if (now < start) isSubstituteLockedBeforeStart = true;
    }
    if (currentUser.substituteEndDate) {
      const end = new Date(currentUser.substituteEndDate);
      end.setHours(23, 59, 59, 999);
      if (now > end) redirect("/login?expired=1");
    }
  }

  // Si c'est un médecin et qu'il n'a pas encore fait son onboarding initial, redirection immédiate
  if (role === "doctor" && currentUser && !currentUser.isOnboarded) {
    redirect("/onboarding/setup");
  }

  // Récupérer les personnalisations de la clinique (logo, couleur, communauté, formule)
  const [clinic] = await db
    .select({
      name: clinics.name,
      logoUrl: clinics.logoUrl,
      primaryColor: clinics.primaryColor,
      isCommunityMember: clinics.isCommunityMember,
      plan: clinics.plan,
    })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .limit(1);

  const settings = await getClinicSettings();

  if (isSubstituteLockedBeforeStart && currentUser?.substituteStartDate) {
    return (
      <SubstituteLockedView
        clinicName={clinic?.name || settings.clinicName || "MonCabinet"}
        doctorName={settings.doctorName}
        substituteName={currentUser.name || "Médecin remplaçant"}
        startDate={currentUser.substituteStartDate.toISOString()}
        endDate={currentUser.substituteEndDate ? currentUser.substituteEndDate.toISOString() : null}
      />
    );
  }
  const [unreadChatCount, activeConsultation, retroactiveRows] = await Promise.all([
    role === "doctor" ? getUnreadChatCount() : Promise.resolve(0),
    role === "doctor" ? getActiveConsultation() : Promise.resolve(null),
    db
      .select({ total: count() })
      .from(visits)
      .where(and(eq(visits.clinicId, clinicId), eq(visits.isRetroactivePending, true))),
  ]);
  const retroactivePendingCount = Number(retroactiveRows[0]?.total || 0);
  const retroactiveHandlerRole =
    (settings as any)?.retroactiveHandlerRole === "assistant" ? "assistant" : "doctor";

  const todayStr = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <DashboardShell
      role={role}
      clinicName={clinic?.name || settings?.clinicName || "MonCabinet"}
      clinicLogoUrl={clinic?.logoUrl || null}
      primaryColor={clinic?.primaryColor || "#0f172a"}
      isCommunityMember={clinic?.isCommunityMember || false}
      unreadChatCount={unreadChatCount}
      activeConsultation={activeConsultation}
      retroactivePendingCount={retroactivePendingCount}
      retroactiveHandlerRole={retroactiveHandlerRole}
      todayStr={todayStr}
      plan={settings?.subscription?.plan || clinic?.plan || "pro"}
      secretaryPermissions={(settings as any)?.secretaryPermissions || null}
      isSubstitute={Boolean(currentUser?.isSubstitute)}
      substitutePermissions={(currentUser?.substitutePermissions as any) || null}
      substituteEndDate={
        currentUser?.substituteEndDate ? currentUser.substituteEndDate.toISOString() : null
      }
      showUpdateAnnouncement={Boolean(
        currentUser &&
          currentUser.hasSeenUpdateAnnouncement === false &&
          !currentUser.isSubstitute &&
          (role === "doctor" || role === "assistant")
      )}
      user={{
        name: currentUser?.name || userSession?.name,
        email: currentUser?.email || userSession?.email,
        avatarUrl: currentUser?.avatarUrl || null,
        isOnboarded: currentUser?.isOnboarded ?? true,
      }}
    >
      {children}
    </DashboardShell>
  );
}
