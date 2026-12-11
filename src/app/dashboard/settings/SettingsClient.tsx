"use client";

import { useState, useRef, useEffect } from "react";
import {
  updateClinicSettings,
  updateConsultationFields,
  updatePrescriptionTemplate,
  updatePrescriptionPrintSettings,
  PrescriptionPrintOptions,
  updateSecretaryPermissions,
  updateRetroactiveHandlerRole,
  requestSubscriptionChange,
  changeOwnPassword,
} from "@/actions/settings";
import {
  saveSubstituteSettings,
  deleteSubstituteAccount,
  getSubstituteActivityReport,
  SubstituteConfigData,
  SubstitutePermissions,
  SubstituteActivityReport,
} from "@/actions/substitute";
import {
  ConsultationFieldConfig,
  ConsultationFieldType,
  PrescriptionTemplateLayout,
  DEFAULT_CONSULTATION_FIELDS,
  DEFAULT_PRESCRIPTION_LAYOUT,
} from "@/lib/consultationConfig";
import {
  convertFileToTemplateImage,
  downloadFilledPrescriptionPdf,
} from "@/lib/prescriptionTemplateUtils";
import { motion, AnimatePresence } from "framer-motion";

interface SettingsClientProps {
  role: string;
  isSubstitute?: boolean;
  initialSubstitute?: SubstituteConfigData | null;
  initialSettings: {
    clinicName: string;
    doctorName: string;
    specialty: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    avatarUrl?: string | null;
    bio?: string | null;
    orderNumber: string | null;
    taxId: string | null;
    defaultFee: string | null;
    retroactiveHandlerRole?: string | null;
    consultationFields: ConsultationFieldConfig[];
    prescriptionTemplateUrl: string | null;
    prescriptionTemplateName: string | null;
    prescriptionTemplateLayout: PrescriptionTemplateLayout;
    prescriptionPaperType?: string | null;
    prescriptionPaperSize?: string | null;
    prescriptionPrintOptions?: PrescriptionPrintOptions | null;
    secretaryPermissions?: {
      showVitals?: boolean;
      showAntecedentsAllergies?: boolean;
      showMedicalNotesDiagnosis?: boolean;
      showPrescriptionsAndTests?: boolean;
      showFullHistory?: boolean;
      canAccessQueue?: boolean;
      canAccessPayments?: boolean;
      canAccessAppointments?: boolean;
      canAccessDirectory?: boolean;
      canAccessStats?: boolean;
      canAccessSettings?: boolean;
    } | null;
    supportWhatsapp?: string;
    supportWhatsappMessage?: string;
    supportEmail?: string;
    subscription?: {
      plan: string;
      billingCycle: string;
      planPrice: number;
      subscriptionExpiresAt: string | null;
      subscriptionStatus: string;
      daysRemaining: number;
      pendingPlanChange?: any;
    };
  };
}

const FIELD_TYPE_LABELS: Record<ConsultationFieldType, string> = {
  text: "Texte court",
  textarea: "Texte long",
  number: "Nombre",
  select: "Liste de choix",
  checkbox: "Oui / Non",
  date: "Date",
};

