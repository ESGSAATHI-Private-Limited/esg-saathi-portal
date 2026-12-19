import { BRSR_PRINCIPLES, getBrsrPillarWeights } from "@/modules/brsr/domain/principles";
import { encodeBrsrReportId } from "@/modules/brsr/domain/reportId";
import {
  avg,
  clampScore,
  fmtNum,
  fmtPct,
  fmtText,
  fmtYesNo,
  isFilled,
  ratioPct,
  readinessFromScore,
} from "@/modules/brsr/domain/format";
import type {
  BrsrIndicator,
  BrsrPillarId,
  BrsrPrincipleReport,
  BrsrReport,
  BrsrSectionARow,
  BrsrSourceStatus,
  BrsrSources,
} from "@/modules/brsr/domain/types";
import type { PolicyMatrixRow } from "@/modules/calculators/domain/disclosureTypes";

function indicator(
  code: string,
  label: string,
  value: string,
  source: string,
  raw?: unknown,
): BrsrIndicator {
  const filled = raw !== undefined ? isFilled(raw) : isFilled(value);
  return { code, label, value: filled ? value : "—", source, filled };
}

function row(label: string, value: string, raw?: unknown): BrsrSectionARow {
  const filled = raw !== undefined ? isFilled(raw) : isFilled(value);
  return { label, value: filled ? value : "—", filled };
}

function policyFlag(value?: boolean): string {
  return value == null ? "—" : value ? "Yes" : "No";
}

function coverageScore(indicators: BrsrIndicator[]): number {
  if (!indicators.length) return 0;
  return (indicators.filter((i) => i.filled).length / indicators.length) * 100;
}

function sourceStatuses(sources: BrsrSources): BrsrSourceStatus[] {
  const isf = sources.isf;
  const envFilled = Boolean(
    isf?.inputs?.groundwater_kl != null ||
      isf?.inputs?.nox_kg != null ||
      isf?.env_disclosure ||
      isf?.water?.total_water_kl != null,
  );
  return [
    {
      key: "isf",
      label: "ISF Calculator",
      group: "Calculators",
      available: Boolean(isf),
      detail: isf
        ? `Scope 1+2 ${fmtNum(isf.emission_intensity?.total_ghg_tco2e)} tCO₂e · Energy ${fmtNum(isf.energy?.total_gj)} GJ`
        : "No saved ISF calculation for this year",
    },
    {
      key: "scope3",
      label: "Scope 3 GHG",
      group: "Calculators",
      available: Boolean(sources.scope3),
      detail: sources.scope3
        ? `${fmtNum(sources.scope3.total_scope3_tco2e)} tCO₂e · ${sources.scope3.categories.filter((c) => c.emissions_tco2e != null).length}/15 categories`
        : "No Scope 3 inventory for this year",
    },
    {
      key: "net-zero",
      label: "Net Zero Emissions",
      group: "Calculators",
      available: sources.netZero.length > 0,
      detail: sources.netZero.length
        ? `${sources.netZero.length} target${sources.netZero.length === 1 ? "" : "s"} · ${sources.netZero[0]?.name ?? ""}`
        : "No net-zero target recorded",
    },
    {
      key: "environmental",
      label: "Environmental",
      group: "ESG Pillars",
      available: envFilled,
      detail: envFilled
        ? `Water ${fmtNum(isf?.water?.total_water_kl)} KL · Waste recovery ${fmtPct(isf?.waste_recovery?.recovery_rate_pct)}`
        : "Environmental extras not saved yet",
    },
    {
      key: "workforce",
      label: "Workforce",
      group: "ESG Pillars",
      available: Boolean(sources.workforce),
      detail: sources.workforce
        ? `Employees ${fmtNum(sources.workforce.inputs?.perm_emp_total, 0)} permanent · LTIFR ${fmtNum(sources.workforce.inputs?.ltifr_employees)}`
        : "Workforce disclosures not saved yet",
    },
    {
      key: "stakeholder-hr",
      label: "Stakeholder & HR",
      group: "ESG Pillars",
      available: Boolean(sources.stakeholderHr),
      detail: sources.stakeholderHr
        ? `${fmtNum(sources.stakeholderHr.inputs?.stakeholder_groups_count, 0)} stakeholder groups`
        : "Stakeholder and human-rights disclosures not saved yet",
    },
    {
      key: "governance",
      label: "Governance",
      group: "ESG Pillars",
      available: Boolean(sources.governance),
      detail: sources.governance
        ? `Board ${fmtNum(sources.governance.inputs?.board_size_total, 0)} · Policies mapped`
        : "Governance disclosures not saved yet",
    },
  ];
}

