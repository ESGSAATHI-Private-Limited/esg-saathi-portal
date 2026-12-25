import { BRSR_PRINCIPLES } from "@/modules/brsr/domain/principles";
import {
  fmtNum,
  fmtPct,
  fmtSigned,
  fmtSignedPct,
  ratioPct,
  yoyChange,
} from "@/modules/brsr/domain/format";
import type {
  BrsrMix,
  BrsrPart,
  BrsrPrincipleCoverage,
  BrsrSources,
  BrsrStatRow,
  BrsrStats,
} from "@/modules/brsr/domain/types";

function n(value?: number | null): number | null {
  return value != null && Number.isFinite(value) ? value : null;
}

function sumKnown(...values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  return nums.length ? nums.reduce((s, v) => s + v, 0) : null;
}

function scope3Total(sources: BrsrSources | null): number | null {
  if (!sources) return null;
  return n(sources.scope3?.total_scope3_tco2e ?? sources.isf?.scope3?.total_tco2e);
}

function employees(sources: BrsrSources | null): number | null {
  const w = sources?.workforce?.inputs;
  return sumKnown(w?.perm_emp_total, w?.contract_emp_total);
}

function womenEmployees(sources: BrsrSources | null): number | null {
  const w = sources?.workforce?.inputs;
  return sumKnown(w?.perm_emp_women, w?.contract_emp_women);
}

function workers(sources: BrsrSources | null): number | null {
  const w = sources?.workforce?.inputs;
  return sumKnown(w?.perm_worker_total, w?.contract_worker_total);
}

function row(
  group: string,
  label: string,
  unit: string,
  current: number | null,
  previous: number | null,
  digits = 2,
): BrsrStatRow {
  const delta = yoyChange(current, previous);
  return {
    group,
    label,
    unit,
    current,
    previous,
    currentText: current == null ? "—" : unit === "%" ? fmtPct(current) : fmtNum(current, digits),
    previousText: previous == null ? "—" : unit === "%" ? fmtPct(previous) : fmtNum(previous, digits),
    changeText: delta.change == null ? "—" : unit === "%" ? `${fmtSigned(delta.change, 1)} pp` : fmtSigned(delta.change, digits),
    changePctText: fmtSignedPct(delta.pct),
  };
}

function mix(id: string, title: string, unit: string, parts: Array<{ label: string; value: number | null }>): BrsrMix | null {
  const slices = parts
    .filter((p): p is { label: string; value: number } => p.value != null && p.value > 0)
    .map((p) => ({ label: p.label, value: p.value, sharePct: 0 }));
  const total = slices.reduce((s, p) => s + p.value, 0);
  if (!slices.length || total <= 0) return null;
  return {
    id,
    title,
    unit,
    total,
    slices: slices.map((p) => ({ ...p, sharePct: (p.value / total) * 100 })),
  };
}

function principleCoverage(parts: BrsrPart[]): BrsrPrincipleCoverage[] {
  const chapters = parts.find((p) => p.id === "C")?.chapters ?? [];
  return BRSR_PRINCIPLES.map((meta) => {
    const chapter = chapters.find((c) => c.code === meta.id);
    const mapped = (chapter?.disclosures ?? []).filter((d) => d.tier === "Essential" && d.mapped !== false);
    const disclosed = mapped.filter((d) => d.fields?.some((f) => f.disclosed) || d.grid?.rows.some((r) => r.slice(1).some((cell) => cell !== "—" && cell !== "Not disclosed" && cell !== "Not captured in workspace"))).length;
    return {
      id: meta.id,
      title: meta.title,
      disclosed,
      total: mapped.length,
      pct: mapped.length ? (disclosed / mapped.length) * 100 : 0,
    };
  });
}

