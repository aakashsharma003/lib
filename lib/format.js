/** Display formatters shared by server and client components. */

export function formatCount(n) {
  if (n === null || n === undefined || n === "") return null;
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(n));
}

const UNITS = [
  ["year", 365 * 86400],
  ["month", 30 * 86400],
  ["week", 7 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

export function timeAgo(date) {
  if (!date) return "";
  const s = (Date.now() - new Date(date).getTime()) / 1000;
  for (const [unit, secs] of UNITS) {
    const n = Math.floor(s / secs);
    if (n >= 1) return `${n} ${unit}${n > 1 ? "s" : ""} ago`;
  }
  return "just now";
}
