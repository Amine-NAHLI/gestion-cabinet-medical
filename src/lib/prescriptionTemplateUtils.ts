import { jsPDF } from "jspdf";
import {
  PrescriptionTemplateLayout,
  DEFAULT_PRESCRIPTION_LAYOUT,
} from "./consultationConfig";

/**
 * Convertit une photo (PNG/JPG/WEBP) OU la page 1 d'un fichier PDF
 * en image haute définition optimisée (Data URL) prête pour l'aperçu,
 * l'impression et le remplissage PDF.
 */
export async function convertFileToTemplateImage(file: File): Promise<string> {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    return await renderPdfFirstPageToDataUrl(file);
  }

  if (file.type.startsWith("image/")) {
    return await optimizeImageFileToDataUrl(file);
  }

  throw new Error("Format non supporté. Veuillez choisir une image (PNG, JPG, WEBP) ou un fichier PDF.");
}

async function optimizeImageFileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 1400;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetW = Math.round(img.width * scale);
      const targetH = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas non supporté par votre navigateur."));
        return;
      }

      // Fond blanc pour les PNG transparents
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => reject(new Error("Image invalide ou corrompue."));
    img.src = dataUrl;
  });
}

async function renderPdfFirstPageToDataUrl(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();

  // Chargement dynamique de PDF.js uniquement dans le navigateur lors de l'import d'un PDF
  const pdfjsCdn = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs";
  const workerCdn = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs";

  // Import dynamique natif contournant le bundler serveur
  const pdfjsLib: any = await (new Function("u", "return import(u)"))(pdfjsCdn);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerCdn;

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);

  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = 1400;
  const scale = Math.min(3, Math.max(1.5, targetWidth / baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Impossible d'initialiser le rendu PDF.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL("image/jpeg", 0.9);
}

export interface PrescriptionPdfParams {
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    cin?: string | null;
    mutuelle?: string | null;
  };
  medicines: { name: string; instructions: string }[];
  biologicalTests?: Array<{ name: string; category?: string; instructions?: string }>;
  radiologicalTests?: Array<{ name: string; modality?: string; indication?: string }>;
  diagnosis?: string | null;
  symptoms?: string | null;
  vitalsSummary?: string | null;
  notes?: string | null;
  date: Date;
  settings?: {
    clinicName?: string;
    doctorName?: string;
    specialty?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    orderNumber?: string | null;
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

/**
 * Construit le document PDF vectoriel de l'ordonnance :
 * - Page blanche pure (aucun en-tête ni pied de page navigateur) ou modèle personnalisé du médecin
 * - Respecte strictement les positions libres et les options d'affichage choisies par le médecin
 */
export function buildPrescriptionPdfDoc(params: PrescriptionPdfParams): jsPDF {
  const {
    patient,
    medicines,
    biologicalTests = [],
    radiologicalTests = [],
    diagnosis,
    symptoms,
    vitalsSummary,
    notes,
    date,
    settings,
  } = params;

  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };

  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const dateStr = date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;

  const opts = {
    showPatientInfo: settings?.prescriptionPrintOptions?.showPatientInfo ?? layout.showPatientInfo ?? true,
    showDateCity: settings?.prescriptionPrintOptions?.showDateCity ?? true,
    showVitals: settings?.prescriptionPrintOptions?.showVitals ?? false,
    showSymptoms: settings?.prescriptionPrintOptions?.showSymptoms ?? false,
    showDiagnosis: settings?.prescriptionPrintOptions?.showDiagnosis ?? false,
    showMedicines: settings?.prescriptionPrintOptions?.showMedicines ?? true,
    showBiologicalTests: settings?.prescriptionPrintOptions?.showBiologicalTests ?? true,
    showRadiologicalTests: settings?.prescriptionPrintOptions?.showRadiologicalTests ?? true,
    showNotes: settings?.prescriptionPrintOptions?.showNotes ?? false,
    showSignatureBox: settings?.prescriptionPrintOptions?.showSignatureBox ?? true,
  };

  if (templateUrl) {
    const imgFormat = templateUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
    doc.addImage(templateUrl, imgFormat, 0, 0, pageW, pageH);
  }

  const ptScale = paperFormat === "a5" ? 0.72 : 0.82;
  const basePt = Math.max(8, Math.round((layout.fontSize || 13) * ptScale));

  // 1. Bloc Patient & Date aux coordonnées calibrées
  if (opts.showPatientInfo || opts.showDateCity) {
    const px = (layout.patientLeft / 100) * pageW;
    let py = (layout.patientTop / 100) * pageH;

    if (opts.showPatientInfo) {
      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(basePt);
      doc.text(
        `PATIENT(E) : ${patient.lastName.toUpperCase()} ${patient.firstName.toUpperCase()} (${patient.age} ANS)`,
        px,
        py
      );
      py += 5.2;
    }

    if (opts.showDateCity) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(Math.max(8, basePt - 1.5));
      doc.setTextColor(71, 85, 105);
      doc.text(formattedPlaceDate, px, py);
    }
  }

  // 2. Corps de l'ordonnance aux coordonnées calibrées
  const mx = (layout.medsLeft / 100) * pageW;
  const maxWidth = Math.max(40, pageW - mx - (layout.medsRight / 100) * pageW);
  let currentY = (layout.medsTop / 100) * pageH;

  const ensureSpace = (neededMm: number) => {
    if (currentY + neededMm > pageH - 18) {
      doc.addPage();
      if (templateUrl) {
        const imgFormat = templateUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
        doc.addImage(templateUrl, imgFormat, 0, 0, pageW, pageH);
      }
      currentY = Math.min(25, (layout.medsTop / 100) * pageH);
    }
  };

  const drawTextSection = (label: string, content: string | null | undefined) => {
    const text = content?.trim();
    if (!text) return;
    ensureSpace(12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(7, basePt - 2.5));
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), mx, currentY);
    currentY += 3.8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(Math.max(8.5, basePt - 0.5));
    doc.setTextColor(15, 23, 42);
    const lines = doc.splitTextToSize(text, maxWidth);
    doc.text(lines, mx, currentY);
    currentY += lines.length * (basePt * 0.42) + 4;
  };

  if (opts.showVitals) drawTextSection("Constantes vitales", vitalsSummary);
  if (opts.showSymptoms) drawTextSection("Motif & Symptômes", symptoms);
  if (opts.showDiagnosis) drawTextSection("Diagnostic & Explication", diagnosis);

  if (opts.showMedicines && medicines.length > 0) {
    medicines.forEach((med, index) => {
      ensureSpace(14);
      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(basePt + 0.5);

      const titleLines = doc.splitTextToSize(
        `${String(index + 1).padStart(2, "0")}. ${med.name.toUpperCase()}`,
        maxWidth
      );
      doc.text(titleLines, mx, currentY);
      currentY += titleLines.length * (basePt * 0.45) + 1.2;

      if (med.instructions) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(Math.max(8, basePt - 1));
        doc.setTextColor(71, 85, 105);
        const instLines = doc.splitTextToSize(med.instructions, Math.max(30, maxWidth - 5));
        doc.text(instLines, mx + 5, currentY);
        currentY += instLines.length * (basePt * 0.4) + 4.5;
      } else {
        currentY += 3.5;
      }
    });
  }

  if (opts.showBiologicalTests && biologicalTests.length > 0) {
    ensureSpace(14);
    currentY += 1.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(8, basePt - 1));
    doc.setTextColor(51, 65, 85);
    doc.text("BILANS BIOLOGIQUES :", mx, currentY);
    currentY += 4.5;

    biologicalTests.forEach((b) => {
      ensureSpace(8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(Math.max(8.5, basePt - 0.5));
      doc.setTextColor(15, 23, 42);
      const line = b.instructions ? `• ${b.name} — ${b.instructions}` : `• ${b.name}`;
      const bLines = doc.splitTextToSize(line, maxWidth);
      doc.text(bLines, mx + 2, currentY);
      currentY += bLines.length * (basePt * 0.42) + 1.5;
    });
    currentY += 2.5;
  }

  if (opts.showRadiologicalTests && radiologicalTests.length > 0) {
    ensureSpace(14);
    currentY += 1.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(8, basePt - 1));
    doc.setTextColor(51, 65, 85);
    doc.text("EXAMENS RADIOLOGIQUES :", mx, currentY);
    currentY += 4.5;

    radiologicalTests.forEach((r) => {
      ensureSpace(8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(Math.max(8.5, basePt - 0.5));
      doc.setTextColor(15, 23, 42);
      const line = r.indication ? `• ${r.name} — ${r.indication}` : `• ${r.name}`;
      const rLines = doc.splitTextToSize(line, maxWidth);
      doc.text(rLines, mx + 2, currentY);
      currentY += rLines.length * (basePt * 0.42) + 1.5;
    });
    currentY += 2.5;
  }

  if (opts.showNotes) {
    drawTextSection("Consignes & Recommandations", notes);
  }

  if (opts.showSignatureBox) {
    ensureSpace(22);
    const sigWidth = 48;
    const sigX = mx + maxWidth - sigWidth;
    const sigY = Math.min(pageH - 22, currentY + 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("SIGNATURE ET CACHET", sigX + sigWidth / 2, sigY, { align: "center" });
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(sigX, sigY + 10, sigX + sigWidth, sigY + 10);
  }

  return doc;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printHtmlDirectly(htmlBody: string, paperFormat: "a4" | "a5", templateUrl?: string | null) {
  const frameId = "__moncabinet_html_print_frame";
  let iframe = document.getElementById(frameId) as HTMLIFrameElement | null;
  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.id = frameId;
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);
  }

  const pageSize = paperFormat === "a5" ? "A5 portrait" : "A4 portrait";
  const bgHtml = templateUrl
    ? `<img src="${templateUrl}" alt="" style="position:fixed;inset:0;width:100%;height:100%;object-fit:fill;z-index:0;" />`
    : "";

  const fullHtml = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title></title>