function buildSectionA(sources: BrsrSources): BrsrSectionARow[] {
  const e = sources.entity;
  const w = sources.workforce?.inputs;
  const employees =
    (w?.perm_emp_total ?? 0) + (w?.contract_emp_total ?? 0) || undefined;
  const workers =
    (w?.perm_worker_total ?? 0) + (w?.contract_worker_total ?? 0) || undefined;
  return [
    row("Listed / reporting entity", e.companyName, e.companyName),
    row("CIN", fmtText(e.cin), e.cin),
    row("GSTIN", fmtText(e.gstNumber), e.gstNumber),
    row("Email", fmtText(e.email), e.email),
    row("Registered address", fmtText(e.address), e.address),
    row("Sector", fmtText(e.sector), e.sector),
    row("Sub-sector", fmtText(e.subSector), e.subSector),
    row("Annual revenue", e.annualRevenue != null ? `₹ ${fmtNum(e.annualRevenue)}` : "—", e.annualRevenue),
    row("Financial year", sources.fiscalYear, sources.fiscalYear),
    row("Permanent + contractual employees", employees != null ? fmtNum(employees, 0) : "—", employees),
    row("Permanent + contractual workers", workers != null ? fmtNum(workers, 0) : "—", workers),
    row("Women on the board", w?.board_women != null ? fmtNum(w.board_women, 0) : "—", w?.board_women),
  ];
}

function buildSectionB(sources: BrsrSources) {
  const gov = sources.governance?.inputs;
  const matrix = gov?.policy_matrix ?? [];
  const byPrinciple = new Map(matrix.map((r) => [r.principle, r]));
  const policies = BRSR_PRINCIPLES.map((p) => {
    const rowData: PolicyMatrixRow | undefined = byPrinciple.get(p.id);
    return {
      principle: p.id,
      title: p.title,
      policyExists: policyFlag(rowData?.policy_exists),
      boardApproved: policyFlag(rowData?.board_approved),
      committeeOversight: policyFlag(rowData?.committee_oversight),
      writtenProcedures: policyFlag(rowData?.written_procedures),
      grievanceMechanism: policyFlag(rowData?.grievance_mechanism),
      webUrl: fmtText(rowData?.web_url),
    };
  });

  return {
    policies,
    committee: [
      row("ESG / sustainability committee", fmtYesNo(gov?.esg_committee_exists), gov?.esg_committee_exists),
      row("Meeting frequency", fmtText(gov?.esg_committee_freq), gov?.esg_committee_freq),
      row("Independent members", fmtNum(gov?.esg_committee_independent, 0), gov?.esg_committee_independent),
      row("Composition", fmtText(gov?.esg_committee_composition), gov?.esg_committee_composition),
    ],
    board: [
      row("Board size", fmtNum(gov?.board_size_total, 0), gov?.board_size_total),
      row("Independent directors", fmtNum(gov?.board_independent, 0), gov?.board_independent),
      row("Women directors", fmtNum(gov?.board_women, 0), gov?.board_women),
      row("Director with ESG expertise", fmtYesNo(gov?.board_esg_expertise), gov?.board_esg_expertise),
    ],
  };
}

