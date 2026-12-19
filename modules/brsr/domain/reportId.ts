const PREFIX = "brsr";

export function encodeBrsrReportId(clientId: string | null | undefined, fiscalYear: string): string {
  return `${PREFIX}--${clientId || "self"}--${fiscalYear}`;
}

export function parseBrsrReportId(
  reportId: string,
): { clientId: string | null; fiscalYear: string } | null {
  const parts = reportId.split("--");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const fiscalYear = parts[2];
  if (!/^\d{4}-\d{2}$/.test(fiscalYear)) return null;
  return {
    clientId: parts[1] === "self" ? null : parts[1],
    fiscalYear,
  };
}

export function isGeneratedBrsrReportId(reportId: string): boolean {
  return parseBrsrReportId(reportId) != null;
}