<style>
  @page { size: ${pageSize}; margin: 0mm !important; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0 !important; padding: 0 !important; background: #ffffff; font-family: Arial, Helvetica, sans-serif; color: #0f172a; }
  .sheet { position: relative; width: 100%; min-height: 100vh; }
</style>
</head>
<body>
  <div class="sheet">
    ${bgHtml}
    ${htmlBody}
  </div>
</body>
</html>`;

  iframe.onload = () => {
    setTimeout(() => {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    }, 80);
  };
  iframe.srcdoc = fullHtml;
}

/**
 * Lance directement la boîte d'impression du navigateur sur l'ordonnance vierge
 * sans ouvrir de nouvel onglet ni fermer l'aperçu, avec marges à 0 (zéro en-tête/pied navigateur).
 */
export function openPrescriptionPdfForPrint(params: PrescriptionPdfParams) {
  const {
    patient,
    medicines,
    biologicalTests = [],
    radiologicalTests = [],
    diagnosis,
    symptoms,
    vitalsSummary,
    notes,
    date,
    settings,
  } = params;

  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };
  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";
  const basePx = Math.max(10, layout.fontSize || 13);

  const dateStr = date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;

  const opts = {
    showPatientInfo: settings?.prescriptionPrintOptions?.showPatientInfo ?? layout.showPatientInfo ?? true,
    showDateCity: settings?.prescriptionPrintOptions?.showDateCity ?? true,
    showVitals: settings?.prescriptionPrintOptions?.showVitals ?? false,
    showSymptoms: settings?.prescriptionPrintOptions?.showSymptoms ?? false,
    showDiagnosis: settings?.prescriptionPrintOptions?.showDiagnosis ?? false,
    showMedicines: settings?.prescriptionPrintOptions?.showMedicines ?? true,
    showBiologicalTests: settings?.prescriptionPrintOptions?.showBiologicalTests ?? true,
    showRadiologicalTests: settings?.prescriptionPrintOptions?.showRadiologicalTests ?? true,
    showNotes: settings?.prescriptionPrintOptions?.showNotes ?? false,
    showSignatureBox: settings?.prescriptionPrintOptions?.showSignatureBox ?? true,
  };

  let bodyHtml = "";

  if (opts.showPatientInfo || opts.showDateCity) {
    bodyHtml += `<div style="position:relative;padding-top:${layout.patientTop}vh;padding-left:${layout.patientLeft}%;padding-right:${layout.medsRight}%;z-index:1;">`;
    if (opts.showPatientInfo) {
      bodyHtml += `<div style="font-weight:700;font-size:${basePx}px;">PATIENT(E) : ${escapeHtml(patient.lastName.toUpperCase())} ${escapeHtml(patient.firstName.toUpperCase())} (${patient.age} ANS)</div>`;
    }
    if (opts.showDateCity) {
      bodyHtml += `<div style="font-size:${Math.max(10, basePx - 2)}px;color:#475569;margin-top:3px;">${escapeHtml(formattedPlaceDate)}</div>`;
    }
    bodyHtml += `</div>`;
  }

  const topGap = Math.max(4, layout.medsTop - (opts.showPatientInfo || opts.showDateCity ? layout.patientTop + 6 : 0));
  bodyHtml += `<div style="position:relative;margin-top:${topGap}vh;padding-left:${layout.medsLeft}%;padding-right:${layout.medsRight}%;z-index:1;font-size:${basePx}px;line-height:1.45;">`;

  const section = (title: string, content?: string | null) => {
    if (!content?.trim()) return "";
    return `<div style="margin-bottom:10px;"><div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">${escapeHtml(title)}</div><div style="margin-top:2px;white-space:pre-line;">${escapeHtml(content.trim())}</div></div>`;
  };

  if (opts.showVitals) bodyHtml += section("Constantes vitales", vitalsSummary);
  if (opts.showSymptoms) bodyHtml += section("Motif & Symptômes", symptoms);
  if (opts.showDiagnosis) bodyHtml += section("Diagnostic & Explication", diagnosis);

  if (opts.showMedicines && medicines.length > 0) {
    bodyHtml += `<div style="margin-bottom:12px;">`;
    medicines.forEach((med, i) => {
      bodyHtml += `<div style="margin-bottom:8px;"><div style="font-weight:700;">${String(i + 1).padStart(2, "0")}. ${escapeHtml(med.name.toUpperCase())}</div>`;
      if (med.instructions) {
        bodyHtml += `<div style="padding-left:16px;font-style:italic;color:#475569;font-size:${Math.max(10, basePx - 1)}px;">${escapeHtml(med.instructions)}</div>`;
      }
      bodyHtml += `</div>`;
    });
    bodyHtml += `</div>`;
  }

  if (opts.showBiologicalTests && biologicalTests.length > 0) {
    bodyHtml += `<div style="margin-bottom:10px;"><div style="font-weight:700;font-size:${Math.max(10, basePx - 1)}px;color:#334155;margin-bottom:3px;">BILANS BIOLOGIQUES :</div>`;
    biologicalTests.forEach((b) => {
      const line = b.instructions ? `${b.name} — ${b.instructions}` : b.name;
      bodyHtml += `<div style="padding-left:8px;font-weight:600;">• ${escapeHtml(line)}</div>`;
    });
    bodyHtml += `</div>`;
  }

  if (opts.showRadiologicalTests && radiologicalTests.length > 0) {
    bodyHtml += `<div style="margin-bottom:10px;"><div style="font-weight:700;font-size:${Math.max(10, basePx - 1)}px;color:#334155;margin-bottom:3px;">EXAMENS RADIOLOGIQUES :</div>`;
    radiologicalTests.forEach((r) => {
      const line = r.indication ? `${r.name} — ${r.indication}` : r.name;
      bodyHtml += `<div style="padding-left:8px;font-weight:600;">• ${escapeHtml(line)}</div>`;
    });
    bodyHtml += `</div>`;
  }

  if (opts.showNotes) bodyHtml += section("Consignes & Recommandations", notes);

  if (opts.showSignatureBox) {
    bodyHtml += `<div style="margin-top:28px;display:flex;justify-content:flex-end;"><div style="width:180px;text-align:center;"><div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.06em;">SIGNATURE ET CACHET</div><div style="margin-top:34px;border-bottom:1px solid #94a3b8;"></div></div></div>`;
  }

  bodyHtml += `</div>`;
  printHtmlDirectly(bodyHtml, paperFormat, templateUrl);
}

