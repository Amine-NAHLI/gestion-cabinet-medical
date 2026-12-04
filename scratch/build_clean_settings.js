const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const destFile = path.resolve(__dirname, '../src/app/dashboard/settings/SettingsClient.tsx');
let code = execSync('git show HEAD:src/app/dashboard/settings/SettingsClient.tsx', {
  cwd: path.resolve(__dirname, '..'),
  encoding: 'utf8',
});

// 1. Imports
code = code.replace(
  `import {
  updateClinicSettings,
  updateConsultationFields,
  updatePrescriptionTemplate,
  requestSubscriptionChange,
} from "@/actions/settings";`,
  `import {
  updateClinicSettings,
  updateConsultationFields,
  updatePrescriptionTemplate,
  updatePrescriptionPrintSettings,
  updateSecretaryPermissions,
  requestSubscriptionChange,
} from "@/actions/settings";`
);

// 2. SettingsClientProps initialSettings
code = code.replace(
  `    prescriptionTemplateLayout: PrescriptionTemplateLayout;
    supportWhatsapp?: string;`,
  `    prescriptionTemplateLayout: PrescriptionTemplateLayout;
    prescriptionPaperType?: string | null;
    prescriptionPaperSize?: string | null;
    secretaryPermissions?: {
      showVitals?: boolean;
      showAntecedentsAllergies?: boolean;
      showMedicalNotesDiagnosis?: boolean;
      showPrescriptionsAndTests?: boolean;
      showFullHistory?: boolean;
    } | null;
    supportWhatsapp?: string;`
);

// 3. activeTab type
code = code.replace(
  `const [activeTab, setActiveTab] = useState<"general" | "fields" | "template" | "subscription">("general");`,
  `const [activeTab, setActiveTab] = useState<"general" | "fields" | "template" | "privacy" | "subscription">("general");`
);

// 4. States
code = code.replace(
  `  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);`,
  `  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Préférences impression ordonnances & bilans
  const [paperType, setPaperType] = useState<"full_blank" | "preprinted">(
    initialSettings.prescriptionPaperType === "preprinted" ? "preprinted" : "full_blank"
  );
  const [paperSize, setPaperSize] = useState<"a5" | "a4">(
    initialSettings.prescriptionPaperSize === "a4" ? "a4" : "a5"
  );
  const [isSavingPrintSettings, setIsSavingPrintSettings] = useState(false);

  // Droits et confidentialité secrétariat
  const [secPermissions, setSecPermissions] = useState({
    showVitals: initialSettings.secretaryPermissions?.showVitals ?? true,
    showAntecedentsAllergies: initialSettings.secretaryPermissions?.showAntecedentsAllergies ?? true,
    showMedicalNotesDiagnosis: initialSettings.secretaryPermissions?.showMedicalNotesDiagnosis ?? false,
    showPrescriptionsAndTests: initialSettings.secretaryPermissions?.showPrescriptionsAndTests ?? false,
    showFullHistory: initialSettings.secretaryPermissions?.showFullHistory ?? false,
  });
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);`
);

// 5. Handlers
code = code.replace(
  `  async function handleRemoveTemplate() {
    setTemplateUrl(null);
    setTemplateName(null);
    setLayout(DEFAULT_PRESCRIPTION_LAYOUT);
    setIsLoading(true);
    const res = await updatePrescriptionTemplate({
      templateUrl: null,
      templateName: null,
      layout: DEFAULT_PRESCRIPTION_LAYOUT,
    });
    setIsLoading(false);
    if (res.success) {
      showToast("Modèle standard MonCabinet rétabli");
    }
  }`,
  `  async function handleRemoveTemplate() {
    setTemplateUrl(null);
    setTemplateName(null);
    setLayout(DEFAULT_PRESCRIPTION_LAYOUT);
    setIsLoading(true);
    const res = await updatePrescriptionTemplate({
      templateUrl: null,
      templateName: null,
      layout: DEFAULT_PRESCRIPTION_LAYOUT,
    });
    setIsLoading(false);
    if (res.success) {
      showToast("Modèle standard MonCabinet rétabli");
    }
  }

  async function handleSavePrintSettings() {
    setIsSavingPrintSettings(true);
    try {
      const res = await updatePrescriptionPrintSettings(paperType, paperSize);
      if (res.success) {
        showToast("Format d'impression enregistré avec succès.");
      } else {
        showToast(res.error || "Erreur de sauvegarde.", "error");
      }
    } finally {
      setIsSavingPrintSettings(false);
    }
  }

  async function handleSavePrivacySettings() {
    setIsSavingPrivacy(true);
    try {
      const res = await updateSecretaryPermissions(secPermissions);
      if (res.success) {
        showToast("Droits et confidentialité secrétariat mis à jour.");
      } else {
        showToast(res.error || "Erreur de sauvegarde.", "error");
      }
    } finally {
      setIsSavingPrivacy(false);
    }
  }`
);

