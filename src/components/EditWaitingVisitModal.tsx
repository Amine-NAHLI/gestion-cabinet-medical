"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { updateWaitingVisitDetails } from "@/actions/patients";
import { calculateAgeFromBirthDate } from "@/lib/ageUtils";

export interface WaitingPatientData {
  id: number; // visit id
  patient: {
    id: number;
    firstName: string;
    lastName: string;
    phone: string;
    age: number;
    birthDate?: string | null;
    cin?: string | null;
    city?: string | null;
    mutuelle?: string | null;
    allergies?: string | null;
    antecedents?: string | null;
    hasCurrentMedication?: boolean | null;
    currentMedications?: string | null;
    medicationPrescribedBy?: string | null;
  };
  bloodPressure?: string | null;
  heartRate?: number | null;
  temperature?: string | null;
  weight?: string | null;
  height?: string | null;
  documents?: any[] | null;
}

export interface SecretaryPermissions {
  showVitals?: boolean;
  showAntecedentsAllergies?: boolean;
  showMedicalNotesDiagnosis?: boolean;
  showPrescriptionsAndTests?: boolean;
  showFullHistory?: boolean;
}

export default function EditWaitingVisitModal({
  data,
  permissions,
}: {
  data: WaitingPatientData;
  permissions?: SecretaryPermissions | null;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const canShowVitals = permissions?.showVitals ?? true;
  const canShowAntecedents = permissions?.showAntecedentsAllergies ?? true;

  const [activeSection, setActiveSection] = useState<"admin" | "vitals" | "docs">(
    canShowVitals ? "vitals" : "admin"
  );

  // Form states - Patient info
  const [phone, setPhone] = useState(data.patient.phone || "");
  const [birthDate, setBirthDate] = useState(data.patient.birthDate || "");
  const [age, setAge] = useState(String(data.patient.age || ""));
  const [city, setCity] = useState(data.patient.city || "");
  const [cin, setCin] = useState(data.patient.cin || "");
  const [mutuelle, setMutuelle] = useState(data.patient.mutuelle || "");
  const [allergies, setAllergies] = useState(data.patient.allergies || "");
  const [antecedents, setAntecedents] = useState(data.patient.antecedents || "");
  const [hasCurrentMedication, setHasCurrentMedication] = useState<boolean>(
    Boolean(data.patient.hasCurrentMedication)
  );
  const [currentMedications, setCurrentMedications] = useState(data.patient.currentMedications || "");
  const [medicationPrescribedBy, setMedicationPrescribedBy] = useState(
    data.patient.medicationPrescribedBy || ""
  );

  // Form states - Vitals
  const [bloodPressure, setBloodPressure] = useState(data.bloodPressure || "");
  const [heartRate, setHeartRate] = useState(data.heartRate ? String(data.heartRate) : "");
  const [temperature, setTemperature] = useState(data.temperature || "");
  const [weight, setWeight] = useState(data.weight || "");
  const [height, setHeight] = useState(data.height || "");

  // Form states - Documents
  const [docList, setDocList] = useState<any[]>(
    Array.isArray(data.documents) ? data.documents : []
  );
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocType, setNewDocType] = useState("biologie");
  const [newDocNotes, setNewDocNotes] = useState("");
  const [newDocFile, setNewDocFile] = useState<{
    fileUrl: string;
    fileName: string;
    fileType: string;
  } | null>(null);
  const [showAddDocForm, setShowAddDocForm] = useState(false);

  // Compute BMI dynamically
  const weightNum = parseFloat(weight.replace(",", "."));
  const heightNum = parseFloat(height.replace(",", "."));
  let bmi: string | null = null;
  let bmiCategory: { label: string; color: string } | null = null;
  if (weightNum > 0 && heightNum > 50) {
    const heightInMeters = heightNum > 3 ? heightNum / 100 : heightNum;
    const computedBmi = weightNum / (heightInMeters * heightInMeters);
    if (!isNaN(computedBmi) && computedBmi > 10 && computedBmi < 80) {
      bmi = computedBmi.toFixed(1);
      if (computedBmi < 18.5) {
        bmiCategory = { label: "Insuffisance pondérale", color: "text-amber-600 bg-amber-50" };
      } else if (computedBmi < 25) {
        bmiCategory = { label: "Poids normal", color: "text-emerald-700 bg-emerald-50" };
      } else if (computedBmi < 30) {
        bmiCategory = { label: "Surpoids", color: "text-amber-700 bg-amber-50" };
      } else {
        bmiCategory = { label: "Obésité", color: "text-red-700 bg-red-50" };
      }
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert("Le fichier dépasse la taille maximale autorisée (10 Mo).");
      return;
    }

    const inputEl = e.target;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;
      const autoTitle = newDocTitle.trim() || file.name.replace(/\.[^/.]+$/, "") || file.name;
      setDocList((prev) => [
        ...prev,
        {
          id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: autoTitle,
          type: newDocType,
          fileName: file.name,
          fileUrl: dataUrl,
          fileType: file.type,
          notes: newDocNotes.trim() || null,
          createdAt: new Date().toISOString(),
        },
      ]);
      setNewDocTitle("");
      setNewDocType("biologie");
      setNewDocNotes("");
      setNewDocFile(null);
      setShowAddDocForm(false);
      inputEl.value = "";
    };
    reader.readAsDataURL(file);
  };

  const handleAddDocument = () => {
    if (!newDocTitle.trim()) return;

    const newDoc = {
      id: `doc_${Date.now()}`,
      title: newDocTitle.trim(),
      type: newDocType,
      fileName: newDocFile?.fileName || null,
      fileUrl: newDocFile?.fileUrl || null,
      fileType: newDocFile?.fileType || null,
      notes: newDocNotes.trim() || null,
      createdAt: new Date().toISOString(),
    };

    setDocList((prev) => [...prev, newDoc]);
    setNewDocTitle("");
    setNewDocType("biologie");
    setNewDocNotes("");
    setNewDocFile(null);
    setShowAddDocForm(false);
  };

  const handleRemoveDocument = (docId: string) => {
    setDocList((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await updateWaitingVisitDetails({
        visitId: data.id,
        patientId: data.patient.id,
        phone,
        birthDate: birthDate || undefined,
        age: parseInt(age, 10) || undefined,
        city,
        cin,
        mutuelle,
        allergies,
        antecedents,
        hasCurrentMedication,
        currentMedications: hasCurrentMedication ? currentMedications : "",
        medicationPrescribedBy: hasCurrentMedication ? medicationPrescribedBy : "",
        bloodPressure,
        heartRate: heartRate ? parseInt(heartRate, 10) : null,
        temperature,
        weight,
        height,
        documents: docList,
        originalDocumentIds: Array.isArray(data.documents) ? data.documents.map((doc: any) => String(doc.id)) : [],
      });

      if (res.success) {
        setIsOpen(false);
        router.refresh();
      } else {
        alert(res.error || "Erreur lors de l'enregistrement des modifications.");
      }
    } catch (err) {
      console.error(err);
      alert("Erreur technique lors de l'enregistrement.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
        title="Compléter constantes, bilans ou coordonnées"
      >
        <span className="material-symbols-outlined text-[15px] text-teal-600">edit_note</span>
        <span>Modifier / Compléter</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative z-10 bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-100"
            >
              {/* Header */}
              <div className="p-5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center font-bold text-sm">
                    {data.patient.lastName[0]}
                    {data.patient.firstName[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {data.patient.lastName} {data.patient.firstName}
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200">
                        En salle d'attente
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Complétez les constantes, pièces jointes ou informations du dossier avant la consultation.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {/* Navigation Onglets */}
              <div className="p-3 bg-slate-50 border-b border-slate-100 flex gap-1.5 shrink-0">
                {canShowVitals && (
                  <button
                    type="button"
                    onClick={() => setActiveSection("vitals")}
                    className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                      activeSection === "vitals"
                        ? "bg-white text-teal-700 shadow-xs border border-slate-200"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">monitor_heart</span>
                    <span>Constantes & Vitals</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveSection("docs")}
                  className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    activeSection === "docs"
                      ? "bg-white text-teal-700 shadow-xs border border-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">attach_file</span>
                  <span>Pièces & Bilans ({docList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection("admin")}
                  className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    activeSection === "admin"
                      ? "bg-white text-teal-700 shadow-xs border border-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">person</span>
                  <span>Dossier & Infos</span>
                </button>
              </div>

              {/* Contenu Défilant */}
              <div className="p-5 overflow-y-auto space-y-5 flex-1">
                {/* SECTION 1: CONSTANTES */}
                {activeSection === "vitals" && (
                  <div className="space-y-4">
                    <div className="p-3 bg-teal-50/50 rounded-xl border border-teal-100 text-xs text-teal-900 flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-teal-600 text-lg shrink-0 mt-0.5">info</span>
                      <span>
                        Les constantes enregistrées ici seront immédiatement transmises et affichées sur l'écran du médecin dès l'ouverture de sa consultation.
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Tension Artérielle (mmHg)
                        </label>
                        <input
                          type="text"
                          value={bloodPressure}
                          onChange={(e) => setBloodPressure(e.target.value)}
                          placeholder="Ex: 12/8 ou 120/80"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Fréquence Cardiaque / Pouls (bpm)
                        </label>
                        <input
                          type="number"
                          value={heartRate}
                          onChange={(e) => setHeartRate(e.target.value)}
                          placeholder="Ex: 72"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Température (°C)
                        </label>
                        <input
                          type="text"
                          value={temperature}
                          onChange={(e) => setTemperature(e.target.value)}
                          placeholder="Ex: 37.2"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Poids (kg)
                        </label>
                        <input
                          type="text"
                          value={weight}
                          onChange={(e) => setWeight(e.target.value)}
                          placeholder="Ex: 72.5"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Taille (cm)
                        </label>
                        <input
                          type="text"
                          value={height}
                          onChange={(e) => setHeight(e.target.value)}
                          placeholder="Ex: 175"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    {/* Affichage automatique IMC */}
                    {bmi && bmiCategory && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-teal-600 text-xl">scale</span>
                          <div>
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                              Indice de Masse Corporelle (IMC)
                            </p>
                            <p className="text-base font-black text-slate-900">{bmi} kg/m²</p>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold border ${bmiCategory.color}`}
                        >
                          {bmiCategory.label}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* SECTION 2: DOCUMENTS ET PIECES JOINTES */}
                {activeSection === "docs" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Pièces jointes & Bilans du patient ({docList.length})
                      </h3>
                      {!showAddDocForm && (
                        <button
                          type="button"
                          onClick={() => setShowAddDocForm(true)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                          <span>Ajouter une pièce</span>
                        </button>
                      )}
                    </div>

                    {/* Formulaire d'ajout rapide */}
                    {showAddDocForm && (
                      <div className="p-4 rounded-2xl border border-teal-200 bg-teal-50/30 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-teal-900">Nouvelle pièce jointe</h4>
                          <button
                            type="button"
                            onClick={() => setShowAddDocForm(false)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <span className="material-symbols-outlined text-base">close</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Titre du document *
                            </label>
                            <input
                              type="text"
                              value={newDocTitle}
                              onChange={(e) => setNewDocTitle(e.target.value)}
                              placeholder="Ex: Bilan sanguin NFS / Glycémie"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Nature du document
                            </label>
                            <select
                              value={newDocType}
                              onChange={(e) => setNewDocType(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            >
                              <option value="biologie">Bilan Biologique / Analyses</option>
                              <option value="imagerie">Imagerie / Radio / Scanner / Écho</option>
                              <option value="compte_rendu">Compte-rendu médical externe</option>
                              <option value="ordonnance_externe">Ordonnance antérieure</option>
                              <option value="autre">Autre document</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Fichier joint (Image ou PDF, max 10 Mo)
                          </label>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleFileUpload}
                            className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                          />
                          {newDocFile && (
                            <p className="text-[11px] text-teal-700 font-semibold mt-1">
                              Fichier sélectionné : {newDocFile.fileName}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Note / Observation (optionnel)
                          </label>
                          <input
                            type="text"
                            value={newDocNotes}
                            onChange={(e) => setNewDocNotes(e.target.value)}
                            placeholder="Ex: Rapport apporté par le patient ce matin"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none"
                          />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAddDocForm(false)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={!newDocTitle.trim()}
                            onClick={handleAddDocument}
                            className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Ajouter à la liste
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Liste des documents existants */}
                    {docList.length === 0 ? (
                      <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl text-slate-400">
                        <span className="material-symbols-outlined text-3xl mb-1 text-slate-300">
                          folder_open
                        </span>
                        <p className="text-xs">Aucune pièce jointe ni bilan enregistré pour cette visite.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {docList.map((doc) => (
                          <div
                            key={doc.id}
                            className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3 shadow-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-lg">
                                  {doc.type === "biologie"
                                    ? "biotech"
                                    : doc.type === "imagerie"
                                    ? "radiology"
                                    : "description"}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">{doc.title}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {doc.fileName || "Note clinique"}
                                  {doc.notes ? ` • ${doc.notes}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {doc.fileUrl && (
                                <a
                                  href={doc.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition"
                                >
                                  Visualiser
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveDocument(doc.id)}
                                className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
                                title="Supprimer ce document"
                              >
                                <span className="material-symbols-outlined text-base">delete</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SECTION 3: DOSSIER ET MEDICAMENTS */}
                {activeSection === "admin" && (
                  <div className="space-y-4">
                    {/* Médicaments en cours */}
                    {!canShowAntecedents ? (
                      <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-500 flex items-center gap-2.5">
                        <span className="material-symbols-outlined text-[18px] text-slate-400">lock</span>
                        <span>Antécédents & Traitements : Masqués selon les droits de confidentialité définis par le praticien.</span>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-amber-700 text-base">medication</span>
                            <span>Le patient prend-il des médicaments actuellement ?</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setHasCurrentMedication(false)}
                              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                !hasCurrentMedication
                                  ? "bg-white text-slate-800 shadow-xs border border-slate-300"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              Non
                            </button>
                            <button
                              type="button"
                              onClick={() => setHasCurrentMedication(true)}
                              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                hasCurrentMedication
                                  ? "bg-amber-600 text-white shadow-xs"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              Oui
                            </button>
                          </div>
                        </div>

                        {hasCurrentMedication && (
                          <div className="space-y-3 pt-2 border-t border-amber-200/70">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Médicaments pris actuellement *
                              </label>
                              <textarea
                                rows={2}
                                value={currentMedications}
                                onChange={(e) => setCurrentMedications(e.target.value)}
                                placeholder="Ex: Kardegic 75mg (1 cp/j), Glucophage 1000mg, Tahor..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Ces médicaments ont été prescrits par qui ? *
                              </label>
                              <input
                                type="text"
                                value={medicationPrescribedBy}
                                onChange={(e) => setMedicationPrescribedBy(e.target.value)}
                                placeholder="Ex: Dr. Alami (Cardiologue), Médecin traitant, Automédication..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Téléphone</label>
                        <input
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Ville de résidence</label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Ex: Casablanca, Rabat, Fès..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-slate-700">Date de naissance</label>
                          {age && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-teal-50 text-teal-800 border border-teal-200">
                              {age} ans
                            </span>
                          )}
                        </div>
                        <input
                          type="date"
                          max={new Date().toISOString().split("T")[0]}
                          value={birthDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBirthDate(val);
                            const calc = calculateAgeFromBirthDate(val);
                            if (calc !== null) setAge(String(calc));
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">CIN</label>
                        <input
                          type="text"
                          value={cin}
                          onChange={(e) => setCin(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Mutuelle</label>
                        <input
                          type="text"
                          value={mutuelle}
                          onChange={(e) => setMutuelle(e.target.value)}
                          placeholder="CNSS, CNOPS..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {canShowAntecedents && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Allergies</label>
                          <input
                            type="text"
                            value={allergies}
                            onChange={(e) => setAllergies(e.target.value)}
                            placeholder="Ex: Pénicilline, AINS..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Antécédents</label>
                          <input
                            type="text"
                            value={antecedents}
                            onChange={(e) => setAntecedents(e.target.value)}
                            placeholder="Ex: HTA, Diabète..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-xs hover:shadow-md transition cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-base">save</span>
                  <span>{isSaving ? "Enregistrement..." : "Enregistrer les modifications"}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
