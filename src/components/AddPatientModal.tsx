"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { addPatientAndVisit, searchPatients, createVisitForExistingPatient } from "@/actions/patients";
import { calculateAgeFromBirthDate } from "@/lib/ageUtils";
import { getLocalDateIso } from "@/lib/dateUtils";

export default function AddPatientModal() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<"search" | "new">("search");
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [mutuelleChoice, setMutuelleChoice] = useState("");
  const [customMutuelle, setCustomMutuelle] = useState("");
  const todayIso = getLocalDateIso();
  const [visitDate, setVisitDate] = useState(todayIso);
  const [isControl, setIsControl] = useState(false);
  const isPastVisitDate = Boolean(visitDate && visitDate < todayIso);
  const [birthDate, setBirthDate] = useState("");
  const computedAge = calculateAgeFromBirthDate(birthDate);
  const [city, setCity] = useState("");

  // Constantes accueil optionnelles
  const [showVitals, setShowVitals] = useState(false);
  const [bloodPressure, setBloodPressure] = useState("");
  const [heartRate, setHeartRate] = useState("");
  const [temperature, setTemperature] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");

  // Pièces jointes accueil optionnelles
  const [showDocs, setShowDocs] = useState(false);
  const [docList, setDocList] = useState<any[]>([]);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocType, setNewDocType] = useState("biologie");
  const [newDocNotes, setNewDocNotes] = useState("");
  const [newDocFile, setNewDocFile] = useState<{
    fileUrl: string;
    fileName: string;
    fileType: string;
  } | null>(null);

  // Dynamic IMC calculation
  const weightNum = parseFloat(weight.replace(",", "."));
  const heightNum = parseFloat(height.replace(",", "."));
  let bmi: string | null = null;
  if (weightNum > 0 && heightNum > 50) {
    const heightInMeters = heightNum > 3 ? heightNum / 100 : heightNum;
    const computed = weightNum / (heightInMeters * heightInMeters);
    if (!isNaN(computed) && isFinite(computed) && computed > 0) {
      bmi = computed.toFixed(1);
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert("Le fichier dépasse 10 Mo.");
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
      setNewDocNotes("");
      setNewDocFile(null);
      inputEl.value = "";
    };
    reader.readAsDataURL(file);
  };

  const handleAddDoc = () => {
    if (!newDocTitle.trim()) return;
    setDocList((prev) => [
      ...prev,
      {
        id: `doc_${Date.now()}`,
        title: newDocTitle.trim(),
        type: newDocType,
        fileName: newDocFile?.fileName || null,
        fileUrl: newDocFile?.fileUrl || null,
        fileType: newDocFile?.fileType || null,
        notes: newDocNotes.trim() || null,
        createdAt: new Date().toISOString(),
      },
    ]);
    setNewDocTitle("");
    setNewDocType("biologie");
    setNewDocNotes("");
    setNewDocFile(null);
  };

  // Recherche dynamique des patients existants
  async function handleSearch(query: string) {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const results = await searchPatients(query);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  const resetModalState = () => {
    setSearchQuery("");
    setSearchResults([]);
    setFeedbackMsg(null);
    setMutuelleChoice("");
    setCustomMutuelle("");
    setVisitDate(todayIso);
    setBirthDate("");
    setCity("");
    setShowVitals(false);
    setBloodPressure("");
    setHeartRate("");
    setTemperature("");
    setWeight("");
    setHeight("");
    setShowDocs(false);
    setIsControl(false);
    setDocList([]);
    setNewDocTitle("");
    setNewDocType("biologie");
    setNewDocNotes("");
    setNewDocFile(null);
  };

  // Admission d'un patient existant
  async function handleSelectExisting(patientId: number) {
    setIsLoading(true);
    const res = await createVisitForExistingPatient(patientId, {
      visitDate,
      bloodPressure: bloodPressure || null,
      heartRate: heartRate ? parseInt(heartRate, 10) : null,
      temperature: temperature || null,
      weight: weight || null,
      height: height || null,
      documents: docList,
      isControl,
    });
    setIsLoading(false);
    if (res.success) {
      setIsOpen(false);
      resetModalState();
      router.refresh();
    } else {
      setFeedbackMsg(res.error || "Erreur");
    }
  }

  // Inscription d'un nouveau patient
  async function handleSubmitNew(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const res = await addPatientAndVisit(formData);
    setIsLoading(false);
    if (res.success) {
      setIsOpen(false);
      resetModalState();
      router.refresh();
    } else {
      setFeedbackMsg(res.error || "Erreur");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setIsOpen(true); setFeedbackMsg(null); }}
        className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg font-medium text-xs shadow-[0_1px_2px_rgba(16,24,40,0.08)] transition cursor-pointer"
      >
        <span className="material-symbols-outlined text-[17px]">person_add</span>
        Nouvelle admission
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", duration: 0.3, bounce: 0.1 }}
              className="relative z-10 bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-100"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center text-teal-600">
                    <span className="material-symbols-outlined text-xl">person_add</span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight">Admission en Salle d'Attente</h2>
                    <p className="text-xs text-slate-500">Rechercher un dossier existant ou enregistrer un nouveau patient.</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsOpen(false)} 
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {/* Toggle Onglets : Patient Existant vs Nouveau */}
              <div className="p-4 bg-slate-50/40 border-b border-slate-100 flex gap-2">
                <button
                  type="button"
                  onClick={() => setTab("search")}
                  className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    tab === "search"
                      ? "bg-white text-teal-700 shadow-xs border border-slate-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">search</span>
                  Patient Déjà Enregistré
                </button>
                <button
                  type="button"
                  onClick={() => setTab("new")}
                  className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    tab === "new"
                      ? "bg-white text-teal-700 shadow-xs border border-slate-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">person_add_alt</span>
                  Nouveau Dossier
                </button>
              </div>

              {feedbackMsg && (
                <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                  <span className="material-symbols-outlined text-base">error</span>
                  <span>{feedbackMsg}</span>
                </div>
              )}

              {/* ONGLET 1 : RECHERCHE PATIENT EXISTANT */}
              {tab === "search" && (
                <div className="p-6 space-y-4 max-h-[75dvh] overflow-y-auto">
                  {/* Date & Type de visite */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-slate-600">medical_services</span>
                        <span>Type de visite</span>
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setIsControl(false)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                            !isControl
                              ? "bg-slate-900 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Consultation
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsControl(true)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                            isControl
                              ? "bg-sky-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Contrôle
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-slate-600">calendar_today</span>
                        <span>Date de la visite</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          max={todayIso}
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value || todayIso)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                        />
                        {isPastVisitDate && (
                          <button
                            type="button"
                            onClick={() => setVisitDate(todayIso)}
                            className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            Aujourd&apos;hui
                          </button>
                        )}
                      </div>
                    </div>
                    {isPastVisitDate && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                        Saisie rétroactive : ce patient sera enregistré directement dans l&apos;historique à la date choisie sans passer par la salle d&apos;attente d&apos;aujourd&apos;hui.
                      </p>
                    )}
                  </div>

                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => handleSearch(e.target.value)}
                      placeholder="Tapez un nom, téléphone ou CIN..."
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all shadow-xs"
                      autoFocus
                    />
                  </div>

                  {isSearching && (
                    <div className="text-center py-4 text-xs text-slate-400 flex items-center justify-center gap-2">
                      <span className="material-symbols-outlined animate-spin text-teal-600 text-base">sync</span>
                      Recherche dans les dossiers...
                    </div>
                  )}

                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {searchResults.map((p) => (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-xl border border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/40 transition-all flex items-center justify-between gap-3 group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-100/70 text-teal-800 flex items-center justify-center font-bold text-xs uppercase">
                            {p.firstName[0]}{p.lastName[0]}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                              <span>{p.lastName} {p.firstName}</span>
                              {p.cin && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono">
                                  {p.cin}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                              <span>{p.age} ans</span>
                              <span>•</span>
                              <span>{p.phone}</span>
                              {p.mutuelle && (
                                <>
                                  <span>•</span>
                                  <span className="text-teal-700 font-semibold">{p.mutuelle}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleSelectExisting(p.id)}
                          className="bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {isPastVisitDate ? "Enregistrer (passé)" : "Admettre"}
                        </button>
                      </div>
                    ))}

                    {searchQuery.length >= 2 && searchResults.length === 0 && !isSearching && (
                      <div className="text-center py-6 text-slate-400 text-xs">
                        <p>Aucun patient trouvé correspondant à "{searchQuery}".</p>
                        <button
                          type="button"
                          onClick={() => setTab("new")}
                          className="mt-2 text-teal-600 font-bold hover:underline"
                        >
                          + Créer un nouveau dossier
                        </button>
                      </div>
                    )}

                    {searchQuery.length < 2 && (
                      <p className="text-center py-6 text-xs text-slate-400">
                        Saisissez au moins 2 lettres pour rechercher un patient existant.
                      </p>
                    )}
                  </div>

                  {/* Constantes & Pièces jointes optionnelles à l'admission d'un patient existant */}
                  {searchResults.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowVitals((v) => !v)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">vital_signs</span>
                        <span>{showVitals ? "Masquer constantes" : "+ Constantes (optionnel)"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDocs((d) => !d)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">attach_file</span>
                        <span>{showDocs ? "Masquer pièces" : `+ Pièce jointe (${docList.length})`}</span>
                      </button>
                    </div>

                    {showVitals && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <input
                          type="text"
                          value={bloodPressure}
                          onChange={(e) => setBloodPressure(e.target.value)}
                          placeholder="Tension (12/8)"
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        />
                        <input
                          type="number"
                          value={heartRate}
                          onChange={(e) => setHeartRate(e.target.value)}
                          placeholder="Pouls (bpm)"
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={temperature}
                          onChange={(e) => setTemperature(e.target.value)}
                          placeholder="Temp (°C)"
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={weight}
                          onChange={(e) => setWeight(e.target.value)}
                          placeholder="Poids (kg)"
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={height}
                          onChange={(e) => setHeight(e.target.value)}
                          placeholder="Taille (cm)"
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        />
                        {bmi && (
                          <div className="col-span-2 sm:col-span-3 p-2 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-between text-[11px]">
                            <span className="font-bold text-teal-900">IMC calculé : {bmi} kg/m²</span>
                            <span className="text-teal-700 font-semibold">Transmis au médecin</span>
                          </div>
                        )}
                      </div>
                    )}

                    {showDocs && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newDocTitle}
                            onChange={(e) => setNewDocTitle(e.target.value)}
                            placeholder="Titre du document (ex: Bilan NFS)"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                          />
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleFileUpload}
                            className="text-[11px] text-slate-600"
                          />
                          <button
                            type="button"
                            onClick={handleAddDoc}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Joindre
                          </button>
                        </div>
                        {docList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {docList.map((d) => (
                              <span key={d.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px]">
                                {d.title}
                                <button
                                  type="button"
                                  onClick={() => setDocList((prev) => prev.filter((x) => x.id !== d.id))}
                                  className="text-rose-500 font-bold ml-1 cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  )}
                </div>
              )}

              {/* ONGLET 2 : NOUVEAU PATIENT */}
              {tab === "new" && (
                <form onSubmit={handleSubmitNew} className="p-4 sm:p-6 space-y-4 max-h-[75dvh] overflow-y-auto">
                  <input type="hidden" name="isControl" value={isControl ? "true" : "false"} />
                  {/* Date & Type de visite */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-slate-600">medical_services</span>
                        <span>Type de visite</span>
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setIsControl(false)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                            !isControl
                              ? "bg-slate-900 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Consultation
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsControl(true)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                            isControl
                              ? "bg-sky-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Contrôle
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-slate-600">calendar_today</span>
                        <span>Date de la visite</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          name="visitDate"
                          max={todayIso}
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value || todayIso)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                        />
                        {isPastVisitDate && (
                          <button
                            type="button"
                            onClick={() => setVisitDate(todayIso)}
                            className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            Aujourd&apos;hui
                          </button>
                        )}
                      </div>
                    </div>
                    {isPastVisitDate && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                        Saisie rétroactive : le dossier sera créé et enregistré directement dans l&apos;historique à cette date passée.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Nom de famille *</label>
                      <input 
                        type="text" 
                        name="lastName" 
                        required 
                        placeholder="Ex: Benali" 
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all" 
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Prénom *</label>
                      <input 
                        type="text" 
                        name="firstName" 
                        required 
                        placeholder="Ex: Yassine" 
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all" 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Téléphone *</label>
                      <input 
                        type="tel" 
                        name="phone" 
                        required 
                        placeholder="06 12 34 56 78" 
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all" 
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700">Date de naissance *</label>
                        {computedAge !== null && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                            {computedAge} ans
                          </span>
                        )}
                      </div>
                      <input
                        type="date"
                        name="birthDate"
                        required
                        max={todayIso}
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all"
                      />
                      <input type="hidden" name="age" value={computedAge ?? ""} />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Ville</label>
                      <input 
                        type="text" 
                        name="city" 
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Ex: Casablanca" 
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all" 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">CIN</label>
                      <input 
                        type="text" 
                        name="cin" 
                        placeholder="BE123456" 
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all uppercase" 
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Genre</label>
                      <select 
                        name="gender" 
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                      >
                        <option value="M">Masculin</option>
                        <option value="F">Féminin</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Groupe Sanguin</label>
                      <select 
                        name="bloodGroup" 
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-none"
                      >
                        <option value="">Non précisé</option>
                        <option value="A+">A+</option>
                        <option value="A-">A-</option>
                        <option value="B+">B+</option>
                        <option value="B-">B-</option>
                        <option value="AB+">AB+</option>
                        <option value="AB-">AB-</option>
                        <option value="O+">O+</option>
                        <option value="O-">O-</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Organisme Mutuelle / Assurance
                    </label>
                    <select
                      value={mutuelleChoice}
                      onChange={(e) => setMutuelleChoice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all cursor-pointer"
                    >
                      <option value="">Aucune / Sans mutuelle (Particulier)</option>
                      <option value="CNSS">CNSS (AMO)</option>
                      <option value="CNOPS">CNOPS (Secteur public)</option>
                      <option value="FAR">FAR (Forces Armées Royales)</option>
                      <option value="Saham">Saham / Sanlam</option>
                      <option value="RMA">RMA Watanya</option>
                      <option value="AXA">AXA Assurance</option>
                      <option value="Wafa Assurance">Wafa Assurance</option>
                      <option value="AtlantaSanad">AtlantaSanad</option>
                      <option value="MGPAP">MGPAP / Mutuelles publiques</option>
                      <option value="Autre">Autre organisme (Préciser...)</option>
                    </select>

                    {mutuelleChoice === "Autre" && (
                      <div className="mt-2">
                        <input
                          type="text"
                          value={customMutuelle}
                          onChange={(e) => setCustomMutuelle(e.target.value)}
                          placeholder="Saisir le nom de la mutuelle ou assurance..."
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 focus:outline-none transition-all"
                          autoFocus
                        />
                      </div>
                    )}

                    <input
                      type="hidden"
                      name="mutuelle"
                      value={mutuelleChoice === "Autre" ? customMutuelle.trim() : mutuelleChoice}
                    />
                  </div>

                  {/* Constantes prises à l'accueil (Optionnel) */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/50">
                    <button
                      type="button"
                      onClick={() => setShowVitals(!showVitals)}
                      className="w-full flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-teal-600 text-base">monitor_heart</span>
                        <span className="text-xs font-bold text-slate-800">
                          Prise de constantes à l'accueil (Optionnel)
                        </span>
                      </div>
                      <span className="material-symbols-outlined text-slate-400 text-base">
                        {showVitals ? "expand_less" : "expand_more"}
                      </span>
                    </button>

                    {showVitals && (
                      <div className="mt-3 pt-3 border-t border-slate-200/70 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Tension (mmHg)
                            </label>
                            <input
                              type="text"
                              name="bloodPressure"
                              value={bloodPressure}
                              onChange={(e) => setBloodPressure(e.target.value)}
                              placeholder="Ex: 12/8"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Pouls (bpm)
                            </label>
                            <input
                              type="number"
                              name="heartRate"
                              value={heartRate}
                              onChange={(e) => setHeartRate(e.target.value)}
                              placeholder="Ex: 72"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Température (°C)
                            </label>
                            <input
                              type="text"
                              name="temperature"
                              value={temperature}
                              onChange={(e) => setTemperature(e.target.value)}
                              placeholder="Ex: 37.2"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Poids (kg)
                            </label>
                            <input
                              type="text"
                              name="weight"
                              value={weight}
                              onChange={(e) => setWeight(e.target.value)}
                              placeholder="Ex: 70"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Taille (cm)
                            </label>
                            <input
                              type="text"
                              name="height"
                              value={height}
                              onChange={(e) => setHeight(e.target.value)}
                              placeholder="Ex: 175"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none"
                            />
                          </div>
                        </div>

                        {bmi && (
                          <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between text-xs">
                            <span className="font-bold text-teal-900">IMC calculé : {bmi} kg/m²</span>
                            <span className="text-[11px] text-teal-700 font-semibold">
                              Transmis automatiquement au médecin
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Pièces jointes & Bilans apportés (Optionnel) */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/50">
                    <button
                      type="button"
                      onClick={() => setShowDocs(!showDocs)}
                      className="w-full flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-teal-600 text-base">attach_file</span>
                        <span className="text-xs font-bold text-slate-800">
                          Pièces jointes & Bilans apportés ({docList.length})
                        </span>
                      </div>
                      <span className="material-symbols-outlined text-slate-400 text-base">
                        {showDocs ? "expand_less" : "expand_more"}
                      </span>
                    </button>

                    {showDocs && (
                      <div className="mt-3 pt-3 border-t border-slate-200/70 space-y-3">
                        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={newDocTitle}
                              onChange={(e) => setNewDocTitle(e.target.value)}
                              placeholder="Titre (ex: Bilan NFS, Radio thorax)"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                            />
                            <select
                              value={newDocType}
                              onChange={(e) => setNewDocType(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                            >
                              <option value="biologie">Bilan Biologique / Analyses</option>
                              <option value="imagerie">Imagerie / Radio / Scanner</option>
                              <option value="compte_rendu">Compte-rendu externe</option>
                              <option value="ordonnance_externe">Ordonnance antérieure</option>
                              <option value="autre">Autre document</option>
                            </select>
                          </div>
                          <div>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={handleFileUpload}
                              className="block w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 cursor-pointer"
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={!newDocTitle.trim()}
                              onClick={handleAddDoc}
                              className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              + Ajouter à la liste
                            </button>
                          </div>
                        </div>

                        {docList.length > 0 && (
                          <div className="space-y-1.5">
                            {docList.map((doc, idx) => (
                              <div key={idx} className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800 truncate">{doc.title} ({doc.fileName || doc.type})</span>
                                <button
                                  type="button"
                                  onClick={() => setDocList((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-slate-400 hover:text-red-600"
                                >
                                  <span className="material-symbols-outlined text-sm">delete</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <input type="hidden" name="documents" value={JSON.stringify(docList)} />
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                    <button 
                      type="button" 
                      onClick={() => setIsOpen(false)} 
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button 
                      type="submit" 
                      disabled={isLoading} 
                      className="flex items-center gap-2 bg-teal-600 hover:bg-teal-500 text-white px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-xs hover:shadow-md hover:shadow-teal-600/25 transition disabled:opacity-70 cursor-pointer"
                    >
                      {isLoading ? (
                        "Enregistrement..."
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-base">check</span>
                          Créer Dossier & Admettre
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
