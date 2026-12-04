export function calculateAgeFromBirthDate(birthDateStr?: string | null): number | null {
  if (!birthDateStr || !birthDateStr.trim()) return null;
  const parts = birthDateStr.trim().split("-");
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age--;
  }
  return Math.max(0, Math.min(130, age));
}
