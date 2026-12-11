"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  updateMedicalNotes,
  savePrescription,
  saveMedicalDocuments,
  finishConsultation,
  addVisitDocument,
  deleteVisitDocument,
  ClinicalDocument,
  MedicalCertificateData,
  ReferralRequestData,
} from "@/actions/consultation";
import { createAppointment } from "@/actions/appointments";
import MedicalAutocomplete from "@/components/MedicalAutocomplete";
import PrescriptionPDF from "@/components/PrescriptionPDF";
import ReceiptPDF from "@/components/ReceiptPDF";
import ClinicalInvestigationsPrescription from "@/components/ClinicalInvestigationsPrescription";
import InvestigationOrderPDF from "@/components/InvestigationOrderPDF";
import ConsultationExtraDocs from "@/components/ConsultationExtraDocs";
import PatientTerrainPanel from "@/components/PatientTerrainPanel";
import type {
  LifestyleHabitsData,
  GynecoObstetricData,
  PatientClinicalTerrainPayload,
} from "@/actions/patients";
import {
  PrescriptionTemplateItem,
  createPrescriptionTemplate,
  deletePrescriptionTemplate,
} from "@/actions/prescriptionTemplates";
import {
  savePrescribedInvestigations,
  PrescribedBioTest,
  PrescribedRadioTest,
} from "@/actions/clinicalTests";
import { DEFAULT_PATHOLOGIES_CATALOG } from "@/lib/pathologiesCatalog";
import { updatePatientPathologies } from "@/actions/pathologies";
import {
  saveClinicAdditionalActs,
  deleteClinicAdditionalAct,
  CustomAdditionalActItem,
} from "@/actions/settings";
import {
  ConsultationFieldConfig,
  CustomFieldValue,
  normalizeConsultationFields,
} from "@/lib/consultationConfig";
import {
  downloadFilledPrescriptionPdf,
  openPrescriptionPdfForPrint,
} from "@/lib/prescriptionTemplateUtils";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";

interface PastVisit {
  id: number;
  date: string;
  status: string;
  disease: string | null;
  diagnosis: string | null;
  notes: string | null;
  bloodPressure: string | null;
  heartRate: number | null;
  temperature: string | null;
  weight: string | null;
  height: string | null;
  amountToPay: string | null;
  paymentStatus: string;
  paymentMethod: string | null;
  paidAt: string | null;
  customData?: CustomFieldValue[];
  documents?: ClinicalDocument[];
  biologicalTests?: Array<{ name: string; instructions?: string }>;
  radiologicalTests?: Array<{ name: string; modality?: string; indication?: string }>;
  medicalCertificate?: MedicalCertificateData | null;
  referralRequest?: ReferralRequestData | null;
  additionalActs?: Array<{ name: string; fee: number; isRefundable?: boolean }>;
  medicines: { name: string; instructions: string }[];
}

interface PastAppointment {
  id: number;
  date: string;
  time: string;
  reason: string;
  status: string;
}

interface ConsultationClientProps {
  isSubstitute?: boolean;
  canEditPatientClinical?: boolean;
  visitId: number;
  initialData: {
    id: number;
    patientId: number;
    date?: string | Date | null;
    disease?: string | null;
    diagnosis?: string | null;
    notes?: string | null;
    bloodPressure?: string | null;
    heartRate?: number | null;
    temperature?: string | null;
    weight?: string | null;
    height?: string | null;
    amountToPay?: string | null;
    customData?: CustomFieldValue[];
    documents?: ClinicalDocument[];
    [key: string]: unknown;
  };
  patient: {
    id: number;
    firstName: string;
    lastName: string;
    age: number;
    phone: string;
    gender?: string | null;
    address?: string | null;
    city?: string | null;
    hasCurrentMedication?: boolean | null;
    currentMedications?: string | null;
    medicationPrescribedBy?: string | null;
    createdAt?: string | null;
    mutuelle?: string | null;
    cin?: string | null;
    bloodGroup?: string | null;
    allergies?: string | null;
    antecedents?: string | null;
    surgicalHistory?: string | null;
    familyHistory?: string | null;
    lifestyleHabits?: LifestyleHabitsData | null;
    gynecoObstetric?: GynecoObstetricData | null;
    pathologies?: string[] | null;
    [key: string]: unknown;
  };
  hasPrescription: boolean;
  initialMedicines?: { name: string; instructions: string }[];
  pastVisits?: PastVisit[];
  pastAppointments?: PastAppointment[];
  settings?: any;
  initialProtocols?: PrescriptionTemplateItem[];
  isRetroactiveMode?: boolean;
  isControl?: boolean;
  initialTab?: "dossier" | "ordonnance" | "cloture";
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Espèces",
  card: "Carte",
  check: "Chèque",
  insurance: "Mutuelle",
  free: "Gratuit",
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  biologie: "Bilan Biologique / Analyses",
  imagerie: "Imagerie / Radio / Scanner / Écho",
  compte_rendu: "Compte-rendu médical",
  ordonnance_externe: "Ordonnance antérieure / Externe",
  note: "Observation clinique / Note",
  autre: "Autre document",
};

