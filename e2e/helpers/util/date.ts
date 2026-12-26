/**
 * Format a yyyy-mm-dd day the way the app renders it (es-AR: "5/6/2026").
 * Works on the string, so the machine's timezone can't shift the day.
 * @param {string} isoDay - Day as yyyy-mm-dd.
 * @returns {string}
 */
export function displayDate(isoDay: string): string {
  const [year, month, day] = isoDay.split("-").map(Number);
  return `${day}/${month}/${year}`;
}