export function buildBrsrStats(sources: BrsrSources, previous: BrsrSources | null, parts: BrsrPart[]): BrsrStats {
  const isf = sources.isf;
  const pisf = previous?.isf;
  const w = sources.workforce?.inputs;
  const pw = previous?.workforce?.inputs;
  const g = sources.governance?.inputs;
  const pg = previous?.governance?.inputs;
  const womenPct = ratioPct(womenEmployees(sources), employees(sources));
  const priorWomenPct = ratioPct(womenEmployees(previous), employees(previous));
  const boardWomenPct = ratioPct(w?.board_women ?? g?.board_women, w?.board_total ?? g?.board_size_total);
  const priorBoardWomenPct = ratioPct(pw?.board_women ?? pg?.board_women, pw?.board_total ?? pg?.board_size_total);
  const policies = (g?.policy_matrix ?? []).filter((p) => p.policy_exists).length;
  const priorPolicies = previous ? (pg?.policy_matrix ?? []).filter((p) => p.policy_exists).length : null;
  const scope12 = n(isf?.emission_intensity?.total_ghg_tco2e);
  const priorScope12 = n(pisf?.emission_intensity?.total_ghg_tco2e);

  const indicators: BrsrStatRow[] = [
    row("Environment", "Total energy", "GJ", n(isf?.energy?.total_gj), n(pisf?.energy?.total_gj)),
    row("Environment", "Renewable energy share", "%", n(isf?.energy?.renewable_pct), n(pisf?.energy?.renewable_pct), 1),
    row("Environment", "Scope 1 emissions", "tCO₂e", n(isf?.inputs?.scope1_tco2e), n(pisf?.inputs?.scope1_tco2e)),
    row("Environment", "Scope 2 emissions", "tCO₂e", n(isf?.inputs?.scope2_tco2e), n(pisf?.inputs?.scope2_tco2e)),
    row("Environment", "Scope 1 and 2", "tCO₂e", scope12, priorScope12),
    row("Environment", "Scope 3 emissions", "tCO₂e", scope3Total(sources), scope3Total(previous)),
    row("Environment", "GHG intensity", "tCO₂e / INR cr", n(isf?.emission_intensity?.intensity_revenue), n(pisf?.emission_intensity?.intensity_revenue), 4),
    row("Environment", "Water withdrawal", "KL", n(isf?.water?.total_water_kl), n(pisf?.water?.total_water_kl)),
    row("Environment", "Water consumption", "KL", n(isf?.water?.water_consumption_kl), n(pisf?.water?.water_consumption_kl)),
    row("Environment", "Waste generated", "MT", n(isf?.waste_recovery?.total_generated_mt), n(pisf?.waste_recovery?.total_generated_mt)),
    row("Environment", "Waste recovery rate", "%", n(isf?.waste_recovery?.recovery_rate_pct), n(pisf?.waste_recovery?.recovery_rate_pct), 1),
    row("Social", "Employees", "No.", employees(sources), employees(previous), 0),
    row("Social", "Women employees", "%", womenPct, priorWomenPct, 1),
    row("Social", "Workers", "No.", workers(sources), workers(previous), 0),
    row("Social", "LTIFR — employees", "per million hours", n(w?.ltifr_employees), n(pw?.ltifr_employees)),
    row("Social", "Employees trained", "%", n(w?.emp_trained_pct), n(pw?.emp_trained_pct), 1),
    row("Social", "POSH complaints filed", "No.", n(w?.posh_filed), n(pw?.posh_filed), 0),
    row("Governance", "Women on the Board", "%", boardWomenPct, priorBoardWomenPct, 1),
    row("Governance", "Principles with a policy", "of 9", g ? policies : null, previous && pg ? priorPolicies : null, 0),
    row("Governance", "CSR spent", "INR lakhs", n(g?.csr_spent_inr_lakhs), n(pg?.csr_spent_inr_lakhs)),
  ];

  const mixes = [
    mix("ghg", "GHG mix", "tCO₂e", [
      { label: "Scope 1", value: n(isf?.inputs?.scope1_tco2e) },
      { label: "Scope 2", value: n(isf?.inputs?.scope2_tco2e) },
      { label: "Scope 3", value: scope3Total(sources) },
    ]),
    mix("energy", "Energy mix", "GJ", [
      { label: "Renewable", value: n(isf?.energy?.renewable_gj) },
      { label: "Non-renewable", value: n(isf?.energy?.non_renewable_gj) },
    ]),
    mix("water", "Water withdrawal by source", "KL", [
      { label: "Groundwater", value: n(isf?.inputs?.groundwater_kl) },
      { label: "Surface water", value: n(isf?.inputs?.surface_water_kl) },
      { label: "Municipal", value: n(isf?.inputs?.municipal_water_kl) },
      { label: "Rainwater", value: n(isf?.inputs?.rainwater_kl) },
      { label: "Other", value: n(isf?.inputs?.other_water_kl) },
    ]),
    mix("waste", "Waste outcome", "MT", [
      { label: "Recovered", value: n(isf?.waste_recovery?.total_recovered_mt) },
      { label: "Disposed", value: n(isf?.waste_recovery?.total_disposed_mt) },
    ]),
    mix("workforce", "Employee gender mix", "No.", [
      { label: "Women", value: womenEmployees(sources) },
      { label: "Men", value: (() => {
        const total = employees(sources);
        const women = womenEmployees(sources);
        return total != null && women != null ? Math.max(0, total - women) : null;
      })() },
    ]),
    mix("headcount", "Employees and workers", "No.", [
      { label: "Employees", value: employees(sources) },
      { label: "Workers", value: workers(sources) },
    ]),
  ].filter((m): m is BrsrMix => m != null);

  const principles = principleCoverage(parts);
  const available = indicators.filter((r) => r.current != null).length;
  const withPrior = indicators.filter((r) => r.current != null && r.previous != null).length;

  const highlights = [
    {
      label: "Scope 1 + 2",
      value: scope12 == null ? "—" : `${fmtNum(scope12)} tCO₂e`,
      hint: priorScope12 == null ? "Previous year not saved" : `${fmtSignedPct(yoyChange(scope12, priorScope12).pct)} vs previous year`,
    },
    {
      label: "Energy",
      value: isf?.energy?.total_gj == null ? "—" : `${fmtNum(isf.energy.total_gj)} GJ`,
      hint: isf?.energy?.renewable_pct == null ? "Renewable share not saved" : `${fmtPct(isf.energy.renewable_pct)} renewable`,
    },
    {
      label: "Water withdrawal",
      value: isf?.water?.total_water_kl == null ? "—" : `${fmtNum(isf.water.total_water_kl)} KL`,
      hint: pisf?.water?.total_water_kl == null ? "Previous year not saved" : `${fmtSignedPct(yoyChange(isf?.water?.total_water_kl, pisf.water.total_water_kl).pct)} vs previous year`,
    },
    {
      label: "Women employees",
      value: womenPct == null ? "—" : fmtPct(womenPct),
      hint: employees(sources) == null ? "Workforce not saved" : `${fmtNum(employees(sources), 0)} employees`,
    },
  ];

  const notes = [
    `${available} of ${indicators.length} summary indicators have a current-year figure.`,
    withPrior
      ? `${withPrior} indicators can be compared with the previous financial year.`
      : "Previous-year figures appear when Calculators and ESG Pillars are saved for that year.",
    "Change is current year minus previous year. A fall in emissions, water or injury rate is shown as a negative change; it is not scored.",
  ];

  return { highlights, indicators, mixes, principles, notes };
}
