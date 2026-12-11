"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  STANDARD_BIOLOGICAL_TESTS,
  STANDARD_RADIOLOGICAL_TESTS,
  BiologicalTestItem,
  RadiologicalTestItem,
} from "@/lib/clinicalTestsCatalog";
import {
  saveCustomClinicalTest,
  getClinicClinicalTests,
  PrescribedBioTest,
  PrescribedRadioTest,
} from "@/actions/clinicalTests";

interface ClinicalInvestigationsProps {
  initialBioTests?: PrescribedBioTest[];
  initialRadioTests?: PrescribedRadioTest[];
  onBioChange: (tests: PrescribedBioTest[]) => void;
  onRadioChange: (tests: PrescribedRadioTest[]) => void;
  onPrintOrder: (type: "biological" | "radiological") => void;
}

export default function ClinicalInvestigationsPrescription({
  initialBioTests = [],
  initialRadioTests = [],
  onBioChange,
  onRadioChange,
  onPrintOrder,
}: ClinicalInvestigationsProps) {
  const [activeTab, setActiveTab] = useState<"biological" | "radiological">("biological");

  // Prescribed tests states
  const [bioList, setBioList] = useState<PrescribedBioTest[]>(initialBioTests);
  const [radioList, setRadioList] = useState<PrescribedRadioTest[]>(initialRadioTests);

  // Custom clinic tests fetched from DB
  const [customTests, setCustomTests] = useState<any[]>([]);

  // Search & dropdown states
  const [bioSearch, setBioSearch] = useState("");
  const [radioSearch, setRadioSearch] = useState("");
  const [bioDropdownOpen, setBioDropdownOpen] = useState(false);
  const [radioDropdownOpen, setRadioDropdownOpen] = useState(false);
  const [showCustomBioForm, setShowCustomBioForm] = useState(false);
  const [customBioName, setCustomBioName] = useState("");
  const [customBioCategory, setCustomBioCategory] = useState("Analyses Générales");
  const [showCustomRadioForm, setShowCustomRadioForm] = useState(false);
  const [customRadioName, setCustomRadioName] = useState("");
  const [customRadioModality, setCustomRadioModality] = useState("Imagerie");
  const bioContainerRef = useRef<HTMLDivElement>(null);
  const radioContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (bioContainerRef.current && !bioContainerRef.current.contains(e.target as Node)) {
        setBioDropdownOpen(false);
      }
      if (radioContainerRef.current && !radioContainerRef.current.contains(e.target as Node)) {
        setRadioDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Load custom tests on mount
  useEffect(() => {
    getClinicClinicalTests().then((data) => {
      setCustomTests(data || []);
    });
  }, []);

  // Update parent when bioList or radioList changes
  const handleUpdateBio = (newList: PrescribedBioTest[]) => {
    setBioList(newList);
    onBioChange(newList);
  };

  const handleUpdateRadio = (newList: PrescribedRadioTest[]) => {
    setRadioList(newList);
    onRadioChange(newList);
  };

  // Add a biological test (standard or custom)
  const addBioTest = async (name: string, category?: string, instructions?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (bioList.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) return;

    const newTest: PrescribedBioTest = {
      id: `bio_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      category: category || "Analyses Générales",
      instructions: instructions || "",
    };

    const next = [...bioList, newTest];
    handleUpdateBio(next);
    setBioSearch("");

    // Persist permanently if not in standard catalog
    const isStandard = STANDARD_BIOLOGICAL_TESTS.some(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (!isStandard) {
      await saveCustomClinicalTest({
        type: "biological",
        name: trimmed,
        category: category || "Analyses Générales",
      });
      getClinicClinicalTests().then((data) => setCustomTests(data || []));
    }
  };

  const removeBioTest = (id: string) => {
    handleUpdateBio(bioList.filter((t) => t.id !== id));
  };

  const updateBioInstructions = (id: string, instructions: string) => {
    handleUpdateBio(
      bioList.map((t) => (t.id === id ? { ...t, instructions } : t))
    );
  };

  // Add a radiological test (standard or custom)
  const addRadioTest = async (name: string, modality?: string, indication?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (radioList.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) return;

    const newTest: PrescribedRadioTest = {
      id: `rad_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      modality: modality || "Imagerie",
      indication: indication || "",
    };

    const next = [...radioList, newTest];
    handleUpdateRadio(next);
    setRadioSearch("");

    // Persist permanently if not in standard catalog
    const isStandard = STANDARD_RADIOLOGICAL_TESTS.some(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (!isStandard) {
      await saveCustomClinicalTest({
        type: "radiological",
        name: trimmed,
        category: modality || "Imagerie",
      });
      getClinicClinicalTests().then((data) => setCustomTests(data || []));
    }
  };

  const removeRadioTest = (id: string) => {
    handleUpdateRadio(radioList.filter((t) => t.id !== id));
  };

  const updateRadioIndication = (id: string, indication: string) => {
    handleUpdateRadio(
      radioList.map((t) => (t.id === id ? { ...t, indication } : t))
    );
  };

  // Filtered recommendations for biological
  const filteredBioSuggestions = useMemo(() => {
    const q = bioSearch.trim().toLowerCase();
    const customBio = customTests.filter((c) => c.type === "biological");

    const all = [
      ...STANDARD_BIOLOGICAL_TESTS,
      ...customBio.map((c) => ({
        id: `custom_${c.id}`,
        name: c.name,
        category: c.category || "Personnalisé",
      })),
    ];

    if (!q) return all.slice(0, 14);
    return all.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
  }, [bioSearch, customTests]);

  // Filtered recommendations for radiological
  const filteredRadioSuggestions = useMemo(() => {
    const q = radioSearch.trim().toLowerCase();
    const customRad = customTests.filter((c) => c.type === "radiological");

    const all = [
      ...STANDARD_RADIOLOGICAL_TESTS,
      ...customRad.map((c) => ({
        id: `custom_${c.id}`,
        name: c.name,
        modality: c.category || "Imagerie",
      })),
    ];

    if (!q) return all.slice(0, 14);
    return all.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.modality.toLowerCase().includes(q)
    );
  }, [radioSearch, customTests]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
      {/* Header avec onglets de prescription paraclinique */}
      <div className="p-3 bg-slate-50/90 border-b border-slate-200/80 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("biological")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === "biological"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span className="material-symbols-outlined text-[15px] text-teal-600">biotech</span>
            <span>Bilan Biologique</span>
            {bioList.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold">
                {bioList.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("radiological")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === "radiological"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span className="material-symbols-outlined text-[15px] text-sky-600">radiology</span>
            <span>Examens Radiologiques</span>
            {radioList.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                {radioList.length}
              </span>
            )}
          </button>
        </div>

        {/* Indication d'inclusion dans l'ordonnance */}
        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
          <span>Inclus dans l'ordonnance</span>
        </div>
      </div>

      {/* ============================================================
          ONGLET 1 : BILAN BIOLOGIQUE (ANALYSES MÉDICALES)
         ============================================================ */}
      {activeTab === "biological" && (
        <div className="p-4 space-y-3">
          {/* Sélecteur déroulant minimaliste avec recherche */}
          <div ref={bioContainerRef} className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">
                  search
                </span>
                <input
                  type="text"
                  value={bioSearch}
                  onFocus={() => setBioDropdownOpen(true)}
                  onChange={(e) => {
                    setBioSearch(e.target.value);
                    setBioDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (bioSearch.trim()) {
                        addBioTest(bioSearch);
                        setBioDropdownOpen(false);
                      }
                    } else if (e.key === "Escape") {
                      setBioDropdownOpen(false);
                    }
                  }}
                  placeholder="Choisir dans la liste ou saisir une analyse (NFS, Glycémie...)"
                  className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-600 font-medium transition"
                />
                <button
                  type="button"
                  onClick={() => setBioDropdownOpen((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Ouvrir la liste des analyses"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {bioDropdownOpen ? "expand_less" : "expand_more"}
                  </span>
                </button>
              </div>
              {bioSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    addBioTest(bioSearch);
                    setBioDropdownOpen(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">add</span>
                  <span>Ajouter</span>
                </button>
              )}
            </div>

            {bioDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                {bioSearch.trim() &&
                  !filteredBioSuggestions.some(
                    (s) => s.name.toLowerCase() === bioSearch.trim().toLowerCase()
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        addBioTest(bioSearch);
                        setBioDropdownOpen(false);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-teal-700 hover:bg-teal-50 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add_circle</span>
                      <span>Ajouter &laquo; {bioSearch.trim()} &raquo;</span>
                    </button>
                  )}

                {filteredBioSuggestions.map((item) => {
                  const isSelected = bioList.some(
                    (t) => t.name.toLowerCase() === item.name.toLowerCase()
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          const target = bioList.find(
                            (t) => t.name.toLowerCase() === item.name.toLowerCase()
                          );
                          if (target) removeBioTest(target.id);
                        } else {
                          addBioTest(item.name, item.category);
                        }
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                        isSelected
                          ? "bg-teal-50/80 text-teal-900 font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[15px] text-teal-600 shrink-0">
                          {isSelected ? "check_circle" : "add"}
                        </span>
                        <span className="truncate">{item.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{item.category}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setBioDropdownOpen(false);
                    setCustomBioName(bioSearch.trim());
                    setShowCustomBioForm(true);
                  }}
                  className="sticky bottom-0 w-full px-3.5 py-2.5 text-left text-xs font-bold text-teal-700 bg-teal-50/95 hover:bg-teal-100 border-t border-teal-200 flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  <span>+ Autre (ajouter une nouvelle analyse permanente)</span>
                </button>
              </div>
            )}

            {showCustomBioForm && (
              <div className="mt-2.5 p-3 rounded-xl border border-teal-200 bg-teal-50/60 space-y-2">
                <p className="text-[11px] font-bold text-teal-900">
                  Nouvelle analyse biologique (enregistrée dans votre liste)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customBioName}
                    onChange={(e) => setCustomBioName(e.target.value)}
                    placeholder="Nom de l'analyse (ex: Dosage Vitamine B12)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-teal-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                  <input
                    type="text"
                    value={customBioCategory}
                    onChange={(e) => setCustomBioCategory(e.target.value)}
                    placeholder="Catégorie (ex: Biochimie)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-teal-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomBioForm(false);
                      setCustomBioName("");
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!customBioName.trim()) return;
                      await addBioTest(customBioName.trim(), customBioCategory.trim() || "Analyses Générales");
                      setCustomBioName("");
                      setShowCustomBioForm(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Enregistrer et ajouter
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Liste des analyses prescrites pour le patient */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span>Analyses sélectionnées ({bioList.length})</span>
              {bioList.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleUpdateBio([])}
                  className="text-[11px] font-medium text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  Tout effacer
                </button>
              )}
            </span>

            {bioList.length === 0 ? (
              <div className="py-3 px-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-[11px]">
                Aucune analyse sélectionnée.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {bioList.map((test, idx) => (
                  <div
                    key={test.id}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-teal-100 text-teal-800 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {test.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={test.instructions || ""}
                        onChange={(e) => updateBioInstructions(test.id, e.target.value)}
                        placeholder="Consigne (ex: À jeun)"
                        className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg w-36 sm:w-44 focus:outline-none focus:border-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => removeBioTest(test.id)}
                        className="w-6 h-6 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
                        title="Retirer"
                      >
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          ONGLET 2 : EXAMENS RADIOLOGIQUES (IMAGERIE MÉDICALE)
         ============================================================ */}
      {activeTab === "radiological" && (
        <div className="p-4 space-y-3">
          {/* Sélecteur déroulant minimaliste avec recherche */}
          <div ref={radioContainerRef} className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">
                  search
                </span>
                <input
                  type="text"
                  value={radioSearch}
                  onFocus={() => setRadioDropdownOpen(true)}
                  onChange={(e) => {
                    setRadioSearch(e.target.value);
                    setRadioDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (radioSearch.trim()) {
                        addRadioTest(radioSearch);
                        setRadioDropdownOpen(false);
                      }
                    } else if (e.key === "Escape") {
                      setRadioDropdownOpen(false);
                    }
                  }}
                  placeholder="Choisir dans la liste ou saisir un examen (Échographie, Radio...)"
                  className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-600 font-medium transition"
                />
                <button
                  type="button"
                  onClick={() => setRadioDropdownOpen((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Ouvrir la liste des examens"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {radioDropdownOpen ? "expand_less" : "expand_more"}
                  </span>
                </button>
              </div>
              {radioSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    addRadioTest(radioSearch);
                    setRadioDropdownOpen(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">add</span>
                  <span>Ajouter</span>
                </button>
              )}
            </div>

            {radioDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                {radioSearch.trim() &&
                  !filteredRadioSuggestions.some(
                    (s) => s.name.toLowerCase() === radioSearch.trim().toLowerCase()
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        addRadioTest(radioSearch);
                        setRadioDropdownOpen(false);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-sky-700 hover:bg-sky-50 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add_circle</span>
                      <span>Ajouter &laquo; {radioSearch.trim()} &raquo;</span>
                    </button>
                  )}

                {filteredRadioSuggestions.map((item) => {
                  const isSelected = radioList.some(
                    (t) => t.name.toLowerCase() === item.name.toLowerCase()
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          const target = radioList.find(
                            (t) => t.name.toLowerCase() === item.name.toLowerCase()
                          );
                          if (target) removeRadioTest(target.id);
                        } else {
                          addRadioTest(item.name, item.modality);
                        }
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                        isSelected
                          ? "bg-sky-50/80 text-sky-900 font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[15px] text-sky-600 shrink-0">
                          {isSelected ? "check_circle" : "add"}
                        </span>
                        <span className="truncate">{item.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{item.modality}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setRadioDropdownOpen(false);
                    setCustomRadioName(radioSearch.trim());
                    setShowCustomRadioForm(true);
                  }}
                  className="sticky bottom-0 w-full px-3.5 py-2.5 text-left text-xs font-bold text-sky-700 bg-sky-50/95 hover:bg-sky-100 border-t border-sky-200 flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  <span>+ Autre (ajouter un nouvel examen permanent)</span>
                </button>
              </div>
            )}

            {showCustomRadioForm && (
              <div className="mt-2.5 p-3 rounded-xl border border-sky-200 bg-sky-50/60 space-y-2">
                <p className="text-[11px] font-bold text-sky-900">
                  Nouvel examen radiologique (enregistré dans votre liste)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customRadioName}
                    onChange={(e) => setCustomRadioName(e.target.value)}
                    placeholder="Nom de l'examen (ex: IRM Genou droit)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                  <input
                    type="text"
                    value={customRadioModality}
                    onChange={(e) => setCustomRadioModality(e.target.value)}
                    placeholder="Modalité (ex: IRM, Scanner, Échographie)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomRadioForm(false);
                      setCustomRadioName("");
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!customRadioName.trim()) return;
                      await addRadioTest(customRadioName.trim(), customRadioModality.trim() || "Imagerie");
                      setCustomRadioName("");
                      setShowCustomRadioForm(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Enregistrer et ajouter
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Liste des examens radiologiques prescrits */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span>Examens d&apos;imagerie sélectionnés ({radioList.length})</span>
              {radioList.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleUpdateRadio([])}
                  className="text-[11px] font-medium text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  Tout effacer
                </button>
              )}
            </span>

            {radioList.length === 0 ? (
              <div className="py-3 px-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-[11px]">
                Aucun examen radiologique sélectionné.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {radioList.map((test, idx) => (
                  <div
                    key={test.id}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {test.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={test.indication || ""}
                        onChange={(e) => updateRadioIndication(test.id, e.target.value)}
                        placeholder="Renseignement / Indication clinique"
                        className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg w-40 sm:w-56 focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="button"
                        onClick={() => removeRadioTest(test.id)}
                        className="w-6 h-6 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
                        title="Retirer"
                      >
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