function principleP1(sources: BrsrSources): BrsrIndicator[] {
  const g = sources.governance?.inputs;
  return [
    indicator("P1-E1", "Anti-corruption / anti-bribery policy", fmtYesNo(g?.anti_corruption_policy), "Governance", g?.anti_corruption_policy),
    indicator("P1-E2", "Anti-corruption training hours", fmtNum(g?.anti_corruption_training_hrs), "Governance", g?.anti_corruption_training_hrs),
    indicator("P1-E3", "Disciplinary actions for corruption", fmtNum(g?.disciplinary_actions_corruption, 0), "Governance", g?.disciplinary_actions_corruption),
    indicator("P1-E4", "Conflict of interest complaints filed", fmtNum(g?.conflict_interest_filed, 0), "Governance", g?.conflict_interest_filed),
    indicator("P1-E5", "Whistleblower complaints filed / resolved", `${fmtNum(g?.whistleblower_filed, 0)} / ${fmtNum(g?.whistleblower_resolved, 0)}`, "Governance", g?.whistleblower_filed),
    indicator("P1-E6", "Fines / penalties paid (INR lakhs)", fmtNum(g?.fines_paid_inr_lakhs), "Governance", g?.fines_paid_inr_lakhs),
    indicator("P1-E7", "P1 policy approved by the board", policyFlag(g?.policy_matrix?.find((p) => p.principle === "P1")?.board_approved), "Governance", g?.policy_matrix?.find((p) => p.principle === "P1")?.board_approved),
  ];
}

function principleP2(sources: BrsrSources): BrsrIndicator[] {
  const i = sources.isf?.inputs;
  const d = sources.isf?.env_disclosure ?? sources.isf?.inputs;
  const w = sources.workforce?.inputs;
  return [
    indicator("P2-E1", "Local sourcing", fmtPct(w?.local_sourcing_pct), "Workforce", w?.local_sourcing_pct),
    indicator("P2-E2", "Waste management practices", fmtText(d?.waste_mgmt_practices ?? i?.waste_mgmt_practices), "Environmental", d?.waste_mgmt_practices ?? i?.waste_mgmt_practices),
    indicator("P2-E3", "Hazardous and plastic reduction strategy", fmtText(d?.haz_plastic_reduction ?? i?.haz_plastic_reduction), "Environmental", d?.haz_plastic_reduction ?? i?.haz_plastic_reduction),
    indicator("P2-E4", "Plastic waste generated (MT)", fmtNum(i?.plastic_waste_mt), "Environmental", i?.plastic_waste_mt),
    indicator("P2-E5", "E-waste generated (MT)", fmtNum(i?.ewaste_mt), "Environmental", i?.ewaste_mt),
    indicator("P2-E6", "Waste recovery rate", fmtPct(sources.isf?.waste_recovery?.recovery_rate_pct), "ISF Calculator", sources.isf?.waste_recovery?.recovery_rate_pct),
    indicator("P2-E7", "P2 policy in place", policyFlag(sources.governance?.inputs?.policy_matrix?.find((p) => p.principle === "P2")?.policy_exists), "Governance", sources.governance?.inputs?.policy_matrix?.find((p) => p.principle === "P2")?.policy_exists),
  ];
}

function principleP3(sources: BrsrSources): BrsrIndicator[] {
  const w = sources.workforce?.inputs;
  const k = sources.workforce?.kpis;
  const womenEmp = ratioPct(w?.perm_emp_women, w?.perm_emp_total);
  return [
    indicator("P3-E1", "Permanent employees (total / women)", `${fmtNum(w?.perm_emp_total, 0)} / ${fmtNum(w?.perm_emp_women, 0)}`, "Workforce", w?.perm_emp_total),
    indicator("P3-E2", "Women employees", fmtPct(womenEmp), "Workforce", womenEmp),
    indicator("P3-E3", "Health insurance coverage — employees", fmtPct(w?.health_ins_emp_pct), "Workforce", w?.health_ins_emp_pct),
    indicator("P3-E4", "Accident insurance coverage — employees", fmtPct(w?.accident_ins_emp_pct), "Workforce", w?.accident_ins_emp_pct),
    indicator("P3-E5", "LTIFR — employees / workers", `${fmtNum(w?.ltifr_employees)} / ${fmtNum(w?.ltifr_workers)}`, "Workforce", w?.ltifr_employees),
    indicator("P3-E6", "Fatalities — employees / workers", `${fmtNum(w?.fatalities_emp, 0)} / ${fmtNum(w?.fatalities_workers, 0)}`, "Workforce", w?.fatalities_emp),
    indicator("P3-E7", "Employees trained", fmtPct(w?.emp_trained_pct), "Workforce", w?.emp_trained_pct),
    indicator("P3-E8", "POSH complaints filed / resolved", `${fmtNum(w?.posh_filed, 0)} / ${fmtNum(w?.posh_resolved, 0)}`, "Workforce", w?.posh_filed),
    indicator("P3-E9", "Minimum wage compliance — employees", fmtPct(w?.min_wage_compliance_emp_pct), "Workforce", w?.min_wage_compliance_emp_pct),
    indicator("P3-KPI", "Workforce KPI S01 (women employees)", fmtPct(k?.kpi_s01), "Workforce", k?.kpi_s01),
  ];
}

