import { redirect } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { patients, visits } from "@/db/schema";
import { getClinicActor } from "@/lib/clinicActor";
import { getClinicSettings } from "@/actions/settings";

export default async function RetroactiveVisitsPage() {
  const actor = await getClinicActor();
  if (!actor) redirect("/login");

  const settings = await getClinicSettings();
  const handlerRole = (settings as { retroactiveHandlerRole?: string }).retroactiveHandlerRole ?? "doctor";

  const canAccess =
    (actor.role === "doctor" && !actor.isSubstitute && handlerRole !== "assistant") ||
    (actor.role === "assistant" && handlerRole === "assistant");

  if (!canAccess) {
    redirect("/dashboard");
  }

  const pendingVisits = await db
    .select({
      id: visits.id,
      date: visits.date,
      bloodPressure: visits.bloodPressure,
      heartRate: visits.heartRate,
      temperature: visits.temperature,
      weight: visits.weight,
      height: visits.height,
      documents: visits.documents,
      consultationFee: visits.consultationFee,
      patientId: patients.id,
      firstName: patients.firstName,
      lastName: patients.lastName,
      age: patients.age,
      phone: patients.phone,
      gender: patients.gender,
    })
    .from(visits)
    .innerJoin(patients, eq(visits.patientId, patients.id))
    .where(and(eq(visits.clinicId, actor.clinicId), eq(visits.isRetroactivePending, true)))
    .orderBy(desc(visits.date), desc(visits.id));

  const formatDate = (dateValue: Date) =>
    new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date(dateValue));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <span className="material-symbols-outlined text-[24px]">history_edu</span>
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold text-slate-900">Rattrapage des dossiers passés</h1>
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {pendingVisits.length} en attente
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Ces patients ont été enregistrés avec une date de visite antérieure. Complétez leur dossier médical et validez le règlement directement à la date de la visite.
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Tableau de bord
          </Link>
        </div>
      </div>

      {pendingVisits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <span className="material-symbols-outlined text-[28px]">check_circle</span>
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">Aucun dossier en attente</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tous les dossiers rétroactifs ont été complétés et clôturés.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Retour au tableau de bord
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {pendingVisits.map((v) => {
            const hasVitals = Boolean(
              v.bloodPressure || v.heartRate || v.temperature || v.weight || v.height
            );
            const docsCount = Array.isArray(v.documents) ? v.documents.length : 0;

            return (
              <div
                key={v.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-bold text-slate-900 capitalize">
                      {v.firstName} {v.lastName}
                    </span>
                    {v.age !== null && v.age !== undefined && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {v.age} ans
                      </span>
                    )}
                    {v.gender && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {v.gender}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
                      <span className="material-symbols-outlined text-[14px]">calendar_today</span>
                      {formatDate(v.date)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    {v.phone && (
                      <span className="inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">phone</span>
                        {v.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px]">monitor_heart</span>
                      {hasVitals ? "Constantes saisies" : "Aucune constante"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px]">description</span>
                      {docsCount} document{docsCount > 1 ? "s" : ""}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Link
                    href={`/dashboard/consultation/${v.id}?tab=cloture`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    title="Passer la consultation et saisir directement le règlement"
                  >
                    <span className="material-symbols-outlined text-[18px]">payments</span>
                    Passer au règlement
                  </Link>
                  <Link
                    href={`/dashboard/consultation/${v.id}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Compléter le dossier
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
