"use client";

import { useState, useRef, useEffect } from "react";
import {
  LifestyleHabitsData,
  GynecoObstetricData,
  PatientClinicalTerrainPayload,
  updatePatientClinicalTerrain,
} from "@/actions/patients";
import { saveCustomAntecedentOption } from "@/actions/settings";

const DEFAULT_OPTIONS: Record<string, string[]> = {
  allergies: [
    "Pénicilline / Bêta-lactamines",
    "AINS / Aspirine",
    "Sulfamides",
    "Produits de contraste iodés",
    "Anesthésiques locaux",
    "Latex",
    "Allergies alimentaires",
    "Pollen / Acariens",
  ],
  medical: [
    "Hypertension artérielle (HTA)",
    "Diabète type 2",
    "Diabète type 1",
    "Asthme",
    "BPCO",
    "Hypothyroïdie",
    "Hyperthyroïdie",
    "Cardiopathie / Coronaropathie",
    "Insuffisance rénale",
    "Ulcère gastrique / RGO",
    "Épilepsie",
    "Dyslipidémie",
  ],
  surgical: [
    "Appendicectomie",
    "Césarienne",
    "Cholécystectomie",
    "Hernie inguinale / ombilicale",
    "Amygdalectomie",
    "Pose de stent / Pontage",
    "Prothèse articulaire",
    "Chirurgie oculaire",
  ],
  prescribers: [
    "Médecin traitant",
    "Cardiologue",
    "Endocrinologue",
    "Pneumologue",
    "Gynécologue",
    "Neurologue",
    "Automédication",
  ],
  family: [
    "Diabète familial",
    "HTA familiale",
    "Cardiopathie précoce",
    "Asthme / Atopie familiale",
    "Cancer du sein / côlon",
    "Maladie thyroïdienne",
    "AVC familial",
  ],
  smoking: ["Non-fumeur", "Fumeur actif", "Ancien fumeur", "Chicha / Vape"],
  habits: [
    "Caféine excessive",
    "Troubles du sommeil",
    "Stress chronique",
    "Régime sans sel",
    "Régime diabétique",
  ],
  gyneco: [
    "Grossesse antérieure sans complication",
    "Césarienne",
    "Fausse couche",
    "Diabète gestationnel",
    "HTA gravidique / Pré-éclampsie",
    "Ménopause",
    "Contraception hormonale",
  ],
};