function principleP4(sources: BrsrSources): BrsrIndicator[] {
  const s = sources.stakeholderHr?.inputs;
  return [
    indicator("P4-E1", "Stakeholder groups identified", fmtNum(s?.stakeholder_groups_count, 0), "Stakeholder & HR", s?.stakeholder_groups_count),
    indicator("P4-E2", "Engagement frequency", fmtText(s?.stakeholder_freq_text), "Stakeholder & HR", s?.stakeholder_freq_text),
    indicator("P4-E3", "Engagement channels", fmtText(s?.stakeholder_channels_text), "Stakeholder & HR", s?.stakeholder_channels_text),
    indicator("P4-E4", "Board consultation on ESG", fmtText(s?.board_consultation_process), "Stakeholder & HR", s?.board_consultation_process),
    indicator("P4-E5", "Vulnerable / marginalised engagement", fmtText(s?.vulnerable_engagement_text), "Stakeholder & HR", s?.vulnerable_engagement_text),
    indicator("P4-E6", "Materiality assessment conducted", fmtYesNo(s?.materiality_conducted), "Stakeholder & HR", s?.materiality_conducted),
    indicator("P4-E7", "Material ESG topics", fmtNum(s?.material_topics_count, 0), "Stakeholder & HR", s?.material_topics_count),
  ];
}

function principleP5(sources: BrsrSources): BrsrIndicator[] {
  const s = sources.stakeholderHr?.inputs;
  return [
    indicator("P5-E1", "Human rights policy", fmtYesNo(s?.hr_policy_exists), "Stakeholder & HR", s?.hr_policy_exists),
    indicator("P5-E2", "Child labour prevention policy", fmtYesNo(s?.child_labour_policy_exists), "Stakeholder & HR", s?.child_labour_policy_exists),
    indicator("P5-E3", "Forced labour prevention policy", fmtYesNo(s?.forced_labour_policy_exists), "Stakeholder & HR", s?.forced_labour_policy_exists),
    indicator("P5-E4", "HR training coverage — employees", fmtPct(s?.hr_training_coverage_emp_pct), "Stakeholder & HR", s?.hr_training_coverage_emp_pct),
    indicator("P5-E5", "HR training coverage — workers", fmtPct(s?.hr_training_coverage_workers_pct), "Stakeholder & HR", s?.hr_training_coverage_workers_pct),
    indicator("P5-E6", "Sexual harassment complaints", fmtNum(s?.hr_complaint_sexual_harassment, 0), "Stakeholder & HR", s?.hr_complaint_sexual_harassment),
    indicator("P5-E7", "Child / forced labour complaints", `${fmtNum(s?.hr_complaint_child_labour, 0)} / ${fmtNum(s?.hr_complaint_forced_labour, 0)}`, "Stakeholder & HR", s?.hr_complaint_child_labour),
    indicator("P5-E8", "Supply chain human-rights due diligence", fmtYesNo(s?.supply_chain_hr_dd), "Stakeholder & HR", s?.supply_chain_hr_dd),
    indicator("P5-E9", "Premises accessible to differently abled persons", fmtYesNo(s?.premises_accessible), "Stakeholder & HR", s?.premises_accessible),
  ];
}