// 6. Tab bar button
code = code.replace(
  `            <button
              type="button"
              onClick={() => setActiveTab("template")}
              className={\`flex items-center gap-2 pb-3 px-3 text-xs sm:text-[13px] border-b-2 -mb-px transition cursor-pointer whitespace-nowrap \${
                activeTab === "template"
                  ? "border-slate-900 text-slate-900 font-semibold"
                  : "border-transparent text-slate-500 font-medium hover:text-slate-800"
              }\`}
            >
              <span className="material-symbols-outlined text-[17px]">description</span>
              <span>Template d'ordonnance</span>
              {templateUrl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>`,
  `            <button
              type="button"
              onClick={() => setActiveTab("template")}
              className={\`flex items-center gap-2 pb-3 px-3 text-xs sm:text-[13px] border-b-2 -mb-px transition cursor-pointer whitespace-nowrap \${
                activeTab === "template"
                  ? "border-slate-900 text-slate-900 font-semibold"
                  : "border-transparent text-slate-500 font-medium hover:text-slate-800"
              }\`}
            >
              <span className="material-symbols-outlined text-[17px]">description</span>
              <span>Modèle & Format d'ordonnance</span>
              {templateUrl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("privacy")}
              className={\`flex items-center gap-2 pb-3 px-3 text-xs sm:text-[13px] border-b-2 -mb-px transition cursor-pointer whitespace-nowrap \${
                activeTab === "privacy"
                  ? "border-slate-900 text-slate-900 font-semibold"
                  : "border-transparent text-slate-500 font-medium hover:text-slate-800"
              }\`}
            >
              <span className="material-symbols-outlined text-[17px]">security</span>
              <span>Confidentialité Secrétariat</span>
            </button>`
);

// 7. Format card in Template Tab
const oldTemplateStart = `      {/* ============================================================
          ONGLET 3 : TEMPLATE D'ORDONNANCE (PHOTO OU PDF)
         ============================================================ */}
      {activeTab === "template" && isDoctor && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">`;

const newTemplateStart = `      {/* ============================================================
          ONGLET 3 : TEMPLATE D'ORDONNANCE (PHOTO OU PDF)
         ============================================================ */}
      {activeTab === "template" && isDoctor && (
        <div className="space-y-6">
          {/* CARTE : Choix du papier & Format d'impression (Page Blanche vs Pré-imprimé / A4 vs A5) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-slate-600 text-[18px]">print</span>
                  <span>Format d'impression & Type de papier</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choisissez si vous imprimez sur une page vierge complète ou sur votre papier physique à en-tête.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSavePrintSettings}
                disabled={isSavingPrintSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>{isSavingPrintSettings ? "Enregistrement..." : "Enregistrer ce format"}</span>
                <span className="material-symbols-outlined text-[15px]">check</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Type de papier */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Type de papier d'impression
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaperType("full_blank")}
                    className={\`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between \${
                      paperType === "full_blank"
                        ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                        : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                    }\`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Page Blanche Complète</span>
                      <span className="material-symbols-outlined text-[18px]">
                        {paperType === "full_blank" ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                    </div>
                    <p className={\`text-[11px] mt-1.5 leading-snug \${
                      paperType === "full_blank" ? "text-slate-300" : "text-slate-500"
                    }\`}>
                      Le système imprime l'en-tête officiel, logo, coordonnées, cadre patient et mentions légales.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaperType("preprinted")}
                    className={\`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between \${
                      paperType === "preprinted"
                        ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                        : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                    }\`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Papier Pré-imprimé Cabinet</span>
                      <span className="material-symbols-outlined text-[18px]">
                        {paperType === "preprinted" ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                    </div>
                    <p className={\`text-[11px] mt-1.5 leading-snug \${
                      paperType === "preprinted" ? "text-slate-300" : "text-slate-500"
                    }\`}>
                      Laisse une marge supérieure vierge (5-6 cm) pour insérer votre papier physique à en-tête.
                    </p>
                  </button>
                </div>
              </div>

              {/* Format papier */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Taille du papier (Format)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaperSize("a5")}
                    className={\`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between \${
                      paperSize === "a5"
                        ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                        : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                    }\`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Format A5 (Recommandé)</span>
                      <span className="material-symbols-outlined text-[18px]">
                        {paperSize === "a5" ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                    </div>
                    <p className={\`text-[11px] mt-1.5 leading-snug \${
                      paperSize === "a5" ? "text-slate-300" : "text-slate-500"
                    }\`}>
                      Format compact standard médical (148 × 210 mm). Parfait pour les ordonnances et bilans.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaperSize("a4")}
                    className={\`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between \${
                      paperSize === "a4"
                        ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                        : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                    }\`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Format A4 Standard</span>
                      <span className="material-symbols-outlined text-[18px]">
                        {paperSize === "a4" ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                    </div>
                    <p className={\`text-[11px] mt-1.5 leading-snug \${
                      paperSize === "a4" ? "text-slate-300" : "text-slate-500"
                    }\`}>
                      Format feuille pleine standard (210 × 297 mm) pour imprimante de bureau classique.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">`;