/**
 * Génère et télécharge l'ordonnance remplie au format PDF.
 */
export function downloadFilledPrescriptionPdf(params: PrescriptionPdfParams) {
  const doc = buildPrescriptionPdfDoc(params);
  const safeName = `${params.patient.lastName}_${params.patient.firstName}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const isoDay = params.date.toISOString().slice(0, 10);
  doc.save(`Ordonnance_${safeName}_${isoDay}.pdf`);
}

export interface CertificatePdfParams {
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    cin?: string | null;
  };
  certificate: {
    type: string;
    durationDays?: number | null;
    startDate?: string | null;
    endDate?: string | null;
    body: string;
  };
  date: Date;
  settings?: PrescriptionPdfParams["settings"];
}

export function buildCertificatePdfDoc(params: CertificatePdfParams): jsPDF {
  const { patient, certificate, date, settings } = params;
  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };

  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const ptScale = paperFormat === "a5" ? 0.75 : 0.85;
  const basePt = Math.max(9, Math.round((layout.fontSize || 13) * ptScale));

  if (templateUrl) {
    const imgFormat = templateUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
    doc.addImage(templateUrl, imgFormat, 0, 0, pageW, pageH);
  }

  const dateStr = date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;

  const px = (layout.patientLeft / 100) * pageW;
  const py = (layout.patientTop / 100) * pageH;
  const mx = (layout.medsLeft / 100) * pageW;
  const maxWidth = Math.max(45, pageW - mx - (layout.medsRight / 100) * pageW);
  let y = Math.max(py + 12, (layout.medsTop / 100) * pageH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(Math.max(8.5, basePt - 1.5));
  doc.setTextColor(71, 85, 105);
  doc.text(formattedPlaceDate, pageW - (layout.medsRight / 100) * pageW, py, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt + 3);
  doc.setTextColor(15, 23, 42);
  doc.text("CERTIFICAT MÉDICAL", pageW / 2, y, { align: "center" });
  y += 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(Math.max(8, basePt - 1));
  doc.setTextColor(71, 85, 105);
  doc.text(certificate.type.toUpperCase(), pageW / 2, y, { align: "center" });
  y += 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt - 0.5);
  doc.setTextColor(15, 23, 42);
  const idLine = `Patient(e) : ${patient.lastName.toUpperCase()} ${patient.firstName.toUpperCase()} (${patient.age} ans)${patient.cin ? ` • CIN : ${patient.cin}` : ""}`;
  doc.text(doc.splitTextToSize(idLine, maxWidth), mx, y);
  y += 9;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(basePt);
  doc.setTextColor(15, 23, 42);
  const bodyLines = doc.splitTextToSize(certificate.body.trim(), maxWidth);
  doc.text(bodyLines, mx, y);
  y += bodyLines.length * (basePt * 0.48) + 8;

  doc.setFont("helvetica", "italic");
  doc.setFontSize(Math.max(8, basePt - 1.5));
  doc.setTextColor(71, 85, 105);
  const legalLines = doc.splitTextToSize(
    "Certificat établi à la demande de l'intéressé(e) et remis en main propre pour valoir ce que de droit.",
    maxWidth
  );
  doc.text(legalLines, mx, y);
  y += legalLines.length * 4.5 + 10;

  if (settings?.prescriptionPrintOptions?.showSignatureBox ?? true) {
    const sigWidth = 48;
    const sigX = mx + maxWidth - sigWidth;
    const sigY = Math.min(pageH - 22, y + 4);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("SIGNATURE ET CACHET", sigX + sigWidth / 2, sigY, { align: "center" });
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(sigX, sigY + 10, sigX + sigWidth, sigY + 10);
  }

  return doc;
}

export function openCertificatePdfForPrint(params: CertificatePdfParams) {
  const { patient, certificate, date, settings } = params;
  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };
  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";
  const basePx = Math.max(11, layout.fontSize || 13);
  const dateStr = date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;

  const bodyHtml = `
    <div style="position:relative;padding-top:${layout.patientTop}vh;padding-left:${layout.medsLeft}%;padding-right:${layout.medsRight}%;z-index:1;font-size:${basePx}px;line-height:1.55;">
      <div style="text-align:right;font-size:${Math.max(10, basePx - 2)}px;color:#475569;margin-bottom:24px;">${escapeHtml(formattedPlaceDate)}</div>
      <div style="text-align:center;font-weight:800;font-size:${basePx + 4}px;letter-spacing:0.04em;">CERTIFICAT MÉDICAL</div>
      <div style="text-align:center;font-weight:700;font-size:${Math.max(10, basePx - 1)}px;color:#475569;margin-top:4px;margin-bottom:22px;">${escapeHtml(certificate.type.toUpperCase())}</div>
      <div style="font-weight:700;margin-bottom:14px;">Patient(e) : ${escapeHtml(patient.lastName.toUpperCase())} ${escapeHtml(patient.firstName.toUpperCase())} (${patient.age} ans)${patient.cin ? ` • CIN : ${escapeHtml(patient.cin)}` : ""}</div>
      <div style="white-space:pre-line;margin-bottom:18px;">${escapeHtml(certificate.body.trim())}</div>
      <div style="font-style:italic;font-size:${Math.max(10, basePx - 2)}px;color:#475569;">Certificat établi à la demande de l'intéressé(e) et remis en main propre pour valoir ce que de droit.</div>
      <div style="margin-top:34px;display:flex;justify-content:flex-end;"><div style="width:180px;text-align:center;"><div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.06em;">SIGNATURE ET CACHET</div><div style="margin-top:34px;border-bottom:1px solid #94a3b8;"></div></div></div>
    </div>`;

  printHtmlDirectly(bodyHtml, paperFormat, templateUrl);
}

export function downloadCertificatePdf(params: CertificatePdfParams) {
  const doc = buildCertificatePdfDoc(params);
  const safeName = `${params.patient.lastName}_${params.patient.firstName}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const isoDay = params.date.toISOString().slice(0, 10);
  doc.save(`Certificat_${safeName}_${isoDay}.pdf`);
}