function principleP6(sources: BrsrSources): BrsrIndicator[] {
  const isf = sources.isf;
  const i = isf?.inputs;
  const d = isf?.env_disclosure ?? i;
  const nze = sources.netZero[0];
  return [
    indicator("P6-E1", "Total energy consumption", `${fmtNum(isf?.energy?.total_gj)} GJ`, "ISF Calculator", isf?.energy?.total_gj),
    indicator("P6-E2", "Renewable energy share", fmtPct(isf?.energy?.renewable_pct), "ISF Calculator", isf?.energy?.renewable_pct),
    indicator("P6-E3", "Scope 1 GHG emissions", `${fmtNum(i?.scope1_tco2e)} tCO₂e`, "ISF Calculator", i?.scope1_tco2e),
    indicator("P6-E4", "Scope 2 GHG emissions", `${fmtNum(i?.scope2_tco2e)} tCO₂e`, "ISF Calculator", i?.scope2_tco2e),
    indicator("P6-E5", "Scope 3 GHG emissions", `${fmtNum(sources.scope3?.total_scope3_tco2e ?? isf?.scope3?.total_tco2e)} tCO₂e`, sources.scope3 ? "Scope 3 GHG" : "ISF Calculator", sources.scope3?.total_scope3_tco2e ?? isf?.scope3?.total_tco2e),
    indicator("P6-E6", "GHG intensity per revenue", fmtNum(isf?.emission_intensity?.intensity_revenue, 4), "ISF Calculator", isf?.emission_intensity?.intensity_revenue),
    indicator("P6-E7", "Water withdrawal", `${fmtNum(isf?.water?.total_water_kl)} KL`, "Environmental", isf?.water?.total_water_kl),
    indicator("P6-E8", "Water consumption", `${fmtNum(isf?.water?.water_consumption_kl)} KL`, "Environmental", isf?.water?.water_consumption_kl),
    indicator("P6-E9", "Zero liquid discharge", fmtYesNo(i?.zid_implemented), "Environmental", i?.zid_implemented),
    indicator("P6-E10", "Water stress level", fmtText(isf?.water?.stress_level), "ISF Calculator", isf?.water?.stress_level),
    indicator("P6-E11", "Air emissions — NOx / SOx / PM (kg)", `${fmtNum(i?.nox_kg)} / ${fmtNum(i?.sox_kg)} / ${fmtNum(i?.pm_kg)}`, "Environmental", i?.nox_kg ?? i?.sox_kg ?? i?.pm_kg),
    indicator("P6-E12", "Waste generated / recovered (MT)", `${fmtNum(isf?.waste_recovery?.total_generated_mt)} / ${fmtNum(isf?.waste_recovery?.total_recovered_mt)}`, "ISF Calculator", isf?.waste_recovery?.total_generated_mt),
    indicator("P6-E13", "Operations in ecologically sensitive areas", fmtYesNo(d?.in_eco_sensitive_area), "Environmental", d?.in_eco_sensitive_area),
    indicator("P6-E14", "Environmental law compliance", fmtYesNo(d?.env_complaint), "Environmental", d?.env_complaint),
    indicator("P6-E15", "GHG reduction project", fmtYesNo(d?.ghg_reduction_project), "Environmental", d?.ghg_reduction_project),
    indicator("P6-L1", "Net-zero / SBTi target", nze ? `${nze.name} · ${nze.target_reduction_pct}% by ${nze.target_year}` : "—", "Net Zero Emissions", nze?.name),
  ];
}

function principleP7(sources: BrsrSources): BrsrIndicator[] {
  const g = sources.governance?.inputs;
  return [
    indicator("P7-E1", "Trade / industry associations", fmtNum(g?.trade_assoc_count, 0), "Governance", g?.trade_assoc_count),
    indicator("P7-E2", "Advocacy for public good", fmtYesNo(g?.trade_assoc_advocacy), "Governance", g?.trade_assoc_advocacy),
    indicator("P7-E3", "Top associations", fmtText(g?.trade_assoc_top10_text), "Governance", g?.trade_assoc_top10_text),
    indicator("P7-E4", "P7 policy in place", policyFlag(g?.policy_matrix?.find((p) => p.principle === "P7")?.policy_exists), "Governance", g?.policy_matrix?.find((p) => p.principle === "P7")?.policy_exists),
  ];
}

