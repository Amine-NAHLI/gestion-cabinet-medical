"use client";

import { useState, useMemo, useEffect } from "react";
import { MedicalCertificateData, ReferralRequestData } from "@/actions/consultation";
import { saveCustomDocumentType } from "@/actions/settings";
import {
  openCertificatePdfForPrint,
  downloadCertificatePdf,
  openReferralPdfForPrint,
  downloadReferralPdf,
} from "@/lib/prescriptionTemplateUtils";
import { getLocalDateIso } from "@/lib/dateUtils";

const DEFAULT_CERTIFICATE_TYPES = [
  "Repos / Arrêt de travail",
  "Aptitude physique / Sportive",
  "Aptitude scolaire / Universitaire",
  "Certificat de présence / Consultation",
  "Certificat médical descriptif",
];

const DEFAULT_REFERRAL_TYPES = [
  "Demande d'échographie",
  "Demande d'imagerie médicale (Radio / Scanner / IRM)",
  "Lettre d'orientation / Avis spécialisé",
  "Demande d'explorations fonctionnelles",
  "Lettre de liaison confraternelle",
];

function addDaysIso(startIso: string, days: number): string {
  const base = startIso ? new Date(`${startIso}T12:00:00`) : new Date();
  if (isNaN(base.getTime())) return "";
  base.setDate(base.getDate() + Math.max(0, days));
  return getLocalDateIso(base);
}

function formatFrDate(iso?: string | null): string {
  if (!iso) return new Date().toLocaleDateString("fr-FR");
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

interface ConsultationExtraDocsProps {
  mode: "certificate" | "referral";
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    cin?: string | null;
  };
  settings: any;
  disease?: string;
  diagnosis?: string;
  biologicalTests?: Array<{ name: string; instructions?: string }>;
  radiologicalTests?: Array<{ name: string; indication?: string }>;
  certificateData: MedicalCertificateData | null;
  onCertificateChange: (data: MedicalCertificateData | null) => void;
  referralData: ReferralRequestData | null;
  onReferralChange: (data: ReferralRequestData | null) => void;
  onToast: (msg: string) => void;
  visitDate?: Date;
}