export interface ReferralPdfParams {
  patient: {
    firstName: string;
    lastName: string;
    age: number;
    cin?: string | null;
  };
  referral: {
    type: string;
    recipient?: string | null;
    requestedExam: string;
    clinicalContext?: string | null;
    urgency?: "normal" | "urgent";
  };
  date: Date;
  settings?: PrescriptionPdfParams["settings"];
}

export function buildReferralPdfDoc(params: ReferralPdfParams): jsPDF {
  const { patient, referral, date, settings } = params;
  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };

  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const ptScale = paperFormat === "a5" ? 0.75 : 0.85;
  const basePt = Math.max(9, Math.round((layout.fontSize || 13) * ptScale));

  if (templateUrl) {
    const imgFormat = templateUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
    doc.addImage(templateUrl, imgFormat, 0, 0, pageW, pageH);
  }

  const dateStr = date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;

  const py = (layout.patientTop / 100) * pageH;
  const mx = (layout.medsLeft / 100) * pageW;
  const maxWidth = Math.max(45, pageW - mx - (layout.medsRight / 100) * pageW);
  let y = Math.max(py + 12, (layout.medsTop / 100) * pageH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(Math.max(8.5, basePt - 1.5));
  doc.setTextColor(71, 85, 105);
  doc.text(formattedPlaceDate, pageW - (layout.medsRight / 100) * pageW, py, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt + 2);
  doc.setTextColor(15, 23, 42);
  doc.text(referral.type.toUpperCase(), pageW / 2, y, { align: "center" });
  y += 6;

  if (referral.urgency === "urgent") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(8, basePt - 1));
    doc.setTextColor(185, 28, 28);
    doc.text("DEMANDE URGENTE", pageW / 2, y, { align: "center" });
    y += 7;
  } else {
    y += 3;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt - 0.5);
  doc.setTextColor(15, 23, 42);
  const idLine = `Patient(e) : ${patient.lastName.toUpperCase()} ${patient.firstName.toUpperCase()} (${patient.age} ans)${patient.cin ? ` • CIN : ${patient.cin}` : ""}`;
  doc.text(doc.splitTextToSize(idLine, maxWidth), mx, y);
  y += 8;

  const salutation = referral.recipient?.trim()
    ? `À l'attention de : ${referral.recipient.trim()},`
    : "Cher(ère) confrère,";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(salutation, maxWidth), mx, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(basePt);
  const intro = "Je vous prie de bien vouloir recevoir le(la) patient(e) susmentionné(e) pour :";
  const introLines = doc.splitTextToSize(intro, maxWidth);
  doc.text(introLines, mx, y);
  y += introLines.length * (basePt * 0.45) + 4;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(basePt + 0.5);
  doc.setTextColor(15, 23, 42);
  const examLines = doc.splitTextToSize(referral.requestedExam.trim(), maxWidth - 4);
  doc.text(examLines, mx + 3, y);
  y += examLines.length * (basePt * 0.48) + 6;

  if (referral.clinicalContext?.trim()) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(8, basePt - 1.5));
    doc.setTextColor(100, 116, 139);
    doc.text("CONTEXTE CLINIQUE :", mx, y);
    y += 4.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(basePt - 0.5);
    doc.setTextColor(15, 23, 42);
    const ctxLines = doc.splitTextToSize(referral.clinicalContext.trim(), maxWidth);
    doc.text(ctxLines, mx, y);
    y += ctxLines.length * (basePt * 0.45) + 6;
  }

  doc.setFont("helvetica", "italic");
  doc.setFontSize(Math.max(8.5, basePt - 1));
  doc.setTextColor(71, 85, 105);
  doc.text("Avec mes remerciements confraternels.", mx, y);
  y += 10;

  if (settings?.prescriptionPrintOptions?.showSignatureBox ?? true) {
    const sigWidth = 48;
    const sigX = mx + maxWidth - sigWidth;
    const sigY = Math.min(pageH - 22, y + 4);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("SIGNATURE ET CACHET", sigX + sigWidth / 2, sigY, { align: "center" });
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(sigX, sigY + 10, sigX + sigWidth, sigY + 10);
  }

  return doc;
}