function parseTags(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function serializeTags(tags: string[]): string | null {
  const unique = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
  return unique.length > 0 ? unique.join(", ") : null;
}

function SectionToggleHeader({
  title,
  enabled,
  onToggle,
  readOnly,
  count,
}: {
  title: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
  readOnly?: boolean;
  count?: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <label className="text-xs font-bold text-slate-800">{title}</label>
        {enabled && count !== undefined && count > 0 && (
          <span className="text-[11px] font-semibold text-slate-500">
            ({count})
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onToggle(false)}
          className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
            !enabled
              ? "bg-white text-slate-800 border border-slate-300 shadow-2xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Non
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onToggle(true)}
          className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
            enabled
              ? "bg-slate-900 text-white shadow-2xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Oui
        </button>
      </div>
    </div>
  );
}

interface CategoryMultiSelectProps {
  categoryKey: string;
  label: string;
  placeholder: string;
  values: string[];
  customMap: Record<string, string[]>;
  badgeColorClass: string;
  readOnly?: boolean;
  onChangeValues: (next: string[]) => void;
  onSaveCustomOption: (category: string, label: string) => Promise<void>;
}

function CategoryMultiSelect({
  categoryKey,
  label,
  placeholder,
  values,
  customMap,
  badgeColorClass,
  readOnly,
  onChangeValues,
  onSaveCustomOption,
}: CategoryMultiSelectProps) {
  const [enabled, setEnabled] = useState(values.length > 0);
  const [selectVal, setSelectVal] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  const [isSavingCustom, setIsSavingCustom] = useState(false);

  const mergedOptions = Array.from(
    new Set([
      ...(DEFAULT_OPTIONS[categoryKey] || []),
      ...(Array.isArray(customMap[categoryKey]) ? customMap[categoryKey] : []),
    ])
  );

  function addValue(item: string) {
    const clean = item.trim();
    if (!clean) return;
    if (values.some((v) => v.toLowerCase() === clean.toLowerCase())) return;
    onChangeValues([...values, clean]);
  }

  function removeValue(item: string) {
    onChangeValues(values.filter((v) => v.toLowerCase() !== item.toLowerCase()));
  }

  async function handleConfirmCustom() {
    const clean = customDraft.trim();
    if (!clean) return;
    setIsSavingCustom(true);
    try {
      await onSaveCustomOption(categoryKey, clean);
      addValue(clean);
      setCustomDraft("");
      setShowCustomInput(false);
    } finally {
      setIsSavingCustom(false);
    }
  }

  return (
    <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-2.5">
      <SectionToggleHeader
        title={label}
        enabled={enabled}
        count={values.length}
        readOnly={readOnly}
        onToggle={(next) => {
          setEnabled(next);
          if (!next) {
            onChangeValues([]);
            setShowCustomInput(false);
          }
        }}
      />

      {enabled && !readOnly && (
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectVal}
            onChange={(e) => {
              const val = e.target.value;
              setSelectVal("");
              if (val === "__AUTRE__") {
                setShowCustomInput(true);
                return;
              }
              if (val) addValue(val);
            }}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="">{placeholder}</option>
            {mergedOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value="__AUTRE__">+ Autre (ajouter à la liste)...</option>
          </select>

          <button
            type="button"
            onClick={() => setShowCustomInput((v) => !v)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]">add_circle</span>
            <span>+ Autre</span>
          </button>
        </div>
      )}

      {enabled && showCustomInput && !readOnly && (
        <div className="p-2.5 rounded-xl border border-teal-200 bg-teal-50/60 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleConfirmCustom();
              }
            }}
            placeholder="Saisir le nouvel élément (enregistré dans votre liste)..."
            className="flex-1 px-3 py-1.5 rounded-lg border border-teal-200 bg-white text-xs focus:border-teal-600 focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowCustomInput(false);
                setCustomDraft("");
              }}
              className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={isSavingCustom || !customDraft.trim()}
              onClick={() => void handleConfirmCustom()}
              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
            >
              {isSavingCustom ? "Ajout..." : "Enregistrer"}
            </button>
          </div>
        </div>
      )}

      {enabled && values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${badgeColorClass}`}
            >
              <span>{tag}</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => removeValue(tag)}
                  className="opacity-65 hover:opacity-100 hover:text-rose-700 cursor-pointer font-bold"
                  title="Retirer"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface PatientTerrainPanelProps {
  patient: {
    id: number;
    gender?: string | null;
    bloodGroup?: string | null;
    allergies?: string | null;
    antecedents?: string | null;
    surgicalHistory?: string | null;
    familyHistory?: string | null;
    hasCurrentMedication?: boolean | null;
    currentMedications?: string | null;
    medicationPrescribedBy?: string | null;
    lifestyleHabits?: LifestyleHabitsData | null;
    gynecoObstetric?: GynecoObstetricData | null;
  };
  patientPathologies: string[];
  availablePathologies: string[];
  onTogglePathology: (label: string) => Promise<void> | void;
  customAntecedentOptions?: Record<string, string[]> | null;
  onPatientUpdated: (patch: Partial<PatientClinicalTerrainPayload>) => void;
  onToast: (msg: string) => void;
  readOnly?: boolean;
  isOpen?: boolean;
  onToggleOpen?: (next: boolean) => void;
}

export default function PatientTerrainPanel({
  patient,
  patientPathologies,
  availablePathologies,
  onTogglePathology,
  customAntecedentOptions,
  onPatientUpdated,
  onToast,
  readOnly = false,
  isOpen: controlledIsOpen,
  onToggleOpen,
}: PatientTerrainPanelProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;
  const setIsOpen = (next: boolean) => {
    if (onToggleOpen) onToggleOpen(next);
    else setInternalIsOpen(next);
  };
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const [customMap, setCustomMap] = useState<Record<string, string[]>>(
    customAntecedentOptions && typeof customAntecedentOptions === "object"
      ? customAntecedentOptions
      : {}
  );

  const [bloodGroup, setBloodGroup] = useState(patient.bloodGroup || "");
  const [allergiesList, setAllergiesList] = useState<string[]>(() => parseTags(patient.allergies));
  const [medicalList, setMedicalList] = useState<string[]>(() => parseTags(patient.antecedents));
  const [surgicalList, setSurgicalList] = useState<string[]>(() => parseTags(patient.surgicalHistory));
  const [familyList, setFamilyList] = useState<string[]>(() => parseTags(patient.familyHistory));

  const [hasCurrentMedication, setHasCurrentMedication] = useState<boolean>(
    Boolean(patient.hasCurrentMedication)
  );
  const [currentMedications, setCurrentMedications] = useState(patient.currentMedications || "");
  const [medicationPrescribedBy, setMedicationPrescribedBy] = useState(
    patient.medicationPrescribedBy || ""
  );

  const [smoking, setSmoking] = useState(patient.lifestyleHabits?.smoking || "Non-fumeur");
  const [alcohol, setAlcohol] = useState(patient.lifestyleHabits?.alcohol || "Non");
  const [physicalActivity, setPhysicalActivity] = useState(
    patient.lifestyleHabits?.physicalActivity || "Modérée"
  );
  const [otherHabitsList, setOtherHabitsList] = useState<string[]>(() =>
    parseTags(patient.lifestyleHabits?.other)
  );

  const [pregnant, setPregnant] = useState<boolean>(Boolean(patient.gynecoObstetric?.pregnant));
  const [breastfeeding, setBreastfeeding] = useState<boolean>(
    Boolean(patient.gynecoObstetric?.breastfeeding)
  );
  const [gynecoList, setGynecoList] = useState<string[]>(() =>
    parseTags(patient.gynecoObstetric?.notes)
  );

  const [showPrescriberCustom, setShowPrescriberCustom] = useState(false);
  const [prescriberCustomDraft, setPrescriberCustomDraft] = useState("");
  const [showSmokingCustom, setShowSmokingCustom] = useState(false);
  const [smokingCustomDraft, setSmokingCustomDraft] = useState("");
  const [showPathologyCustom, setShowPathologyCustom] = useState(false);
  const [pathologyCustomDraft, setPathologyCustomDraft] = useState("");

  const [enableBloodGroup, setEnableBloodGroup] = useState(Boolean(patient.bloodGroup));
  const [enablePathologies, setEnablePathologies] = useState(patientPathologies.length > 0);
  const [enableHabits, setEnableHabits] = useState(
    Boolean(
      (patient.lifestyleHabits?.smoking && patient.lifestyleHabits.smoking !== "Non-fumeur") ||
      (patient.lifestyleHabits?.alcohol && patient.lifestyleHabits.alcohol !== "Non") ||
      patient.lifestyleHabits?.other
    )
  );
  const [enableGyneco, setEnableGyneco] = useState(
    Boolean(
      patient.gynecoObstetric?.pregnant ||
      patient.gynecoObstetric?.breastfeeding ||
      patient.gynecoObstetric?.notes
    )
  );

  const hasMounted = useRef(false);

  const isFemale = patient.gender === "F";

  const currentPayload: PatientClinicalTerrainPayload = {
    bloodGroup: bloodGroup || null,
    allergies: serializeTags(allergiesList),
    antecedents: serializeTags(medicalList),
    surgicalHistory: serializeTags(surgicalList),
    familyHistory: serializeTags(familyList),
    hasCurrentMedication,
    currentMedications: hasCurrentMedication ? currentMedications.trim() || null : null,
    medicationPrescribedBy: hasCurrentMedication ? medicationPrescribedBy.trim() || null : null,
    lifestyleHabits: enableHabits
      ? {
          smoking,
          alcohol,
          physicalActivity,
          other: serializeTags(otherHabitsList) || "",
        }
      : undefined,
    gynecoObstetric: isFemale
      ? {
          pregnant,
          breastfeeding,
          notes: serializeTags(gynecoList) || "",
        }
      : null,
  };

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    if (readOnly) return;

    onPatientUpdated(currentPayload);
    setSaveState("saving");
    const timer = setTimeout(async () => {
      try {
        const res = await updatePatientClinicalTerrain(patient.id, currentPayload);
        setSaveState(res.success ? "saved" : "idle");
      } catch {
        setSaveState("idle");
      }
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bloodGroup,
    allergiesList,
    medicalList,
    surgicalList,
    familyList,
    hasCurrentMedication,
    currentMedications,
    medicationPrescribedBy,
    smoking,
    alcohol,
    physicalActivity,
    otherHabitsList,
    pregnant,
    breastfeeding,
    gynecoList,
  ]);

  async function handleSaveCustomOption(category: string, label: string) {
    const res = await saveCustomAntecedentOption(category, label);
    if (res.success) {
      setCustomMap(res.options);
      onToast(`« ${label} » enregistré dans votre liste`);
    } else {
      setCustomMap((prev) => ({
        ...prev,
        [category]: Array.from(new Set([...(prev[category] || []), label])),
      }));
    }
  }

  const prescriberOptions = Array.from(
    new Set([...DEFAULT_OPTIONS.prescribers, ...(customMap.prescribers || [])])
  );
  const smokingOptions = Array.from(
    new Set([...DEFAULT_OPTIONS.smoking, ...(customMap.smoking || [])])
  );

  const hasAnyTerrain =
    Boolean(bloodGroup) ||
    allergiesList.length > 0 ||
    medicalList.length > 0 ||
    surgicalList.length > 0 ||
    familyList.length > 0 ||
    patientPathologies.length > 0 ||
    hasCurrentMedication ||
    smoking !== "Non-fumeur" ||
    alcohol !== "Non" ||
    otherHabitsList.length > 0 ||
    (isFemale && (pregnant || breastfeeding || gynecoList.length > 0));

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
      {/* En-tête + Bouton d'activation */}
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-slate-700">
              medical_information
            </span>
            <h2 className="text-sm font-bold text-slate-900">
              2. Antécédents &amp; Terrain Médical du Patient
            </h2>
            {saveState === "saving" && (
              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                Enregistrement...
              </span>
            )}
            {saveState === "saved" && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                Enregistré dans le dossier
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Renseigné par le médecin et conservé de façon permanente pour les prochaines visites.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 shadow-2xs border ${
            isOpen
              ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
              : "bg-white text-slate-900 border-slate-300 hover:bg-slate-100"
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">
            {isOpen ? "expand_less" : "tune"}
          </span>
          <span>{isOpen ? "Masquer les antécédents" : "Activer / Renseigner les antécédents"}</span>
        </button>
      </div>

      {/* Résumé permanent en badges */}
      <div className="px-5 sm:px-6 py-4 bg-white">
        {!hasAnyTerrain ? (
          <p className="text-xs text-slate-500 italic">
            Aucun antécédent enregistré pour ce patient. Cliquez sur « Activer / Renseigner les antécédents » pour compléter son terrain médical.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {bloodGroup && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold">
                Groupe : {bloodGroup}
              </span>
            )}
            {isFemale && pregnant && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold">
                Grossesse en cours
              </span>
            )}
            {isFemale && breastfeeding && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold">
                Allaitement
              </span>
            )}
            {allergiesList.map((a) => (
              <span
                key={`sum-a-${a}`}
                className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold"
              >
                Allergie : {a}
              </span>
            ))}
            {medicalList.map((m) => (
              <span
                key={`sum-m-${m}`}
                className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
              >
                Médical : {m}
              </span>
            ))}
            {surgicalList.map((s) => (
              <span
                key={`sum-s-${s}`}
                className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold"
              >
                Chirurgical : {s}
              </span>
            ))}
            {patientPathologies.map((p) => (
              <span
                key={`sum-p-${p}`}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-semibold"
              >
                {p}
              </span>
            ))}
            {hasCurrentMedication && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold">
                Traitement : {currentMedications || "Oui"}
                {medicationPrescribedBy ? ` (${medicationPrescribedBy})` : ""}
              </span>
            )}
            {familyList.map((f) => (
              <span
                key={`sum-f-${f}`}
                className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold"
              >
                Familial : {f}
              </span>
            ))}
            {(smoking !== "Non-fumeur" || alcohol !== "Non" || otherHabitsList.length > 0) && (
              <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold">
                Habitudes : {[smoking !== "Non-fumeur" ? smoking : null, alcohol !== "Non" ? `Alcool: ${alcohol}` : null, ...otherHabitsList].filter(Boolean).join(", ")}
              </span>
            )}
            {isFemale && gynecoList.length > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold">
                Gynéco : {gynecoList.join(", ")}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Panneau complet déployé à la demande */}
      {isOpen && (
        <div className="p-5 sm:p-6 pt-2 border-t border-slate-100 space-y-5">
          {readOnly && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Mode consultation seule : les modifications du terrain permanent ne sont pas autorisées pour ce remplacement.
            </div>
          )}

          {/* Groupe Sanguin */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-2.5">
            <SectionToggleHeader
              title="Groupe Sanguin (ABO / Rhésus)"
              enabled={enableBloodGroup}
              readOnly={readOnly}
              onToggle={(next) => {
                setEnableBloodGroup(next);
                if (!next) setBloodGroup("");
              }}
            />
            {enableBloodGroup && (
              <select
                disabled={readOnly}
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full sm:w-64 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Non précisé</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((grp) => (
                  <option key={grp} value={grp}>
                    {grp}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 1. Allergies */}
          <CategoryMultiSelect
            categoryKey="allergies"
            label="Allergies connues"
            placeholder="Choisir une allergie dans la liste..."
            values={allergiesList}
            customMap={customMap}
            badgeColorClass="bg-rose-50 border-rose-200 text-rose-800"
            readOnly={readOnly}
            onChangeValues={setAllergiesList}
            onSaveCustomOption={handleSaveCustomOption}
          />

          {/* 2. Antécédents médicaux */}
          <CategoryMultiSelect
            categoryKey="medical"
            label="Antécédents médicaux"
            placeholder="Choisir un antécédent médical..."
            values={medicalList}
            customMap={customMap}
            badgeColorClass="bg-amber-50 border-amber-200 text-amber-900"
            readOnly={readOnly}
            onChangeValues={setMedicalList}
            onSaveCustomOption={handleSaveCustomOption}
          />

          {/* 3. Antécédents chirurgicaux */}
          <CategoryMultiSelect
            categoryKey="surgical"
            label="Antécédents chirurgicaux (opérations)"
            placeholder="Choisir un antécédent chirurgical..."
            values={surgicalList}
            customMap={customMap}
            badgeColorClass="bg-slate-100 border-slate-300 text-slate-800"
            readOnly={readOnly}
            onChangeValues={setSurgicalList}
            onSaveCustomOption={handleSaveCustomOption}
          />

          {/* 4. Pathologies classées */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-2.5">
            <SectionToggleHeader
              title="Pathologies classées (suivi du cabinet)"
              enabled={enablePathologies}
              count={patientPathologies.length}
              readOnly={readOnly}
              onToggle={(next) => {
                setEnablePathologies(next);
                if (!next) setShowPathologyCustom(false);
              }}
            />
            {enablePathologies && !readOnly && (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__AUTRE__") {
                      setShowPathologyCustom(true);
                      return;
                    }
                    if (val) void onTogglePathology(val);
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Classer une pathologie chronique...</option>
                  {availablePathologies.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="__AUTRE__">+ Autre (ajouter une pathologie)...</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowPathologyCustom((v) => !v)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">add_circle</span>
                  <span>+ Autre</span>
                </button>
              </div>
            )}

            {enablePathologies && showPathologyCustom && !readOnly && (
              <div className="p-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={pathologyCustomDraft}
                  onChange={(e) => setPathologyCustomDraft(e.target.value)}
                  placeholder="Nouvelle pathologie (ex: Thyroïdite)..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs focus:border-indigo-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (pathologyCustomDraft.trim()) {
                      void onTogglePathology(pathologyCustomDraft.trim());
                      setPathologyCustomDraft("");
                      setShowPathologyCustom(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            )}

            {enablePathologies && patientPathologies.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {patientPathologies.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-semibold"
                  >
                    <span>{p}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void onTogglePathology(p)}
                        className="opacity-65 hover:opacity-100 hover:text-rose-700 cursor-pointer font-bold"
                        title="Retirer"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 5. Traitements / Médicaments en cours */}
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-900">
                Traitements / Médicaments en cours
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => setHasCurrentMedication(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    !hasCurrentMedication
                      ? "bg-white text-slate-900 border border-slate-300 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Non
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => setHasCurrentMedication(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    hasCurrentMedication
                      ? "bg-amber-600 text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Oui
                </button>
              </div>
            </div>

            {hasCurrentMedication && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200/70">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Médicaments pris actuellement
                  </label>
                  <textarea
                    rows={2}
                    disabled={readOnly}
                    value={currentMedications}
                    onChange={(e) => setCurrentMedications(e.target.value)}
                    placeholder="Ex: Glucophage 1000mg, Amlor 5mg..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Prescrit par
                  </label>
                  <div className="flex gap-2">
                    <select
                      disabled={readOnly}
                      value={
                        prescriberOptions.includes(medicationPrescribedBy)
                          ? medicationPrescribedBy
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__AUTRE__") {
                          setShowPrescriberCustom(true);
                          return;
                        }
                        setMedicationPrescribedBy(val);
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:border-amber-600 focus:outline-none"
                    >
                      <option value="">Choisir le prescripteur...</option>
                      {medicationPrescribedBy && !prescriberOptions.includes(medicationPrescribedBy) && (
                        <option value={medicationPrescribedBy}>{medicationPrescribedBy}</option>
                      )}
                      {prescriberOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      <option value="__AUTRE__">+ Autre...</option>
                    </select>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setShowPrescriberCustom((v) => !v)}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold cursor-pointer shrink-0"
                      >
                        + Autre
                      </button>
                    )}
                  </div>
                  {showPrescriberCustom && !readOnly && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={prescriberCustomDraft}
                        onChange={(e) => setPrescriberCustomDraft(e.target.value)}
                        placeholder="Nouveau prescripteur..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!prescriberCustomDraft.trim()) return;
                          const clean = prescriberCustomDraft.trim();
                          await handleSaveCustomOption("prescribers", clean);
                          setMedicationPrescribedBy(clean);
                          setPrescriberCustomDraft("");
                          setShowPrescriberCustom(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 6. Antécédents familiaux */}
          <CategoryMultiSelect
            categoryKey="family"
            label="Antécédents familiaux"
            placeholder="Choisir un antécédent familial..."
            values={familyList}
            customMap={customMap}
            badgeColorClass="bg-sky-50 border-sky-200 text-sky-900"
            readOnly={readOnly}
            onChangeValues={setFamilyList}
            onSaveCustomOption={handleSaveCustomOption}
          />

          {/* 7. Habitudes de vie & toxiques */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-3">
            <SectionToggleHeader
              title="Habitudes de vie & toxiques"
              enabled={enableHabits}
              readOnly={readOnly}
              onToggle={(next) => {
                setEnableHabits(next);
                if (!next) {
                  setSmoking("Non-fumeur");
                  setAlcohol("Non");
                  setPhysicalActivity("Modérée");
                  setOtherHabitsList([]);
                  setShowSmokingCustom(false);
                }
              }}
            />
            {enableHabits && (
            <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600">Tabac</label>
                <div className="flex gap-1.5">
                  <select
                    disabled={readOnly}
                    value={smoking}
                    onChange={(e) => {
                      if (e.target.value === "__AUTRE__") {
                        setShowSmokingCustom(true);
                        return;
                      }
                      setSmoking(e.target.value);
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    {!smokingOptions.includes(smoking) && smoking && (
                      <option value={smoking}>{smoking}</option>
                    )}
                    {smokingOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__AUTRE__">+ Autre...</option>
                  </select>
                </div>
                {showSmokingCustom && !readOnly && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={smokingCustomDraft}
                      onChange={(e) => setSmokingCustomDraft(e.target.value)}
                      placeholder="Ex: Cigarettes + Chicha"
                      className="flex-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!smokingCustomDraft.trim()) return;
                        const clean = smokingCustomDraft.trim();
                        await handleSaveCustomOption("smoking", clean);
                        setSmoking(clean);
                        setSmokingCustomDraft("");
                        setShowSmokingCustom(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Alcool
                </label>
                <select
                  disabled={readOnly}
                  value={alcohol}
                  onChange={(e) => setAlcohol(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none"
                >
                  <option value="Non">Non</option>
                  <option value="Occasionnel">Occasionnel</option>
                  <option value="Régulier">Régulier</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Activité physique
                </label>
                <select
                  disabled={readOnly}
                  value={physicalActivity}
                  onChange={(e) => setPhysicalActivity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none"
                >
                  <option value="Sédentaire">Sédentaire</option>
                  <option value="Modérée">Modérée</option>
                  <option value="Régulière">Régulière</option>
                </select>
              </div>
            </div>

            <CategoryMultiSelect
              categoryKey="habits"
              label="Autres habitudes / remarques"
              placeholder="Choisir une habitude ou régime..."
              values={otherHabitsList}
              customMap={customMap}
              badgeColorClass="bg-teal-50 border-teal-200 text-teal-900"
              readOnly={readOnly}
              onChangeValues={setOtherHabitsList}
              onSaveCustomOption={handleSaveCustomOption}
            />
            </>
            )}
          </div>

          {/* 8. Gynéco-obstétrique & Grossesse (uniquement si Femme) */}
          {isFemale && (
            <div className="p-4 rounded-xl border border-rose-200/80 bg-rose-50/40 space-y-3">
              <SectionToggleHeader
                title="Gynéco-obstétrique & Grossesse"
                enabled={enableGyneco}
                readOnly={readOnly}
                onToggle={(next) => {
                  setEnableGyneco(next);
                  if (!next) {
                    setPregnant(false);
                    setBreastfeeding(false);
                    setGynecoList([]);
                  }
                }}
              />

              {enableGyneco && (
              <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-white border border-rose-200/70 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Grossesse en cours</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setPregnant(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        !pregnant
                          ? "bg-slate-100 text-slate-800 border border-slate-300"
                          : "text-slate-500"
                      }`}
                    >
                      Non
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setPregnant(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        pregnant ? "bg-rose-600 text-white" : "text-slate-500"
                      }`}
                    >
                      Oui
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white border border-amber-200/70 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Allaitement</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setBreastfeeding(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        !breastfeeding
                          ? "bg-slate-100 text-slate-800 border border-slate-300"
                          : "text-slate-500"
                      }`}
                    >
                      Non
                    </button>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setBreastfeeding(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        breastfeeding ? "bg-amber-600 text-white" : "text-slate-500"
                      }`}
                    >
                      Oui
                    </button>
                  </div>
                </div>
              </div>

              <CategoryMultiSelect
                categoryKey="gyneco"
                label="Antécédents gynéco-obstétricaux"
                placeholder="Choisir un antécédent gynéco-obstétrical..."
                values={gynecoList}
                customMap={customMap}
                badgeColorClass="bg-violet-50 border-violet-200 text-violet-900"
                readOnly={readOnly}
                onChangeValues={setGynecoList}
                onSaveCustomOption={handleSaveCustomOption}
              />
              </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
