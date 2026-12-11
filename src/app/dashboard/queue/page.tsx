import { redirect } from "next/navigation";
import { canAccessArea, getClinicActor } from "@/lib/clinicActor";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { db } from "@/db";
import { visits, patients } from "@/db/schema";
import { eq, sql, asc, desc, and, inArray, lt } from "drizzle-orm";
import { getTenantClinicId } from "@/lib/tenant";
import AddPatientModal from "@/components/AddPatientModal";
import SendToDoctorButton from "@/components/SendToDoctorButton";
import CancelVisitButton from "@/components/CancelVisitButton";
import PatientHistoryButton from "@/components/PatientHistoryButton";
import DoctorCallButton from "@/components/DoctorCallButton";
import EditWaitingVisitModal from "@/components/EditWaitingVisitModal";
import { getClinicSettings } from "@/actions/settings";
import Link from "next/link";
import { MotionDiv } from "@/components/MotionWrapper";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const actor = await getClinicActor();
  if (!actor || !await canAccessArea(actor, "canAccessQueue")) {
    redirect("/dashboard");
  }
  const role = actor.role;
  const clinicId = actor.clinicId;
  const settings = await getClinicSettings(clinicId);

  // Récupérer les visites d'aujourd'hui uniquement pour ce cabinet
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const visitArray = await db
    .select({
      id: visits.id,
      status: visits.status,
      isAppointment: visits.isAppointment,
      isControl: visits.isControl,
      bloodPressure: visits.bloodPressure,
      heartRate: visits.heartRate,
      temperature: visits.temperature,
      weight: visits.weight,
      height: visits.height,
      documents: visits.documents,
      calledAt: visits.calledAt,
      patient: patients,
      createdAt: visits.createdAt,
    })
    .from(visits)
    .innerJoin(patients, eq(visits.patientId, patients.id))
    .where(and(eq(visits.clinicId, clinicId), sql`${visits.createdAt} >= ${todayStart}`))
    .orderBy(asc(visits.createdAt));

  const waitingList = visitArray.filter(v => v.status === 'waiting' || v.status === 'calling');
  const readyList = visitArray.filter(v => v.status === 'ready');

  const staleVisits = await db
    .select({
      id: visits.id,
      status: visits.status,
      isControl: visits.isControl,
      createdAt: visits.createdAt,
      patient: patients,
    })
    .from(visits)
    .innerJoin(patients, eq(visits.patientId, patients.id))
    .where(
      and(
        eq(visits.clinicId, clinicId),
        inArray(visits.status, ["waiting", "calling", "ready", "consulting"]),
        lt(visits.createdAt, todayStart)
      )
    )
    .orderBy(desc(visits.createdAt));

  // Détecter les patients ayant déjà un historique médical antérieur dans ce cabinet
  const patientIds = Array.from(new Set(visitArray.map(v => v.patient.id)));
  const pastVisitsCounts = patientIds.length > 0
    ? await db
        .select({ patientId: visits.patientId })
        .from(visits)
        .where(
          and(
            eq(visits.clinicId, clinicId),
            inArray(visits.patientId, patientIds),
            eq(visits.status, "finished")
          )
        )
    : [];

  const patientsWithHistory = new Set(pastVisitsCounts.map(v => v.patientId));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Salle d'attente</h1>
          <p className="text-slate-500 text-sm mt-0.5">Admissions et patients en attente pour aujourd'hui.</p>
        </div>
        {role === 'assistant' && <AddPatientModal />}
      </div>

      <div className="space-y-6">
        {staleVisits.length > 0 && (
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/50 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-700 text-[20px]">history</span>
                <h2 className="text-sm font-bold text-amber-950">
                  Consultations et attentes restantes des jours précédents
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[11px] font-bold tabular-nums">
                  {staleVisits.length}
                </span>
              </div>
              <span className="text-[11px] text-amber-800">
                {role === "doctor"
                  ? "Reprenez la consultation ou annulez l'entrée."
                  : "Visites non finalisées des journées précédentes."}
              </span>
            </div>

            <div className="space-y-2">
              {staleVisits.map((sv) => {
                const isConsulting = sv.status === "consulting";
                const isReady = sv.status === "ready";
                const dateLabel = new Date(sv.createdAt).toLocaleDateString("fr-FR", {
                  weekday: "short",
                  day: "2-digit",
                  month: "short",
                });

                return (
                  <div
                    key={sv.id}
                    className="rounded-xl border border-amber-200/80 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {sv.patient.lastName} {sv.patient.firstName}
                        </span>
                        {sv.isControl && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            Contrôle
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            isConsulting
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : isReady
                              ? "bg-sky-50 text-sky-800 border-sky-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {isConsulting
                            ? "Consultation en cours"
                            : isReady
                            ? "Prêt chez le médecin"
                            : "En salle d'attente"}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {dateLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span>{sv.patient.age} ans</span>
                        <span>•</span>
                        <span className="tabular-nums">Tél. {sv.patient.phone}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {role === "doctor" && (
                        <Link
                          href={`/dashboard/consultation/${sv.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                        >
                          <span className="material-symbols-outlined text-[15px]">stethoscope</span>
                          <span>Reprendre</span>
                        </Link>
                      )}
                      {(role === "doctor" || !isConsulting) && (
                        <CancelVisitButton
                          visitId={sv.id}
                          patientName={`${sv.patient.lastName} ${sv.patient.firstName}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section Médecin: Patient Prêt */}
        {role === 'doctor' && readyList.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Patient prêt en consultation
              </h2>
            </div>

            <div className="space-y-2.5">
              {readyList.map(visit => {
                const initials = `${visit.patient.firstName[0] || ""}${visit.patient.lastName[0] || ""}`.toUpperCase();
                return (
                  <div
                    key={visit.id}
                    className="bg-white border border-emerald-300/90 p-5 rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center font-semibold text-sm">
                        {initials}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900 text-base">
                            {visit.patient.lastName} {visit.patient.firstName}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                            En salle
                          </span>
                          {visit.isControl && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
                              Contrôle
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                          <span>{visit.patient.age} ans</span>
                          <span>•</span>
                          <span className="whitespace-nowrap tabular-nums">Tél. {visit.patient.phone}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {patientsWithHistory.has(visit.patient.id) && (
                        <PatientHistoryButton
                          patientId={visit.patient.id}
                          visitIdToOpen={visit.id}
                          patientName={`${visit.patient.lastName} ${visit.patient.firstName}`}
                        />
                      )}
                      <Link
                        href={`/dashboard/consultation/${visit.id}`}
                        className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg font-medium text-sm transition cursor-pointer whitespace-nowrap"
                      >
                        <span>Ouvrir la consultation</span>
                        <span className="material-symbols-outlined text-base">arrow_forward</span>
                      </Link>
                      <CancelVisitButton
                        visitId={visit.id}
                        patientName={`${visit.patient.lastName} ${visit.patient.firstName}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section Assistante: Notification patient envoyé */}
        {role === 'assistant' && readyList.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Patient Actuellement chez le Médecin
            </h2>
            <div className="space-y-3">
              {readyList.map(visit => {
                const initials = `${visit.patient.firstName[0] || ""}${visit.patient.lastName[0] || ""}`.toUpperCase();
                return (
                  <div key={visit.id} className="bg-white border border-emerald-200 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center font-semibold text-xs shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 text-sm truncate">
                          {visit.patient.lastName} {visit.patient.firstName}
                        </h3>
                        <p className="text-xs text-emerald-700 mt-0.5 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                          <span>En cours avec le médecin</span>
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md self-start sm:self-center shrink-0">
                      En cabinet
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Salle d'attente globale (Assistante & Médecin) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Salle d'Attente
            </h2>
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
              {waitingList.length} patient{waitingList.length > 1 ? "s" : ""}
            </span>
          </div>
          
          {waitingList.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-200 rounded-3xl p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                <span className="material-symbols-outlined text-2xl">meeting_room</span>
              </div>
              <h3 className="font-bold text-slate-800 text-sm">Salle d'attente libre</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">Aucun patient n'est actuellement en attente d'enregistrement ou de consultation.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {waitingList.map((visit, index) => {
                const initials = `${visit.patient.firstName[0] || ""}${visit.patient.lastName[0] || ""}`.toUpperCase();
                const arrivalTime = visit.createdAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                return (
                  <div
                    key={visit.id}
                    className="bg-white p-4 sm:p-5 rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:border-slate-300 transition"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center font-semibold text-xs tabular-nums shrink-0 mt-0.5 sm:mt-0">
                        {index + 1}
                      </div>
                      <div className="hidden sm:flex w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/70 text-slate-700 items-center justify-center font-semibold text-xs shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                            {visit.patient.lastName} {visit.patient.firstName}
                          </h3>
                          {visit.status === 'calling' && (
                            <span className="px-2 py-0.5 bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold rounded-md inline-flex items-center gap-1 animate-pulse">
                              <span className="material-symbols-outlined text-[12px]">notifications_active</span>
                              <span>Appelé par le médecin</span>
                            </span>
                          )}
                          {visit.isAppointment && (
                            <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold rounded-md inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px]">event_available</span>
                              <span>Sur RDV</span>
                            </span>
                          )}
                          {visit.isControl && (
                            <span className="px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold rounded-md">
                              Contrôle
                            </span>
                          )}
                          {visit.patient.hasCurrentMedication && (
                            <span
                              className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold rounded-md inline-flex items-center gap-1"
                              title={visit.patient.currentMedications || undefined}
                            >
                              <span className="material-symbols-outlined text-[12px] text-amber-600">medication</span>
                              <span>Traitements en cours</span>
                            </span>
                          )}
                          {(visit.bloodPressure || visit.heartRate || visit.temperature || visit.weight) && (
                            <span className="px-2 py-0.5 bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-semibold rounded-md inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px] text-teal-600">monitor_heart</span>
                              <span>Constantes OK</span>
                            </span>
                          )}
                          {Array.isArray(visit.documents) && (visit.documents as any[]).length > 0 && (
                            <span className="px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold rounded-md inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px] text-sky-600">attach_file</span>
                              <span>{(visit.documents as any[]).length} pièce{((visit.documents as any[]).length > 1 ? "s" : "")}</span>
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mt-1">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <span className="material-symbols-outlined text-[14px] text-slate-400">schedule</span>
                            {arrivalTime}
                          </span>
                          <span>•</span>
                          <span>{visit.patient.age} ans</span>
                          {visit.patient.phone && (
                            <>
                              <span>•</span>
                              <span className="tabular-nums whitespace-nowrap">{visit.patient.phone}</span>
                            </>
                          )}
                          {visit.patient.city && (
                            <>
                              <span>•</span>
                              <span className="text-slate-600 font-medium">{visit.patient.city}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                      {role === 'assistant' ? (
                        <>
                          <EditWaitingVisitModal
                            data={{
                              id: visit.id,
                              patient: visit.patient,
                              bloodPressure: visit.bloodPressure,
                              heartRate: visit.heartRate,
                              temperature: visit.temperature ? String(visit.temperature) : null,
                              weight: visit.weight ? String(visit.weight) : null,
                              height: visit.height ? String(visit.height) : null,
                              documents: (visit.documents as any[]) || [],
                            }}
                            permissions={(settings as any).secretaryPermissions}
                          />
                          <SendToDoctorButton visitId={visit.id} />
                          <CancelVisitButton
                            visitId={visit.id}
                            patientName={`${visit.patient.lastName} ${visit.patient.firstName}`}
                          />
                        </>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {patientsWithHistory.has(visit.patient.id) && (
                            <PatientHistoryButton
                              variant="compact"
                              patientId={visit.patient.id}
                              visitIdToOpen={visit.id}
                              patientName={`${visit.patient.lastName} ${visit.patient.firstName}`}
                            />
                          )}
                          <DoctorCallButton visitId={visit.id} isCalling={visit.status === 'calling'} />
                          <Link
                            href={`/dashboard/consultation/${visit.id}`}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition"
                          >
                            <span>Consulter</span>
                            <span className="material-symbols-outlined text-sm">arrow_forward</span>
                          </Link>
                          <CancelVisitButton
                            visitId={visit.id}
                            patientName={`${visit.patient.lastName} ${visit.patient.firstName}`}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