export function openReferralPdfForPrint(params: ReferralPdfParams) {
  const { patient, referral, date, settings } = params;
  const isBlankPure = settings?.prescriptionPaperType === "blank_pure";
  const templateUrl = !isBlankPure ? settings?.prescriptionTemplateUrl || null : null;
  const layout: PrescriptionTemplateLayout = {
    ...DEFAULT_PRESCRIPTION_LAYOUT,
    ...(settings?.prescriptionTemplateLayout || {}),
  };
  const rawPaperSize = settings?.prescriptionPaperSize || layout.paperSize || "A4";
  const paperFormat = rawPaperSize.toLowerCase() === "a5" ? "a5" : "a4";
  const basePx = Math.max(11, layout.fontSize || 13);
  const dateStr = date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
  const city = settings?.city?.trim() || "";
  const formattedPlaceDate = city ? `${city}, le ${dateStr}` : `Le ${dateStr}`;
  const salutation = referral.recipient?.trim()
    ? `À l'attention de : ${referral.recipient.trim()},`
    : "Cher(ère) confrère,";

  const bodyHtml = `
    <div style="position:relative;padding-top:${layout.patientTop}vh;padding-left:${layout.medsLeft}%;padding-right:${layout.medsRight}%;z-index:1;font-size:${basePx}px;line-height:1.55;">
      <div style="text-align:right;font-size:${Math.max(10, basePx - 2)}px;color:#475569;margin-bottom:24px;">${escapeHtml(formattedPlaceDate)}</div>
      <div style="text-align:center;font-weight:800;font-size:${basePx + 3}px;letter-spacing:0.03em;">${escapeHtml(referral.type.toUpperCase())}</div>
      ${referral.urgency === "urgent" ? `<div style="text-align:center;font-weight:800;font-size:${Math.max(10, basePx - 1)}px;color:#b91c1c;margin-top:4px;">DEMANDE URGENTE</div>` : ""}
      <div style="font-weight:700;margin-top:18px;margin-bottom:12px;">Patient(e) : ${escapeHtml(patient.lastName.toUpperCase())} ${escapeHtml(patient.firstName.toUpperCase())} (${patient.age} ans)${patient.cin ? ` • CIN : ${escapeHtml(patient.cin)}` : ""}</div>
      <div style="font-weight:700;margin-bottom:8px;">${escapeHtml(salutation)}</div>
      <div style="margin-bottom:8px;">Je vous prie de bien vouloir recevoir le(la) patient(e) susmentionné(e) pour :</div>
      <div style="font-weight:700;padding-left:10px;white-space:pre-line;margin-bottom:14px;">${escapeHtml(referral.requestedExam.trim())}</div>
      ${referral.clinicalContext?.trim() ? `<div style="margin-bottom:14px;"><div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">CONTEXTE CLINIQUE :</div><div style="white-space:pre-line;margin-top:2px;">${escapeHtml(referral.clinicalContext.trim())}</div></div>` : ""}
      <div style="font-style:italic;color:#475569;margin-top:12px;">Avec mes remerciements confraternels.</div>
      <div style="margin-top:34px;display:flex;justify-content:flex-end;"><div style="width:180px;text-align:center;"><div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.06em;">SIGNATURE ET CACHET</div><div style="margin-top:34px;border-bottom:1px solid #94a3b8;"></div></div></div>
    </div>`;

  printHtmlDirectly(bodyHtml, paperFormat, templateUrl);
}

export function downloadReferralPdf(params: ReferralPdfParams) {
  const doc = buildReferralPdfDoc(params);
  const safeName = `${params.patient.lastName}_${params.patient.firstName}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const isoDay = params.date.toISOString().slice(0, 10);
  doc.save(`Demande_${safeName}_${isoDay}.pdf`);
}
