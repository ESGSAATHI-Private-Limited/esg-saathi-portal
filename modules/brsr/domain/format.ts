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
  if (score >= 90) return "Ready for review";
  if (score >= 60) return "Substantially complete";
  if (score >= 25) return "Partial filing";
  return "Draft";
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

export function parseDisplayNumber(value: string): number | null {
  const raw = value.trim();
  if (!raw || raw === "—" || raw === "Not disclosed" || raw === "Not captured in workspace") return null;
  if (/^(yes|no)$/i.test(raw)) return null;
  const cleaned = raw.replace(/,/g, "").replace(/%/g, "").replace(/^\+/, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function yoyChange(
  current?: number | null,
  previous?: number | null,
): { change: number | null; pct: number | null } {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) {
    return { change: null, pct: null };
  }
  const change = current - previous;
  const pct = previous === 0 ? null : (change / Math.abs(previous)) * 100;
  return { change, pct };
}

export function fmtSigned(n?: number | null, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const body = fmtNum(Math.abs(n), digits);
  if (n > 0) return `+${body}`;
  if (n < 0) return `−${body}`;
  return body;
}

export function fmtSignedPct(n?: number | null, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const body = fmtPct(Math.abs(n), digits);
  if (n > 0) return `+${body}`;
  if (n < 0) return `−${body}`;
  return body;
}