function principleP8(sources: BrsrSources): BrsrIndicator[] {
  const g = sources.governance?.inputs;
  const w = sources.workforce?.inputs;
  const s = sources.stakeholderHr?.inputs;
  return [
    indicator("P8-E1", "CSR applicable", fmtYesNo(g?.csr_applicable), "Governance", g?.csr_applicable),
    indicator("P8-E2", "CSR obligation / spent (INR lakhs)", `${fmtNum(g?.csr_obligation_inr_lakhs)} / ${fmtNum(g?.csr_spent_inr_lakhs)}`, "Governance", g?.csr_spent_inr_lakhs ?? g?.csr_obligation_inr_lakhs),
    indicator("P8-E3", "Persons benefited from CSR", fmtNum(g?.csr_persons_benefited, 0), "Governance", g?.csr_persons_benefited),
    indicator("P8-E4", "CSR impact assessment", fmtYesNo(g?.csr_impact_assessment), "Governance", g?.csr_impact_assessment),
    indicator("P8-E5", "New hires from Tier 2/3 cities", fmtNum(w?.new_hires_tier23, 0), "Workforce", w?.new_hires_tier23),
    indicator("P8-E6", "Differently abled employees / workers", `${fmtNum(w?.diff_abled_emp, 0)} / ${fmtNum(w?.diff_abled_workers, 0)}`, "Workforce", w?.diff_abled_emp),
    indicator("P8-E7", "Operations near indigenous communities", fmtYesNo(s?.indigenous_ops_flag), "Stakeholder & HR", s?.indigenous_ops_flag),
    indicator("P8-E8", "Rehabilitation / resettlement measures", fmtText(s?.rehabilitation_measures_text), "Stakeholder & HR", s?.rehabilitation_measures_text),
  ];
}

function principleP9(sources: BrsrSources): BrsrIndicator[] {
  const s = sources.stakeholderHr?.inputs;
  const g = sources.governance?.inputs;
  return [
    indicator("P9-E1", "Grievance channels", fmtNum(s?.grievance_channels_count, 0), "Stakeholder & HR", s?.grievance_channels_count),
    indicator("P9-E2", "Grievance channel details", fmtText(s?.grievance_channel_details), "Stakeholder & HR", s?.grievance_channel_details),
    indicator("P9-E3", "Grievances filed / resolved", `${fmtNum(s?.grievances_filed, 0)} / ${fmtNum(s?.grievances_resolved, 0)}`, "Stakeholder & HR", s?.grievances_filed),
    indicator("P9-E4", "Average resolution time (days)", fmtNum(s?.grievance_avg_resolution_days), "Stakeholder & HR", s?.grievance_avg_resolution_days),
    indicator("P9-E5", "Business continuity plan", fmtYesNo(s?.bcp_exists), "Stakeholder & HR", s?.bcp_exists),
    indicator("P9-E6", "P9 policy and grievance mechanism", `${policyFlag(g?.policy_matrix?.find((p) => p.principle === "P9")?.policy_exists)} / ${policyFlag(g?.policy_matrix?.find((p) => p.principle === "P9")?.grievance_mechanism)}`, "Governance", g?.policy_matrix?.find((p) => p.principle === "P9")?.policy_exists),
  ];
}

const PRINCIPLE_BUILDERS: Record<string, (sources: BrsrSources) => BrsrIndicator[]> = {
  P1: principleP1,
  P2: principleP2,
  P3: principleP3,
  P4: principleP4,
  P5: principleP5,
  P6: principleP6,
  P7: principleP7,
  P8: principleP8,
  P9: principleP9,
};

function performanceBoost(id: string, sources: BrsrSources): number {
  const isf = sources.isf;
  const w = sources.workforce?.inputs;
  const g = sources.governance?.inputs;
  if (id === "P6") {
    const renewable = isf?.energy?.renewable_pct ?? 0;
    const recovery = isf?.waste_recovery?.recovery_rate_pct ?? 0;
    const compliance = (isf?.env_disclosure ?? isf?.inputs)?.env_complaint === true ? 15 : 0;
    return clampScore(renewable * 0.25 + recovery * 0.2 + compliance);
  }
  if (id === "P3") {
    const trained = w?.emp_trained_pct ?? 0;
    const safety = (w?.fatalities_emp ?? 0) + (w?.fatalities_workers ?? 0) === 0 && w?.ltifr_employees != null ? 20 : 0;
    return clampScore(trained * 0.3 + safety);
  }
  if (id === "P1") {
    const policy = g?.anti_corruption_policy ? 20 : 0;
    const fines = g?.fines_paid_inr_lakhs === 0 ? 15 : 0;
    return policy + fines;
  }
  if (id === "P8" && g?.csr_applicable && g.csr_obligation_inr_lakhs && g.csr_spent_inr_lakhs != null) {
    return clampScore((g.csr_spent_inr_lakhs / g.csr_obligation_inr_lakhs) * 25);
  }
  return 0;
}

