"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { markUpdateAnnouncementSeen } from "@/actions/settings";

interface SlideItem {
  title: string;
  description: string;
  icon: string;
  accentClass: string;
}

const DOCTOR_SLIDES: SlideItem[] = [
  {
    title: "Bilans biologiques détaillés",
    description:
      "Dans votre fiche de consultation, remplacez l'ancienne note libre par un module structuré d'analyses sanguines (NFS, glycémie, lipides, bilan rénal, hépatique, thyroïdien...). Si un examen manque, ajoutez-le : il reste mémorisé pour votre cabinet.",
    icon: "biotech",
    accentClass: "bg-violet-700",
  },
  {
    title: "Bilans radiologiques et imagerie",
    description:
      "Prescrivez vos examens d'imagerie (échographie, radiographie, scanner TDM, IRM, ECG) en un clic, ajoutez vos propres examens de façon permanente, et imprimez directement une demande dédiée pour le centre de radiologie.",
    icon: "radiology",
    accentClass: "bg-sky-700",
  },
  {
    title: "Ordonnance page blanche, pré-imprimé et A4/A5",
    description:
      "Dans Paramètres > Modèle & Format d'ordonnance, choisissez entre une page blanche vierge sans aucun en-tête, votre papier pré-imprimé du cabinet, ou l'en-tête officiel généré, au format A4 ou A5.",
    icon: "description",
    accentClass: "bg-slate-900",
  },
  {
    title: "Choix des informations sur l'ordonnance",
    description:
      "Cochez dans vos Paramètres exactement ce que vous souhaitez imprimer sur votre ordonnance : médicaments et posologies, diagnostic ou explication clinique écrite, consignes, coordonnées du patient et signature.",
    icon: "tune",
    accentClass: "bg-slate-800",
  },
  {
    title: "Protocoles prédéfinis à la clôture",
    description:
      "Enregistrez vos ordonnances types avec l'explication clinique et les bilans associés, soit depuis l'onglet Ordonnance, soit en cochant l'option directement au moment de clôturer la visite, pour les réutiliser en 1 clic.",
    icon: "bookmark_add",
    accentClass: "bg-indigo-700",
  },
  {
    title: "Paiement multi-actes (Remboursable / Non remboursable)",
    description:
      "À la clôture d'une consultation, indiquez si la visite est remboursable ou non et ajoutez d'autres actes réalisés (échographie, ECG, soin...) avec leur tarif. L'assistante reçoit uniquement le total global à encaisser.",
    icon: "payments",
    accentClass: "bg-emerald-700",
  },
  {
    title: "Statistiques et export PDF complets",
    description:
      "Votre page Statistiques et le relevé PDF téléchargeable affichent désormais la ventilation complète : consultations de base, actes complémentaires, part remboursable, part non remboursable et activité du remplaçant.",
    icon: "analytics",
    accentClass: "bg-teal-700",
  },
  {
    title: "Confidentialité stricte pour le secrétariat",
    description:
      "Par défaut, les diagnostics, ordonnances, bilans et l'historique médical sont masqués à l'assistante. Dans Paramètres > Confidentialité Secrétariat, cochez uniquement les rubriques qu'elle est autorisée à consulter.",
    icon: "security",
    accentClass: "bg-rose-700",
  },
  {
    title: "Mode Médecin Remplaçant (Vacances)",
    description:
      "En cas d'absence, activez le mode Médecin Remplaçant avec sa date de début, sa date de fin, un nouvel email, un mot de passe et ses droits d'accès. Chaque visite effectuée par le remplaçant est identifiée dans votre historique.",
    icon: "badge",
    accentClass: "bg-indigo-800",
  },
  {
    title: "Classement des patients par pathologie",
    description:
      "Associez une ou plusieurs pathologies au dossier permanent de chaque patient (Diabète, HTA, Asthme ou nouvelle pathologie ajoutée librement) et filtrez votre annuaire par pathologie en un clic.",
    icon: "category",
    accentClass: "bg-amber-700",
  },
];

