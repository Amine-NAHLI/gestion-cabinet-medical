/**
 * Normalise un numéro de téléphone (marocain ou international) pour WhatsApp Web.
 * Ex: "06 12 34 56 78" -> "212612345678"
 */
export function formatWhatsAppPhone(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/[^\d+]/g, "");
  if (!digits) return null;

  if (digits.startsWith("+")) {
    digits = digits.slice(1);
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  // Nettoyer tout caractère non numérique résiduel
  digits = digits.replace(/\D/g, "");
  if (!digits) return null;

  // Corriger un éventuel zéro de tronc après indicatif marocain (+212 06...)
  if (/^2120[5-7]\d{8}$/.test(digits)) {
    digits = `212${digits.slice(4)}`;
  } else if (/^0[5-7]\d{8}$/.test(digits)) {
    digits = `212${digits.slice(1)}`;
  } else if (/^[5-7]\d{8}$/.test(digits)) {
    digits = `212${digits}`;
  }

  if (digits.length < 9 || digits.length > 15) {
    return null;
  }
  return digits;
}

/**
 * Construit le message de rappel de rendez-vous (sans heure, sans adresse ni numéro du cabinet).
 */
export function buildAppointmentReminderMessage(params: {
  patientName: string;
  appointmentDate: string | Date;
  clinicName?: string | null;
  doctorName?: string | null;
}): string {
  const dateObj = new Date(params.appointmentDate);
  const formattedDate = isNaN(dateObj.getTime())
    ? String(params.appointmentDate)
    : dateObj.toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });

  const clinicLabel = params.clinicName?.trim() || "notre cabinet";
  const doctorLabel = params.doctorName?.trim() ? ` (${params.doctorName.trim()})` : "";

  return `Bonjour ${params.patientName.trim()}, nous vous rappelons votre rendez-vous au ${clinicLabel}${doctorLabel} prévu le ${formattedDate}. À bientôt.`;
}

/**
 * Construit l'URL directe vers WhatsApp Web avec le numéro et le message pré-rempli.
 */
export function buildWhatsAppWebUrl(rawPhone: string | null | undefined, message: string): string | null {
  const phone = formatWhatsAppPhone(rawPhone);
  if (!phone) return null;
  return `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`;
}