code = code.replace(oldTemplateStart, newTemplateStart);

// 8. Close space-y-6 in template tab and add privacy tab right after
const oldTemplateEnd = `                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Par défaut, MonCabinet utilise une ordonnance officielle propre avec les coordonnées de votre cabinet. Importez une photo ou un PDF à gauche pour utiliser votre propre modèle.
                </p>
              </div>
            )}
          </div>
        </div>
      )}`;

const newTemplateAndPrivacy = `                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Par défaut, MonCabinet utilise une ordonnance officielle propre avec les coordonnées de votre cabinet. Importez une photo ou un PDF à gauche pour utiliser votre propre modèle.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* ============================================================
          ONGLET CONFIDENTIALITÉ SECRÉTARIAT (RÉSERVÉ AU MÉDECIN)
         ============================================================ */}
      {activeTab === "privacy" && isDoctor && (
        <div className="max-w-3xl space-y-5">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[20px]">security</span>
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Confidentialité & Visibilité Secrétariat
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sélectionnez les sections du dossier médical visibles et modifiables par l'assistante à l'accueil.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSavePrivacySettings}
                disabled={isSavingPrivacy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
              >
                <span>{isSavingPrivacy ? "Enregistrement..." : "Enregistrer les autorisations"}</span>
                <span className="material-symbols-outlined text-[15px]">check</span>
              </button>
            </div>

            <div className="space-y-3">
              {[
                {
                  key: "showVitals",
                  title: "Constantes vitales (Tension, Pouls, Température, Poids, Taille, IMC)",
                  desc: "Permet à l'assistante de mesurer, renseigner et consulter les constantes du patient lors de son arrivée en salle d'attente.",
                  icon: "vital_signs",
                },
                {
                  key: "showAntecedentsAllergies",
                  title: "Antécédents médicaux & Allergies connues",
                  desc: "Affiche les alertes d'allergies majeures et antécédents médicaux sur la fiche d'accueil pour vigilance préalable.",
                  icon: "medical_information",
                },
                {
                  key: "showMedicalNotesDiagnosis",
                  title: "Motifs de consultation & Diagnostics cliniques",
                  desc: "Donne accès aux observations et diagnostics formulés par le médecin. À désactiver pour un secret médical strict.",
                  icon: "clinical_notes",
                },
                {
                  key: "showPrescriptionsAndTests",
                  title: "Médicaments prescrits & Bilans ordonnés",
                  desc: "Autorise le secrétariat à voir la liste des médicaments prescrits et les examens biologiques / radiologiques demandés.",
                  icon: "prescriptions",
                },
                {
                  key: "showFullHistory",
                  title: "Historique complet des anciennes consultations",
                  desc: "Permet à l'assistante de parcourir l'historique rétrospectif de l'ensemble des visites passées de chaque patient.",
                  icon: "history",
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={\`p-4 rounded-xl border flex items-start gap-3.5 transition cursor-pointer select-none \${
                    (secPermissions as any)[item.key]
                      ? "bg-slate-50/80 border-slate-300"
                      : "bg-white border-slate-200 hover:bg-slate-50/50"
                  }\`}
                >
                  <input
                    type="checkbox"
                    checked={(secPermissions as any)[item.key]}
                    onChange={(e) =>
                      setSecPermissions({ ...secPermissions, [item.key]: e.target.checked })
                    }
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[16px] text-slate-600">
                        {item.icon}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                  <span
                    className={\`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 \${
                      (secPermissions as any)[item.key]
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-slate-100 text-slate-600 border border-slate-200"
                    }\`}
                  >
                    {(secPermissions as any)[item.key] ? "Visible" : "Masqué"}
                  </span>
                </label>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-amber-700 text-[18px] shrink-0 mt-0.5">
                verified_user
              </span>
              <p className="leading-relaxed">
                <strong>Garantie du secret médical :</strong> Les sections décochées seront immédiatement masquées sur les écrans de votre secrétaire (accueil, salle d'attente et consultation des fiches patients).
              </p>
            </div>
          </div>
        </div>
      )}`;

code = code.replace(oldTemplateEnd, newTemplateAndPrivacy);

fs.writeFileSync(destFile, code, 'utf8');
console.log('Successfully generated clean UTF-8 SettingsClient.tsx from git HEAD!');
