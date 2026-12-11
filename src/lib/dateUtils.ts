/**
 * Retourne la date locale au format YYYY-MM-DD sans décalage UTC.
 */
export function getLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Ajoute un nombre de jours en heure locale et retourne YYYY-MM-DD.
 */
export function addDaysLocalIso(days: number, base: Date = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return getLocalDateIso(d);
}

/**
 * Parse une chaîne YYYY-MM-DD à midi heure locale (évite tout décalage minuit UTC).
 */
export function parseLocalDateYmd(ymd: string): Date {
  const clean = ymd.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return new Date(`${clean}T12:00:00`);
  }
  return new Date(clean);
}