const ASSISTANT_SLIDES: SlideItem[] = [
  {
    title: "Traitements en cours et prescripteur",
    description:
      "Lors de l'inscription d'un patient, vous pouvez désormais indiquer s'il prend des médicaments actuellement et préciser par qui ces traitements ont été prescrits.",
    icon: "medication",
    accentClass: "bg-amber-600",
  },
  {
    title: "Ville de résidence du patient",
    description:
      "Un champ dédié vous permet de renseigner la ville du patient dès son enregistrement ou de la compléter à tout moment sur sa fiche.",
    icon: "location_on",
    accentClass: "bg-sky-700",
  },
  {
    title: "Saisie des constantes vitales à l'accueil",
    description:
      "Vous pouvez renseigner la taille, le poids (avec calcul automatique de l'IMC), la tension, la température et le pouls du patient dès son arrivée.",
    icon: "monitor_heart",
    accentClass: "bg-teal-700",
  },
  {
    title: "Ajout de pièces jointes dès l'arrivée",
    description:
      "Joignez directement les analyses, radiographies ou documents apportés par le patient au moment de son ajout en salle d'attente.",
    icon: "attach_file",
    accentClass: "bg-violet-700",
  },
  {
    title: "Modification des dossiers en salle d'attente",
    description:
      "Un document ou une information manquait à l'accueil ? Cliquez sur Modifier directement sur la fiche du patient en salle d'attente pour ajouter une pièce jointe ou compléter ses informations.",
    icon: "edit_document",
    accentClass: "bg-slate-900",
  },
  {
    title: "Grande notification d'entrée chez le médecin",
    description:
      "Lorsque le médecin appelle un patient pour le faire entrer en consultation, une grande notification s'affiche immédiatement sur votre écran avec le nom du patient appelé.",
    icon: "notifications_active",
    accentClass: "bg-indigo-700",
  },
  {
    title: "Encaissement direct du montant global",
    description:
      "En fin de consultation, vous recevez uniquement le montant total consolidé à encaisser auprès du patient, dans le respect des règles de confidentialité du cabinet.",
    icon: "payments",
    accentClass: "bg-emerald-700",
  },
];

export default function UpdateAnnouncementModal({
  role,
  showInitially,
}: {
  role: string;
  showInitially: boolean;
}) {
  const [isOpen, setIsOpen] = useState(showInitially);
  const [step, setStep] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

  if (!isOpen) return null;

  const slides = role === "doctor" ? DOCTOR_SLIDES : ASSISTANT_SLIDES;
  const current = slides[step];
  const isLast = step === slides.length - 1;

  const handleFinish = async () => {
    setIsClosing(true);
    try {
      await markUpdateAnnouncementSeen();
    } finally {
      setIsOpen(false);
      setIsClosing(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col"
        >
          {/* En-tête */}
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold uppercase tracking-wider">
                Nouveauté
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {step + 1} / {slides.length}
              </span>
            </div>
            <button
              type="button"
              onClick={handleFinish}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
              title="Fermer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Contenu de la page courante */}
          <div className="p-6 sm:p-7 space-y-4">
            <div className="flex items-start gap-4">
              <div
                className={`w-12 h-12 rounded-2xl ${current.accentClass} text-white flex items-center justify-center shrink-0 shadow-sm`}
              >
                <span className="material-symbols-outlined text-[24px]">{current.icon}</span>
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  {current.title}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  {current.description}
                </p>
              </div>
            </div>

            {/* Indicateur de progression */}
            <div className="flex items-center justify-center gap-1.5 pt-3">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStep(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === step ? "w-7 bg-slate-900" : "w-2 bg-slate-200 hover:bg-slate-300"
                  }`}
                  aria-label={`Page ${idx + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Pied de navigation */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Précédent
            </button>

            <div className="flex items-center gap-2">
              {!isLast ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(slides.length - 1, s + 1))}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  <span>Suivant</span>
                  <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isClosing}
                  onClick={handleFinish}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <span>{isClosing ? "Validation..." : "Compris, accéder à mon espace"}</span>
                  <span className="material-symbols-outlined text-[15px]">check</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
