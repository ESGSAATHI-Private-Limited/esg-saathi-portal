export function fmtNum(n?: number | null, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

export function fmtPct(n?: number | null, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n.toLocaleString("en-IN", { maximumFractionDigits: digits })}%`;
}

export function fmtYesNo(value?: boolean | null): string {
  if (value == null) return "—";
  return value ? "Yes" : "No";
}

export function fmtText(value?: string | null): string {
  const t = value?.trim();
  return t ? t : "—";
}

export function isFilled(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0 && value.trim() !== "—";
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export function readinessFromScore(score: number): import("./types").BrsrReadiness {
  if (score >= 80) return "Leader";
  if (score >= 60) return "Advanced";
  if (score >= 40) return "Developing";
  if (score >= 20) return "Beginner";
  return "Laggard";
}

export function ratioPct(part?: number | null, total?: number | null): number | null {
  if (part == null || total == null || !Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  return (part / total) * 100;
}

export function avg(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}
