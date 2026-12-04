import {
  PrescriptionTemplateLayout,
  DEFAULT_PRESCRIPTION_LAYOUT,
} from "@/lib/consultationConfig";

interface PrescriptionPDFProps {
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    phone?: string;
    mutuelle?: string | null;
    cin?: string | null;
  };
  medicines: { name: string; instructions: string }[];
  biologicalTests?: Array<{ name: string; category?: string; instructions?: string }>;
  radiologicalTests?: Array<{ name: string; modality?: string; indication?: string }>;
  date: Date;
  diagnosis?: string | null;
  symptoms?: string | null;
  vitalsSummary?: string | null;
  notes?: string | null;
  settings?: {
    clinicName?: string;
    doctorName?: string;
    specialty?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    orderNumber?: string | null;
    taxId?: string | null;
    prescriptionTemplateUrl?: string | null;
    prescriptionTemplateLayout?: PrescriptionTemplateLayout | null;
    prescriptionPaperType?: string | null;
    prescriptionPaperSize?: string | null;
    prescriptionPrintOptions?: {
      showPatientInfo?: boolean;
      showDateCity?: boolean;
      showVitals?: boolean;
      showSymptoms?: boolean;
      showMedicines?: boolean;
      showBiologicalTests?: boolean;
      showRadiologicalTests?: boolean;
      showDiagnosis?: boolean;
      showNotes?: boolean;
      showSignatureBox?: boolean;
    } | null;
  } | null;
}

