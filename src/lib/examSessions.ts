/**
 * Returns Examination Held In dropdown options ("December YYYY", "May YYYY")
 * based on the server date (Asia/Kolkata).
 * - March–December of year Y -> ["December Y", "May Y"]
 * - January or February of year Y -> ["December (Y-1)", "May (Y-1)"]
 */
export function getExamHeldInOptions(referenceDate: Date = new Date()): string[] {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  }).formatToParts(referenceDate);

  const year = Number(
    parts.find((p) => p.type === "year")?.value ?? referenceDate.getFullYear()
  );
  const month = Number(
    parts.find((p) => p.type === "month")?.value ?? referenceDate.getMonth() + 1
  ); // 1 = Jan, 2 = Feb

  const primaryYear = month <= 2 ? year - 1 : year;
  return [`December ${primaryYear}`, `May ${primaryYear}`];
}

/** Returns today's date in DD/MM/YYYY format (Asia/Kolkata). */
export function getTodayDDMMYYYY(referenceDate: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(referenceDate);

  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  return `${day}/${month}/${year}`;
}