function buildPrinciple(sources: BrsrSources, meta: (typeof BRSR_PRINCIPLES)[number]): BrsrPrincipleReport {
  const indicators = PRINCIPLE_BUILDERS[meta.id](sources);
  const filled = indicators.filter((i) => i.filled).length;
  const coverage = coverageScore(indicators);
  const score = clampScore(coverage * 0.75 + performanceBoost(meta.id, sources));
  const strengths = indicators.filter((i) => i.filled).slice(0, 3).map((i) => `${i.label}: ${i.value}`);
  const gaps = indicators.filter((i) => !i.filled).slice(0, 4).map((i) => `Disclose ${i.label.toLowerCase()} (${i.code})`);
  const summary =
    filled === 0
      ? `No ${meta.short.toLowerCase()} disclosures are saved yet. Complete the mapped calculators and ESG pillars to populate Principle ${meta.id.slice(1)}.`
      : `${filled} of ${indicators.length} mapped indicators are available for ${meta.title}. Coverage is ${coverage.toFixed(0)}%.`;
  return {
    id: meta.id,
    title: meta.title,
    pillar: meta.pillar,
    score,
    filled,
    total: indicators.length,
    summary,
    indicators,
    strengths,
    gaps,
  };
}

function pillarScore(principles: BrsrPrincipleReport[], pillar: BrsrPillarId): number {
  const rows = principles.filter((p) => p.pillar === pillar);
  return avg(rows.map((p) => p.score)) ?? 0;
}

export function buildBrsrReport(sources: BrsrSources): BrsrReport {
  const principles = BRSR_PRINCIPLES.map((p) => buildPrinciple(sources, p));
  const sourcesStatus = sourceStatuses(sources);
  const sectionA = buildSectionA(sources);
  const sectionB = buildSectionB(sources);
  const weights = getBrsrPillarWeights(sources.entity.sector);
  const pillarScores = {
    E: pillarScore(principles, "E"),
    S: pillarScore(principles, "S"),
    G: pillarScore(principles, "G"),
  };
  const totalScore = clampScore(
    pillarScores.E * weights.e + pillarScores.S * weights.s + pillarScores.G * weights.g,
  );
  const allIndicators = [
    ...sectionA.map((r) => r.filled),
    ...sectionB.policies.map((p) => p.policyExists !== "—"),
    ...principles.flatMap((p) => p.indicators.map((i) => i.filled)),
  ];
  const completenessPct = allIndicators.length
    ? (allIndicators.filter(Boolean).length / allIndicators.length) * 100
    : 0;

  const strengths = [
    ...sourcesStatus.filter((s) => s.available).map((s) => `${s.label} data is included in this BRSR.`),
    ...principles.filter((p) => p.score >= 70).map((p) => `${p.id} ${p.title} is well covered (${p.score.toFixed(0)} / 100).`),
  ].slice(0, 6);

  const gaps = [
    ...sourcesStatus.filter((s) => !s.available).map((s) => `Save ${s.label} for FY ${sources.fiscalYear} to complete the mapped disclosures.`),
    ...principles.filter((p) => p.score < 50).map((p) => `${p.id} still has disclosure gaps (${p.filled}/${p.total} indicators).`),
  ].slice(0, 8);

  return {
    id: encodeBrsrReportId(sources.clientId, sources.fiscalYear),
    clientId: sources.clientId,
    fiscalYear: sources.fiscalYear,
    generatedAt: new Date().toISOString(),
    entity: sources.entity,
    scores: {
      totalScore,
      completenessPct,
      readiness: readinessFromScore(totalScore),
      weights,
      pillarScores,
      principleScores: principles.map((p) => ({
        id: p.id,
        label: p.title,
        score: p.score,
        pillar: p.pillar,
      })),
    },
    sources: sourcesStatus,
    sectionA,
    sectionB,
    principles,
    strengths: strengths.length ? strengths : ["Start saving calculator and pillar data to generate BRSR insights."],
    gaps: gaps.length ? gaps : ["No major disclosure gaps detected from the saved modules."],
    kpis: sources.governance?.kpis,
  };
}
