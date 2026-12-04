"use client";

import { signOut } from "next-auth/react";

interface SubstituteLockedViewProps {
  clinicName: string;
  doctorName?: string | null;
  substituteName: string;
  startDate: string;
  endDate?: string | null;
}

export default function SubstituteLockedView({
  clinicName,
  doctorName,
  substituteName,
  startDate,
  endDate,
}: SubstituteLockedViewProps) {
  const formattedStart = new Date(startDate).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const formattedEnd = endDate
    ? new Date(endDate).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-[28px]">lock_clock</span>
        </div>

        <div className="space-y-1.5">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold uppercase tracking-wider">
            Espace verrouillé
          </span>
          <h1 className="text-lg font-bold text-slate-900 pt-1">
            Bonjour {substituteName}
          </h1>
          <p className="text-xs text-slate-500">
            {clinicName} {doctorName ? `• ${doctorName}` : ""}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed space-y-1.5">
          <p>
            Votre accès de médecin remplaçant est bien enregistré, mais votre espace est{" "}
            <strong className="text-slate-900">verrouillé jusqu&apos;au {formattedStart}</strong>.
          </p>
          {formattedEnd && (
            <p className="text-[11px] text-slate-500">
              Période de remplacement autorisée : du {formattedStart} au {formattedEnd}.
            </p>
          )}
          <p className="text-[11px] text-slate-500 pt-1">
            Aucune action n&apos;est disponible avant la date d&apos;ouverture prévue par le médecin titulaire.
          </p>
        </div>

        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">logout</span>
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  );
}