export default function SettingsClient({
  role,
  isSubstitute = false,
  initialSubstitute,
  initialSettings,
}: SettingsClientProps) {
  const isDoctor = role === "doctor" && !isSubstitute;
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState("");
  const [isChangingOwnPwd, setIsChangingOwnPwd] = useState(false);

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPasswordInput.trim().length < 6) {
      showToast("Le nouveau mot de passe doit contenir au moins 6 caractères.", "error");
      return;
    }
    if (newPasswordInput.trim() !== confirmNewPasswordInput.trim()) {
      showToast("Les deux mots de passe ne correspondent pas.", "error");
      return;
    }
    setIsChangingOwnPwd(true);
    try {
      const res = await changeOwnPassword({
        currentPassword: currentPasswordInput,
        newPassword: newPasswordInput.trim(),
      });
      if (res.success) {
        setCurrentPasswordInput("");
        setNewPasswordInput("");
        setConfirmNewPasswordInput("");
        showToast("Votre mot de passe a été modifié avec succès.");
      } else {
        showToast(res.error || "Erreur lors de la modification.", "error");
      }
    } finally {
      setIsChangingOwnPwd(false);
    }
  }
  const [activeTab, setActiveTab] = useState<"general" | "fields" | "template" | "privacy" | "substitute" | "subscription">("general");
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Configuration Médecin Remplaçant
  const [subEnabled, setSubEnabled] = useState<boolean>(Boolean(initialSubstitute?.enabled));
  const [subName, setSubName] = useState<string>(initialSubstitute?.name || "");
  const [subEmail, setSubEmail] = useState<string>(initialSubstitute?.email || "");
  const [subPassword, setSubPassword] = useState<string>("");
  const [subStartDate, setSubStartDate] = useState<string>(initialSubstitute?.startDate || "");
  const [subEndDate, setSubEndDate] = useState<string>(initialSubstitute?.endDate || "");
  const [subPerms, setSubPerms] = useState<SubstitutePermissions>(
    initialSubstitute?.permissions || {
      canConsult: true,
      canAccessAppointments: true,
      historyScope: "all",
      statsScope: "none",
      canViewHistory: true,
      canViewStats: false,
      canEditPatientClinical: true,
    }
  );
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const [hasSavedSubstitute, setHasSavedSubstitute] = useState<boolean>(
    Boolean(initialSubstitute?.hasExistingAccount)
  );
  const [subReport, setSubReport] = useState<SubstituteActivityReport | null>(null);
  const [isLoadingSubReport, setIsLoadingSubReport] = useState(false);

  const loadSubstituteReport = async () => {
    setIsLoadingSubReport(true);
    try {
      const report = await getSubstituteActivityReport();
      setSubReport(report);
    } finally {
      setIsLoadingSubReport(false);
    }
  };

  useEffect(() => {
    if (activeTab === "substitute" && hasSavedSubstitute && !subReport) {
      loadSubstituteReport();
    }
  }, [activeTab, hasSavedSubstitute]);

  async function handleSaveSubstitute() {
    setIsSavingSub(true);
    try {
      const res = await saveSubstituteSettings({
        enabled: subEnabled,
        name: subName,
        email: subEmail,
        password: subPassword || undefined,
        startDate: subStartDate,
        endDate: subEndDate,
        permissions: subPerms,
      });
      if (res.success) {
        setSubPassword("");
        setHasSavedSubstitute(true);
        showToast(
          subEnabled
            ? "Accès Médecin Remplaçant enregistré et activé."
            : "Accès Médecin Remplaçant désactivé."
        );
      } else {
        showToast(res.error || "Erreur lors de la sauvegarde.", "error");
      }
    } finally {
      setIsSavingSub(false);
    }
  }

  async function handleDeleteSubstitute() {
    if (
      !confirm(
        "Supprimer ce compte remplaçant ? Il ne pourra plus se connecter, mais l'historique de ses consultations passées reste conservé. Vous pourrez ensuite enregistrer un nouveau remplaçant."
      )
    ) {
      return;
    }
    setIsDeletingSub(true);
    try {
      const res = await deleteSubstituteAccount();
      if (res.success) {
        setHasSavedSubstitute(false);
        setSubEnabled(false);
        setSubName("");
        setSubEmail("");
        setSubPassword("");
        setSubStartDate("");
        setSubEndDate("");
        setSubReport(null);
        showToast("Compte remplaçant supprimé. Vous pouvez en créer un nouveau.");
      } else {
        showToast(res.error || "Erreur lors de la suppression.", "error");
      }
    } finally {
      setIsDeletingSub(false);
    }
  }

  // Préférences impression ordonnances & bilans
  const [paperType, setPaperType] = useState<"blank_pure" | "custom_template">(
    initialSettings.prescriptionPaperType === "blank_pure"
      ? "blank_pure"
      : initialSettings.prescriptionTemplateUrl
      ? "custom_template"
      : "blank_pure"
  );
  const [paperSize, setPaperSize] = useState<"a5" | "a4">(
    initialSettings.prescriptionPaperSize === "a4" ? "a4" : "a5"
  );
  const [printOptions, setPrintOptions] = useState<PrescriptionPrintOptions>({
    showPatientInfo: initialSettings.prescriptionPrintOptions?.showPatientInfo ?? true,
    showDateCity: initialSettings.prescriptionPrintOptions?.showDateCity ?? true,
    showVitals: initialSettings.prescriptionPrintOptions?.showVitals ?? false,
    showSymptoms: initialSettings.prescriptionPrintOptions?.showSymptoms ?? false,
    showMedicines: initialSettings.prescriptionPrintOptions?.showMedicines ?? true,
    showBiologicalTests: initialSettings.prescriptionPrintOptions?.showBiologicalTests ?? true,
    showRadiologicalTests: initialSettings.prescriptionPrintOptions?.showRadiologicalTests ?? true,
    showDiagnosis: initialSettings.prescriptionPrintOptions?.showDiagnosis ?? false,
    showNotes: initialSettings.prescriptionPrintOptions?.showNotes ?? false,
    showSignatureBox: initialSettings.prescriptionPrintOptions?.showSignatureBox ?? true,
  });
  const [isSavingPrintSettings, setIsSavingPrintSettings] = useState(false);

  // Droits et confidentialité secrétariat
  const [retroactiveHandlerRole, setRetroactiveHandlerRole] = useState<"doctor" | "assistant">(
    initialSettings?.retroactiveHandlerRole === "assistant" ? "assistant" : "doctor"
  );
  const [secPermissions, setSecPermissions] = useState({
    showVitals: initialSettings.secretaryPermissions?.showVitals ?? true,
    showAntecedentsAllergies: initialSettings.secretaryPermissions?.showAntecedentsAllergies ?? true,
    showMedicalNotesDiagnosis: initialSettings.secretaryPermissions?.showMedicalNotesDiagnosis ?? false,
    showPrescriptionsAndTests: initialSettings.secretaryPermissions?.showPrescriptionsAndTests ?? false,
    showFullHistory: initialSettings.secretaryPermissions?.showFullHistory ?? false,
    canAccessQueue: initialSettings.secretaryPermissions?.canAccessQueue ?? true,
    canAccessPayments: initialSettings.secretaryPermissions?.canAccessPayments ?? true,
    canAccessAppointments: initialSettings.secretaryPermissions?.canAccessAppointments ?? true,
    canAccessDirectory: initialSettings.secretaryPermissions?.canAccessDirectory ?? false,
    canAccessStats: initialSettings.secretaryPermissions?.canAccessStats ?? false,
    canAccessSettings: initialSettings.secretaryPermissions?.canAccessSettings ?? true,
  });
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  // Gestion du changement de formule
  const [changePlan, setChangePlan] = useState<"standard" | "pro">(
    initialSettings.subscription?.plan === "standard" ? "pro" : "standard"
  );
  const [changeCycle, setChangeCycle] = useState<"monthly" | "quarterly" | "yearly">(
    (initialSettings.subscription?.billingCycle as any) || "monthly"
  );
  const [isSubmittingChange, setIsSubmittingChange] = useState(false);
  const [pendingPlanData, setPendingPlanData] = useState<any>(
    initialSettings.subscription?.pendingPlanChange || null
  );

  const [fields, setFields] = useState<ConsultationFieldConfig[]>(
    initialSettings.consultationFields?.length > 0
      ? initialSettings.consultationFields
      : DEFAULT_CONSULTATION_FIELDS
  );
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newField, setNewField] = useState<{
    label: string;
    type: ConsultationFieldType;
    section: "vitals" | "clinical";
    unit: string;
    placeholder: string;
    optionsText: string;
    required: boolean;
  }>({
    label: "",
    type: "text",
    section: "clinical",
    unit: "",
    placeholder: "",
    optionsText: "",
    required: false,
  });

  const [templateUrl, setTemplateUrl] = useState<string | null>(
    initialSettings.prescriptionTemplateUrl || null
  );
  const [templateName, setTemplateName] = useState<string | null>(
    initialSettings.prescriptionTemplateName || null
  );
  const [layout, setLayout] = useState<PrescriptionTemplateLayout>(
    initialSettings.prescriptionTemplateLayout || DEFAULT_PRESCRIPTION_LAYOUT
  );
  const [isConvertingFile, setIsConvertingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Profil praticien (Avatar & Bio)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialSettings.avatarUrl || null);
  const [bio, setBio] = useState<string>(initialSettings.bio || "");
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Veuillez sélectionner un fichier image (PNG, JPG, WEBP).", "error");
      return;
    }
    setIsProcessingAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 320;
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          const canvas = document.createElement("canvas");
          canvas.width = Math.min(minDim, maxDim);
          canvas.height = Math.min(minDim, maxDim);
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/webp", 0.88);
            setAvatarUrl(dataUrl);
            showToast("Photo sélectionnée (cliquez sur Enregistrer pour valider)");
          }
          setIsProcessingAvatar(false);
        };
        img.onerror = () => {
          setIsProcessingAvatar(false);
          showToast("Erreur lors du traitement de l'image.", "error");
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    } catch {
      setIsProcessingAvatar(false);
      showToast("Impossible de lire l'image.", "error");
    }
  }

  function showToast(msg: string, type: "success" | "error" = "success") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }

  async function handleSaveGeneral(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const res = await updateClinicSettings(formData);
    setIsLoading(false);
    if (res.success) {
      showToast("Coordonnées du cabinet enregistrées");
    } else {
      showToast(res.error || "Erreur lors de la sauvegarde.", "error");
    }
  }

  function handleAddField(e: React.FormEvent) {
    e.preventDefault();
    if (!newField.label.trim()) {
      showToast("Veuillez saisir un nom pour cette case.", "error");
      return;
    }

    const parsedOptions =
      newField.type === "select"
        ? newField.optionsText
            .split(/[\n,]/)
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;

    if (newField.type === "select" && (!parsedOptions || parsedOptions.length < 2)) {
      showToast("Ajoutez au moins 2 choix séparés par des virgules.", "error");
      return;
    }

    const created: ConsultationFieldConfig = {
      id: `custom_${Date.now()}`,
      label: newField.label.trim(),
      type: newField.type,
      section: newField.section,
      unit: newField.unit.trim() || undefined,
      placeholder: newField.placeholder.trim() || undefined,
      options: parsedOptions,
      required: newField.required,
    };

    setFields((prev) => [...prev, created]);
    setNewField({
      label: "",
      type: "text",
      section: "clinical",
      unit: "",
      placeholder: "",
      optionsText: "",
      required: false,
    });
    setShowAddForm(false);
    showToast(`Case « ${created.label} » ajoutée — pensez à enregistrer.`);
  }

  function handleUpdateField(id: string, patch: Partial<ConsultationFieldConfig>) {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }

  function handleDeleteField(id: string) {
    if (fields.length <= 1) {
      showToast("Conservez au moins une case dans la fiche.", "error");
      return;
    }
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (editingFieldId === id) setEditingFieldId(null);
  }

  function handleMoveField(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  }

  async function handleSaveFields() {
    setIsLoading(true);
    const res = await updateConsultationFields(fields);
    setIsLoading(false);
    if (res.success) {
      setEditingFieldId(null);
      showToast("Cases de consultation enregistrées");
    } else {
      showToast(res.error || "Erreur lors de l'enregistrement.", "error");
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsConvertingFile(true);
    try {
      const dataUrl = await convertFileToTemplateImage(file);
      setTemplateUrl(dataUrl);
      setTemplateName(file.name);
      showToast(`Modèle « ${file.name} » importé — ajustez puis enregistrez.`);
    } catch (err: any) {
      showToast(err?.message || "Impossible de traiter ce fichier.", "error");
    } finally {
      setIsConvertingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSaveTemplate() {
    setIsLoading(true);
    const res = await updatePrescriptionTemplate({
      templateUrl,
      templateName,
      layout,
    });
    setIsLoading(false);
    if (res.success) {
      showToast("Template d'ordonnance enregistré");
    } else {
      showToast(res.error || "Erreur lors de la sauvegarde.", "error");
    }
  }

  async function handleRemoveTemplate() {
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
      const [res, layoutRes] = await Promise.all([
        updatePrescriptionPrintSettings(paperType, paperSize, printOptions),
        updatePrescriptionTemplate({ templateUrl, templateName, layout }),
      ]);
      if (res.success && layoutRes.success) {
        showToast("Format, contenu et positionnement enregistrés avec succès.");
      } else {
        showToast(res.error || layoutRes.error || "Erreur de sauvegarde.", "error");
      }
    } finally {
      setIsSavingPrintSettings(false);
    }
  }

  async function handleSavePrivacySettings() {
    setIsSavingPrivacy(true);
    try {
      const [res, resRetro] = await Promise.all([
        updateSecretaryPermissions(secPermissions),
        updateRetroactiveHandlerRole(retroactiveHandlerRole),
      ]);
      if (res.success && resRetro.success) {
        showToast("Droits et confidentialité secrétariat mis à jour.");
      } else {
        showToast(res.error || resRetro.error || "Erreur de sauvegarde.", "error");
      }
    } finally {
      setIsSavingPrivacy(false);
    }
  }

  function handleTestDownloadPdf() {
    downloadFilledPrescriptionPdf({
      patient: {
        firstName: "Ahmed",
        lastName: "Benali",
        age: 42,
        cin: "BE123456",
        mutuelle: "CNSS",
      },
      medicines: [
        {
          name: "AMOXICILLINE 1G CP",
          instructions: "1 comprimé matin et soir pendant 7 jours après les repas",
        },
        {
          name: "DOLIPRANE 1000MG CP",
          instructions: "1 comprimé en cas de douleur ou fièvre (max 3/jour)",
        },
      ],
      date: new Date(),
      settings: {
        ...initialSettings,
        prescriptionTemplateUrl: templateUrl,
        prescriptionTemplateLayout: layout,
      },
    });
  }

  const cleanWhatsappNumber = (initialSettings.supportWhatsapp || "+212600000000").replace(/[^0-9]/g, "");
  const whatsappUrl = `https://wa.me/${cleanWhatsappNumber}?text=${encodeURIComponent(
    initialSettings.supportWhatsappMessage || "Bonjour, je vous contacte concernant l'abonnement de mon cabinet MonCabinet."
  )}`;

  const calculatedChangePrice =
    changePlan === "standard"
      ? changeCycle === "yearly"
        ? 1900
        : changeCycle === "quarterly"
        ? 550
        : 200
      : changeCycle === "yearly"
      ? 2500
      : changeCycle === "quarterly"
      ? 700
      : 250;

  const handleRequestPlanChange = async () => {
    setIsSubmittingChange(true);
    try {
      const res = await requestSubscriptionChange({ plan: changePlan, cycle: changeCycle });
      if (res?.error) {
        showToast(res.error, "error");
      } else {
        showToast("Demande de modification transmise avec succès à l'administration !");
        setPendingPlanData({
          requestedPlan: changePlan,
          requestedCycle: changeCycle,
          requestedPrice: calculatedChangePrice,
          status: "pending",
        });
      }
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de la demande.", "error");
    } finally {
      setIsSubmittingChange(false);
    }
  };

  const demoDateStr = new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 transition";

  return (
    <div className="space-y-6">
      {/* Toast discret */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-xl text-xs font-medium flex items-center gap-2 border border-slate-700 ${
              toast.type === "error" ? "bg-red-600 text-white" : "bg-slate-900 text-white"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {toast.type === "error" ? "error" : "check_circle"}
            </span>
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Disposition moderne en 2 colonnes : Menu latéral compact + Grande zone de contenu aérée */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Barre de navigation latérale compacte des paramètres */}
        <aside className="w-full lg:w-52 shrink-0 lg:sticky lg:top-6">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-2.5 space-y-3.5">
            {/* Groupe 1 : Cabinet & Compte */}
            <div className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Cabinet
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("general")}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                  activeTab === "general"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[17px] shrink-0 ${
                    activeTab === "general" ? "text-white" : "text-slate-500"
                  }`}
                >
                  business
                </span>
                <span className="text-xs font-semibold truncate">
                  {isDoctor ? "Profil & Coordonnées" : "Sécurité"}
                </span>
              </button>
            </div>

            {isDoctor && (
              <>
                {/* Groupe 2 : Pratique Clinique */}
                <div className="space-y-0.5">
                  <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Pratique
                  </p>

                  <button
                    type="button"
                    onClick={() => setActiveTab("fields")}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      activeTab === "fields"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[17px] shrink-0 ${
                          activeTab === "fields" ? "text-white" : "text-slate-500"
                        }`}
                      >
                        dynamic_form
                      </span>
                      <span className="text-xs font-semibold truncate">Consultation</span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                        activeTab === "fields"
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {fields.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("template")}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      activeTab === "template"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[17px] shrink-0 ${
                          activeTab === "template" ? "text-white" : "text-slate-500"
                        }`}
                      >
                        description
                      </span>
                      <span className="text-xs font-semibold truncate">Ordonnances</span>
                    </div>
                    {templateUrl && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    )}
                  </button>
                </div>

                {/* Groupe 3 : Équipe & Accès */}
                <div className="space-y-0.5">
                  <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Équipe
                  </p>

                  <button
                    type="button"
                    onClick={() => setActiveTab("privacy")}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      activeTab === "privacy"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[17px] shrink-0 ${
                        activeTab === "privacy" ? "text-white" : "text-slate-500"
                      }`}
                    >
                      security
                    </span>
                    <span className="text-xs font-semibold truncate">Secrétariat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("substitute")}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      activeTab === "substitute"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[17px] shrink-0 ${
                          activeTab === "substitute" ? "text-white" : "text-slate-500"
                        }`}
                      >
                        badge
                      </span>
                      <span className="text-xs font-semibold truncate">Remplaçant</span>
                    </div>
                    {subEnabled && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    )}
                  </button>
                </div>

                {/* Groupe 4 : Abonnement */}
                <div className="space-y-0.5">
                  <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Offre
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("subscription")}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      activeTab === "subscription"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[17px] shrink-0 ${
                          activeTab === "subscription" ? "text-white" : "text-slate-500"
                        }`}
                      >
                        verified
                      </span>
                      <span className="text-xs font-semibold truncate">Abonnement</span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                        activeTab === "subscription"
                          ? "bg-white/20 text-white"
                          : initialSettings.subscription?.plan === "standard"
                          ? "bg-sky-100 text-sky-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {initialSettings.subscription?.plan === "standard" ? "Std" : "Pro"}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Zone principale de contenu */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* En-tête contextuel de la section active */}
          <div className="bg-white rounded-2xl border border-slate-200/90 px-5 sm:px-6 py-4 shadow-2xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  {activeTab === "general"
                    ? "business"
                    : activeTab === "fields"
                    ? "dynamic_form"
                    : activeTab === "template"
                    ? "description"
                    : activeTab === "privacy"
                    ? "security"
                    : activeTab === "substitute"
                    ? "badge"
                    : "verified"}
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {activeTab === "general"
                    ? isDoctor
                      ? "Profil, Coordonnées & Sécurité"
                      : "Sécurité de votre compte"
                    : activeTab === "fields"
                    ? "Constructeur de la Fiche Consultation"
                    : activeTab === "template"
                    ? "Modèle & Format d'Ordonnance"
                    : activeTab === "privacy"
                    ? "Confidentialité Secrétariat & Rattrapage"
                    : activeTab === "substitute"
                    ? "Médecin Remplaçant"
                    : "Mon Abonnement & Archives"}
                </h2>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {activeTab === "general"
                    ? isDoctor
                      ? "Informations affichées sur vos documents médicaux, tarif par défaut et mot de passe."
                      : "Modifiez votre mot de passe personnel en toute sécurité."
                    : activeTab === "fields"
                    ? "Personnalisez les constantes vitales et les rubriques de votre examen clinique."
                    : activeTab === "template"
                    ? "Configurez votre papier à en-tête, modèle image/PDF et options d'impression."
                    : activeTab === "privacy"
                    ? "Contrôlez les accès de votre assistante et le traitement des dossiers antérieurs."
                    : activeTab === "substitute"
                    ? "Créez un accès temporaire limité et filtré pour votre confrère remplaçant."
                    : "Consultez votre formule active, son échéance et vos options d'archivage."}
                </p>
              </div>
            </div>
          </div>

      {/* ============================================================
          ONGLET 1 : COORDONNÉES DU CABINET & PROFIL
         ============================================================ */}
      {activeTab === "general" && isDoctor && (
        <form
          onSubmit={handleSaveGeneral}
          className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] divide-y divide-slate-200/80"
        >
          {/* Section Profil Praticien (Avatar & Bio) */}
          <div className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Photo de profil & Présentation</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Visible par vos confrères sur la communauté médicale et la messagerie privée.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pt-1">
              <div className="relative group shrink-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-slate-200 bg-slate-100 flex items-center justify-center shadow-xs">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Photo du médecin"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-slate-400 text-3xl font-bold uppercase">
                      {initialSettings.doctorName?.replace(/^Dr\.?\s*/i, "")?.[0] || "M"}
                    </span>
                  )}
                </div>
                {isProcessingAvatar && (
                  <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center">
                    <span className="material-symbols-outlined text-white animate-spin text-xl">
                      progress_activity
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 flex-1 text-center sm:text-left">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
                <input type="hidden" name="avatarUrl" value={avatarUrl || ""} />

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={isProcessingAvatar}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-500">
                      photo_camera
                    </span>
                    <span>{avatarUrl ? "Changer la photo" : "Ajouter une photo"}</span>
                  </button>

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/50 hover:bg-red-50 text-xs font-semibold text-red-600 inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Formats acceptés : JPG, PNG, WEBP. Recadré automatiquement au format carré.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Présentation / Biographie confraternelle
              </label>
              <textarea
                name="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={3}
                placeholder="Ex : Médecin spécialiste, disponible pour avis confraternels et prises en charge coordonnées..."
                className={`${inputCls} resize-none`}
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Présentez succinctement vos diplômes, expertises ou sur-spécialités à vos confrères.
              </p>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Identité du praticien</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Affichée sur les quittances et sur le modèle d'ordonnance standard.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nom du médecin *
                </label>
                <input
                  type="text"
                  name="doctorName"
                  defaultValue={initialSettings.doctorName}
                  required
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Spécialité médicale *
                </label>
                <input
                  type="text"
                  name="specialty"
                  defaultValue={initialSettings.specialty}
                  required
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nom du cabinet *
                </label>
                <input
                  type="text"
                  name="clinicName"
                  defaultValue={initialSettings.clinicName}
                  required
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Coordonnées & facturation</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Contacts, adresse, identifiants professionnels et tarif par défaut.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone *</label>
                <input
                  type="text"
                  name="phone"
                  defaultValue={initialSettings.phone}
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  name="email"
                  defaultValue={initialSettings.email}
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Adresse *</label>
                <input
                  type="text"
                  name="address"
                  defaultValue={initialSettings.address}
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ville *</label>
                <input
                  type="text"
                  name="city"
                  defaultValue={initialSettings.city}
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  INPE / N° Ordre
                </label>
                <input
                  type="text"
                  name="orderNumber"
                  defaultValue={initialSettings.orderNumber || ""}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Identifiants fiscaux (ICE / IF)
                </label>
                <input
                  type="text"
                  name="taxId"
                  defaultValue={initialSettings.taxId || ""}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tarif consultation par défaut (DH)
                </label>
                <input
                  type="number"
                  step="10"
                  name="defaultFee"
                  defaultValue={
                    initialSettings.defaultFee ? String(parseFloat(initialSettings.defaultFee)) : "250"
                  }
                  className={`${inputCls} tabular-nums font-semibold`}
                />
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 bg-slate-50/70 flex justify-end rounded-b-xl">
            {isDoctor ? (
              <button
                type="submit"
                disabled={isLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>{isLoading ? "Enregistrement..." : "Enregistrer"}</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500 font-medium">
                Ces informations sont gérées par le médecin titulaire (lecture seule).
              </span>
            )}
          </div>
        </form>
      )}

      {/* Carte Sécurité & Mot de passe accessible à TOUS les comptes (Médecin, Assistante, Remplaçant) */}
      {activeTab === "general" && (
        <form
          onSubmit={handleChangeOwnPassword}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-xs divide-y divide-slate-200/80"
        >
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">lock_reset</span>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Sécurité &amp; Mot de passe
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Modifiez votre mot de passe personnel à tout moment.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mot de passe actuel *
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nouveau mot de passe *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  readOnly
                  onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Minimum 6 caractères"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirmer le nouveau mot de passe *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  readOnly
                  onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
                  value={confirmNewPasswordInput}
                  onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                  placeholder="Retapez le mot de passe"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 bg-slate-50/70 flex justify-end rounded-b-xl">
            <button
              type="submit"
              disabled={isChangingOwnPwd}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">key</span>
              <span>{isChangingOwnPwd ? "Modification..." : "Mettre à jour mon mot de passe"}</span>
            </button>
          </div>
        </form>
      )}

      {/* ============================================================
          ONGLET 2 : CONSTRUCTEUR DE CASES FICHE CONSULTATION
         ============================================================ */}
      {activeTab === "fields" && isDoctor && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cases de la fiche consultation ({fields.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Modifiez l'ordre, supprimez ou ajoutez des champs adaptés à votre spécialité.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer self-start sm:self-center"
            >
              <span className="material-symbols-outlined text-[16px]">
                {showAddForm ? "close" : "add"}
              </span>
              <span>{showAddForm ? "Fermer" : "Ajouter une case"}</span>
            </button>
          </div>

          {/* Formulaire d'ajout */}
          <AnimatePresence>
            {showAddForm && (
              <motion.form
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onSubmit={handleAddField}
                className="p-5 bg-slate-50 border-b border-slate-200/80 space-y-4"
              >
                <p className="text-xs font-semibold text-slate-900">Nouvelle case</p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Nom *</label>
                    <input
                      type="text"
                      required
                      value={newField.label}
                      onChange={(e) => setNewField((p) => ({ ...p, label: e.target.value }))}
                      placeholder="Ex: Glycémie, Douleur..."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                    <select
                      value={newField.type}
                      onChange={(e) =>
                        setNewField((p) => ({
                          ...p,
                          type: e.target.value as ConsultationFieldType,
                        }))
                      }
                      className={inputCls}
                    >
                      <option value="text">Texte court</option>
                      <option value="textarea">Texte long</option>
                      <option value="number">Nombre / Mesure</option>
                      <option value="select">Liste de sélection</option>
                      <option value="checkbox">Case Oui / Non</option>
                      <option value="date">Date</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Section</label>
                    <select
                      value={newField.section}
                      onChange={(e) =>
                        setNewField((p) => ({
                          ...p,
                          section: e.target.value as "vitals" | "clinical",
                        }))
                      }
                      className={inputCls}
                    >
                      <option value="vitals">Constantes & mesures</option>
                      <option value="clinical">Examen clinique</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(newField.type === "number" || newField.type === "text") && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Unité (optionnel)
                      </label>
                      <input
                        type="text"
                        value={newField.unit}
                        onChange={(e) => setNewField((p) => ({ ...p, unit: e.target.value }))}
                        placeholder="Ex: g/L, %, mmHg"
                        className={inputCls}
                      />
                    </div>
                  )}

                  {newField.type === "select" && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Choix de la liste (séparés par des virgules) *
                      </label>
                      <input
                        type="text"
                        required
                        value={newField.optionsText}
                        onChange={(e) =>
                          setNewField((p) => ({ ...p, optionsText: e.target.value }))
                        }
                        placeholder="Ex: Léger, Modéré, Sévère"
                        className={inputCls}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newField.required}
                      onChange={(e) => setNewField((p) => ({ ...p, required: e.target.checked }))}
                      className="w-4 h-4 rounded text-slate-900"
                    />
                    <span>Champ obligatoire</span>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                  >
                    Ajouter à la liste
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Liste propre en lignes séparées */}
          <div className="divide-y divide-slate-100">
            {fields.map((field, index) => {
              const isEditing = editingFieldId === field.id;

              return (
                <div key={field.id} className={isEditing ? "bg-slate-50/70 p-4 sm:px-5" : "px-4 sm:px-5 py-3.5 hover:bg-slate-50/50 transition"}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveField(index, -1)}
                          disabled={index === 0}
                          className="w-6 h-6 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-800 flex items-center justify-center disabled:opacity-25 cursor-pointer"
                          title="Monter"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveField(index, 1)}
                          disabled={index === fields.length - 1}
                          className="w-6 h-6 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-800 flex items-center justify-center disabled:opacity-25 cursor-pointer"
                          title="Descendre"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                        </button>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {field.label}
                            {field.unit ? <span className="text-slate-400"> ({field.unit})</span> : ""}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                            {FIELD_TYPE_LABELS[field.type]}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            • {field.section === "vitals" ? "Constantes" : "Examen"}
                          </span>
                          {field.required && (
                            <span className="text-[11px] text-red-600 font-medium">• Obligatoire</span>
                          )}
                        </div>
                        {field.type === "select" && field.options && field.options.length > 0 && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            Choix : {field.options.join(", ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingFieldId(isEditing ? null : field.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        {isEditing ? "Terminer" : "Modifier"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteField(field.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                        title="Supprimer"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-4 pt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">Nom</label>
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => handleUpdateField(field.id, { label: e.target.value })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">Type</label>
                        <select
                          value={field.type}
                          onChange={(e) =>
                            handleUpdateField(field.id, {
                              type: e.target.value as ConsultationFieldType,
                              options:
                                e.target.value === "select" && (!field.options || field.options.length === 0)
                                  ? ["Option 1", "Option 2"]
                                  : field.options,
                            })
                          }
                          className={inputCls}
                        >
                          <option value="text">Texte court</option>
                          <option value="textarea">Texte long</option>
                          <option value="number">Nombre</option>
                          <option value="select">Liste de choix</option>
                          <option value="checkbox">Oui / Non</option>
                          <option value="date">Date</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">Section</label>
                        <select
                          value={field.section}
                          onChange={(e) =>
                            handleUpdateField(field.id, {
                              section: e.target.value as "vitals" | "clinical",
                            })
                          }
                          className={inputCls}
                        >
                          <option value="vitals">Constantes & mesures</option>
                          <option value="clinical">Examen clinique</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">Unité</label>
                        <input
                          type="text"
                          value={field.unit || ""}
                          onChange={(e) => handleUpdateField(field.id, { unit: e.target.value })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">Exemple (placeholder)</label>
                        <input
                          type="text"
                          value={field.placeholder || ""}
                          onChange={(e) =>
                            handleUpdateField(field.id, { placeholder: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(field.required)}
                            onChange={(e) =>
                              handleUpdateField(field.id, { required: e.target.checked })
                            }
                            className="w-4 h-4 rounded text-slate-900"
                          />
                          <span>Obligatoire</span>
                        </label>
                      </div>
                      {field.type === "select" && (
                        <div className="sm:col-span-3">
                          <label className="block font-medium text-slate-600 mb-1">
                            Choix de la liste (séparés par des virgules)
                          </label>
                          <input
                            type="text"
                            value={(field.options || []).join(", ")}
                            onChange={(e) =>
                              handleUpdateField(field.id, {
                                options: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            className={inputCls}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setFields(DEFAULT_CONSULTATION_FIELDS);
                setEditingFieldId(null);
                showToast("Cases par défaut rétablies — cliquez sur Enregistrer.");
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium transition cursor-pointer"
            >
              Rétablir par défaut
            </button>

            <button
              type="button"
              onClick={handleSaveFields}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              <span>{isLoading ? "Enregistrement..." : "Enregistrer mes cases"}</span>
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <span>{isSavingPrintSettings ? "Enregistrement..." : "Enregistrer ce format"}</span>
                <span className="material-symbols-outlined text-[15px]">check</span>
              </button>
            </div>

            <div className="space-y-4">
              {/* Type de papier (2 choix épurés : Page Blanche ou Modèle Personnalisé) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaperType("blank_pure")}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    paperType === "blank_pure"
                      ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                      : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Page Blanche Sans En-tête</span>
                    <span className="material-symbols-outlined text-[18px]">
                      {paperType === "blank_pure" ? "radio_button_checked" : "radio_button_unchecked"}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-1 leading-snug ${
                    paperType === "blank_pure" ? "text-slate-300" : "text-slate-500"
                  }`}>
                    Feuille complètement blanche. Seuls les éléments cochés ci-dessous sont imprimés à la position choisie.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaperType("custom_template")}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    paperType === "custom_template"
                      ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                      : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Mon Modèle Personnalisé</span>
                    <span className="material-symbols-outlined text-[18px]">
                      {paperType === "custom_template" ? "radio_button_checked" : "radio_button_unchecked"}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-1 leading-snug ${
                    paperType === "custom_template" ? "text-slate-300" : "text-slate-500"
                  }`}>
                    Importez votre propre modèle (Photo ou PDF) et positionnez le texte dessus.
                  </p>
                </button>
              </div>

              {/* Format papier (compact) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs font-bold text-slate-800">Format du papier</span>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setPaperSize("a5")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      paperSize === "a5"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    A5 (148 × 210 mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperSize("a4")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      paperSize === "a4"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    A4 (210 × 297 mm)
                  </button>
                </div>
              </div>

              {/* Sélection complète des informations d'examen à afficher */}
              <div className="pt-3.5 border-t border-slate-100 space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Informations de l&apos;examen &amp; de l&apos;ordonnance à afficher
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Choisissez librement les éléments de la consultation à imprimer sur l&apos;ordonnance.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {[
                    { key: "showPatientInfo" as const, label: "Nom, prénom & âge du patient" },
                    { key: "showDateCity" as const, label: "Ville et date du jour" },
                    { key: "showVitals" as const, label: "Constantes vitales & IMC" },
                    { key: "showSymptoms" as const, label: "Motif & Symptômes" },
                    { key: "showDiagnosis" as const, label: "Diagnostic & Examen clinique" },
                    { key: "showMedicines" as const, label: "Médicaments & posologies" },
                    { key: "showBiologicalTests" as const, label: "Bilans biologiques prescrits" },
                    { key: "showRadiologicalTests" as const, label: "Examens radiologiques prescrits" },
                    { key: "showNotes" as const, label: "Instructions & Conseils au patient" },
                    { key: "showSignatureBox" as const, label: "Zone Signature / Cachet" },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className={`px-3 py-2.5 rounded-xl border flex items-center gap-2.5 cursor-pointer select-none transition ${
                        printOptions[opt.key]
                          ? "bg-slate-50 border-slate-300 text-slate-900"
                          : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50/50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(printOptions[opt.key])}
                        onChange={(e) =>
                          setPrintOptions({ ...printOptions, [opt.key]: e.target.checked })
                        }
                        className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                      />
                      <span className="text-xs font-medium">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-5">
            {paperType === "custom_template" && (
              <>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Importer votre modèle</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Photo PNG/JPG ou PDF de votre papier à en-tête.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isConvertingFile}
                    className="w-full p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 transition flex flex-col items-center justify-center gap-1 text-center cursor-pointer disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-xl text-slate-500">
                      {isConvertingFile ? "hourglass_top" : "upload_file"}
                    </span>
                    <p className="text-xs font-semibold text-slate-900">
                      {isConvertingFile
                        ? "Conversion en cours..."
                        : templateUrl
                        ? "Remplacer le fichier (Photo ou PDF)"
                        : "Choisir une photo ou un PDF"}
                    </p>
                    {templateName && (
                      <p className="text-[11px] text-slate-500 truncate max-w-full">{templateName}</p>
                    )}
                  </button>
                </div>
              </>
            )}

            <div className="space-y-4 pt-3 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-800 block">Positionnement libre</span>
                  <span className="text-[11px] text-slate-500">
                    {templateUrl
                      ? "Ajustez l'emplacement du texte sur votre modèle importé"
                      : "Ajustez librement l'emplacement sur votre feuille (page blanche / pré-imprimée)"}
                  </span>
                </div>
              </div>

              {templateUrl && (
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">Format papier du modèle</span>
                  <div className="flex gap-1.5">
                    {(["A4", "A5"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setLayout((l) => ({ ...l, paperSize: fmt }))}
                        className={`px-3 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                          layout.paperSize === fmt
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-slate-700">Afficher patient & date</span>
                <input
                  type="checkbox"
                  checked={layout.showPatientInfo}
                  onChange={(e) =>
                    setLayout((l) => ({ ...l, showPatientInfo: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-slate-900"
                />
              </label>

                {layout.showPatientInfo && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>Patient (haut)</span>
                        <span className="tabular-nums">{layout.patientTop}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={60}
                        value={layout.patientTop}
                        onChange={(e) =>
                          setLayout((l) => ({ ...l, patientTop: Number(e.target.value) }))
                        }
                        className="w-full accent-slate-900"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>Patient (gauche)</span>
                        <span className="tabular-nums">{layout.patientLeft}%</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={50}
                        value={layout.patientLeft}
                        onChange={(e) =>
                          setLayout((l) => ({ ...l, patientLeft: Number(e.target.value) }))
                        }
                        className="w-full accent-slate-900"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                      <span>Zone médicaments (haut)</span>
                      <span className="tabular-nums">{layout.medsTop}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={75}
                      value={layout.medsTop}
                      onChange={(e) =>
                        setLayout((l) => ({ ...l, medsTop: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>Marge gauche</span>
                        <span className="tabular-nums">{layout.medsLeft}%</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={35}
                        value={layout.medsLeft}
                        onChange={(e) =>
                          setLayout((l) => ({ ...l, medsLeft: Number(e.target.value) }))
                        }
                        className="w-full accent-slate-900"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>Marge droite</span>
                        <span className="tabular-nums">{layout.medsRight}%</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={35}
                        value={layout.medsRight}
                        onChange={(e) =>
                          setLayout((l) => ({ ...l, medsRight: Number(e.target.value) }))
                        }
                        className="w-full accent-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                      <span>Taille du texte</span>
                      <span className="tabular-nums">{layout.fontSize} px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={20}
                      value={layout.fontSize}
                      onChange={(e) =>
                        setLayout((l) => ({ ...l, fontSize: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-900"
                    />
                  </div>
                </div>
              </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
              >
                {isLoading ? "Enregistrement..." : templateUrl ? "Enregistrer ce template" : "Enregistrer ce positionnement"}
              </button>

              {templateUrl && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTestDownloadPdf}
                    className="py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition cursor-pointer"
                  >
                    Tester PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveTemplate}
                    disabled={isLoading}
                    className="py-2 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-medium transition cursor-pointer"
                  >
                    Supprimer
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Aperçu en direct */}
          <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Aperçu en direct</h3>
              <span className="text-xs text-slate-500">
                {paperType === "custom_template"
                  ? `Modèle personnalisé (${paperSize.toUpperCase()})`
                  : `Page blanche (${paperSize.toUpperCase()})`}
              </span>
            </div>

            {paperType === "custom_template" && templateUrl ? (
              <div
                className={`w-full max-w-[460px] mx-auto relative rounded-lg border border-slate-300 shadow-sm overflow-hidden bg-white ${
                  layout.paperSize === "A4" ? "aspect-[210/297]" : "aspect-[148/210]"
                }`}
              >
                <img
                  src={templateUrl}
                  alt="Aperçu du modèle d'ordonnance"
                  className="absolute inset-0 w-full h-full object-fill select-none pointer-events-none"
                />

                {layout.showPatientInfo && (
                  <div
                    className="absolute z-10 text-slate-900 pointer-events-none"
                    style={{
                      top: `${layout.patientTop}%`,
                      left: `${layout.patientLeft}%`,
                      right: `${layout.medsRight}%`,
                    }}
                  >
                    <p
                      className="font-bold uppercase leading-tight"
                      style={{ fontSize: `${Math.max(8, layout.fontSize * 0.68)}px` }}
                    >
                      Patient(e) : BENALI AHMED (42 ans)
                    </p>
                    <p
                      className="text-slate-700"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                    >
                      {initialSettings.city}, le {demoDateStr}
                    </p>
                  </div>
                )}

                <div
                  className="absolute z-10 space-y-2.5 text-slate-900 pointer-events-none"
                  style={{
                    top: `${layout.medsTop}%`,
                    left: `${layout.medsLeft}%`,
                    right: `${layout.medsRight}%`,
                  }}
                >
                  <div>
                    <p
                      className="font-bold uppercase leading-snug"
                      style={{ fontSize: `${Math.max(8, (layout.fontSize + 1) * 0.68)}px` }}
                    >
                      01. AMOXICILLINE 1G CP
                    </p>
                    <p
                      className="italic text-slate-700 pl-2 border-l border-slate-400"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                    >
                      1 comprimé matin et soir pendant 7 jours
                    </p>
                  </div>
                  <div>
                    <p
                      className="font-bold uppercase leading-snug"
                      style={{ fontSize: `${Math.max(8, (layout.fontSize + 1) * 0.68)}px` }}
                    >
                      02. DOLIPRANE 1000MG CP
                    </p>
                    <p
                      className="italic text-slate-700 pl-2 border-l border-slate-400"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                    >
                      1 comprimé en cas de douleur ou fièvre
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`w-full max-w-[460px] mx-auto relative rounded-lg border border-slate-300 shadow-sm overflow-hidden bg-white ${
                  paperSize === "a4" ? "aspect-[210/297]" : "aspect-[148/210]"
                }`}
              >
                {paperType === "custom_template" && !templateUrl && (
                  <div className="absolute inset-x-0 top-0 h-[15%] bg-slate-50/80 border-b border-dashed border-slate-300 flex items-center justify-center pointer-events-none">
                    <span className="text-[10px] font-medium text-slate-400">
                      Importez votre modèle à gauche pour le voir en arrière-plan
                    </span>
                  </div>
                )}

                {layout.showPatientInfo && (printOptions.showPatientInfo || printOptions.showDateCity) && (
                  <div
                    className="absolute z-10 text-slate-900 pointer-events-none border border-dashed border-sky-300/80 bg-sky-50/20 rounded px-1.5 py-0.5"
                    style={{
                      top: `${layout.patientTop}%`,
                      left: `${layout.patientLeft}%`,
                      right: `${layout.medsRight}%`,
                    }}
                  >
                    {printOptions.showPatientInfo && (
                      <p
                        className="font-bold uppercase leading-tight"
                        style={{ fontSize: `${Math.max(8, layout.fontSize * 0.68)}px` }}
                      >
                        Patient(e) : BENALI AHMED (42 ans)
                      </p>
                    )}
                    {printOptions.showDateCity && (
                      <p
                        className="text-slate-700"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                      >
                        {initialSettings.city || "Ville"}, le {demoDateStr}
                      </p>
                    )}
                  </div>
                )}

                <div
                  className="absolute z-10 space-y-2 text-slate-900 pointer-events-none border border-dashed border-emerald-300/80 bg-emerald-50/15 rounded p-1.5"
                  style={{
                    top: `${layout.medsTop}%`,
                    left: `${layout.medsLeft}%`,
                    right: `${layout.medsRight}%`,
                  }}
                >
                  {printOptions.showVitals && (
                    <p
                      className="text-slate-700 pb-1 border-b border-slate-200"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                    >
                      <span className="font-semibold uppercase">Constantes : </span>TA 12/8 • 37.0°C • 70 kg • IMC 22.8
                    </p>
                  )}

                  {printOptions.showSymptoms && (
                    <p
                      className="text-slate-700 pb-1 border-b border-slate-200"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                    >
                      <span className="font-semibold uppercase">Motif : </span>Fièvre et céphalées depuis 48h
                    </p>
                  )}

                  {printOptions.showDiagnosis && (
                    <p
                      className="text-slate-700 pb-1 border-b border-slate-200"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                    >
                      <span className="font-semibold uppercase">Diagnostic : </span>Angine aiguë
                    </p>
                  )}

                  {printOptions.showMedicines && (
                    <>
                      <div>
                        <p
                          className="font-bold uppercase leading-snug"
                          style={{ fontSize: `${Math.max(8, (layout.fontSize + 1) * 0.68)}px` }}
                        >
                          01. AMOXICILLINE 1G CP
                        </p>
                        <p
                          className="italic text-slate-700 pl-2 border-l border-slate-400"
                          style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                        >
                          1 comprimé matin et soir pendant 7 jours
                        </p>
                      </div>
                      <div>
                        <p
                          className="font-bold uppercase leading-snug"
                          style={{ fontSize: `${Math.max(8, (layout.fontSize + 1) * 0.68)}px` }}
                        >
                          02. DOLIPRANE 1000MG CP
                        </p>
                        <p
                          className="italic text-slate-700 pl-2 border-l border-slate-400"
                          style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                        >
                          1 comprimé en cas de douleur ou fièvre
                        </p>
                      </div>
                    </>
                  )}

                  {printOptions.showBiologicalTests && (
                    <div className="pt-1 border-t border-slate-200">
                      <p
                        className="font-bold uppercase text-slate-600"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                      >
                        Bilan Biologique
                      </p>
                      <p
                        className="text-slate-800"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                      >
                        - NFS, CRP, Glycémie à jeun
                      </p>
                    </div>
                  )}

                  {printOptions.showRadiologicalTests && (
                    <div className="pt-1 border-t border-slate-200">
                      <p
                        className="font-bold uppercase text-slate-600"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                      >
                        Examens Radiologiques
                      </p>
                      <p
                        className="text-slate-800"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 1) * 0.68)}px` }}
                      >
                        - Radiographie thoracique (Face)
                      </p>
                    </div>
                  )}

                  {printOptions.showNotes && (
                    <p
                      className="italic text-slate-600 pt-1"
                      style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                    >
                      Consignes : Repos 48h et bonne hydratation.
                    </p>
                  )}

                  {printOptions.showSignatureBox && (
                    <div className="pt-3 text-right">
                      <span
                        className="font-semibold text-slate-700 border-t border-slate-300 pt-1 px-2"
                        style={{ fontSize: `${Math.max(7, (layout.fontSize - 2) * 0.68)}px` }}
                      >
                        Signature & Cachet
                      </span>
                    </div>
                  )}
                </div>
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
        <div className="w-full space-y-6">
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
                  className={`p-4 rounded-xl border flex items-start gap-3.5 transition cursor-pointer select-none ${
                    (secPermissions as any)[item.key]
                      ? "bg-slate-50/80 border-slate-300"
                      : "bg-white border-slate-200 hover:bg-slate-50/50"
                  }`}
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
                    className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                      (secPermissions as any)[item.key]
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-slate-100 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {(secPermissions as any)[item.key] ? "Visible" : "Masqué"}
                  </span>
                </label>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Pages &amp; Sections visibles dans le menu Secrétariat
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Choisissez les onglets accessibles dans la barre latérale de votre assistante.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {[
                  { key: "canAccessQueue", label: "Salle d'attente", icon: "groups" },
                  { key: "canAccessPayments", label: "Encaissements", icon: "payments" },
                  { key: "canAccessAppointments", label: "Rendez-vous", icon: "calendar_month" },
                  { key: "canAccessDirectory", label: "Annuaire Patients / Dossiers", icon: "group" },
                  { key: "canAccessStats", label: "Statistiques", icon: "bar_chart" },
                  { key: "canAccessSettings", label: "Paramètres", icon: "tune" },
                ].map((navItem) => (
                  <label
                    key={navItem.key}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 transition cursor-pointer select-none ${
                      (secPermissions as any)[navItem.key]
                        ? "bg-slate-50/80 border-slate-300 text-slate-900"
                        : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={(secPermissions as any)[navItem.key]}
                      onChange={(e) =>
                        setSecPermissions({ ...secPermissions, [navItem.key]: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                    />
                    <span className="material-symbols-outlined text-[16px] text-slate-600">
                      {navItem.icon}
                    </span>
                    <span className="text-xs font-semibold flex-1">{navItem.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Saisie des consultations rétroactives (dates passées)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Lorsque l&apos;assistante enregistre un patient avec une date passée (rattrapage d&apos;absence), choisissez qui complète le dossier de consultation et le règlement associé.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    value: "doctor" as const,
                    title: "Médecin uniquement",
                    desc: "L'onglet « Rattrapage dossiers » s'affiche chez vous dès qu'un ancien patient est enregistré.",
                  },
                  {
                    value: "assistant" as const,
                    title: "Assistante (secrétariat)",
                    desc: "L'onglet « Rattrapage dossiers » s'affiche chez votre assistante pour saisir les dossiers papier passés.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRetroactiveHandlerRole(opt.value)}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      retroactiveHandlerRole === opt.value
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        retroactiveHandlerRole === opt.value ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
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
      )}

      {/* ============================================================
          ONGLET MÉDECIN REMPLAÇANT (VACANCES & DÉLÉGATION TEMPORAIRE)
         ============================================================ */}
      {activeTab === "substitute" && isDoctor && (
        <div className="w-full space-y-6">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[20px]">badge</span>
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Accès Médecin Remplaçant (Vacances & Absence)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Créez un accès temporaire avec période de validité pour votre médecin remplaçant.
                  </p>
                </div>
              </div>

              {!hasSavedSubstitute && (
                <button
                  type="button"
                  onClick={handleSaveSubstitute}
                  disabled={isSavingSub}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
                >
                  <span>{isSavingSub ? "Enregistrement..." : "Enregistrer les accès"}</span>
                  <span className="material-symbols-outlined text-[15px]">check</span>
                </button>
              )}
            </div>

            {/* Carte récapitulative du remplaçant enregistré (bloque l'ajout d'un autre tant que non supprimé) */}
            {hasSavedSubstitute && subEmail && (
              <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center text-xs font-bold uppercase shrink-0">
                      {(subName || subEmail).slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">
                          {subName || "Médecin remplaçant"}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            !subEnabled
                              ? "bg-slate-200 text-slate-700"
                              : subStartDate && new Date() < new Date(subStartDate + "T00:00:00")
                              ? "bg-amber-100 text-amber-800"
                              : subEndDate && new Date() > new Date(subEndDate + "T23:59:59")
                              ? "bg-rose-100 text-rose-700"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {!subEnabled
                            ? "Désactivé"
                            : subStartDate && new Date() < new Date(subStartDate + "T00:00:00")
                            ? `Programmé (verrouillé jusqu'au ${new Date(subStartDate).toLocaleDateString("fr-FR")})`
                            : subEndDate && new Date() > new Date(subEndDate + "T23:59:59")
                            ? "Expiré"
                            : "Actif"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {subEmail}
                        {subStartDate && subEndDate
                          ? ` • Du ${new Date(subStartDate).toLocaleDateString("fr-FR")} au ${new Date(subEndDate).toLocaleDateString("fr-FR")}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDeleteSubstitute}
                    disabled={isDeletingSub}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold transition cursor-pointer disabled:opacity-50 self-start sm:self-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                    <span>{isDeletingSub ? "Suppression..." : "Supprimer ce remplaçant"}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-semibold text-slate-500 mr-1">Accès configurés :</span>
                  {subPerms.canConsult && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                      Salle d&apos;attente &amp; Consultations
                    </span>
                  )}
                  {subPerms.canAccessAppointments && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                      Rendez-vous
                    </span>
                  )}
                  {subPerms.canEditPatientClinical && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                      Terrain clinique
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                    Historique : {subPerms.historyScope === "all" ? "Tout" : subPerms.historyScope === "own" ? "Personnel" : "Masqué"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                    Statistiques : {subPerms.statsScope === "all" ? "Tout" : subPerms.statsScope === "own" ? "Personnel" : "Masqué"}
                  </span>
                </div>
              </div>
            )}

            {!hasSavedSubstitute && (
              <>

            {/* Bouton / Case d'activation */}
            <label
              className={`p-4 rounded-xl border flex items-center justify-between gap-4 transition cursor-pointer select-none ${
                subEnabled
                  ? "bg-emerald-50/70 border-emerald-300"
                  : "bg-slate-50/80 border-slate-200 hover:bg-slate-100/70"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={subEnabled}
                  onChange={(e) => setSubEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-0 cursor-pointer"
                />
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Activer le mode Médecin Remplaçant
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    En cochant cette option, votre remplaçant pourra se connecter uniquement entre les dates choisies ci-dessous.
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                  subEnabled
                    ? "bg-emerald-700 text-white"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {subEnabled ? "Activé" : "Désactivé"}
              </span>
            </label>

            {/* Période et Identifiants */}
            <div className={`space-y-4 transition-opacity ${!subEnabled ? "opacity-60" : ""}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Date de début du remplacement <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={subStartDate}
                    onChange={(e) => setSubStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Date de fin (expiration automatique) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={subEndDate}
                    onChange={(e) => setSubEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Nom du remplaçant
                  </label>
                  <input
                    type="text"
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="Ex: Dr. Karim Bennani"
                    className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Nouvel email de connexion <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={subEmail}
                    onChange={(e) => setSubEmail(e.target.value)}
                    placeholder="remplacant@cabinet.ma"
                    className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Mot de passe {initialSubstitute?.hasExistingAccount ? "(laisser vide si inchangé)" : "*"}
                  </label>
                  <input
                    type="password"
                    value={subPassword}
                    onChange={(e) => setSubPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Droits d'accès du remplaçant par page de navigation */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Sections autorisées dans le menu du médecin remplaçant
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Choisissez précisément les pages accessibles et la portée des données affichées.
                  </p>
                </div>

                {/* 1. Interrupteurs simples (Salle d'attente / Rendez-vous / Terrain clinique) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      key: "canConsult" as const,
                      title: "Salle d'attente & Consultations",
                      desc: "Appeler les patients, consulter et rédiger ordonnances.",
                    },
                    {
                      key: "canAccessAppointments" as const,
                      title: "Page Rendez-vous",
                      desc: "Consulter le planning et gérer les rendez-vous.",
                    },
                    {
                      key: "canEditPatientClinical" as const,
                      title: "Terrain clinique patient",
                      desc: "Modifier antécédents, allergies et pathologies.",
                    },
                  ].map((perm) => (
                    <label
                      key={perm.key}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(subPerms[perm.key])}
                        onChange={(e) =>
                          setSubPerms({ ...subPerms, [perm.key]: e.target.checked })
                        }
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                      />
                      <div className="flex-1">
                        <p className="text-xs font-bold text-slate-900">{perm.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{perm.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>

                {/* 2. Portée Historique & Dossiers + Statistiques */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <label className="block text-xs font-bold text-slate-900">
                      Historique & Dossiers
                    </label>
                    <select
                      value={subPerms.historyScope}
                      onChange={(e) => {
                        const val = e.target.value as "none" | "own" | "all";
                        setSubPerms({
                          ...subPerms,
                          historyScope: val,
                          canViewHistory: val === "all",
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      <option value="all">Tous les dossiers du cabinet</option>
                      <option value="own">Ses propres consultations uniquement</option>
                      <option value="none">Masquer cette page</option>
                    </select>
                    <p className="text-[11px] text-slate-500">
                      Contrôle les dossiers visibles dans l&apos;historique pendant le remplacement.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <label className="block text-xs font-bold text-slate-900">
                      Statistiques & Chiffres
                    </label>
                    <select
                      value={subPerms.statsScope}
                      onChange={(e) => {
                        const val = e.target.value as "none" | "own" | "all";
                        setSubPerms({
                          ...subPerms,
                          statsScope: val,
                          canViewStats: val !== "none",
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      <option value="none">Masquer cette page</option>
                      <option value="own">Ses propres statistiques uniquement</option>
                      <option value="all">Toutes les statistiques du cabinet</option>
                    </select>
                    <p className="text-[11px] text-slate-500">
                      En mode personnel, le remplaçant ne voit que ses propres visites et recettes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
              </>
            )}
          </div>

          {/* Bilan d'activité du Médecin Remplaçant */}
          {hasSavedSubstitute && (
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Bilan d&apos;activité du remplaçant
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Récapitulatif des consultations réalisées par {subName || "votre remplaçant"} pendant sa période de remplacement.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadSubstituteReport}
                  disabled={isLoadingSubReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                >
                  <span className="material-symbols-outlined text-[15px]">refresh</span>
                  <span>{isLoadingSubReport ? "Chargement..." : "Actualiser le bilan"}</span>
                </button>
              </div>

              {isLoadingSubReport && !subReport ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Chargement du bilan en cours...
                </div>
              ) : !subReport || subReport.totalConsultations === 0 ? (
                <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                  <p className="text-xs font-semibold text-slate-700">
                    Aucune consultation réalisée par le remplaçant pour le moment
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Dès qu&apos;il clôturera des visites, son bilan détaillé (nombre de patients, honoraires, encaissements) apparaîtra ici.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Consultations</span>
                      <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                        {subReport.totalConsultations}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Total facturé</span>
                      <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                        {subReport.totalBilled.toLocaleString("fr-FR")} DH
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase">Encaissé</span>
                      <p className="text-lg font-bold text-emerald-800 mt-0.5 tabular-nums">
                        {subReport.totalPaid.toLocaleString("fr-FR")} DH
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
                      <span className="text-[10px] font-bold text-amber-700 uppercase">En attente</span>
                      <p className="text-lg font-bold text-amber-800 mt-0.5 tabular-nums">
                        {subReport.totalPending.toLocaleString("fr-FR")} DH
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="py-2.5 px-3">Motif</th>
                          <th className="py-2.5 px-3">Règlement</th>
                          <th className="py-2.5 px-3 text-right">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {subReport.items.map((item) => (
                          <tr key={item.visitId} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                              {new Date(item.date).toLocaleDateString("fr-FR", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {item.patientName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{item.disease}</td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.paymentStatus === "paid"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {item.paymentStatus === "paid" ? "Payé" : "En attente"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                              {item.amount.toLocaleString("fr-FR")} DH
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          ONGLET 4 : MON ABONNEMENT & GESTION DES ARCHIVES
         ============================================================ */}
      {activeTab === "subscription" && (
        <div className="space-y-6">
          {/* BANDEAU PÉRIODE D'ESSAI 7 JOURS */}
          {initialSettings.subscription?.subscriptionStatus === "trial" && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">timer</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[11px] font-bold uppercase tracking-wider">
                      Semaine de test offerte
                    </span>
                    <span className="text-xs font-bold text-purple-900">
                      Reste {initialSettings.subscription?.daysRemaining ?? 7} jour{(initialSettings.subscription?.daysRemaining ?? 7) > 1 ? 's' : ''} d'essai
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">
                    Vous testez actuellement MonCabinet en conditions réelles
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 max-w-xl leading-relaxed">
                    Toutes les fonctionnalités de votre formule {initialSettings.subscription?.plan === 'standard' ? 'Standard' : 'Pro'} sont débloquées. Le premier règlement s'effectue directement auprès de l'équipe support à la fin de vos 7 jours de test.
                  </p>
                </div>
              </div>

              <a
                href="https://wa.me/212600000000?text=Bonjour,%20je%20souhaite%20valider%20le%20premier%20paiement%20de%20mon%20cabinet%20MonCabinet"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">chat</span>
                <span>Contacter le support pour valider</span>
              </a>
            </div>
          )}

          {/* Grille des indicateurs d'abonnement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Formule */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Formule en cours
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black ${
                  initialSettings.subscription?.plan === 'standard'
                    ? 'bg-sky-50 text-sky-800 border border-sky-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                }`}>
                  <span className="material-symbols-outlined text-[15px]">
                    {initialSettings.subscription?.plan === 'standard' ? 'history' : 'verified'}
                  </span>
                  <span>{initialSettings.subscription?.plan === 'standard' ? 'STANDARD' : 'PLAN PRO'}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium">
                {initialSettings.subscription?.plan === 'standard'
                  ? 'Historique 30j + Export Excel'
                  : 'Historique permanent à vie'}
              </p>
              {pendingPlanData?.status === "scheduled" && (
                <div className="mt-2 text-[11px] font-semibold text-blue-700 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">event_upcoming</span>
                  <span>
                    Prochaine formule : {pendingPlanData.requestedPlan === "pro" ? "Plan Pro" : "Plan Standard"} dès le {new Date(pendingPlanData.effectiveAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}
                  </span>
                </div>
              )}
            </div>

            {/* 2. Compte à rebours */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                {initialSettings.subscription?.subscriptionStatus === "trial" ? "Essai gratuit restant" : "Validité restante"}
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className={`text-2xl font-black tabular-nums ${
                  initialSettings.subscription?.subscriptionStatus === "trial"
                    ? 'text-purple-700'
                    : (initialSettings.subscription?.daysRemaining || 0) > 15
                    ? 'text-emerald-700'
                    : (initialSettings.subscription?.daysRemaining || 0) > 0
                    ? 'text-amber-600'
                    : 'text-rose-600'
                }`}>
                  {initialSettings.subscription?.daysRemaining ?? 7}
                </span>
                <span className="text-xs font-bold text-slate-500">jours</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 font-medium">
                {initialSettings.subscription?.subscriptionStatus === "trial"
                  ? "Période de test 7 jours"
                  : (initialSettings.subscription?.daysRemaining || 0) > 0
                  ? "Abonnement actif"
                  : "Échéance dépassée"}
              </p>
            </div>

            {/* 3. Périodicité & Tarif */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Tarif & Cycle
              </span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-black text-slate-900 tabular-nums">
                  {initialSettings.subscription?.planPrice || (initialSettings.subscription?.plan === 'standard' ? 200 : 250)}
                </span>
                <span className="text-xs font-bold text-slate-500">DH</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 font-medium capitalize">
                {initialSettings.subscription?.billingCycle === 'yearly'
                  ? 'Facturation Annuelle'
                  : initialSettings.subscription?.billingCycle === 'quarterly'
                  ? 'Facturation Trimestrielle'
                  : 'Facturation Mensuelle'}
              </p>
            </div>

            {/* 4. Date d'échéance */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Date d'échéance
              </span>
              <div className="text-base font-bold text-slate-900 mt-1.5 tabular-nums">
                {initialSettings.subscription?.subscriptionExpiresAt
                  ? new Date(initialSettings.subscription.subscriptionExpiresAt).toLocaleDateString("fr-FR", {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                    })
                  : "30 jours après activation"}
              </div>
              <p className="text-xs text-slate-400 mt-1">Renouvellement automatique</p>
            </div>
          </div>

          {/* Section Changement d'Abonnement (Initiée par le Praticien) */}
          <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-slate-700 text-xl">swap_horiz</span>
                  <span>Changer de formule ou de durée</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Faites évoluer votre abonnement à tout moment selon les besoins de votre cabinet.
                </p>
              </div>

              {pendingPlanData?.status === "pending" && (
                <div className="px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                  <span>Demande en cours de validation</span>
                </div>
              )}

              {pendingPlanData?.status === "scheduled" && (
                <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-emerald-600 text-[16px]">event_available</span>
                  <span>Nouvelle formule validée &amp; programmée</span>
                </div>
              )}
            </div>

            {pendingPlanData?.status === "pending" ? (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 text-xs space-y-1.5">
                <p className="font-bold">
                  Votre demande de changement vers la formule {pendingPlanData.requestedPlan === "pro" ? "Pro" : "Standard"} ({pendingPlanData.requestedCycle === "yearly" ? "Annuel" : pendingPlanData.requestedCycle === "quarterly" ? "Trimestriel" : "Mensuel"} - {pendingPlanData.requestedPrice} DH) a été transmise au Super Administrateur.
                </p>
                <p className="text-amber-800 text-[11px]">
                  Votre formule active reste opérationnelle. Dès que l'administrateur valide votre règlement, la nouvelle formule sera programmée pour prendre effet automatiquement à votre date d'échéance.
                </p>
              </div>
            ) : pendingPlanData?.status === "scheduled" ? (
              <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-950 text-xs space-y-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-emerald-700 text-base">verified</span>
                  <span className="font-bold text-emerald-950">
                    Changement de formule validé &amp; programmé
                  </span>
                </div>
                <p className="text-emerald-900 text-xs leading-relaxed">
                  Votre passage vers la formule <strong>{pendingPlanData.requestedPlan === "pro" ? "Plan Pro" : "Plan Standard"}</strong> ({pendingPlanData.requestedCycle === "yearly" ? "Annuel" : pendingPlanData.requestedCycle === "quarterly" ? "Trimestriel" : "Mensuel"} - {pendingPlanData.requestedPrice} DH) a été validé par l'administration.
                </p>
                <p className="text-emerald-800 text-[11px] leading-relaxed">
                  Conformément à vos droits acquis, votre formule actuelle <strong>{initialSettings.subscription?.plan?.toUpperCase()}</strong> reste active jusqu&apos;au <strong>{new Date(pendingPlanData.effectiveAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}</strong>. Votre nouveau forfait prendra effet automatiquement dès cette date d'échéance.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Choix du Plan */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                      Nouvelle Formule souhaitée
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setChangePlan("standard")}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          changePlan === "standard"
                            ? "border-slate-900 bg-slate-50 text-slate-900 ring-1 ring-slate-900"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        <span className="text-xs font-bold block">Standard</span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">Historique 30 jours</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setChangePlan("pro")}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          changePlan === "pro"
                            ? "border-emerald-600 bg-emerald-50/50 text-emerald-950 ring-1 ring-emerald-600"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        <span className="text-xs font-bold block text-emerald-900">Plan Pro</span>
                        <span className="text-[11px] text-emerald-700 block mt-0.5">Historique à vie + Stats</span>
                      </button>
                    </div>
                  </div>

                  {/* Choix de la Durée */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                      Durée d'engagement
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setChangeCycle("monthly")}
                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                          changeCycle === "monthly"
                            ? "border-slate-900 bg-slate-50 text-slate-900 font-bold"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 text-xs"
                        }`}
                      >
                        <span className="text-xs block">1 Mois</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setChangeCycle("quarterly")}
                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                          changeCycle === "quarterly"
                            ? "border-slate-900 bg-slate-50 text-slate-900 font-bold"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 text-xs"
                        }`}
                      >
                        <span className="text-xs block">3 Mois</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setChangeCycle("yearly")}
                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                          changeCycle === "yearly"
                            ? "border-emerald-600 bg-emerald-50 text-emerald-900 font-bold"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 text-xs"
                        }`}
                      >
                        <span className="text-xs block">1 An</span>
                        <span className="text-[10px] text-emerald-700 block font-medium">2 mois off.</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-slate-500 font-medium">Nouveau tarif calculé :</span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-xl font-bold text-slate-900 tabular-nums">{calculatedChangePrice} DH</span>
                      <span className="text-xs text-slate-500">
                        {changeCycle === "yearly" ? "/ an" : changeCycle === "quarterly" ? "/ 3 mois" : "/ mois"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSubmittingChange}
                    onClick={handleRequestPlanChange}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isSubmittingChange ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Transmission...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[17px]">send</span>
                        <span>Demander la modification de formule</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Tableau comparatif des garanties du plan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Inclus dans votre formule active
                </span>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[16px]">check_circle</span>
                    <span>
                      {initialSettings.subscription?.plan === 'standard'
                        ? 'Historique patient glissant de 30 jours'
                        : 'Historique médical complet et permanent à vie'}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[16px]">check_circle</span>
                    <span>Export Excel illimité (disponible dans l'onglet Historique)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[16px]">check_circle</span>
                    <span>Salle d'attente en temps réel & File active</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[16px]">check_circle</span>
                    <span>Ordonnances personnalisées & impression PDF</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[16px]">check_circle</span>
                    <span>
                      {initialSettings.subscription?.plan === 'pro'
                        ? 'Support prioritaire direct WhatsApp & Téléphone'
                        : 'Support standard par Email'}
                    </span>
                  </li>
                </ul>
              </div>

              {/* Assistance & Renouvellement */}
              <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-100 flex flex-col justify-between space-y-3">
                <div>
                  <span className="text-xs font-bold text-sky-950 uppercase tracking-wider block">
                    {initialSettings.subscription?.plan === "pro"
                      ? "Prolongation & Support Dédié WhatsApp"
                      : "Assistance & Support Équipe"}
                  </span>
                  <p className="text-xs text-sky-900 mt-1 leading-relaxed">
                    {initialSettings.subscription?.plan === "pro"
                      ? "Pour prolonger votre abonnement ou échanger directement avec notre équipe support WhatsApp prioritaire, contactez-nous sans attendre."
                      : "Pour toute question ou demande d'assistance concernant votre compte, contactez notre équipe support par email."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {initialSettings.subscription?.plan === "pro" && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[15px]">chat</span>
                      <span>Contacter par WhatsApp</span>
                    </a>
                  )}
                  <a
                    href={`mailto:${initialSettings.supportEmail || "contact@toncabinet.me"}?subject=Assistance%20Abonnement%20Cabinet%20Médical`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition"
                  >
                    <span className="material-symbols-outlined text-[15px]">mail</span>
                    <span>Envoyer un email</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