export default function PrescriptionPDF({
  patient,
  medicines,
  biologicalTests = [],
  radiologicalTests = [],
  date,
  diagnosis,
  symptoms,
  vitalsSummary,
  notes,
  settings,
}: PrescriptionPDFProps) {
  if (!patient) return null;

  const doctorName = settings?.doctorName?.trim() || "";
  const specialty = settings?.specialty?.trim() || "";
  const clinicName = settings?.clinicName?.trim() || "Cabinet Médical";
  const address = settings?.address?.trim() || "";
  const city = settings?.city?.trim() || "";
  const phone = settings?.phone?.trim() || "";
  const email = settings?.email?.trim() || "";
  const orderNumber = settings?.orderNumber?.trim() || "";

  const dateStr = date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;
  const locationLine = [address, city].filter(Boolean).join(", ");
  const contactLine = [phone ? `Tél : ${phone}` : "", email ? `Email : ${email}` : ""]
    .filter(Boolean)
    .join(" • ");

  const templateUrl = settings?.prescriptionTemplateUrl || null;
  const paperType = settings?.prescriptionPaperType || "blank_pure";
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };

  const isA5 = settings?.prescriptionPaperSize === "a5";

  // MODE 1 : TEMPLATE PERSONNALISÉ DU MÉDECIN (PHOTO OU PDF)
  // Si le médecin a explicitement choisi "Page Blanche Sans En-tête", on ignore l'image de fond.
  if (templateUrl && paperType !== "blank_pure") {
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: `
          @page {
            size: ${isA5 ? "A5 portrait" : "A4 portrait"};
            margin: 0mm !important;
          }
        `}} />
        <div
          className="hidden print:block print:fixed print:inset-0 print:bg-white print:z-[99999] w-full h-screen overflow-hidden"
          style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
        >
        {/* Image de fond plein cadre */}
        <img
          src={templateUrl}
          alt="Modèle d'ordonnance du cabinet"
          className="absolute inset-0 w-full h-full object-fill"
        />

        {/* Bloc Patient & Date calé sur le template */}
        {layout.showPatientInfo && (
          <div
            className="absolute z-10 text-slate-900"
            style={{
              top: `${layout.patientTop}%`,
              left: `${layout.patientLeft}%`,
              right: `${layout.medsRight}%`,
            }}
          >
            <p
              className="font-extrabold uppercase tracking-tight text-slate-950"
              style={{ fontSize: `${layout.fontSize}px` }}
            >
              Patient(e) : {patient.lastName} {patient.firstName} ({patient.age} ans)
            </p>
            <p
              className="text-slate-700 font-medium mt-0.5"
              style={{ fontSize: `${Math.max(11, layout.fontSize - 2)}px` }}
            >
              {formattedPlaceDate}
            </p>
          </div>
        )}

        {/* Zone Médicaments remplie directement sur le template */}
        <div
          className="absolute z-10 space-y-4 text-slate-900"
          style={{
            top: `${layout.medsTop}%`,
            left: `${layout.medsLeft}%`,
            right: `${layout.medsRight}%`,
          }}
        >
          {medicines.map((med, i) => (
            <div key={i} className="flex gap-3 items-start">
              <span
                className="font-bold font-mono text-slate-500 shrink-0"
                style={{ fontSize: `${Math.max(11, layout.fontSize - 1)}px` }}
              >
                {String(i + 1).padStart(2, "0")}.
              </span>
              <div className="flex-1">
                <p
                  className="font-extrabold uppercase text-slate-950 leading-snug"
                  style={{ fontSize: `${layout.fontSize + 1}px` }}
                >
                  {med.name}
                </p>
                {med.instructions && (
                  <p
                    className="italic text-slate-700 mt-0.5 pl-2 border-l-2 border-slate-300"
                    style={{ fontSize: `${Math.max(11, layout.fontSize - 1)}px` }}
                  >
                    {med.instructions}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      </>
    );
  }

  // MODE 2 : MODÈLE STANDARD (AVEC EN-TÊTE, PAGE BLANCHE VIERGE, OU PAPIER PRÉ-IMPRIMÉ)
  const isPreprinted = paperType === "preprinted";
  const isBlankPure = paperType === "blank_pure";
  const showCabinetHeader = !isPreprinted && !isBlankPure;

  const opts = settings?.prescriptionPrintOptions || {};
  const showPatientInfo = opts.showPatientInfo ?? true;
  const showDateCity = opts.showDateCity ?? true;
  const showVitals = opts.showVitals ?? false;
  const showSymptoms = opts.showSymptoms ?? false;
  const showMedicines = opts.showMedicines ?? true;
  const showBiologicalTests = opts.showBiologicalTests ?? true;
  const showRadiologicalTests = opts.showRadiologicalTests ?? true;
  const showDiagnosis = opts.showDiagnosis ?? false;
  const showNotes = opts.showNotes ?? false;
  const showSignatureBox = opts.showSignatureBox ?? true;

  // MODE 2A : POSITIONNEMENT LIBRE SUR PAGE BLANCHE VIERGE OU PAPIER PRÉ-IMPRIMÉ
  if (isBlankPure || isPreprinted) {
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: `
          @page {
            size: ${isA5 ? "A5 portrait" : "A4 portrait"};
            margin: 0mm !important;
          }
        `}} />
        <div
          className="hidden print:block print:fixed print:inset-0 print:bg-white print:z-[99999] text-slate-900 w-full h-screen overflow-hidden"
          style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
        >
          {/* Patient & Date positionnés librement */}
          {(showPatientInfo || showDateCity) && (
            <div
              className="absolute z-10 text-slate-900"
              style={{
                top: `${layout.patientTop}%`,
                left: `${layout.patientLeft}%`,
                right: `${layout.medsRight}%`,
              }}
            >
              {showPatientInfo && (
                <p
                  className="font-extrabold uppercase tracking-tight text-slate-950"
                  style={{ fontSize: `${layout.fontSize}px` }}
                >
                  Patient(e) : {patient.lastName} {patient.firstName} ({patient.age} ans)
                </p>
              )}
              {showDateCity && (
                <p
                  className="text-slate-700 font-medium mt-0.5"
                  style={{ fontSize: `${Math.max(10, layout.fontSize - 2)}px` }}
                >
                  {formattedPlaceDate}
                </p>
              )}
            </div>
          )}

          {/* Zone Contenu Libre (Diagnostic + Médicaments + Bilans + Consignes + Signature) */}
          <div
            className="absolute z-10 space-y-4 text-slate-900"
            style={{
              top: `${layout.medsTop}%`,
              left: `${layout.medsLeft}%`,
              right: `${layout.medsRight}%`,
            }}
          >
            {showVitals && vitalsSummary && vitalsSummary.trim().length > 0 && (
              <div
                className="text-slate-800 pb-2 border-b border-slate-200"
                style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
              >
                <span className="font-bold uppercase tracking-wider text-slate-500 text-[0.82em]">
                  Constantes :{" "}
                </span>
                <span>{vitalsSummary}</span>
              </div>
            )}

            {showSymptoms && symptoms && symptoms.trim().length > 0 && (
              <div
                className="text-slate-800 pb-2 border-b border-slate-200"
                style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
              >
                <span className="font-bold uppercase tracking-wider text-slate-500 text-[0.82em]">
                  Motif / Symptômes :{" "}
                </span>
                <span>{symptoms}</span>
              </div>
            )}

            {showDiagnosis && diagnosis && diagnosis.trim().length > 0 && (
              <div
                className="text-slate-800 leading-relaxed whitespace-pre-line pb-2 border-b border-slate-200"
                style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
              >
                <span className="font-bold uppercase text-slate-500 block text-[10px] mb-0.5">
                  Diagnostic &amp; Explication
                </span>
                {diagnosis}
              </div>
            )}

            {showMedicines && medicines.length > 0 && (
              <div className="space-y-3">
                {medicines.map((med, i) => (
                  <div key={i} className="flex gap-2.5 items-start">
                    <span
                      className="font-bold font-mono text-slate-500 shrink-0"
                      style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
                    >
                      {String(i + 1).padStart(2, "0")}.
                    </span>
                    <div className="flex-1">
                      <p
                        className="font-extrabold uppercase text-slate-950 leading-snug"
                        style={{ fontSize: `${layout.fontSize}px` }}
                      >
                        {med.name}
                      </p>
                      {med.instructions && (
                        <p
                          className="italic text-slate-700 mt-0.5 pl-2 border-l-2 border-slate-300"
                          style={{ fontSize: `${Math.max(10, layout.fontSize - 2)}px` }}
                        >
                          {med.instructions}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showBiologicalTests && biologicalTests.length > 0 && (
              <div className="pt-2 space-y-1.5 border-t border-slate-200/80">
                <p
                  className="font-bold uppercase tracking-wider text-slate-700"
                  style={{ fontSize: `${Math.max(10, layout.fontSize - 2)}px` }}
                >
                  Bilans Biologiques :
                </p>
                <ul className="space-y-1 pl-2">
                  {biologicalTests.map((b, idx) => (
                    <li
                      key={idx}
                      className="font-semibold text-slate-900"
                      style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
                    >
                      • {b.name}{b.instructions ? ` — ${b.instructions}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showRadiologicalTests && radiologicalTests.length > 0 && (
              <div className="pt-2 space-y-1.5 border-t border-slate-200/80">
                <p
                  className="font-bold uppercase tracking-wider text-slate-700"
                  style={{ fontSize: `${Math.max(10, layout.fontSize - 2)}px` }}
                >
                  Examens Radiologiques :
                </p>
                <ul className="space-y-1 pl-2">
                  {radiologicalTests.map((r, idx) => (
                    <li
                      key={idx}
                      className="font-semibold text-slate-900"
                      style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
                    >
                      • {r.name}{r.indication ? ` — ${r.indication}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showNotes && notes && notes.trim().length > 0 && (
              <div
                className="pt-2 text-slate-800 leading-relaxed whitespace-pre-line border-t border-slate-200/80"
                style={{ fontSize: `${Math.max(10, layout.fontSize - 1)}px` }}
              >
                <span className="font-bold uppercase text-slate-500 block text-[10px] mb-0.5">
                  Consignes &amp; Recommandations
                </span>
                {notes}
              </div>
            )}

            {showSignatureBox && (
              <div className="pt-8 flex justify-end">
                <div className="text-center w-44 space-y-10">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Signature et Cachet
                  </p>
                  <div className="border-b-2 border-slate-400 w-full" />
                </div>
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        @page {
          size: ${isA5 ? "A5 portrait" : "A4 portrait"};
          margin: 0mm !important;
        }
      `}} />
      <div
        className={`hidden print:block print:fixed print:inset-0 print:bg-white print:z-[99999] text-slate-900 w-full min-h-screen ${
          isA5 ? "p-8 max-w-[148mm]" : "p-12 max-w-[210mm]"
        } mx-auto`}
        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
      >
        {/* En-tête : complet si avec en-tête, marge réservée si pré-imprimé, totalement vide si page blanche vierge */}
        {showCabinetHeader ? (
          <div className={`flex justify-between items-start border-b-2 border-slate-900 ${isA5 ? "pb-4 mb-5" : "pb-6 mb-8"}`}>
            <div className="text-left space-y-1">
              <h1 className={`${isA5 ? "text-xl" : "text-2xl"} font-black uppercase tracking-wider text-slate-950 font-serif`}>
                {doctorName || clinicName}
              </h1>
              {specialty && (
                <p className={`${isA5 ? "text-xs" : "text-sm"} font-bold text-sky-800 tracking-wide`}>
                  {specialty}
                </p>
              )}
              {doctorName && clinicName && clinicName !== doctorName && (
                <p className="text-xs font-semibold text-slate-600">
                  {clinicName}
                </p>
              )}
              <div className="text-[10px] text-slate-500 font-medium pt-0.5 space-y-0.5">
                {locationLine && <p>{locationLine}</p>}
                {contactLine && <p>{contactLine}</p>}
                {orderNumber && <p className="font-mono text-[9px] text-slate-400">{orderNumber}</p>}
              </div>
            </div>

            {showDateCity && (
              <div className="text-right text-xs font-medium text-slate-600 space-y-1">
                <p className="text-slate-800 font-bold">{formattedPlaceDate}</p>
                <span className="inline-block px-2.5 py-0.5 bg-slate-100 rounded-md font-mono text-[9px] text-slate-600 uppercase">
                  Document Médical Officiel
                </span>
              </div>
            )}
          </div>
        ) : isPreprinted ? (
          /* Marge supérieure réservée pour l'en-tête officiel pré-imprimé du médecin */
          <div className={`${isA5 ? "h-28" : "h-36"} flex justify-end items-start mb-4`}>
            {showDateCity && <p className="text-xs text-slate-800 font-bold">{formattedPlaceDate}</p>}
          </div>
        ) : (
          /* Page blanche vierge sans en-tête */
          showDateCity && (
            <div className="flex justify-end mb-4">
              <p className="text-xs text-slate-800 font-bold">{formattedPlaceDate}</p>
            </div>
          )
        )}

        {/* Cartouche Informations Patient */}
        {showPatientInfo && (
          <div className={`${isA5 ? "mb-5 p-3.5" : "mb-8 p-4"} ${isBlankPure ? "border-b border-slate-200 pb-3 mb-5" : "bg-slate-50/90 rounded-xl border border-slate-200"}`}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                  Patient(e)
                </span>
                <span className={`${isA5 ? "text-base" : "text-lg"} font-black text-slate-900 uppercase`}>
                  {patient.lastName} {patient.firstName}
                </span>
                {patient.cin && (
                  <span className="block text-[11px] font-mono text-slate-500 font-bold mt-0.5">
                    CIN : {patient.cin}
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                  Informations
                </span>
                <span className={`${isA5 ? "text-sm" : "text-base"} font-bold text-slate-800`}>
                  {patient.age} ans
                </span>
                {patient.mutuelle && (
                  <span className="block text-[11px] font-semibold text-sky-700 mt-0.5">
                    Couverture : {patient.mutuelle}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Titre Ordonnance (masqué si page blanche vierge sans médicaments) */}
        {showMedicines && (
          <div className={`text-center ${isA5 ? "mb-5" : "mb-7"}`}>
            <h2 className={`${isA5 ? "text-lg" : "text-xl"} font-black uppercase tracking-[0.25em] inline-block border-b-2 border-slate-900 pb-1 font-serif`}>
              ORDONNANCE
            </h2>
          </div>
        )}

        {/* Contenu : Constantes + Motif + Diagnostic + Médicaments + Consignes */}
        <div className={`space-y-5 ${isA5 ? "min-h-[190px]" : "min-h-[280px]"} pl-2`}>
          {showVitals && vitalsSummary && vitalsSummary.trim().length > 0 && (
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs text-slate-800">
              <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mr-1.5">
                Constantes :
              </span>
              <span>{vitalsSummary}</span>
            </div>
          )}

          {showSymptoms && symptoms && symptoms.trim().length > 0 && (
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs text-slate-800">
              <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mr-1.5">
                Motif &amp; Symptômes :
              </span>
              <span>{symptoms}</span>
            </div>
          )}

          {showDiagnosis && diagnosis && diagnosis.trim().length > 0 && (
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 text-xs text-slate-800 leading-relaxed whitespace-pre-line">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Explication &amp; Diagnostic clinique
              </span>
              {diagnosis}
            </div>
          )}

          {showMedicines && medicines.length > 0 && (
            <div className="space-y-4">
              {medicines.map((med, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <div className="text-xs font-bold font-mono text-slate-400 mt-0.5">
                    {String(i + 1).padStart(2, "0")}.
                  </div>
                  <div className="flex-1">
                    <h3 className={`font-extrabold ${isA5 ? "text-sm" : "text-base"} uppercase text-slate-900 tracking-tight`}>
                      {med.name}
                    </h3>
                    {med.instructions && (
                      <p className="text-xs mt-0.5 text-slate-700 italic border-l-2 border-slate-300 pl-2.5 py-0.5">
                        {med.instructions}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {showBiologicalTests && biologicalTests.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Bilans Biologiques Prescrits
              </span>
              <ul className="space-y-1 pl-2">
                {biologicalTests.map((b, idx) => (
                  <li key={idx} className="text-xs font-bold text-slate-900">
                    • {b.name}{b.instructions ? ` — ${b.instructions}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showRadiologicalTests && radiologicalTests.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Examens Radiologiques &amp; Imagerie Prescrits
              </span>
              <ul className="space-y-1 pl-2">
                {radiologicalTests.map((r, idx) => (
                  <li key={idx} className="text-xs font-bold text-slate-900">
                    • {r.name}{r.indication ? ` — ${r.indication}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showNotes && notes && notes.trim().length > 0 && (
            <div className="pt-2 text-xs text-slate-800 leading-relaxed whitespace-pre-line border-t border-slate-200/70">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Consignes &amp; Recommandations
              </span>
              {notes}
            </div>
          )}
        </div>

        {/* Signature & Cachet Praticien */}
        {showSignatureBox && (
          <div className={`${isA5 ? "mt-8" : "mt-12"} flex justify-end`}>
            <div className={`text-center ${isA5 ? "w-48 space-y-12" : "w-60 space-y-14"}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Signature et Cachet du Médecin
              </p>
              <div className="border-b-2 border-slate-400 w-full" />
            </div>
          </div>
        )}

        {/* Mentions Bas de Page uniquement si avec en-tête officiel */}
        {showCabinetHeader && (
          <div className={`${isA5 ? "mt-8" : "mt-12"} pt-3 border-t border-slate-200 text-center text-[9px] text-slate-400`}>
            <p>Ordonnance médicale • Validité légale selon réglementation en vigueur</p>
          </div>
        )}
      </div>
    </>
  );
}
