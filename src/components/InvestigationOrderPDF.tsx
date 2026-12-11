interface InvestigationOrderPDFProps {
  type: "biological" | "radiological";
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    phone?: string;
    mutuelle?: string | null;
    cin?: string | null;
  };
  items: Array<{
    name: string;
    category?: string;
    instructions?: string;
    modality?: string;
    indication?: string;
  }>;
  date: Date;
  clinicalRenseignements?: string;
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
    prescriptionPaperType?: string | null;
    prescriptionPaperSize?: string | null;
  } | null;
}

export default function InvestigationOrderPDF({
  type,
  patient,
  items,
  date,
  clinicalRenseignements,
  settings,
}: InvestigationOrderPDFProps) {
  if (!patient || items.length === 0) return null;

  const paperType = settings?.prescriptionPaperType || "with_header";
  const isPreprinted = paperType === "preprinted";
  const isBlankPure = paperType === "blank_pure";
  const showCabinetHeader = !isPreprinted && !isBlankPure;
  const isA5 = settings?.prescriptionPaperSize === "a5";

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

  const title =
    type === "biological"
      ? "DEMANDE D'ANALYSES BIOLOGIQUES"
      : "DEMANDE D'EXAMENS D'IMAGERIE MÉDICALE";

  const subHeader =
    type === "biological"
      ? "À l'attention du Laboratoire d'Analyses Médicales"
      : "À l'attention du Centre de Radiologie / Imagerie Médicale";

  return (
    <div
      className={`hidden print:block print:static print:bg-white print:z-[99999] text-slate-900 w-full min-h-screen ${
        isA5 ? "p-8 max-w-[148mm]" : "p-12 max-w-[210mm]"
      } mx-auto`}
      style={{
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {/* En-tête selon choix : complet, pré-imprimé, ou page blanche vierge */}
      {showCabinetHeader ? (
        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5 mb-6">
          <div className="text-left space-y-1">
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-slate-950 font-serif">
              {doctorName || clinicName}
            </h1>
            {specialty && (
              <p className="text-xs sm:text-sm font-bold text-sky-800 tracking-wide">{specialty}</p>
            )}
            <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium pt-0.5 space-y-0.5">
              {locationLine && <p>{locationLine}</p>}
              {contactLine && <p>{contactLine}</p>}
              {orderNumber && <p className="font-mono text-[10px] text-slate-400">{orderNumber}</p>}
            </div>
          </div>

          <div className="text-right text-xs font-medium text-slate-600 space-y-1">
            <p className="text-slate-800 font-bold">{formattedPlaceDate}</p>
            <span className="inline-block px-2.5 py-0.5 bg-slate-100 rounded-md font-mono text-[9px] text-slate-600 uppercase">
              Prescription Paraclinique
            </span>
          </div>
        </div>
      ) : isPreprinted ? (
        /* Marge haute calibrée pour papier pré-imprimé du cabinet */
        <div className={`${isA5 ? "h-28" : "h-36"} flex justify-end items-start mb-4`}>
          <p className="text-xs text-slate-800 font-bold">{formattedPlaceDate}</p>
        </div>
      ) : (
        /* Page blanche vierge sans en-tête */
        <div className="flex justify-end mb-4">
          <p className="text-xs text-slate-800 font-bold">{formattedPlaceDate}</p>
        </div>
      )}

      {/* Cartouche Informations Patient */}
      <div className="mb-6 bg-slate-50/90 p-4 rounded-xl border border-slate-200">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              Patient(e)
            </span>
            <span className="text-base font-black text-slate-900 uppercase">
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
            <span className="text-sm font-bold text-slate-800">{patient.age} ans</span>
            {patient.mutuelle && (
              <span className="block text-[11px] font-semibold text-sky-700 mt-0.5">
                Couverture : {patient.mutuelle}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Titre Document */}
      <div className="text-center mb-6">
        <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.2em] inline-block border-b-2 border-slate-900 pb-1 font-serif">
          {title}
        </h2>
        <p className="text-[11px] font-medium text-slate-500 mt-1">{subHeader}</p>
      </div>

      {/* Renseignement clinique éventuel */}
      {clinicalRenseignements && (
        <div className="mb-5 p-3 rounded-lg bg-sky-50/60 border border-sky-200 text-xs">
          <span className="font-bold text-sky-950 uppercase tracking-wider text-[10px] block mb-0.5">
            Renseignements cliniques :
          </span>
          <p className="text-slate-800 font-medium italic">{clinicalRenseignements}</p>
        </div>
      )}

      {/* Liste des Examens demandés */}
      <div className="space-y-4 min-h-[260px] pl-2 mb-8">
        <p className="text-xs font-bold text-slate-700 mb-2">
          Prière de réaliser chez le/la patient(e) sus-nommé(e) les examens suivants :
        </p>

        {items.map((it, idx) => (
          <div key={idx} className="flex gap-3 items-start">
            <span className="text-xs font-bold font-mono text-slate-400 mt-0.5">
              {String(idx + 1).padStart(2, "0")}.
            </span>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-base uppercase text-slate-950 tracking-tight">
                  {it.name}
                </h3>
                {it.modality && (
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border border-slate-300 text-slate-600">
                    {it.modality}
                  </span>
                )}
              </div>
              {(it.instructions || it.indication) && (
                <p className="text-xs mt-0.5 text-slate-700 italic border-l-2 border-slate-300 pl-2 py-0.5">
                  {it.instructions ? `Consigne : ${it.instructions}` : `Indication : ${it.indication}`}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Signature & Cachet Praticien */}
      <div className="mt-8 flex justify-end">
        <div className="text-center w-56 space-y-12">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
            Signature et Cachet du Médecin
          </p>
          <div className="border-b-2 border-slate-400 w-full" />
        </div>
      </div>
    </div>
  );
}