export default function ConsultationClient({
  isSubstitute = false,
  canEditPatientClinical = true,
  isRetroactiveMode = false,
  isControl = false,
  initialTab = "dossier",
  visitId,
  initialData,
  patient,
  initialMedicines = [],
  pastVisits = [],
  pastAppointments = [],
  settings,
  initialProtocols = [],
}: ConsultationClientProps) {
  const router = useRouter();
  const hasHistory = pastVisits.length > 0;
  const [patientState, setPatientState] = useState(patient);

  function handlePatientTerrainUpdated(patch: Partial<PatientClinicalTerrainPayload>) {
    setPatientState((prev) => ({
      ...prev,
      ...(patch.bloodGroup !== undefined ? { bloodGroup: patch.bloodGroup } : {}),
      ...(patch.allergies !== undefined ? { allergies: patch.allergies } : {}),
      ...(patch.antecedents !== undefined ? { antecedents: patch.antecedents } : {}),
      ...(patch.surgicalHistory !== undefined ? { surgicalHistory: patch.surgicalHistory } : {}),
      ...(patch.familyHistory !== undefined ? { familyHistory: patch.familyHistory } : {}),
      ...(patch.hasCurrentMedication !== undefined
        ? { hasCurrentMedication: patch.hasCurrentMedication }
        : {}),
      ...(patch.currentMedications !== undefined
        ? { currentMedications: patch.currentMedications }
        : {}),
      ...(patch.medicationPrescribedBy !== undefined
        ? { medicationPrescribedBy: patch.medicationPrescribedBy }
        : {}),
      ...(patch.lifestyleHabits !== undefined ? { lifestyleHabits: patch.lifestyleHabits } : {}),
      ...(patch.gynecoObstetric !== undefined ? { gynecoObstetric: patch.gynecoObstetric } : {}),
    }));
  }

  const [activeTab, setActiveTab] = useState<"dossier" | "ordonnance" | "cloture">(initialTab);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeTab]);
  const [historySearch, setHistorySearch] = useState("");
  const [expandedVisits, setExpandedVisits] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    pastVisits.slice(0, 3).forEach((v) => {
      initial[v.id] = true;
    });
    return initial;
  });

  const [medicines, setMedicines] = useState<{ name: string; instructions: string }[]>(initialMedicines);

  // Protocol Presets
  const [protocols, setProtocols] = useState<PrescriptionTemplateItem[]>(initialProtocols);
  const [showSaveProtocolModal, setShowSaveProtocolModal] = useState(false);
  const [protocolName, setProtocolName] = useState("");
  const [isSavingProtocol, setIsSavingProtocol] = useState(false);
  const [showLoadProtocolModal, setShowLoadProtocolModal] = useState(false);
  const [saveAsProtocolOnFinish, setSaveAsProtocolOnFinish] = useState(false);
  const [finishProtocolName, setFinishProtocolName] = useState("");

  // Pathologies du patient
  const [patientPathologies, setPatientPathologies] = useState<string[]>(
    Array.isArray(patient.pathologies) ? (patient.pathologies as string[]) : []
  );
  const [newPathologyInput, setNewPathologyInput] = useState("");
  const [showPathologyPicker, setShowPathologyPicker] = useState(false);

  const availablePathologies = useMemo(() => {
    const custom = Array.isArray(settings?.customPathologies)
      ? (settings.customPathologies as string[])
      : [];
    return Array.from(new Set([...DEFAULT_PATHOLOGIES_CATALOG, ...custom]));
  }, [settings]);

  async function handleTogglePathology(pathName: string) {
    const clean = pathName.trim();
    if (!clean) return;
    const exists = patientPathologies.some((p) => p.toLowerCase() === clean.toLowerCase());
    const next = exists
      ? patientPathologies.filter((p) => p.toLowerCase() !== clean.toLowerCase())
      : [...patientPathologies, clean];
    const res = await updatePatientPathologies(patient.id, next);
    if (res.success) {
      setPatientPathologies(next);
      showToast(exists ? `Pathologie « ${clean} » retirée` : `Pathologie « ${clean} » ajoutée au dossier`);
    } else if (res.error) {
      showToast(res.error);
    }
  }

  // Bilans Biologiques et Radiologiques
  const [biologicalTests, setBiologicalTests] = useState<PrescribedBioTest[]>(
    Array.isArray(initialData.biologicalTests) ? (initialData.biologicalTests as PrescribedBioTest[]) : []
  );
  const [radiologicalTests, setRadiologicalTests] = useState<PrescribedRadioTest[]>(
    Array.isArray(initialData.radiologicalTests) ? (initialData.radiologicalTests as PrescribedRadioTest[]) : []
  );
  const investigationSnapshot = useRef<{ bio: PrescribedBioTest[]; radio: PrescribedRadioTest[] }>({ bio: biologicalTests, radio: radiologicalTests });
  const investigationSaveChain = useRef<Promise<void>>(Promise.resolve());
  const investigationSaveError = useRef<string | null>(null);

  function persistInvestigations(bio: PrescribedBioTest[], radio: PrescribedRadioTest[]) {
    investigationSnapshot.current = { bio, radio };
    const pending = investigationSaveChain.current.then(async () => {
      const snapshot = investigationSnapshot.current;
      const result = await savePrescribedInvestigations(visitId, snapshot.bio, snapshot.radio);
      if (!result.success) {
        investigationSaveError.current = result.error || "Impossible d'enregistrer les examens.";
        throw new Error(investigationSaveError.current);
      }
      investigationSaveError.current = null;
    });
    investigationSaveChain.current = pending.catch(() => {});
    return pending;
  }

  // Ventilation Financière Multi-Actes
  const defaultBaseFee = initialData.consultationFee
    ? String(initialData.consultationFee)
    : initialData.amountToPay
    ? String(initialData.amountToPay)
    : settings?.defaultFee
    ? String(parseFloat(String(settings.defaultFee)))
    : "250";

  const [consultationFee, setConsultationFee] = useState<string>(defaultBaseFee);
  const [consultationIsRefundable, setConsultationIsRefundable] = useState<boolean>(
    initialData.consultationIsRefundable !== undefined ? Boolean(initialData.consultationIsRefundable) : true
  );

  interface ActItem {
    id: string;
    name: string;
    fee: string;
    isRefundable: boolean;
  }

  const [savedClinicActs, setSavedClinicActs] = useState<CustomAdditionalActItem[]>(
    Array.isArray(settings?.customAdditionalActs)
      ? (settings.customAdditionalActs as CustomAdditionalActItem[])
      : []
  );

  const [additionalActs, setAdditionalActs] = useState<ActItem[]>(() => {
    if (Array.isArray(initialData.additionalActs)) {
      return (initialData.additionalActs as any[]).map((a, idx) => ({
        id: `act_${idx}_${Date.now()}`,
        name: a.name || "",
        fee: String(a.fee ?? ""),
        isRefundable: a.isRefundable !== undefined ? Boolean(a.isRefundable) : false,
      }));
    }
    return [];
  });

  const [isFreeConsultation, setIsFreeConsultation] = useState<boolean>(
    (initialData.amountToPay != null && Number(initialData.amountToPay) === 0) ||
      (initialData.consultationFee != null && Number(initialData.consultationFee) === 0) ||
      initialData.paymentMethod === "free" ||
      (isControl && initialData.amountToPay == null)
  );

  const visitPrintDate = useMemo(
    () => (initialData.date ? new Date(initialData.date as string | number | Date) : new Date()),
    [initialData.date]
  );

  const totalAmount = useMemo(() => {
    if (isFreeConsultation) return 0;
    const base = parseFloat(consultationFee) || 0;
    const acts = additionalActs.reduce((acc, curr) => acc + (parseFloat(curr.fee) || 0), 0);
    return Math.max(0, base + acts);
  }, [isFreeConsultation, consultationFee, additionalActs]);

  const refundableTotal = useMemo(() => {
    if (isFreeConsultation) return 0;
    let sum = consultationIsRefundable ? (parseFloat(consultationFee) || 0) : 0;
    additionalActs.forEach((a) => {
      if (a.isRefundable) sum += (parseFloat(a.fee) || 0);
    });
    return sum;
  }, [isFreeConsultation, consultationFee, consultationIsRefundable, additionalActs]);

  const nonRefundableTotal = useMemo(() => {
    if (isFreeConsultation) return 0;
    return Math.max(0, totalAmount - refundableTotal);
  }, [isFreeConsultation, totalAmount, refundableTotal]);

  // Documents & Bilans attachés
  const [documents, setDocuments] = useState<ClinicalDocument[]>(
    Array.isArray(initialData.documents) ? (initialData.documents as ClinicalDocument[]) : []
  );
  const [showDocModal, setShowDocModal] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocType, setNewDocType] = useState("biologie");
  const [newDocNotes, setNewDocNotes] = useState("");
  const [newDocFile, setNewDocFile] = useState<{
    fileUrl: string;
    fileName: string;
    fileType: string;
  } | null>(null);
  const [activeDocPreview, setActiveDocPreview] = useState<ClinicalDocument | null>(null);

  const consultationFields: ConsultationFieldConfig[] = normalizeConsultationFields(
    settings?.consultationFields
  );

  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (initialData.bloodPressure) map.bloodPressure = String(initialData.bloodPressure);
    if (initialData.heartRate) map.heartRate = String(initialData.heartRate);
    if (initialData.temperature) map.temperature = String(initialData.temperature);
    if (initialData.weight) map.weight = String(initialData.weight);
    if (initialData.height) map.height = String(initialData.height);
    if (initialData.disease) map.disease = String(initialData.disease);
    if (initialData.diagnosis) map.diagnosis = String(initialData.diagnosis);
    if (initialData.notes) map.notes = String(initialData.notes);

    if (Array.isArray(initialData.customData)) {
      for (const item of initialData.customData) {
        if (item?.id) map[item.id] = item.value ?? "";
      }
    }
    return map;
  });

  const [paymentMethod, setPaymentMethod] = useState<string>(
    initialData.paymentMethod ? String(initialData.paymentMethod) : "cash"
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isSavingDossier, setIsSavingDossier] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const hasMountedDossier = useRef(false);
  const hasMountedMeds = useRef(false);
  const hasMountedExtraDocs = useRef(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [isTerrainOpen, setIsTerrainOpen] = useState<boolean>(() =>
    Boolean(
      patient.bloodGroup ||
        patient.allergies ||
        patient.antecedents ||
        patient.surgicalHistory ||
        patient.familyHistory ||
        patient.hasCurrentMedication ||
        (Array.isArray(patient.pathologies) && patient.pathologies.length > 0) ||
        (patient.lifestyleHabits?.smoking && patient.lifestyleHabits.smoking !== "Non-fumeur") ||
        (patient.lifestyleHabits?.alcohol && patient.lifestyleHabits.alcohol !== "Non") ||
        patient.lifestyleHabits?.other ||
        (patient.gender === "F" &&
          (patient.gynecoObstetric?.pregnant ||
            patient.gynecoObstetric?.breastfeeding ||
            patient.gynecoObstetric?.notes))
    )
  );
  const [enableCertificate, setEnableCertificate] = useState(Boolean(initialData.medicalCertificate));
  const [enableReferral, setEnableReferral] = useState(Boolean(initialData.referralRequest));
  const [medicalCertificate, setMedicalCertificate] = useState<MedicalCertificateData | null>(
    (initialData.medicalCertificate as MedicalCertificateData | null) ?? null
  );
  const [referralRequest, setReferralRequest] = useState<ReferralRequestData | null>(
    (initialData.referralRequest as ReferralRequestData | null) ?? null
  );
  const [printDoc, setPrintDoc] = useState<"prescription" | "receipt" | "bio_order" | "radio_order" | null>(null);

  function triggerPrint(
    docType: "prescription" | "receipt" | "bio_order" | "radio_order",
    afterCallback?: () => void
  ) {
    setPrintDoc(docType);
    const cleanup = () => {
      setPrintDoc(null);
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    setTimeout(() => {
      window.print();
      if (afterCallback) afterCallback();
    }, 180);
  }

  function showToast(message: string) {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  }

  function setFieldValue(fieldId: string, value: string) {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }));
  }

  useEffect(() => {
    if (!hasMountedDossier.current) {
      hasMountedDossier.current = true;
      return;
    }
    setAutoSaveStatus("saving");
    const timer = setTimeout(async () => {
      try {
        await saveDossierSilently();
        setAutoSaveStatus("saved");
      } catch {
        setAutoSaveStatus("idle");
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldValues]);

  useEffect(() => {
    if (!hasMountedMeds.current) {
      hasMountedMeds.current = true;
      return;
    }
    setAutoSaveStatus("saving");
    const timer = setTimeout(async () => {
      try {
        const validMeds = medicines.filter((m) => m.name.trim().length > 0);
        const res = await savePrescription(visitId, validMeds);
        setAutoSaveStatus(res.success ? "saved" : "idle");
      } catch {
        setAutoSaveStatus("idle");
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medicines]);

  useEffect(() => {
    if (!hasMountedExtraDocs.current) {
      hasMountedExtraDocs.current = true;
      return;
    }
    setAutoSaveStatus("saving");
    const timer = setTimeout(async () => {
      try {
        const res = await saveMedicalDocuments(visitId, {
          medicalCertificate,
          referralRequest,
        });
        setAutoSaveStatus(res.success ? "saved" : "idle");
      } catch {
        setAutoSaveStatus("idle");
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medicalCertificate, referralRequest]);

  function toggleVisitExpand(id: number) {
    setExpandedVisits((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  // Calcul d'IMC dynamique
  const weightVal = fieldValues.weight || "";
  const heightVal = fieldValues.height || "";
  const bmi = (() => {
    const w = parseFloat(weightVal.replace(",", "."));
    const h = parseFloat(heightVal.replace(",", ".")) / 100;
    if (w > 0 && h > 0) return (w / (h * h)).toFixed(1);
    return null;
  })();

  const formatVisitDateTime = (iso: string) => {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString("fr-FR", {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const timePart = d.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${datePart.charAt(0).toUpperCase() + datePart.slice(1)} · ${timePart}`;
  };

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const computePastBmi = (w?: string | null, h?: string | null) => {
    const wn = w ? parseFloat(w) : 0;
    const hn = h ? parseFloat(h) / 100 : 0;
    if (wn > 0 && hn > 0) return (wn / (hn * hn)).toFixed(1);
    return null;
  };

  async function saveDossierSilently() {
    const formData = new FormData();
    const customSnapshot: CustomFieldValue[] = [];

    for (const field of consultationFields) {
      const val = (
        fieldValues[field.id] ??
        (field.systemKey ? fieldValues[field.systemKey] : "") ??
        ""
      ).trim();
      if (field.systemKey) {
        formData.set(field.systemKey, val);
      } else if (val !== "") {
        customSnapshot.push({
          id: field.id,
          label: field.label,
          value: val,
          unit: field.unit,
          type: field.type,
          section: field.section,
        });
      }
    }

    formData.set("customData", JSON.stringify(customSnapshot));
    const result = await updateMedicalNotes(visitId, formData);
    if (!result.success) throw new Error(result.error || "Impossible d'enregistrer l'examen clinique.");
  }

  async function switchTab(nextTab: "dossier" | "ordonnance" | "cloture") {
    if (nextTab === activeTab) return;
    try {
      if (activeTab === "dossier") {
        await saveDossierSilently();
      } else if (activeTab === "ordonnance") {
        const validMeds = medicines.filter((m) => m.name.trim().length > 0);
        const result = await savePrescription(visitId, validMeds);
        if (!result.success) throw new Error(result.error || "Impossible d'enregistrer l'ordonnance.");
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "Enregistrement impossible.");
      return;
    }
    setActiveTab(nextTab);
  }

  async function handleSaveDossier(e?: React.FormEvent<HTMLFormElement>) {
    if (e) e.preventDefault();
    setIsSavingDossier(true);
    try {
      await saveDossierSilently();
      showToast("Examen clinique enregistré");
      setActiveTab("ordonnance");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setIsSavingDossier(false);
    }
  }

  function addMedicine() {
    setMedicines([...medicines, { name: "", instructions: "" }]);
  }

  function updateMedicine(index: number, field: "name" | "instructions", value: string) {
    const copy = [...medicines];
    copy[index][field] = value;
    setMedicines(copy);
  }

  function handleRenewPrescription(pastMeds: { name: string; instructions: string }[]) {
    if (pastMeds.length === 0) return;
    setMedicines(pastMeds.map((m) => ({ name: m.name, instructions: m.instructions })));
    setShowHistoryModal(false);
    setActiveTab("ordonnance");
    showToast(`${pastMeds.length} médicament${pastMeds.length > 1 ? "s" : ""} repris dans l'ordonnance`);
  }

  async function handleSavePrescription(mode: "none" | "print" | "pdf" = "none") {
    const validMeds = medicines.filter((m) => m.name.trim().length > 0);
    const result = await savePrescription(visitId, validMeds);
    if (!result.success) {
      alert(result.error || "Impossible d'enregistrer l'ordonnance.");
      return;
    }

    const hasOtherPrintContent =
      Boolean(fieldValues.diagnosis?.trim()) ||
      Boolean(fieldValues.notes?.trim()) ||
      biologicalTests.length > 0 ||
      radiologicalTests.length > 0;

    const vitalsSummary = [
      fieldValues.bloodPressure ? `TA: ${fieldValues.bloodPressure}` : null,
      fieldValues.heartRate ? `FC: ${fieldValues.heartRate} bpm` : null,
      fieldValues.temperature ? `T°: ${fieldValues.temperature}°C` : null,
      fieldValues.weight ? `Poids: ${fieldValues.weight} kg` : null,
      fieldValues.height ? `Taille: ${fieldValues.height} cm` : null,
    ].filter(Boolean).join(" • ") || null;

    if (validMeds.length > 0 || (mode === "print" && hasOtherPrintContent) || (mode === "pdf" && hasOtherPrintContent)) {
      const pdfPayload = {
        patient,
        medicines: validMeds,
        biologicalTests,
        radiologicalTests,
        diagnosis: fieldValues.diagnosis || null,
        symptoms: fieldValues.disease || null,
        vitalsSummary,
        notes: fieldValues.notes || null,
        date: visitPrintDate,
        settings,
      };
      if (mode === "print") {
        openPrescriptionPdfForPrint(pdfPayload);
        showToast("Fenêtre d'impression ouverte");
      } else if (mode === "pdf") {
        downloadFilledPrescriptionPdf(pdfPayload);
        showToast("Ordonnance PDF téléchargée");
        setActiveTab("cloture");
      } else {
        showToast("Ordonnance enregistrée");
        setActiveTab("cloture");
      }
    } else {
      setActiveTab("cloture");
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setNewDocFile({
        fileUrl: reader.result as string,
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
      });
      if (!newDocTitle.trim()) {
        const cleanName = file.name.replace(/\.[^/.]+$/, "");
        setNewDocTitle(cleanName);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() && !newDocNotes.trim() && !newDocFile) {
      showToast("Veuillez renseigner un titre, une observation ou joindre un fichier.");
      return;
    }

    setIsUploadingDoc(true);
    try {
      const res = await addVisitDocument(visitId, {
        title: newDocTitle.trim() || (newDocFile ? newDocFile.fileName : "Observation médicale"),
        type: newDocType,
        fileUrl: newDocFile?.fileUrl || null,
        fileName: newDocFile?.fileName || null,
        fileType: newDocFile?.fileType || null,
        notes: newDocNotes.trim() || null,
      });

      if (res.success && res.document) {
        setDocuments((prev) => [res.document!, ...prev]);
        setNewDocTitle("");
        setNewDocNotes("");
        setNewDocFile(null);
        const fileInput = document.getElementById("clinical-doc-file-input") as HTMLInputElement | null;
        if (fileInput) fileInput.value = "";
        showToast("Bilan / document joint au dossier.");
      } else {
        alert(res.error || "Erreur lors de l'enregistrement du document.");
      }
    } catch (err) {
      console.error(err);
      alert("Erreur lors de l'enregistrement du document.");
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!confirm("Voulez-vous supprimer ce document du dossier clinique ?")) return;
    try {
      const res = await deleteVisitDocument(visitId, docId);
      if (res.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        showToast("Document retiré.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  async function handleSaveProtocol() {
    const trimmed = protocolName.trim();
    if (!trimmed) {
      alert("Veuillez indiquer un titre pour ce protocole.");
      return;
    }
    setIsSavingProtocol(true);
    try {
      const validMeds = medicines.filter((m) => m.name.trim().length > 0);
      const res = await createPrescriptionTemplate({
        name: trimmed,
        disease: fieldValues.disease || null,
        diagnosis: fieldValues.diagnosis || null,
        medicines: validMeds,
        biologicalTests: biologicalTests.length > 0 ? biologicalTests : null,
        radiologicalTests: radiologicalTests.length > 0 ? radiologicalTests : null,
        notes: fieldValues.notes || null,
      });

      if (res.success && res.id) {
        showToast("Protocole type enregistré avec succès");
        setProtocols((prev) => [
          {
            id: res.id!,
            name: trimmed,
            disease: fieldValues.disease || null,
            diagnosis: fieldValues.diagnosis || null,
            medicines: validMeds,
            biologicalTests,
            radiologicalTests,
            notes: fieldValues.notes || null,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setShowSaveProtocolModal(false);
        setProtocolName("");
      } else {
        alert(res.error || "Erreur lors de l'enregistrement du protocole.");
      }
    } finally {
      setIsSavingProtocol(false);
    }
  }

  async function handleApplyProtocol(proto: PrescriptionTemplateItem) {
    if (proto.medicines && proto.medicines.length > 0) {
      setMedicines(proto.medicines.map((m) => ({ name: m.name, instructions: m.instructions })));
    }
    if (proto.disease && !fieldValues.disease) {
      setFieldValue("disease", proto.disease);
    }
    if (proto.diagnosis && !fieldValues.diagnosis) {
      setFieldValue("diagnosis", proto.diagnosis);
    }
    if (proto.notes && !fieldValues.notes) {
      setFieldValue("notes", proto.notes);
    }
    const nextBio = Array.isArray(proto.biologicalTests) && proto.biologicalTests.length > 0 ? proto.biologicalTests : biologicalTests;
    const nextRadio = Array.isArray(proto.radiologicalTests) && proto.radiologicalTests.length > 0 ? proto.radiologicalTests : radiologicalTests;
    if (nextBio !== biologicalTests || nextRadio !== radiologicalTests) {
      try {
        await persistInvestigations(nextBio as PrescribedBioTest[], nextRadio as PrescribedRadioTest[]);
      } catch (error) {
        alert(error instanceof Error ? error.message : "Impossible d'enregistrer les examens du protocole.");
        return;
      }
      setBiologicalTests(nextBio as any);
      setRadiologicalTests(nextRadio as any);
    }
    setShowLoadProtocolModal(false);
    showToast(`Protocole « ${proto.name} » appliqué`);
  }

  async function handleFinish(e?: React.FormEvent<HTMLFormElement>) {
    if (e) e.preventDefault();
    setIsFinishing(true);
    try {
      await investigationSaveChain.current;
      if (investigationSaveError.current) throw new Error(investigationSaveError.current);
      const parsedAmount = isFreeConsultation ? 0 : totalAmount;

      const formEl = document.getElementById("consultation-finish-form") as HTMLFormElement | null;
      const formData = formEl ? new FormData(formEl) : null;
      const nextDate = (formData?.get("nextAppointment") as string | null) || "";

      const validActs = isFreeConsultation
        ? []
        : additionalActs
            .filter((a) => a.name.trim().length > 0)
            .map((a) => ({
              name: a.name.trim(),
              fee: parseFloat(a.fee) || 0,
              isRefundable: Boolean(a.isRefundable),
            }));

      const result = await finishConsultation(
        visitId,
        parsedAmount,
        isFreeConsultation ? "free" : paymentMethod,
        {
          consultationFee: isFreeConsultation ? 0 : parseFloat(consultationFee) || 0,
          consultationIsRefundable,
          additionalActs: validActs,
        }
      );
      if (!result.success) throw new Error(result.error || "Impossible de clôturer la consultation.");

      const warnings: string[] = [];
      if (nextDate) {
        try {
          const appointment = await createAppointment(patient.id, nextDate, "", "Consultation de contrôle");
          if (!appointment.success) warnings.push(appointment.error || "Le prochain rendez-vous n'a pas été créé.");
        } catch {
          warnings.push("Le prochain rendez-vous n'a pas été créé.");
        }
      }
      if (saveAsProtocolOnFinish) {
        try {
          const pName = finishProtocolName.trim() || (fieldValues.disease || "").trim() ||
            `Protocole du ${new Date().toLocaleDateString("fr-FR")}`;
          const protocol = await createPrescriptionTemplate({
            name: pName,
            disease: fieldValues.disease || null,
            diagnosis: fieldValues.diagnosis || null,
            medicines: medicines.filter((m) => m.name.trim().length > 0),
            biologicalTests: biologicalTests.length > 0 ? biologicalTests : null,
            radiologicalTests: radiologicalTests.length > 0 ? radiologicalTests : null,
            notes: fieldValues.notes || null,
          });
          if (!protocol.success) warnings.push(protocol.error || "Le protocole type n'a pas été enregistré.");
        } catch {
          warnings.push("Le protocole type n'a pas été enregistré.");
        }
      }
      if (validActs.length > 0 && !isSubstitute) {
        try {
          const acts = await saveClinicAdditionalActs(validActs.map((act) => ({
            name: act.name, fee: String(act.fee), isRefundable: act.isRefundable,
          })));
          if (!acts.success) warnings.push("Les actes complémentaires n'ont pas été mémorisés dans le catalogue.");
        } catch {
          warnings.push("Les actes complémentaires n'ont pas été mémorisés dans le catalogue.");
        }
      }
      if (warnings.length) alert(`Consultation clôturée, mais :\n${warnings.join("\n")}`);
      router.push(isRetroactiveMode ? "/dashboard/retroactive" : "/dashboard/history");
      router.refresh();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      alert("Erreur lors de la clôture : " + errorMsg);
      setIsFinishing(false);
    }
  }

  const filteredPastVisits = pastVisits.filter((v) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    const dateStr = formatVisitDateTime(v.date).toLowerCase();
    const medsStr = v.medicines.map((m) => `${m.name} ${m.instructions}`).join(" ").toLowerCase();
    const customStr = (v.customData || []).map((c) => `${c.label} ${c.value}`).join(" ").toLowerCase();
    const docStr = (v.documents || []).map((d) => `${d.title} ${d.notes}`).join(" ").toLowerCase();
    return (
      dateStr.includes(q) ||
      (v.disease && v.disease.toLowerCase().includes(q)) ||
      (v.diagnosis && v.diagnosis.toLowerCase().includes(q)) ||
      (v.notes && v.notes.toLowerCase().includes(q)) ||
      medsStr.includes(q) ||
      customStr.includes(q) ||
      docStr.includes(q)
    );
  });

  const tabs: {
    id: "dossier" | "ordonnance" | "cloture";
    step: string;
    label: string;
    icon: string;
    badge?: number;
  }[] = [
    { id: "dossier", step: "1", label: "Examen clinique", icon: "stethoscope" },
    {
      id: "ordonnance",
      step: "2",
      label: "Prescription / Ordonnance",
      icon: "prescriptions",
      badge: medicines.filter((m) => m.name.trim()).length || undefined,
    },
    { id: "cloture", step: "3", label: "Honoraires & Clôture", icon: "payments" },
  ];

  const vitalsFields = consultationFields.filter((f) => f.section === "vitals");

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.06)] relative">
      {/* Toast discret de confirmation (positionné en bas au centre pour ne jamais masquer l'en-tête ni les boutons) */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
          >
            <div className="bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold border border-slate-700">
              <span className="material-symbols-outlined text-emerald-400 text-[18px]">check_circle</span>
              <span>{toastMessage}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ============================================================
          BANNIÈRE RATTRAPAGE RÉTROACTIF
         ============================================================ */}
      {isRetroactiveMode && (
        <div className="px-5 sm:px-7 py-3.5 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2.5 text-amber-900">
            <span className="material-symbols-outlined text-[20px] text-amber-700 shrink-0">history_edu</span>
            <div className="text-xs">
              <span className="font-bold">Mode rattrapage de dossier passé :</span>{" "}
              <span className="text-amber-800">
                Ce dossier concerne une visite antérieure ({initialData.date ? new Date(initialData.date as string | number | Date).toLocaleDateString("fr-FR") : "date passée"}). Lors de la clôture, le règlement sera enregistré directement à la date de la visite sans passer par la file d&apos;encaissement.
              </span>
            </div>
          </div>
          <Link
            href="/dashboard/retroactive"
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
          >
            <span className="material-symbols-outlined text-[15px]">arrow_back</span>
            Retour aux dossiers
          </Link>
        </div>
      )}

      {/* ============================================================
          1. EN-TÊTE MÉDICAL CHIC & HIÉRARCHISÉ
         ============================================================ */}
      <div className="px-5 sm:px-7 py-5 bg-white border-b border-slate-200/80 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Identité Patient */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shrink-0 shadow-sm tracking-wide">
              {patientState.firstName[0]?.toUpperCase()}
              {patientState.lastName[0]?.toUpperCase()}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                  {patientState.lastName} {patientState.firstName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums border border-slate-200/80">
                  Visite #{visitId}
                </span>
                {isControl && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 text-[11px] font-bold border border-sky-200">
                    Contrôle
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-600 text-[11px] font-medium border border-slate-200/70">
                  {hasHistory
                    ? `${pastVisits.length} consultation${pastVisits.length > 1 ? "s" : ""} passée${pastVisits.length > 1 ? "s" : ""}`
                    : "1ère visite"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{patientState.age} ans</span>
                {patientState.gender && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>{patientState.gender === "F" ? "Femme" : "Homme"}</span>
                  </>
                )}
                <span className="text-slate-300">•</span>
                <span className="tabular-nums font-medium text-slate-700">{patientState.phone}</span>
                {patientState.city && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>{patientState.city}</span>
                  </>
                )}
                {patientState.bloodGroup && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="font-semibold text-rose-700">Groupe {patientState.bloodGroup}</span>
                  </>
                )}
                {patientState.mutuelle && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="font-medium text-slate-700">{patientState.mutuelle}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Actions & Statut de sauvegarde */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-auto">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                autoSaveStatus === "saving"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-emerald-50/70 text-emerald-700 border-emerald-200/80"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  autoSaveStatus === "saving" ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                }`}
              />
              <span>{autoSaveStatus === "saving" ? "Enregistrement..." : "Enregistré"}</span>
            </span>

            {hasHistory && (
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shadow-2xs"
                title="Consulter l'historique complet des visites passées"
              >
                <span className="material-symbols-outlined text-[16px] text-slate-600">history_edu</span>
                <span>Historique ({pastVisits.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                try {
                  await saveDossierSilently();
                  const validMeds = medicines.filter((m) => m.name.trim().length > 0);
                  await Promise.all([
                    savePrescription(visitId, validMeds),
                    saveMedicalDocuments(visitId, { medicalCertificate, referralRequest }),
                  ]);
                } catch {
                  // Ignorer et quitter
                }
                router.push(isRetroactiveMode ? "/dashboard/retroactive" : "/dashboard");
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              title="Sortir de la consultation (reste active jusqu'à clôture)"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span>Quitter</span>
            </button>
          </div>
        </div>

        {/* Rangée dédiée aux alertes cliniques critiques (uniquement si présentes) */}
        {((patientState.gender === "F" &&
          (patientState.gynecoObstetric?.pregnant || patientState.gynecoObstetric?.breastfeeding)) ||
          patientState.hasCurrentMedication ||
          patientState.allergies ||
          patientState.antecedents) && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            {patientState.gender === "F" && patientState.gynecoObstetric?.pregnant && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-100 border border-rose-300 text-rose-950 text-xs font-bold">
                <span className="material-symbols-outlined text-[14px] text-rose-700">pregnant_woman</span>
                <span>Grossesse en cours</span>
              </span>
            )}
            {patientState.gender === "F" && patientState.gynecoObstetric?.breastfeeding && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold">
                <span className="material-symbols-outlined text-[14px] text-amber-700">child_care</span>
                <span>Allaitement</span>
              </span>
            )}
            {patientState.allergies && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold"
                title={`Allergies : ${patientState.allergies}`}
              >
                <span className="material-symbols-outlined text-[14px] text-rose-600">warning</span>
                <span className="truncate max-w-[240px]">Allergie : {patientState.allergies}</span>
              </span>
            )}
            {patientState.hasCurrentMedication && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
                title={`Traitements en cours : ${patientState.currentMedications || "Oui"}`}
              >
                <span className="material-symbols-outlined text-[14px] text-amber-700">medication</span>
                <span className="truncate max-w-[240px]">
                  Traitement : {patientState.currentMedications || "En cours"}
                </span>
              </span>
            )}
            {patientState.antecedents && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold"
                title={`Antécédents : ${patientState.antecedents}`}
              >
                <span className="material-symbols-outlined text-[14px] text-slate-600">medical_information</span>
                <span className="truncate max-w-[240px]">Antécédent : {patientState.antecedents}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* ============================================================
          2. STEPPER MODERNE EN PILULES SEGMENTÉES
         ============================================================ */}
      <div className="px-5 sm:px-7 py-3 bg-slate-50/70 border-b border-slate-200/80 overflow-x-auto">
        <div className="inline-flex sm:flex items-center gap-2 sm:gap-3 min-w-max sm:min-w-0">
          {tabs.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            return (
              <div key={tab.id} className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-white text-slate-600 border border-slate-200/90 hover:border-slate-300 hover:text-slate-900 shadow-2xs"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold ${
                      isActive ? "bg-white text-slate-900" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.step}
                  </span>
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
                {idx < tabs.length - 1 && (
                  <span className="material-symbols-outlined text-[16px] text-slate-300 hidden sm:inline">
                    chevron_right
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ============================================================
          ONGLET 1 : EXAMEN CLINIQUE (DESIGN VERTICAL AÉRÉ EN 1 COLONNE)
         ============================================================ */}
      {activeTab === "dossier" && (
        <form
          id="consultation-dossier-form"
          onSubmit={handleSaveDossier}
          className="p-5 sm:p-8 max-w-4xl mx-auto space-y-6"
        >
          {/* BLOC 1 : Constantes & Mesures vitales */}
          {vitalsFields.length > 0 && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-slate-700">
                      monitor_heart
                    </span>
                    <h2 className="text-sm font-bold text-slate-900">
                      1. Constantes &amp; Mesures Vitales
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pré-remplies si saisies à l&apos;accueil, modifiables ou complétables par le médecin.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {bmi && (
                    <span className="text-xs font-bold text-sky-800 tabular-nums bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-xl">
                      IMC : {bmi} kg/m²
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {vitalsFields.map((field) => (
                  <div key={field.id} className="relative">
                    <span className="absolute left-3 top-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {field.label} {field.unit ? `(${field.unit})` : ""}
                    </span>
                    <input
                      type={field.type === "number" ? "number" : "text"}
                      value={
                        fieldValues[field.id] ??
                        (field.systemKey ? fieldValues[field.systemKey] : "") ??
                        ""
                      }
                      onChange={(e) => setFieldValue(field.id, e.target.value)}
                      placeholder={field.placeholder || ""}
                      className="w-full pt-6 pb-2 px-3 bg-slate-50/70 focus:bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-slate-900 transition shadow-2xs tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BLOC 2 : Antécédents & Terrain Médical (100% Médecin avec bouton d'activation) */}
          <PatientTerrainPanel
            patient={patientState}
            patientPathologies={patientPathologies}
            availablePathologies={availablePathologies}
            onTogglePathology={handleTogglePathology}
            customAntecedentOptions={settings?.customAntecedentOptions ?? null}
            onPatientUpdated={handlePatientTerrainUpdated}
            onToast={showToast}
            readOnly={!canEditPatientClinical}
            isOpen={isTerrainOpen}
            onToggleOpen={setIsTerrainOpen}
          />

          {/* BLOC 3 : Interrogatoire & Examen Clinique */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-700">
                  clinical_notes
                </span>
                <h2 className="text-sm font-bold text-slate-900">
                  3. Interrogatoire &amp; Examen Clinique
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Notes de consultation, diagnostic retenu et consignes destinées au patient.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-slate-500">
                  stethoscope
                </span>
                <span>Motif de consultation &amp; Symptômes</span>
              </label>
              <input
                type="text"
                value={fieldValues.disease || ""}
                onChange={(e) => setFieldValue("disease", e.target.value)}
                placeholder="Ex: Céphalées aiguës, fièvre depuis 48h, bilan de contrôle..."
                className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50/60 focus:bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-slate-500">
                  description
                </span>
                <span>Diagnostic &amp; Examen Clinique</span>
              </label>
              <textarea
                rows={6}
                value={fieldValues.diagnosis || ""}
                onChange={(e) => setFieldValue("diagnosis", e.target.value)}
                placeholder="Observations cliniques, auscultation, palpation, conclusions..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 focus:bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition shadow-2xs resize-y leading-relaxed"
              />
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
              <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-slate-500">assignment</span>
                <span>Instructions &amp; Conseils au patient à suivre</span>
              </label>
              <textarea
                rows={3}
                value={fieldValues.notes || ""}
                onChange={(e) => setFieldValue("notes", e.target.value)}
                placeholder="Ex: Repos 48h, bien s'hydrater, régime adapté, contrôle dans 7 jours..."
                className="w-full px-3.5 py-2.5 text-sm bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-2xs resize-y leading-relaxed"
              />
            </div>

            {/* Champs cliniques personnalisés configurés dans Paramètres */}
            {consultationFields.filter((f) => f.section === "clinical" && !f.systemKey).length > 0 && (
              <div className="p-4 rounded-xl bg-slate-50/50 border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Champs cliniques personnalisés
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {consultationFields
                    .filter((f) => f.section === "clinical" && !f.systemKey)
                    .map((field) => (
                      <div key={field.id} className={field.type === "textarea" ? "sm:col-span-2" : ""}>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          {field.label} {field.unit ? `(${field.unit})` : ""}
                        </label>
                        {field.type === "textarea" ? (
                          <textarea
                            rows={2}
                            value={fieldValues[field.id] || ""}
                            onChange={(e) => setFieldValue(field.id, e.target.value)}
                            placeholder={field.placeholder || ""}
                            className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                        ) : field.type === "select" ? (
                          <select
                            value={fieldValues[field.id] || ""}
                            onChange={(e) => setFieldValue(field.id, e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                          >
                            <option value="">Sélectionner...</option>
                            {(field.options || []).map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : field.type === "checkbox" ? (
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={fieldValues[field.id] === "Oui"}
                              onChange={(e) => setFieldValue(field.id, e.target.checked ? "Oui" : "")}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900"
                            />
                            <span>Oui</span>
                          </label>
                        ) : (
                          <input
                            type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                            value={fieldValues[field.id] || ""}
                            onChange={(e) => setFieldValue(field.id, e.target.value)}
                            placeholder={field.placeholder || ""}
                            className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* BLOC 4 : Bilan Biologique & Sanguin / Examens Radiologiques */}
          <div className="space-y-2">
            <div className="px-1">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-teal-700">biotech</span>
                <span>4. Bilan Biologique &amp; Sanguin / Examens Radiologiques</span>
              </h2>
            </div>
            <ClinicalInvestigationsPrescription
              initialBioTests={biologicalTests}
              initialRadioTests={radiologicalTests}
              onBioChange={(tests) => {
                setBiologicalTests(tests);
                void persistInvestigations(tests, investigationSnapshot.current.radio)
                  .catch((error) => alert(error instanceof Error ? error.message : "Enregistrement des examens impossible."));
              }}
              onRadioChange={(tests) => {
                setRadiologicalTests(tests);
                void persistInvestigations(investigationSnapshot.current.bio, tests)
                  .catch((error) => alert(error instanceof Error ? error.message : "Enregistrement des examens impossible."));
              }}
              onPrintOrder={(type) => {
                if (type === "biological") {
                  triggerPrint("bio_order");
                } else {
                  triggerPrint("radio_order");
                }
              }}
            />
          </div>

          {/* BLOC 5 : Bilans, Radios & Pièces Jointes apportés ou déposés */}
          <div className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-5 sm:p-6 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-violet-700">attach_file</span>
                <div>
                  <h2 className="text-sm font-bold text-violet-950">
                    5. Bilans, Radios &amp; Pièces Jointes ({documents.length})
                  </h2>
                  <p className="text-xs text-violet-900/70">
                    Documents déposés par l&apos;assistante à l&apos;accueil ou ajoutés pendant la consultation.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDocModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-violet-100 border border-violet-200 text-xs font-bold text-violet-800 transition cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>Ajouter / Déposer</span>
              </button>
            </div>

            {documents.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {documents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      if (d.fileUrl) setActiveDocPreview(d);
                      else setShowDocModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-violet-200 hover:border-violet-400 text-slate-800 text-xs font-semibold transition cursor-pointer shadow-2xs"
                    title={d.notes ? `Observation : ${d.notes}` : d.title}
                  >
                    <span className="material-symbols-outlined text-[16px] text-violet-700">
                      {d.fileUrl ? "visibility" : "description"}
                    </span>
                    <span className="truncate max-w-[200px]">{d.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                Aucun document rattaché pour cette visite. Cliquez sur « Ajouter / Déposer » si le patient apporte un bilan ou une radio.
              </p>
            )}
          </div>

          {/* Pied de formulaire Examen */}
          <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Toutes vos modifications sont sauvegardées automatiquement au fil de la saisie.
            </span>
            <button
              type="submit"
              disabled={isSavingDossier}
              className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-3 rounded-xl font-bold text-xs transition cursor-pointer shadow-xs ml-auto disabled:opacity-50"
            >
              <span>{isSavingDossier ? "Enregistrement..." : "Enregistrer et passer à l'ordonnance"}</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </form>
      )}

      {/* ============================================================
          ONGLET 2 : ORDONNANCE MÉDICALE (DESIGN VERTICAL AÉRÉ EN 1 COLONNE)
         ============================================================ */}
      {activeTab === "ordonnance" && (
        <div className="p-5 sm:p-8 max-w-4xl mx-auto space-y-6">
          {/* Alerte Vigilance Thérapeutique (Allergies, Antécédents, Traitements, Grossesse / Allaitement) */}
          {(patientState.allergies ||
            patientState.antecedents ||
            patientState.hasCurrentMedication ||
            (patientState.gender === "F" &&
              (patientState.gynecoObstetric?.pregnant || patientState.gynecoObstetric?.breastfeeding))) && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-50 via-amber-50/60 to-rose-50 border border-rose-200/90 shadow-2xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                <span className="material-symbols-outlined text-[18px]">warning</span>
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-bold text-rose-950 uppercase tracking-wider">
                  Vigilance Thérapeutique &amp; Contre-indications
                </h4>
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                  {patientState.gender === "F" && patientState.gynecoObstetric?.pregnant && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-200 text-rose-950 font-bold border border-rose-400">
                      <span className="material-symbols-outlined text-[14px]">pregnant_woman</span>
                      <span>Grossesse en cours — vigilance médicamenteuse &amp; radiologique</span>
                    </span>
                  )}
                  {patientState.gender === "F" && patientState.gynecoObstetric?.breastfeeding && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-200 text-amber-950 font-bold border border-amber-400">
                      <span className="material-symbols-outlined text-[14px]">child_care</span>
                      <span>Allaitement en cours</span>
                    </span>
                  )}
                  {patientState.allergies && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-100 text-rose-900 font-bold border border-rose-300">
                      <span className="material-symbols-outlined text-[14px] text-rose-700">do_not_disturb_on</span>
                      <span>Allergies connues : {patientState.allergies}</span>
                    </span>
                  )}
                  {patientState.antecedents && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 font-bold border border-amber-300">
                      <span className="material-symbols-outlined text-[14px] text-amber-700">medical_information</span>
                      <span>Antécédents médicaux : {patientState.antecedents}</span>
                    </span>
                  )}
                  {patientState.hasCurrentMedication && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-950 font-bold border border-amber-300">
                      <span className="material-symbols-outlined text-[14px] text-amber-700">medication</span>
                      <span>Traitement en cours : {patientState.currentMedications || "Oui"}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BLOC 1 : ORDONNANCE MÉDICAMENTS */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-700">medication</span>
                <h2 className="text-sm font-bold text-slate-900">1. Ordonnance Médicaments</h2>
              </div>
              {settings?.prescriptionTemplateUrl && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Template personnalisé
                </span>
              )}
            </div>

            {/* Barre d'outils Ordonnance (Ajout + Impression + PDF) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={addMedicine}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Ajouter un médicament</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLoadProtocolModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border border-indigo-200/90 text-xs font-bold transition cursor-pointer shadow-2xs"
                  title="Charger un protocole d'ordonnance prédéfini"
                >
                  <span className="material-symbols-outlined text-[16px] text-indigo-700">bookmark</span>
                  <span>Protocoles types ({protocols.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProtocolName(fieldValues.disease || "");
                    setShowSaveProtocolModal(true);
                  }}
                  disabled={medicines.filter((m) => m.name.trim().length > 0).length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Enregistrer cette ordonnance comme protocole type réutilisable"
                >
                  <span className="material-symbols-outlined text-[16px] text-slate-600">bookmark_add</span>
                  <span>Enregistrer protocole</span>
                </button>
              </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleSavePrescription("none")}
                className="px-3 py-1.5 text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                Enregistrer
              </button>

              <button
                type="button"
                onClick={() => handleSavePrescription("pdf")}
                className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[15px]">picture_as_pdf</span>
                <span>Télécharger PDF</span>
              </button>

              <button
                type="button"
                onClick={() => handleSavePrescription("print")}
                className="inline-flex items-center gap-1.5 bg-sky-700 hover:bg-sky-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[15px]">print</span>
                <span>Imprimer</span>
              </button>
            </div>
          </div>

          {/* Liste des médicaments */}
          {medicines.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                <span className="material-symbols-outlined text-2xl">prescriptions</span>
              </div>
              <p className="text-xs font-bold text-slate-700">Aucun médicament prescrit</p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={addMedicine}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Ajouter le premier médicament</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("cloture")}
                  className="px-4 py-2 text-slate-600 font-semibold text-xs hover:bg-slate-100 rounded-xl border border-slate-200 transition cursor-pointer"
                >
                  Sans ordonnance →
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 px-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span className="col-span-1">#</span>
                <span className="col-span-5">Médicament / Spécialité</span>
                <span className="col-span-5">Posologie &amp; Durée</span>
                <span className="col-span-1 text-right">Action</span>
              </div>

              {medicines.map((med, i) => (
                <div
                  key={i}
                  className="p-3 sm:p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>

                    <div className="flex-1 sm:w-5/12 min-w-0">
                      <MedicalAutocomplete
                        value={med.name}
                        onChange={(val) => updateMedicine(i, "name", val)}
                        onSelectInstruction={(inst) => updateMedicine(i, "instructions", inst)}
                        hideLabel={true}
                      />
                    </div>

                    <div className="flex-1 sm:w-6/12 min-w-0">
                      <input
                        type="text"
                        value={med.instructions}
                        onChange={(e) => updateMedicine(i, "instructions", e.target.value)}
                        placeholder="Posologie & durée (ex: 1 cp matin et soir pendant 7 jours)"
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-slate-900 shadow-xs"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setMedicines(medicines.filter((_, idx) => idx !== i))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer shrink-0 self-end sm:self-center"
                      title="Supprimer ce médicament"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>

                  {/* Raccourcis de posologies rapides en 1 clic */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-8 pt-0.5">
                    <span className="text-[10px] text-slate-400 font-semibold mr-1">Raccourcis :</span>
                    {[
                      "1 cp x 3/j",
                      "1 cp matin et soir",
                      "1 sachet si douleur",
                      "1 gélule au coucher",
                      "Pendant 5 jours",
                      "Pendant 7 jours",
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          const current = med.instructions.trim();
                          const nextVal = current ? `${current} • ${chip}` : chip;
                          updateMedicine(i, "instructions", nextVal);
                        }}
                        className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-200/80 border border-slate-200 text-slate-700 text-[10px] font-medium transition cursor-pointer shadow-2xs"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>

          {/* BLOC 2 : CERTIFICAT MÉDICAL (DÉSACTIVÉ PAR DÉFAUT) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-teal-600">verified</span>
                  <h2 className="text-sm font-bold text-slate-900">2. Certificat Médical</h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Repos / arrêt de travail, aptitude sportive ou scolaire, certificat de présence.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEnableCertificate(false);
                    setMedicalCertificate(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    !enableCertificate
                      ? "bg-slate-100 text-slate-900 border border-slate-300 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Non
                </button>
                <button
                  type="button"
                  onClick={() => setEnableCertificate(true)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    enableCertificate
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Oui
                </button>
              </div>
            </div>

            {enableCertificate && (
              <ConsultationExtraDocs
                mode="certificate"
                patient={patientState}
                settings={settings}
                disease={fieldValues.disease || ""}
                diagnosis={fieldValues.diagnosis || ""}
                biologicalTests={biologicalTests}
                radiologicalTests={radiologicalTests}
                certificateData={medicalCertificate}
                onCertificateChange={setMedicalCertificate}
                referralData={referralRequest}
                onReferralChange={setReferralRequest}
                onToast={showToast}
                visitDate={visitPrintDate}
              />
            )}
          </div>

          {/* BLOC 3 : DEMANDE / LETTRE POUR UN AUTRE MÉDECIN (DÉSACTIVÉ PAR DÉFAUT) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-sky-600">forward_to_inbox</span>
                  <h2 className="text-sm font-bold text-slate-900">
                    3. Demande d&apos;examen / Lettre Confrère
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Échographie, imagerie médicale, lettre d&apos;orientation ou avis spécialisé.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEnableReferral(false);
                    setReferralRequest(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    !enableReferral
                      ? "bg-slate-100 text-slate-900 border border-slate-300 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Non
                </button>
                <button
                  type="button"
                  onClick={() => setEnableReferral(true)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    enableReferral
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Oui
                </button>
              </div>
            </div>

            {enableReferral && (
              <ConsultationExtraDocs
                mode="referral"
                patient={patientState}
                settings={settings}
                disease={fieldValues.disease || ""}
                diagnosis={fieldValues.diagnosis || ""}
                biologicalTests={biologicalTests}
                radiologicalTests={radiologicalTests}
                certificateData={medicalCertificate}
                onCertificateChange={setMedicalCertificate}
                referralData={referralRequest}
                onReferralChange={setReferralRequest}
                onToast={showToast}
                visitDate={visitPrintDate}
              />
            )}
          </div>

          {/* Pied de navigation Ordonnance */}
          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => switchTab("dossier")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Revenir à l'examen</span>
            </button>

            <button
              type="button"
              onClick={() => handleSavePrescription("none")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer ml-auto"
            >
              <span>Passer aux honoraires &amp; clôture</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          ONGLET 3 : HONORAIRES & CLÔTURE (DESIGN VERTICAL AÉRÉ)
         ============================================================ */}
      {activeTab === "cloture" && (
        <form
          id="consultation-finish-form"
          onSubmit={handleFinish}
          className="p-5 sm:p-8 max-w-4xl mx-auto space-y-6"
        >
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
            {initialData.status === "finished" && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0">edit_note</span>
                <span>
                  <strong>Consultation déjà clôturée (Mode édition) :</strong> vous pouvez mettre à jour les informations sans réinitialiser un règlement déjà encaissé.
                </span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-700">payments</span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Honoraires &amp; Clôture de la visite</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Le montant consolidé sera transmis automatiquement à l&apos;accueil pour encaissement par l&apos;assistante.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            {/* Option directe : Consultation gratuite / Contrôle (0 DH) */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              isFreeConsultation
                ? "bg-emerald-50/80 border-emerald-300 shadow-2xs"
                : "bg-slate-50/80 border-slate-200/90"
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs transition ${
                    isFreeConsultation
                      ? "bg-emerald-600 text-white"
                      : "bg-white border border-slate-200 text-slate-500"
                  }`}>
                    <span className="material-symbols-outlined text-[20px]">
                      {isFreeConsultation ? "task_alt" : "money_off"}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Pas d'honoraires / Contrôle gratuit (0 DH)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Consultation de contrôle, avis sur bilan, simple question ou patient exonéré (aucun encaissement requis).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isFreeConsultation) {
                      setIsFreeConsultation(false);
                      setPaymentMethod("cash");
                    } else {
                      setIsFreeConsultation(true);
                      setPaymentMethod("free");
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 border whitespace-nowrap shadow-2xs ${
                    isFreeConsultation
                      ? "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700"
                      : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                >
                  {isFreeConsultation
                    ? "✓ Gratuité appliquée (0 DH)"
                    : "Appliquer 0 DH (Gratuit)"}
                </button>
              </div>
            </div>

            {!isFreeConsultation && (
              <>
                {/* LIGNE 1 : Consultation médicale de base */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-slate-600">stethoscope</span>
                      <span>Consultation médicale de base</span>
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setConsultationIsRefundable(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                          consultationIsRefundable
                            ? "bg-emerald-600 text-white shadow-2xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Remboursable
                      </button>
                      <button
                        type="button"
                        onClick={() => setConsultationIsRefundable(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                          !consultationIsRefundable
                            ? "bg-slate-900 text-white shadow-2xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Non remb.
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      value={consultationFee}
                      onChange={(e) => setConsultationFee(e.target.value)}
                      placeholder="250"
                      step="10"
                      className="w-full pr-14 pl-3.5 py-2 text-base font-bold text-slate-900 bg-white border border-slate-200 rounded-xl focus:border-slate-900 focus:outline-none tabular-nums shadow-2xs"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      DH
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-400 font-semibold mr-1">Tarifs usuels :</span>
                    {["150", "200", "250", "300", "400"].map((fee) => (
                      <button
                        key={fee}
                        type="button"
                        onClick={() => setConsultationFee(fee)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          consultationFee === fee
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        {fee} DH
                      </button>
                    ))}
                  </div>
                </div>

                {/* LIGNE 2 : Actes complémentaires (Échographie, ECG, Pansement...) */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-indigo-600">add_task</span>
                        <span>Actes complémentaires & Explorations</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Échographies, ECG, infiltrations, pansements ou soins techniques
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const newAct: ActItem = {
                          id: `act_${Date.now()}`,
                          name: "",
                          fee: "150",
                          isRefundable: false,
                        };
                        setAdditionalActs([...additionalActs, newAct]);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-xs transition cursor-pointer border border-indigo-200"
                    >
                      <span className="material-symbols-outlined text-[15px]">add</span>
                      <span>Ajouter un acte</span>
                    </button>
                  </div>

                  {/* Actes enregistrés pour ce cabinet uniquement */}
                  {savedClinicActs.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-slate-400 font-semibold mr-1">Mes actes mémorisés :</span>
                      {savedClinicActs.map((item) => (
                        <div
                          key={item.name}
                          className="inline-flex items-center rounded-lg bg-slate-50 border border-slate-200 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const newAct: ActItem = {
                                id: `act_${Date.now()}_${Math.random()}`,
                                name: item.name,
                                fee: item.fee,
                                isRefundable: Boolean(item.isRefundable),
                              };
                              setAdditionalActs([...additionalActs, newAct]);
                            }}
                            className="px-2 py-0.5 hover:bg-slate-100 text-slate-700 text-[11px] font-medium transition cursor-pointer"
                          >
                            + {item.name} ({item.fee} DH · {item.isRefundable ? "Remb." : "Non remb."})
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteClinicAdditionalAct(item.name);
                              setSavedClinicActs((prev) =>
                                prev.filter((a) => a.name.toLowerCase() !== item.name.toLowerCase())
                              );
                            }}
                            className="px-1.5 py-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 text-[11px] cursor-pointer border-l border-slate-200"
                            title="Retirer de mes actes mémorisés"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic">
                      Ajoutez un acte ci-dessus : il sera mémorisé automatiquement uniquement pour votre cabinet.
                    </p>
                  )}

                  {/* Liste des actes complémentaires ajoutés */}
                  {additionalActs.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      {additionalActs.map((act, index) => (
                        <div
                          key={act.id}
                          className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                        >
                          <input
                            type="text"
                            value={act.name}
                            onChange={(e) => {
                              const copy = [...additionalActs];
                              copy[index].name = e.target.value;
                              setAdditionalActs(copy);
                            }}
                            placeholder="Nom de l'acte (ex: Échographie...)"
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white rounded-lg border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900"
                          />

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <div className="relative w-24">
                              <input
                                type="number"
                                value={act.fee}
                                onChange={(e) => {
                                  const copy = [...additionalActs];
                                  copy[index].fee = e.target.value;
                                  setAdditionalActs(copy);
                                }}
                                placeholder="0"
                                step="10"
                                className="w-full pr-7 pl-2.5 py-1.5 text-xs font-bold bg-white rounded-lg border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900 tabular-nums"
                              />
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                                DH
                              </span>
                            </div>

                            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const copy = [...additionalActs];
                                  copy[index].isRefundable = true;
                                  setAdditionalActs(copy);
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                  act.isRefundable
                                    ? "bg-emerald-600 text-white shadow-2xs"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                Remboursable
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const copy = [...additionalActs];
                                  copy[index].isRefundable = false;
                                  setAdditionalActs(copy);
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                  !act.isRefundable
                                    ? "bg-slate-900 text-white shadow-2xs"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                Non remb.
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setAdditionalActs(additionalActs.filter((_, idx) => idx !== index));
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition cursor-pointer"
                              title="Supprimer cet acte"
                            >
                              <span className="material-symbols-outlined text-[16px]">close</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* TOTAL CONSOLIDÉ & INFORMATION CONFIDENTIALITÉ ACCUEIL */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Montant Global Transmis à l'Accueil
                      </span>
                      <p className="text-2xl font-black tabular-nums tracking-tight text-white mt-0.5">
                        {totalAmount} <span className="text-sm font-semibold text-slate-300">DH</span>
                      </p>
                    </div>

                    <div className="text-right text-xs space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px]">
                        <span>Part Remboursable :</span>
                        <strong className="text-white">{refundableTotal} DH</strong>
                      </div>
                      {nonRefundableTotal > 0 && (
                        <div className="block text-[11px] text-slate-400">
                          Non remboursable : <strong className="text-slate-200">{nonRefundableTotal} DH</strong>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-700/80 flex items-center gap-2 text-[11px] text-slate-300">
                    <span className="material-symbols-outlined text-[14px] text-emerald-400 shrink-0">verified_user</span>
                    <span>
                      L'assistante recevra uniquement le total de <strong>{totalAmount} DH</strong> à encaisser. Le détail médical reste strictement confidentiel.
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* Mode de règlement prévu */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
              <label className="block text-xs font-bold text-slate-900">
                Mode de règlement prévu
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { id: "cash", label: "Espèces", icon: "payments" },
                  { id: "card", label: "Carte", icon: "credit_card" },
                  { id: "check", label: "Chèque", icon: "fact_check" },
                  { id: "insurance", label: "Mutuelle", icon: "health_and_safety" },
                  { id: "free", label: "Gratuit", icon: "money_off" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(m.id);
                      if (m.id === "free") setIsFreeConsultation(true);
                      else setIsFreeConsultation(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      paymentMethod === m.id
                        ? "bg-slate-900 border-slate-900 text-white shadow-2xs"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{m.icon}</span>
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Prochain RDV de contrôle */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-2.5">
              <label className="block text-xs font-bold text-slate-900">
                Prochain rendez-vous de contrôle <span className="text-slate-400 font-normal">(optionnel)</span>
              </label>
              <div>
                <input
                  type="date"
                  name="nextAppointment"
                  className="w-full sm:w-72 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Option à la clôture : Mémoriser cette consultation comme protocole prédéfini */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              saveAsProtocolOnFinish
                ? "bg-indigo-50/80 border-indigo-300 shadow-2xs"
                : "bg-slate-50/80 border-slate-200/90"
            }`}>
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveAsProtocolOnFinish}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSaveAsProtocolOnFinish(checked);
                    if (checked && !finishProtocolName.trim()) {
                      setFinishProtocolName((fieldValues.disease || "").trim());
                    }
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-700 focus:ring-0 cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-indigo-700">bookmark_add</span>
                    <span>Enregistrer cette consultation comme protocole prédéfini</span>
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Mémorise l'ordonnance, l'explication clinique (diagnostic), les consignes et les bilans pour vos prochains patients.
                  </p>
                </div>
              </label>

              {saveAsProtocolOnFinish && (
                <div className="mt-3 pl-7">
                  <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                    Nom du protocole prédéfini *
                  </label>
                  <input
                    type="text"
                    value={finishProtocolName}
                    onChange={(e) => setFinishProtocolName(e.target.value)}
                    placeholder="Ex: Angine bactérienne adulte, Lombalgie aiguë..."
                    className="w-full px-3 py-2 text-xs font-semibold bg-white rounded-xl border border-indigo-200 text-slate-900 focus:outline-none focus:border-indigo-700"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => switchTab("ordonnance")}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Revenir à l'ordonnance</span>
            </button>

            <button
              type="button"
              onClick={() => triggerPrint("receipt")}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">receipt_long</span>
              <span>Imprimer reçu</span>
            </button>

            <button
              type="submit"
              disabled={isFinishing}
              className={`flex-1 px-5 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs ${
                isFreeConsultation || paymentMethod === "free"
                  ? "bg-slate-900 hover:bg-slate-800 text-white"
                  : "bg-emerald-700 hover:bg-emerald-800 text-white"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isFreeConsultation || paymentMethod === "free" ? "task_alt" : "check_circle"}
              </span>
              <span>
                {isFinishing
                  ? "Enregistrement en cours..."
                  : isRetroactiveMode
                  ? "Valider le dossier et enregistrer le règlement"
                  : isFreeConsultation || paymentMethod === "free"
                  ? isControl
                    ? "Valider le contrôle (0 DH — Sans encaissement)"
                    : "Valider la visite (0 DH — Sans encaissement)"
                  : "Clôturer et envoyer à l'assistante"}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* ============================================================
          POPUP MODAL : HISTORIQUE PATIENT & VISITES ANTÉRIEURES
         ============================================================ */}
      {showHistoryModal && hasHistory && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Historique médical — {patientState.lastName} {patientState.firstName} ({filteredPastVisits.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consultez les ordonnances, diagnostics et constantes des visites passées.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Rechercher..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  Fermer
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
            {filteredPastVisits.map((pv, idx) => {
              const isOpen = expandedVisits[pv.id] ?? false;
              const pastBmi = computePastBmi(pv.weight, pv.height);
              const vitalsList = [
                pv.bloodPressure ? { label: "Tension", val: `${pv.bloodPressure} mmHg` } : null,
                pv.heartRate ? { label: "Pouls", val: `${pv.heartRate} bpm` } : null,
                pv.temperature ? { label: "Temp.", val: `${pv.temperature} °C` } : null,
                pv.weight ? { label: "Poids", val: `${pv.weight} kg` } : null,
                pv.height ? { label: "Taille", val: `${pv.height} cm` } : null,
                pastBmi ? { label: "IMC", val: pastBmi } : null,
              ].filter(Boolean) as { label: string; val: string }[];

              return (
                <div key={pv.id} className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs">
                  <button
                    type="button"
                    onClick={() => toggleVisitExpand(pv.id)}
                    className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between gap-2 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {pastVisits.length - idx}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-900">
                          {formatVisitDateTime(pv.date)}
                        </span>
                        {pv.disease && (
                          <span className="text-xs text-slate-500 ml-2 font-medium">
                            — {pv.disease}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {pv.medicines.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
                          {pv.medicines.length} médicament{pv.medicines.length > 1 ? "s" : ""}
                        </span>
                      )}
                      <span className="material-symbols-outlined text-[18px] text-slate-400">
                        {isOpen ? "expand_less" : "expand_more"}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 space-y-3 border-t border-slate-100 text-xs">
                      {vitalsList.length > 0 && (
                        <div className="flex flex-wrap gap-4 p-2.5 rounded-lg bg-slate-50">
                          {vitalsList.map((vt) => (
                            <div key={vt.label}>
                              <span className="text-[10px] text-slate-400 block">{vt.label}</span>
                              <span className="font-bold text-slate-900">{vt.val}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {pv.diagnosis && (
                        <div>
                          <span className="font-bold text-slate-700 block mb-0.5">Diagnostic :</span>
                          <p className="text-slate-800 leading-relaxed whitespace-pre-line">{pv.diagnosis}</p>
                        </div>
                      )}

                      {pv.notes && (
                        <div>
                          <span className="font-bold text-slate-700 block mb-0.5">Notes &amp; Consignes :</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-line">{pv.notes}</p>
                        </div>
                      )}

                      {pv.customData && pv.customData.filter((c) => String(c.value ?? "").trim() !== "").length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1.5">Données complémentaires :</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {pv.customData
                              .filter((c) => String(c.value ?? "").trim() !== "")
                              .map((c, cIdx) => (
                                <div key={cIdx} className="rounded-lg bg-slate-50 px-2.5 py-1.5 border border-slate-200/70">
                                  <span className="text-[10px] font-semibold text-slate-500 block">{c.label}</span>
                                  <span className="text-slate-900 font-medium">{String(c.value)}</span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {pv.medicines.length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-bold text-slate-700">Prescription :</span>
                            <button
                              type="button"
                              onClick={() => handleRenewPrescription(pv.medicines)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[13px]">content_copy</span>
                              <span>Reconduire dans l'ordonnance</span>
                            </button>
                          </div>
                          <ul className="space-y-1">
                            {pv.medicines.map((m, mIdx) => (
                              <li key={mIdx} className="flex items-baseline gap-1.5">
                                <span className="text-slate-400">•</span>
                                <strong className="text-slate-900">{m.name}</strong>
                                {m.instructions && <span className="text-slate-500">— {m.instructions}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {((pv.biologicalTests && pv.biologicalTests.length > 0) ||
                        (pv.radiologicalTests && pv.radiologicalTests.length > 0)) && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          {pv.biologicalTests && pv.biologicalTests.length > 0 && (
                            <div>
                              <span className="font-bold text-slate-700 block mb-1">Bilans biologiques prescrits :</span>
                              <ul className="space-y-0.5">
                                {pv.biologicalTests.map((b, bIdx) => (
                                  <li key={bIdx} className="flex items-baseline gap-1.5">
                                    <span className="text-emerald-600">•</span>
                                    <span className="font-semibold text-slate-900">{b.name}</span>
                                    {b.instructions && <span className="text-slate-500">— {b.instructions}</span>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {pv.radiologicalTests && pv.radiologicalTests.length > 0 && (
                            <div>
                              <span className="font-bold text-slate-700 block mb-1">Examens radiologiques prescrits :</span>
                              <ul className="space-y-0.5">
                                {pv.radiologicalTests.map((r, rIdx) => (
                                  <li key={rIdx} className="flex items-baseline gap-1.5">
                                    <span className="text-sky-600">•</span>
                                    <span className="font-semibold text-slate-900">{r.name}</span>
                                    {r.modality && <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold">{r.modality}</span>}
                                    {r.indication && <span className="text-slate-500">— {r.indication}</span>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {pv.medicalCertificate && (
                        <div className="pt-2 border-t border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1">
                            Certificat médical ({pv.medicalCertificate.type}) :
                          </span>
                          <p className="text-slate-700 bg-teal-50/60 border border-teal-200/70 rounded-lg p-2.5 whitespace-pre-line">
                            {pv.medicalCertificate.body}
                          </p>
                        </div>
                      )}

                      {pv.referralRequest && (
                        <div className="pt-2 border-t border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1">
                            Demande / Lettre confrère ({pv.referralRequest.type}) :
                          </span>
                          <div className="text-slate-700 bg-sky-50/60 border border-sky-200/70 rounded-lg p-2.5 space-y-1">
                            {pv.referralRequest.recipient && (
                              <p><strong>Destinataire :</strong> {pv.referralRequest.recipient}</p>
                            )}
                            {pv.referralRequest.requestedExam && (
                              <p><strong>Examen / Objet :</strong> {pv.referralRequest.requestedExam}</p>
                            )}
                            {pv.referralRequest.clinicalContext && (
                              <p className="whitespace-pre-line"><strong>Contexte :</strong> {pv.referralRequest.clinicalContext}</p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Documents et bilans de cette consultation passée */}
                      {pv.documents && pv.documents.length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1.5 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[15px] text-violet-700">attach_file</span>
                            <span>Bilans & Documents joints ({pv.documents.length}) :</span>
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {pv.documents.map((doc) => (
                              <div
                                key={doc.id}
                                className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-col justify-between"
                              >
                                <div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                    <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 font-bold">
                                      {DOCUMENT_TYPE_LABELS[doc.type] || doc.type}
                                    </span>
                                    <span>{new Date(doc.createdAt).toLocaleDateString("fr-FR")}</span>
                                  </div>
                                  <strong className="text-slate-900 block truncate">{doc.title}</strong>
                                  {doc.notes && (
                                    <p className="text-slate-600 text-[11px] mt-0.5 italic">"{doc.notes}"</p>
                                  )}
                                </div>
                                {doc.fileUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveDocPreview(doc)}
                                    className="mt-2 py-1 px-2 rounded bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[13px] text-violet-700">visibility</span>
                                    <span>Visualiser</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        </div>
      )}

      {/* Impression Invisible Ordonnance */}
      {printDoc === "prescription" && (
        <PrescriptionPDF
          patient={patientState}
          medicines={medicines.filter((m) => m.name.trim().length > 0)}
          biologicalTests={biologicalTests}
          radiologicalTests={radiologicalTests}
          date={visitPrintDate}
          diagnosis={fieldValues.diagnosis || null}
          symptoms={fieldValues.disease || null}
          vitalsSummary={[
            ...vitalsFields
              .map((f) => {
                const v = (fieldValues[f.id] ?? (f.systemKey ? fieldValues[f.systemKey] : "") ?? "").trim();
                return v ? `${f.label}: ${v}${f.unit ? ` ${f.unit}` : ""}` : "";
              })
              .filter(Boolean),
            bmi ? `IMC: ${bmi} kg/m²` : "",
          ]
            .filter(Boolean)
            .join(" • ") || null}
          notes={fieldValues.notes || null}
          settings={settings}
        />
      )}

      {/* Impression Invisible Reçu */}
      {printDoc === "receipt" && (
        <ReceiptPDF
          patient={patientState}
          amount={isFreeConsultation ? "0" : String(totalAmount)}
          consultationFee={isFreeConsultation ? 0 : parseFloat(consultationFee) || 0}
          consultationIsRefundable={consultationIsRefundable}
          additionalActs={isFreeConsultation ? [] : additionalActs.filter((a) => a.name.trim().length > 0)}
          paymentMethod={isFreeConsultation ? "free" : paymentMethod}
          date={visitPrintDate}
          visitId={visitId}
          settings={settings}
        />
      )}

      {/* Impression Invisible Bilan Biologique */}
      {printDoc === "bio_order" && (
        <InvestigationOrderPDF
          type="biological"
          patient={patientState}
          items={biologicalTests}
          date={visitPrintDate}
          clinicalRenseignements={fieldValues.diagnosis || fieldValues.disease}
          settings={settings}
        />
      )}

      {/* Impression Invisible Bilan Radiologique */}
      {printDoc === "radio_order" && (
        <InvestigationOrderPDF
          type="radiological"
          patient={patientState}
          items={radiologicalTests}
          date={visitPrintDate}
          clinicalRenseignements={fieldValues.diagnosis || fieldValues.disease}
          settings={settings}
        />
      )}

      {/* Modal : Enregistrer comme protocole type */}
      {showSaveProtocolModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[18px]">bookmark_add</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Enregistrer comme protocole type</h3>
                  <p className="text-[11px] text-slate-500">Réutilisable pour vos futures ordonnances en 1 clic</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveProtocolModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Nom du protocole <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={protocolName}
                  onChange={(e) => setProtocolName(e.target.value)}
                  placeholder="Ex: Angine bactérienne adulte, Lombalgie aiguë..."
                  autoFocus
                  className="w-full px-3 py-2 text-xs font-semibold bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900 shadow-2xs"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Contenu qui sera mémorisé :
                </span>
                <p className="text-slate-700">
                  • <strong>{medicines.filter((m) => m.name.trim().length > 0).length}</strong> médicament(s) prescrit(s)
                </p>
                {biologicalTests.length > 0 && (
                  <p className="text-slate-700">
                    • <strong>{biologicalTests.length}</strong> bilan(s) biologique(s)
                  </p>
                )}
                {radiologicalTests.length > 0 && (
                  <p className="text-slate-700">
                    • <strong>{radiologicalTests.length}</strong> examen(s) radiologique(s)
                  </p>
                )}
                {fieldValues.disease && (
                  <p className="text-slate-700 truncate">
                    • Motif associé : <em>{fieldValues.disease}</em>
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveProtocolModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/80 transition cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSavingProtocol || !protocolName.trim()}
                onClick={handleSaveProtocol}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>{isSavingProtocol ? "Enregistrement..." : "Enregistrer le protocole"}</span>
                <span className="material-symbols-outlined text-[15px]">check</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal : Charger un protocole type */}
      {showLoadProtocolModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[18px]">bookmark</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Protocoles types d'ordonnance</h3>
                  <p className="text-[11px] text-slate-500">Sélectionnez un protocole pour pré-remplir l'ordonnance en 1 clic</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLoadProtocolModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
              {protocols.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-slate-300">bookmark_border</span>
                  <p className="text-xs font-bold text-slate-700">Aucun protocole enregistré</p>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                    Prescrivez vos médicaments puis cliquez sur « Enregistrer protocole » pour constituer votre bibliothèque clinique.
                  </p>
                </div>
              ) : (
                protocols.map((proto) => (
                  <div
                    key={proto.id}
                    className="p-3.5 rounded-xl border border-slate-200/90 bg-white hover:border-indigo-300 hover:bg-indigo-50/20 transition flex items-start justify-between gap-3 shadow-2xs group"
                  >
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-900">{proto.name}</h4>
                      {proto.disease && (
                        <p className="text-[11px] text-slate-500 mt-0.5">Motif : {proto.disease}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {proto.medicines.map((m, mIdx) => (
                          <span
                            key={mIdx}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200"
                          >
                            {m.name}
                          </span>
                        ))}
                        {proto.biologicalTests && proto.biologicalTests.length > 0 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-800 text-[10px] font-semibold border border-violet-200">
                            +{proto.biologicalTests.length} bilan(s) bio
                          </span>
                        )}
                        {proto.radiologicalTests && proto.radiologicalTests.length > 0 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-800 text-[10px] font-semibold border border-sky-200">
                            +{proto.radiologicalTests.length} radio(s)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-center">
                      <button
                        type="button"
                        onClick={() => handleApplyProtocol(proto)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[15px]">done</span>
                        <span>Appliquer</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          if (confirm(`Supprimer le protocole « ${proto.name} » ?`)) {
                            await deletePrescriptionTemplate(proto.id);
                            setProtocols((prev) => prev.filter((p) => p.id !== proto.id));
                            showToast("Protocole supprimé");
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Supprimer ce protocole"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowLoadProtocolModal(false)}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200/80 transition cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dédié : Dépôt & Consultation des Bilans & Pièces Jointes */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header Modal */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-violet-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[20px]">attach_file</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Dossier & Bilans Médicaux — {patient.lastName} {patient.firstName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Visite #{visitId} · Déposez vos clichés, analyses ou observations cliniques
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
                title="Fermer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Corps Modal en 2 Colonnes */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50/30">
              {/* Formulaire de dépôt (5 cols) */}
              <form
                onSubmit={handleAddDocument}
                className="lg:col-span-5 p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-3.5"
              >
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-violet-700">add_circle</span>
                  <span>Déposer un document ou motif</span>
                </h4>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Catégorie
                  </label>
                  <select
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium bg-white rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-900 shadow-2xs"
                  >
                    <option value="biologie">Bilan Biologique / Analyses sanguines</option>
                    <option value="imagerie">Imagerie Médicale (Radio, Scanner, Écho)</option>
                    <option value="compte_rendu">Compte-rendu médical / Spécialiste</option>
                    <option value="ordonnance_externe">Ordonnance antérieure / Externe</option>
                    <option value="note">Observation clinique / Note interne</option>
                    <option value="autre">Autre document</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Intitulé du document / motif
                  </label>
                  <input
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Ex: NFS + Bilan rénal, Radio Thorax..."
                    className="w-full px-3 py-2 text-xs font-medium bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Fichier numérique <span className="text-slate-400 font-normal">(Optionnel)</span>
                  </label>
                  <div className="relative">
                    <input
                      id="clinical-doc-file-input"
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {newDocFile ? (
                      <div className="p-2.5 rounded-xl border border-violet-200 bg-violet-50/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="material-symbols-outlined text-[18px] text-violet-700 shrink-0">
                            {newDocFile.fileType.startsWith("image/") ? "image" : "picture_as_pdf"}
                          </span>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {newDocFile.fileName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDocFile(null);
                            const el = document.getElementById("clinical-doc-file-input") as HTMLInputElement | null;
                            if (el) el.value = "";
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Retirer"
                        >
                          <span className="material-symbols-outlined text-[15px]">close</span>
                        </button>
                      </div>
                    ) : (
                      <label
                        htmlFor="clinical-doc-file-input"
                        className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-slate-200 hover:border-violet-400 rounded-xl bg-slate-50/50 hover:bg-white transition cursor-pointer text-center"
                      >
                        <span className="material-symbols-outlined text-[20px] text-slate-400 mb-1">
                          cloud_upload
                        </span>
                        <span className="text-xs font-semibold text-slate-700">
                          Glissez ou cliquez pour choisir un fichier
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5">
                          Photos (JPG, PNG) ou document PDF
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Observation clinique ou motif
                  </label>
                  <textarea
                    rows={3}
                    value={newDocNotes}
                    onChange={(e) => setNewDocNotes(e.target.value)}
                    placeholder="Résultats d'analyses, conclusions du confrère, consignes de surveillance..."
                    className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 shadow-2xs resize-y leading-relaxed"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUploadingDoc}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">save</span>
                  <span>{isUploadingDoc ? "Enregistrement..." : "Enregistrer dans le dossier"}</span>
                </button>
              </form>

              {/* Liste des documents attachés (7 cols) */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-slate-500">folder_shared</span>
                    <span>Documents attachés à cette visite ({documents.length})</span>
                  </h4>
                </div>

                {documents.length === 0 ? (
                  <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                      <span className="material-symbols-outlined text-[20px]">note_add</span>
                    </div>
                    <h5 className="text-xs font-bold text-slate-800">Aucun document rattaché</h5>
                    <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm mx-auto">
                      Déposez les bilans ou notez les motifs de cette consultation dans le formulaire à gauche.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
                    {documents.map((doc) => {
                      const isImg =
                        doc.fileType?.startsWith("image/") ||
                        doc.fileUrl?.startsWith("data:image/") ||
                        /\.(jpg|jpeg|png|webp)$/i.test(doc.fileName || "");

                      return (
                        <div
                          key={doc.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2 flex flex-col justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                                {DOCUMENT_TYPE_LABELS[doc.type] || doc.type}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteDocument(doc.id)}
                                className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition"
                                title="Supprimer"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </div>

                            <h5 className="font-bold text-slate-900 text-xs truncate" title={doc.title}>
                              {doc.title}
                            </h5>

                            {doc.notes && (
                              <p className="text-[11px] text-slate-600 line-clamp-3 italic leading-relaxed">
                                "{doc.notes}"
                              </p>
                            )}
                          </div>

                          {doc.fileUrl ? (
                            <button
                              type="button"
                              onClick={() => setActiveDocPreview(doc)}
                              className="w-full py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[11px] transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px] text-violet-700">
                                {isImg ? "visibility" : "open_in_new"}
                              </span>
                              <span>Visualiser</span>
                            </button>
                          ) : (
                            <div className="text-[10px] text-slate-400 italic pt-1">
                              Observation textuelle enregistrée
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Modal */}
            <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition cursor-pointer"
              >
                Terminer & Revenir à la consultation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visualiseur Modal Haute Résolution de Document / Bilan */}
      {activeDocPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                    {DOCUMENT_TYPE_LABELS[activeDocPreview.type] || activeDocPreview.type}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {activeDocPreview.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Patient : <strong>{patient.lastName} {patient.firstName}</strong> — Ajouté le {new Date(activeDocPreview.createdAt).toLocaleDateString("fr-FR")}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeDocPreview.fileUrl && (
                  <a
                    href={activeDocPreview.fileUrl}
                    download={activeDocPreview.fileName || "document_medical"}
                    className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition"
                    title="Télécharger le fichier"
                  >
                    <span className="material-symbols-outlined text-[18px]">download</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setActiveDocPreview(null)}
                  className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
                  title="Fermer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-100 min-h-[300px]">
              {activeDocPreview.notes && (
                <div className="w-full mb-4 p-3 rounded-xl bg-white border border-slate-200 text-xs">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Observation & Motif clinique
                  </span>
                  <p className="text-slate-800 leading-relaxed italic">
                    "{activeDocPreview.notes}"
                  </p>
                </div>
              )}

              {activeDocPreview.fileUrl ? (
                activeDocPreview.fileType?.startsWith("image/") ||
                activeDocPreview.fileUrl.startsWith("data:image/") ||
                /\.(jpg|jpeg|png|webp)$/i.test(activeDocPreview.fileName || "") ? (
                  <div className="max-w-full max-h-[60vh] overflow-auto flex items-center justify-center rounded-xl border border-slate-300 bg-black/5 p-2">
                    <img
                      src={activeDocPreview.fileUrl}
                      alt={activeDocPreview.title}
                      className="max-h-[58vh] max-w-full object-contain rounded-lg shadow-sm"
                    />
                  </div>
                ) : (
                  <iframe
                    src={`${activeDocPreview.fileUrl}#toolbar=0&navpanes=0&view=FitH`}
                    title={activeDocPreview.title}
                    className="w-full h-[72vh] rounded-xl border border-slate-200 bg-white shadow-sm"
                  />
                )
              ) : (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Observation textuelle sans fichier numérique joint.
                </div>
              )}
            </div>

            <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>{activeDocPreview.fileName || "Observation clinique"}</span>
              <button
                type="button"
                onClick={() => setActiveDocPreview(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