export default function ConsultationExtraDocs({
  mode,
  patient,
  settings,
  disease = "",
  diagnosis = "",
  biologicalTests = [],
  radiologicalTests = [],
  certificateData,
  onCertificateChange,
  referralData,
  onReferralChange,
  onToast,
  visitDate,
}: ConsultationExtraDocsProps) {
  const [customCertTypes, setCustomCertTypes] = useState<string[]>(
    Array.isArray(settings?.customCertificateTypes) ? settings.customCertificateTypes : []
  );
  const [customReferralTypes, setCustomReferralTypes] = useState<string[]>(
    Array.isArray(settings?.customReferralTypes) ? settings.customReferralTypes : []
  );

  const [showNewCertInput, setShowNewCertInput] = useState(false);
  const [newCertLabel, setNewCertLabel] = useState("");
  const [isSavingCertType, setIsSavingCertType] = useState(false);

  const [showNewRefInput, setShowNewRefInput] = useState(false);
  const [newRefLabel, setNewRefLabel] = useState("");
  const [isSavingRefType, setIsSavingRefType] = useState(false);

  const allCertificateTypes = useMemo(() => {
    const merged = [...DEFAULT_CERTIFICATE_TYPES];
    for (const c of customCertTypes) {
      if (c && !merged.some((m) => m.toLowerCase() === c.toLowerCase())) {
        merged.push(c);
      }
    }
    return merged;
  }, [customCertTypes]);

  const allReferralTypes = useMemo(() => {
    const merged = [...DEFAULT_REFERRAL_TYPES];
    for (const r of customReferralTypes) {
      if (r && !merged.some((m) => m.toLowerCase() === r.toLowerCase())) {
        merged.push(r);
      }
    }
    return merged;
  }, [customReferralTypes]);

  const doctorLabel = settings?.doctorName?.trim() || "le médecin soussigné";
  const patientFullName = `${patient.lastName.toUpperCase()} ${patient.firstName}`;
  const todayIso = getLocalDateIso(visitDate || new Date());

  function buildCertificateBody(type: string, days: number, startIso: string): string {
    const endIso = addDaysIso(startIso, days);
    const lower = type.toLowerCase();
    if (lower.includes("repos") || lower.includes("arrêt") || lower.includes("arret")) {
      return `Je soussigné(e), ${doctorLabel}, certifie que l'état de santé de ${patientFullName} nécessite un repos médical de ${days} jour${days > 1 ? "s" : ""} à compter du ${formatFrDate(startIso)} (reprise prévue le ${formatFrDate(endIso)}), sauf complication.`;
    }
    if (lower.includes("aptitude")) {
      return `Je soussigné(e), ${doctorLabel}, certifie avoir examiné ce jour ${patientFullName} et n'avoir constaté aucune contre-indication clinique apparente pour : ${type}.`;
    }
    if (lower.includes("présence") || lower.includes("presence")) {
      return `Je soussigné(e), ${doctorLabel}, certifie que ${patientFullName} s'est présenté(e) à ma consultation médicale le ${formatFrDate(startIso)}.`;
    }
    return `Je soussigné(e), ${doctorLabel}, certifie avoir examiné ce jour ${patientFullName} (${type}).`;
  }

  const activeCert: MedicalCertificateData = certificateData || {
    type: DEFAULT_CERTIFICATE_TYPES[0],
    durationDays: 3,
    startDate: todayIso,
    endDate: addDaysIso(todayIso, 3),
    body: buildCertificateBody(DEFAULT_CERTIFICATE_TYPES[0], 3, todayIso),
  };

  useEffect(() => {
    if (mode === "certificate" && !certificateData) {
      onCertificateChange({
        type: DEFAULT_CERTIFICATE_TYPES[0],
        durationDays: 3,
        startDate: todayIso,
        endDate: addDaysIso(todayIso, 3),
        body: buildCertificateBody(DEFAULT_CERTIFICATE_TYPES[0], 3, todayIso),
        updatedAt: new Date().toISOString(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, certificateData]);

  const activeReferral: ReferralRequestData = referralData || {
    type: DEFAULT_REFERRAL_TYPES[0],
    recipient: "",
    requestedExam: "",
    clinicalContext: "",
    urgency: "normal",
  };

  const isRestType =
    activeCert.type.toLowerCase().includes("repos") ||
    activeCert.type.toLowerCase().includes("arrêt") ||
    activeCert.type.toLowerCase().includes("arret");

  async function handleAddCustomCertType() {
    const clean = newCertLabel.trim();
    if (!clean) return;
    setIsSavingCertType(true);
    try {
      const res = await saveCustomDocumentType("certificate", clean);
      if (res.success) {
        setCustomCertTypes(res.items);
      } else {
        setCustomCertTypes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      }
      const nextBody = buildCertificateBody(
        clean,
        activeCert.durationDays || 3,
        activeCert.startDate || todayIso
      );
      onCertificateChange({
        ...activeCert,
        type: clean,
        body: nextBody,
        updatedAt: new Date().toISOString(),
      });
      setNewCertLabel("");
      setShowNewCertInput(false);
      onToast("Nouveau type de certificat enregistré");
    } finally {
      setIsSavingCertType(false);
    }
  }

  async function handleAddCustomRefType() {
    const clean = newRefLabel.trim();
    if (!clean) return;
    setIsSavingRefType(true);
    try {
      const res = await saveCustomDocumentType("referral", clean);
      if (res.success) {
        setCustomReferralTypes(res.items);
      } else {
        setCustomReferralTypes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      }
      onReferralChange({
        ...activeReferral,
        type: clean,
        updatedAt: new Date().toISOString(),
      });
      setNewRefLabel("");
      setShowNewRefInput(false);
      onToast("Nouveau type de demande enregistré");
    } finally {
      setIsSavingRefType(false);
    }
  }

  if (mode === "certificate") {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Certificat Médical</h3>
              <p className="text-xs text-slate-500">
                Rédigez un certificat pré-rempli et imprimez-le en PDF vierge sans en-tête navigateur.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {certificateData && (
                <button
                  type="button"
                  onClick={() => {
                    onCertificateChange(null);
                    onToast("Certificat retiré de la visite");
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-slate-600 transition cursor-pointer"
                >
                  Effacer
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onCertificateChange({ ...activeCert, updatedAt: new Date().toISOString() });
                  openCertificatePdfForPrint({
                    patient,
                    certificate: activeCert,
                    date: visitDate || new Date(),
                    settings,
                  });
                }}
                disabled={!activeCert.body.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                <span>Imprimer PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCertificateChange({ ...activeCert, updatedAt: new Date().toISOString() });
                  downloadCertificatePdf({
                    patient,
                    certificate: activeCert,
                    date: visitDate || new Date(),
                    settings,
                  });
                  onToast("Certificat médical téléchargé");
                }}
                disabled={!activeCert.body.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>PDF</span>
              </button>
            </div>
          </div>

          {/* Type de certificat + bouton + Autre */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Type de certificat
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={activeCert.type}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__AUTRE__") {
                    setShowNewCertInput(true);
                    return;
                  }
                  const days = activeCert.durationDays || 3;
                  const start = activeCert.startDate || todayIso;
                  onCertificateChange({
                    ...activeCert,
                    type: val,
                    durationDays: days,
                    startDate: start,
                    endDate: addDaysIso(start, days),
                    body: buildCertificateBody(val, days, start),
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {allCertificateTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="__AUTRE__">+ Autre (ajouter un nouveau type)...</option>
              </select>

              <button
                type="button"
                onClick={() => setShowNewCertInput((v) => !v)}
                className="px-3.5 py-2.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>+ Autre</span>
              </button>
            </div>

            {showNewCertInput && (
              <div className="p-3 rounded-xl border border-teal-200 bg-teal-50/70 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCertLabel}
                  onChange={(e) => setNewCertLabel(e.target.value)}
                  placeholder="Ex: Certificat de grossesse, Certificat de dispense EPS..."
                  className="flex-1 px-3 py-2 rounded-lg border border-teal-200 bg-white text-xs focus:border-teal-600 focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewCertInput(false);
                      setNewCertLabel("");
                    }}
                    className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isSavingCertType || !newCertLabel.trim()}
                    onClick={handleAddCustomCertType}
                    className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                  >
                    {isSavingCertType ? "Enregistrement..." : "Enregistrer"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Paramètres intelligents si Repos / Arrêt de travail */}
          {isRestType && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-white border border-slate-200/80">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Durée (jours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={activeCert.durationDays ?? 3}
                  onChange={(e) => {
                    const days = Math.max(1, parseInt(e.target.value, 10) || 1);
                    const start = activeCert.startDate || todayIso;
                    const end = addDaysIso(start, days);
                    onCertificateChange({
                      ...activeCert,
                      durationDays: days,
                      startDate: start,
                      endDate: end,
                      body: buildCertificateBody(activeCert.type, days, start),
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Date de début
                </label>
                <input
                  type="date"
                  value={activeCert.startDate || todayIso}
                  onChange={(e) => {
                    const start = e.target.value || todayIso;
                    const days = activeCert.durationDays || 3;
                    const end = addDaysIso(start, days);
                    onCertificateChange({
                      ...activeCert,
                      startDate: start,
                      endDate: end,
                      body: buildCertificateBody(activeCert.type, days, start),
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Reprise prévue le
                </label>
                <input
                  type="date"
                  value={activeCert.endDate || addDaysIso(activeCert.startDate || todayIso, activeCert.durationDays || 3)}
                  readOnly
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600"
                />
              </div>
            </div>
          )}

          {/* Corps du certificat */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800">
              Texte du certificat (modifiable librement)
            </label>
            <textarea
              rows={4}
              value={activeCert.body}
              onChange={(e) =>
                onCertificateChange({
                  ...activeCert,
                  body: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 leading-relaxed focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>
    );
  }

  // MODE 2 : DEMANDE / LETTRE POUR UN AUTRE MÉDECIN
  const hasInvestigations = radiologicalTests.length > 0 || biologicalTests.length > 0;
  const hasClinicalSummary = Boolean(disease.trim() || diagnosis.trim());

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Demande d&apos;examen ou Lettre d&apos;orientation confraternelle
            </h3>
            <p className="text-xs text-slate-500">
              Document remis au patient pour un autre médecin (échographie, scanner, IRM, avis spécialisé).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {referralData && (
              <button
                type="button"
                onClick={() => {
                  onReferralChange(null);
                  onToast("Demande confraternelle retirée");
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                Effacer
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onReferralChange({ ...activeReferral, updatedAt: new Date().toISOString() });
                openReferralPdfForPrint({
                  patient,
                  referral: activeReferral,
                  date: visitDate || new Date(),
                  settings,
                });
              }}
              disabled={!activeReferral.requestedExam.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Imprimer PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onReferralChange({ ...activeReferral, updatedAt: new Date().toISOString() });
                downloadReferralPdf({
                  patient,
                  referral: activeReferral,
                  date: visitDate || new Date(),
                  settings,
                });
                onToast("Demande confraternelle téléchargée");
              }}
              disabled={!activeReferral.requestedExam.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Nature de la demande + bouton + Autre */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-800">
            Nature de la demande
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={activeReferral.type}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "__AUTRE__") {
                  setShowNewRefInput(true);
                  return;
                }
                onReferralChange({
                  ...activeReferral,
                  type: val,
                  updatedAt: new Date().toISOString(),
                });
              }}
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {allReferralTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value="__AUTRE__">+ Autre (ajouter un nouveau type)...</option>
            </select>

            <button
              type="button"
              onClick={() => setShowNewRefInput((v) => !v)}
              className="px-3.5 py-2.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">add_circle</span>
              <span>+ Autre</span>
            </button>
          </div>

          {showNewRefInput && (
            <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/70 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newRefLabel}
                onChange={(e) => setNewRefLabel(e.target.value)}
                placeholder="Ex: Demande d'endoscopie digestive, Avis cardiologique..."
                className="flex-1 px-3 py-2 rounded-lg border border-sky-200 bg-white text-xs focus:border-sky-600 focus:outline-none"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewRefInput(false);
                    setNewRefLabel("");
                  }}
                  className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={isSavingRefType || !newRefLabel.trim()}
                  onClick={handleAddCustomRefType}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
                >
                  {isSavingRefType ? "Enregistrement..." : "Enregistrer"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Destinataire et Urgence */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Médecin / Spécialité destinataire <span className="text-slate-400 font-normal">(optionnel)</span>
            </label>
            <input
              type="text"
              value={activeReferral.recipient || ""}
              onChange={(e) =>
                onReferralChange({
                  ...activeReferral,
                  recipient: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder="Ex: Cher confrère radiologue, Dr. Bennani (Cardiologie)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Priorité
            </label>
            <select
              value={activeReferral.urgency || "normal"}
              onChange={(e) =>
                onReferralChange({
                  ...activeReferral,
                  urgency: e.target.value as "normal" | "urgent",
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="normal">Normale</option>
              <option value="urgent">Urgente</option>
            </select>
          </div>
        </div>

        {/* Examen ou avis demandé */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800">
              Examen(s) ou avis demandé(s) *
            </label>
            {hasInvestigations && (
              <button
                type="button"
                onClick={() => {
                  const items = [
                    ...radiologicalTests.map((r) => (r.indication ? `${r.name} (${r.indication})` : r.name)),
                    ...biologicalTests.map((b) => (b.instructions ? `${b.name} (${b.instructions})` : b.name)),
                  ].join("\n• ");
                  onReferralChange({
                    ...activeReferral,
                    requestedExam: `• ${items}`,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                + Importer les examens de la consultation
              </button>
            )}
          </div>
          <textarea
            rows={2}
            value={activeReferral.requestedExam}
            onChange={(e) =>
              onReferralChange({
                ...activeReferral,
                requestedExam: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            placeholder="Ex: Échographie abdomino-pelvienne à la recherche d'une lithiase vésiculaire..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        {/* Contexte clinique */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800">
              Contexte clinique &amp; Motif <span className="text-slate-400 font-normal">(optionnel)</span>
            </label>
            {hasClinicalSummary && (
              <button
                type="button"
                onClick={() => {
                  const summary = [disease.trim(), diagnosis.trim()].filter(Boolean).join(" — ");
                  onReferralChange({
                    ...activeReferral,
                    clinicalContext: summary,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                + Reprendre motif &amp; diagnostic
              </button>
            )}
          </div>
          <textarea
            rows={2}
            value={activeReferral.clinicalContext || ""}
            onChange={(e) =>
              onReferralChange({
                ...activeReferral,
                clinicalContext: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            placeholder="Ex: Douleurs de l'hypochondre droit évoluant depuis 48h, apyrétique..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
