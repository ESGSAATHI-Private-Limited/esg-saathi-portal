import { BRSR_PRINCIPLES } from "@/modules/brsr/domain/principles";
import {
  fmtNum,
  fmtPct,
  fmtYesNo,
  isFilled,
  ratioPct,
} from "@/modules/brsr/domain/format";
import type {
  BrsrChapter,
  BrsrCoverage,
  BrsrDisclosure,
  BrsrField,
  BrsrGrid,
  BrsrPart,
  BrsrSources,
  BrsrTier,
} from "@/modules/brsr/domain/types";
import type { PolicyMatrixRow } from "@/modules/calculators/domain/disclosureTypes";
import { formatFiscalYearLabel } from "@/modules/platform/utils/fiscalYear";

const UNCAPTURED = "Not captured in workspace";
const UNDISCLOSED = "Not disclosed";

function num(n?: number | null, digits = 2): string {
  return n == null || !Number.isFinite(n) ? UNDISCLOSED : fmtNum(n, digits);
}

function pct(n?: number | null, digits = 1): string {
  return n == null || !Number.isFinite(n) ? UNDISCLOSED : fmtPct(n, digits);
}

function yes(v?: boolean | null): string {
  return v == null ? UNDISCLOSED : fmtYesNo(v);
}

function text(v?: string | null): string {
  const t = v?.trim();
  return t ? t : UNDISCLOSED;
}

function priorNum(prior: BrsrSources | null, n?: number | null, digits = 2): string {
  if (!prior) return "—";
  return n == null || !Number.isFinite(n) ? "—" : fmtNum(n, digits);
}

function priorPct(prior: BrsrSources | null, n?: number | null, digits = 1): string {
  if (!prior) return "—";
  return n == null || !Number.isFinite(n) ? "—" : fmtPct(n, digits);
}

function priorYes(prior: BrsrSources | null, v?: boolean | null): string {
  if (!prior) return "—";
  return v == null ? "—" : fmtYesNo(v);
}

function priorText(prior: BrsrSources | null, v?: string | null): string {
  if (!prior) return "—";
  const t = v?.trim();
  return t ? t : "—";
}

function field(
  label: string,
  current: string,
  previous: string,
  disclosed: boolean,
  unit?: string,
): BrsrField {
  return { label, unit, current, previous, disclosed };
}

function numField(
  label: string,
  unit: string | undefined,
  current: number | null | undefined,
  previous: number | null | undefined,
  prior: BrsrSources | null,
  digits = 2,
): BrsrField {
  return field(label, num(current, digits), priorNum(prior, previous, digits), isFilled(current), unit);
}

function pctField(
  label: string,
  current: number | null | undefined,
  previous: number | null | undefined,
  prior: BrsrSources | null,
): BrsrField {
  return field(label, pct(current), priorPct(prior, previous), isFilled(current), "%");
}

function yesField(
  label: string,
  current: boolean | null | undefined,
  previous: boolean | null | undefined,
  prior: BrsrSources | null,
): BrsrField {
  return field(label, yes(current), priorYes(prior, previous), current != null);
}

function textField(
  label: string,
  current: string | null | undefined,
  previous: string | null | undefined,
  prior: BrsrSources | null,
): BrsrField {
  return field(label, text(current), priorText(prior, previous), isFilled(current));
}

function disc(
  ref: string,
  tier: BrsrTier,
  prompt: string,
  opts: {
    fields?: BrsrField[];
    grid?: BrsrGrid;
    note?: string;
    source?: string;
    mapped?: boolean;
  } = {},
): BrsrDisclosure {
  return {
    ref,
    tier,
    prompt,
    mapped: opts.mapped ?? true,
    fields: opts.fields,
    grid: opts.grid,
    note: opts.note,
    source: opts.source,
  };
}

function uncaptured(ref: string, tier: BrsrTier, prompt: string): BrsrDisclosure {
  return disc(ref, tier, prompt, {
    mapped: false,
    fields: [field("Response", UNCAPTURED, "—", false)],
  });
}

function sumKnown(...values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  return nums.length ? nums.reduce((s, n) => s + n, 0) : null;
}

function maleCount(total?: number | null, women?: number | null): number | null {
  if (total == null || women == null || !Number.isFinite(total) || !Number.isFinite(women)) return null;
  const male = total - women;
  return male >= 0 ? male : null;
}

function genderRow(label: string, total?: number | null, women?: number | null): string[] {
  const male = maleCount(total, women);
  return [
    label,
    num(total, 0),
    male == null ? UNDISCLOSED : fmtNum(male, 0),
    pct(ratioPct(male, total)),
    num(women, 0),
    pct(ratioPct(women, total)),
  ];
}

function fyHead(sources: BrsrSources, prior: BrsrSources | null): [string, string] {
  return [
    formatFiscalYearLabel(sources.fiscalYear),
    prior ? formatFiscalYearLabel(prior.fiscalYear) : "Previous FY",
  ];
}

function policyCell(row: PolicyMatrixRow | undefined, key: keyof PolicyMatrixRow): string {
  const value = row?.[key];
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value.trim() || UNDISCLOSED;
  return UNDISCLOSED;
}

function policyByPrinciple(sources: BrsrSources): Map<string, PolicyMatrixRow> {
  return new Map((sources.governance?.inputs?.policy_matrix ?? []).map((r) => [r.principle, r]));
}

function env(sources: BrsrSources) {
  return sources.isf?.env_disclosure ?? sources.isf?.inputs;
}

function scope3Total(sources: BrsrSources): number | null {
  return sources.scope3?.total_scope3_tco2e ?? sources.isf?.scope3?.total_tco2e ?? null;
}

function revenueInr(sources: BrsrSources): number | null {
  const cr = sources.isf?.inputs?.revenue_inr_cr;
  if (cr != null && Number.isFinite(cr)) return cr * 1e7;
  if (sources.entity.annualRevenue != null && Number.isFinite(sources.entity.annualRevenue)) {
    return sources.entity.annualRevenue;
  }
  return null;
}

function intensityPerRupee(quantity: number | null | undefined, sources: BrsrSources): number | null {
  const revenue = revenueInr(sources);
  if (quantity == null || revenue == null || revenue <= 0) return null;
  return quantity / revenue;
}

function disclosureCovered(d: BrsrDisclosure): boolean {
  if (d.mapped === false) return false;
  if (d.fields?.some((f) => f.disclosed)) return true;
  if (d.grid?.rows.some((row) => row.slice(1).some((cell) => cell !== UNDISCLOSED && cell !== UNCAPTURED && cell !== "—"))) {
    return true;
  }
  return false;
}

function partCoverage(part: BrsrPart): number {
  const mapped = part.chapters.flatMap((c) => c.disclosures).filter((d) => d.mapped !== false);
  if (!mapped.length) return 0;
  return (mapped.filter(disclosureCovered).length / mapped.length) * 100;
}

export function coverageFromParts(parts: BrsrPart[]): BrsrCoverage {
  const all = parts.flatMap((p) => p.chapters.flatMap((c) => c.disclosures));
  const essential = all.filter((d) => d.tier === "Essential" && d.mapped !== false);
  const leadership = all.filter((d) => d.tier === "Leadership" && d.mapped !== false);
  const byId = Object.fromEntries(parts.map((p) => [p.id, partCoverage(p)])) as Record<"A" | "B" | "C", number>;
  return {
    essentialDisclosed: essential.filter(disclosureCovered).length,
    essentialTotal: essential.length,
    leadershipDisclosed: leadership.filter(disclosureCovered).length,
    leadershipTotal: leadership.length,
    parts: byId,
  };
}

function sectionA(sources: BrsrSources, prior: BrsrSources | null): BrsrPart {
  const e = sources.entity;
  const w = sources.workforce?.inputs;
  const pw = prior?.workforce?.inputs;
  const g = sources.governance?.inputs;
  const pg = prior?.governance?.inputs;
  const s = sources.stakeholderHr?.inputs;
  const ps = prior?.stakeholderHr?.inputs;
  const isf = sources.isf;
  const boardTotal = w?.board_total ?? g?.board_size_total;
  const boardWomen = w?.board_women ?? g?.board_women;
  const priorBoardTotal = pw?.board_total ?? pg?.board_size_total;
  const priorBoardWomen = pw?.board_women ?? pg?.board_women;

  const empPerm = w?.perm_emp_total;
  const empOther = w?.contract_emp_total;
  const empTotal = sumKnown(empPerm, empOther);
  const empWomen = sumKnown(w?.perm_emp_women, w?.contract_emp_women);
  const wrkPerm = w?.perm_worker_total;
  const wrkOther = w?.contract_worker_total;
  const wrkTotal = sumKnown(wrkPerm, wrkOther);
  const wrkWomen = sumKnown(w?.perm_worker_women, w?.contract_worker_women);

  const entity: BrsrChapter = {
    id: "a-entity",
    code: "I",
    title: "Details of the listed entity",
    intro: "Identity, reporting period and boundary for this disclosure pack.",
    disclosures: [
      disc("A-1", "General", "Corporate Identity Number (CIN) of the entity", {
        source: "Organisation profile",
        fields: [textField("CIN", e.cin, prior?.entity.cin, prior)],
      }),
      disc("A-2", "General", "Name of the entity", {
        source: "Organisation profile",
        fields: [textField("Name", e.companyName, prior?.entity.companyName, prior)],
      }),
      uncaptured("A-3", "General", "Year of incorporation"),
      disc("A-4", "General", "Registered office address", {
        source: "Organisation profile",
        fields: [textField("Address", e.address, prior?.entity.address, prior)],
      }),
      uncaptured("A-5", "General", "Corporate address"),
      disc("A-6", "General", "E-mail", {
        source: "Organisation profile",
        fields: [textField("E-mail", e.email, prior?.entity.email, prior)],
      }),
      uncaptured("A-7", "General", "Telephone"),
      uncaptured("A-8", "General", "Website"),
      disc("A-9", "General", "Financial year for which reporting is being done", {
        fields: [
          field("Financial year", formatFiscalYearLabel(sources.fiscalYear), prior ? formatFiscalYearLabel(prior.fiscalYear) : "—", true),
        ],
      }),
      uncaptured("A-10", "General", "Name of the Stock Exchange(s) where shares are listed"),
      uncaptured("A-11", "General", "Paid-up capital"),
      disc("A-12", "General", "Contact for queries on this BRSR", {
        source: "Organisation profile",
        fields: [textField("E-mail", e.email, prior?.entity.email, prior)],
        note: "Telephone of the BRSR contact is not stored on the organisation profile.",
      }),
      disc("A-13", "General", "Reporting boundary", {
        fields: [field("Boundary", "Standalone — entity records only", "—", true)],
        note: "Disclosures are compiled from this entity’s saved calculators and ESG pillars. Consolidated group figures are not assembled.",
      }),
      uncaptured("A-14", "General", "Name of assurance provider"),
      uncaptured("A-15", "General", "Type of assurance obtained"),
    ],
  };

  const products: BrsrChapter = {
    id: "a-products",
    code: "II",
    title: "Products and services",
    intro: "Business activity is taken from the organisation profile. NIC-level product splits are not stored.",
    disclosures: [
      disc("A-16", "General", "Details of business activities accounting for 90% of turnover", {
        source: "Organisation profile",
        grid: {
          caption: "Business activities",
          columns: ["S. No.", "Main activity", "Business activity", "% of turnover"],
          rows: [[
            "1",
            text(e.sector),
            text(e.subSector),
            e.sector || e.subSector ? "See organisation profile" : UNDISCLOSED,
          ]],
        },
      }),
      uncaptured("A-17", "General", "Products or services sold, with NIC code and share of turnover"),
    ],
  };

  const operations: BrsrChapter = {
    id: "a-operations",
    code: "III",
    title: "Operations",
    intro: "Plant and market counts are not stored. Location context is taken from the water PIN used in the ISF calculator.",
    disclosures: [
      uncaptured("A-18", "General", "Number of locations of plants, operations and offices"),
      disc("A-19", "General", "Markets served by the entity", {
        source: "ISF Calculator",
        fields: [
          textField("PIN code used for water stress", isf?.water?.pin_code ?? isf?.inputs?.pin_code, prior?.isf?.water?.pin_code ?? prior?.isf?.inputs?.pin_code, prior),
          textField("State", isf?.water?.state, prior?.isf?.water?.state, prior),
          textField("Water stress level", isf?.water?.stress_level, prior?.isf?.water?.stress_level, prior),
        ],
        note: "National and international market counts, export share and customer types are not captured in the workspace.",
      }),
    ],
  };

  const employees: BrsrChapter = {
    id: "a-employees",
    code: "IV",
    title: "Employees",
    intro: "Headcount is taken from the Workforce pillar. Male counts are derived as total minus women where both figures are saved.",
    disclosures: [
      disc("A-20a", "General", "Employees and workers, including differently abled, as at the end of the financial year", {
        source: "Workforce",
        grid: {
          caption: "Employees and workers",
          columns: ["Particulars", "Total (A)", "Male No. (B)", "Male % (B/A)", "Female No. (C)", "Female % (C/A)"],
          rows: [
            genderRow("Permanent employees (D)", empPerm, w?.perm_emp_women),
            genderRow("Other than permanent employees (E)", empOther, w?.contract_emp_women),
            genderRow("Total employees (D + E)", empTotal, empWomen),
            genderRow("Permanent workers (F)", wrkPerm, w?.perm_worker_women),
            genderRow("Other than permanent workers (G)", wrkOther, w?.contract_worker_women),
            genderRow("Total workers (F + G)", wrkTotal, wrkWomen),
          ],
        },
        note: prior && pw
          ? `Previous year permanent employees: ${num(pw.perm_emp_total, 0)} (women ${num(pw.perm_emp_women, 0)}).`
          : "Previous-year headcount appears here when Workforce is saved for the prior financial year.",
      }),
      disc("A-20b", "General", "Differently abled employees and workers", {
        source: "Workforce",
        grid: {
          caption: "Differently abled headcount",
          columns: ["Particulars", formatFiscalYearLabel(sources.fiscalYear), prior ? formatFiscalYearLabel(prior.fiscalYear) : "Previous FY"],
          rows: [
            ["Differently abled employees", num(w?.diff_abled_emp, 0), priorNum(prior, pw?.diff_abled_emp, 0)],
            ["Differently abled workers", num(w?.diff_abled_workers, 0), priorNum(prior, pw?.diff_abled_workers, 0)],
          ],
        },
        note: "Gender split for differently abled employees and workers is not stored.",
      }),
      disc("A-21", "General", "Participation, inclusion and representation of women", {
        source: "Workforce / Governance",
        grid: {
          caption: "Women on the Board",
          columns: ["", "Total (A)", "Female No. (B)", "Female % (B/A)"],
          rows: [[
            "Board of Directors",
            num(boardTotal, 0),
            num(boardWomen, 0),
            pct(ratioPct(boardWomen, boardTotal)),
          ]],
        },
        note: prior
          ? `Previous year Board: ${num(priorBoardTotal, 0)} directors, of whom ${num(priorBoardWomen, 0)} are women. Key managerial personnel headcount is not stored.`
          : "Key managerial personnel headcount is not stored.",
      }),
      uncaptured("A-22", "General", "Turnover rate for permanent employees and workers"),
    ],
  };

  const holdings: BrsrChapter = {
    id: "a-holdings",
    code: "V",
    title: "Holding, subsidiary and associate companies",
    intro: "Group structure is not stored in the workspace.",
    disclosures: [uncaptured("A-23", "General", "Names of holding, subsidiary, associate companies and joint ventures")],
  };

  const csr: BrsrChapter = {
    id: "a-csr",
    code: "VI",
    title: "CSR details",
    intro: "CSR applicability and spend come from the Governance pillar. Turnover is taken from the profile or ISF revenue.",
    disclosures: [
      disc("A-24", "General", "Whether CSR is applicable as per section 135 of the Companies Act, 2013", {
        source: "Governance",
        fields: [
          yesField("CSR applicable", g?.csr_applicable, pg?.csr_applicable, prior),
          numField("Turnover", "INR", e.annualRevenue ?? (sources.isf?.inputs?.revenue_inr_cr != null ? sources.isf.inputs.revenue_inr_cr * 1e7 : null), prior?.entity.annualRevenue, prior, 0),
          numField("CSR obligation", "INR lakhs", g?.csr_obligation_inr_lakhs, pg?.csr_obligation_inr_lakhs, prior),
          numField("CSR spent", "INR lakhs", g?.csr_spent_inr_lakhs, pg?.csr_spent_inr_lakhs, prior),
          numField("CSR unspent", "INR lakhs", g?.csr_unspent_inr_lakhs, pg?.csr_unspent_inr_lakhs, prior),
        ],
        note: "Net worth is not stored on the organisation profile.",
      }),
    ],
  };

  const transparency: BrsrChapter = {
    id: "a-transparency",
    code: "VII",
    title: "Transparency and disclosures compliances",
    intro: "Complaint counts are taken from Workforce, Stakeholder & HR. Stakeholder-group splits used in the listed-entity format are only partly stored.",
    disclosures: [
      disc("A-25", "General", "Complaints and grievances on the NGRBC principles", {
        source: "Workforce / Stakeholder & HR",
        grid: {
          caption: "Complaints filed and pending",
          columns: ["Stakeholder / issue", `${formatFiscalYearLabel(sources.fiscalYear)} filed`, "Pending", prior ? `${formatFiscalYearLabel(prior.fiscalYear)} filed` : "Previous FY filed", "Previous pending"],
          rows: [
            ["Employees and workers — POSH", num(w?.posh_filed, 0), num(w?.posh_pending, 0), priorNum(prior, pw?.posh_filed, 0), priorNum(prior, pw?.posh_pending, 0)],
            ["Sexual harassment", num(s?.hr_complaint_sexual_harassment, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_sexual_harassment, 0), "—"],
            ["Discrimination", num(s?.hr_complaint_discrimination, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_discrimination, 0), "—"],
            ["Child labour", num(s?.hr_complaint_child_labour, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_child_labour, 0), "—"],
            ["Forced labour", num(s?.hr_complaint_forced_labour, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_forced_labour, 0), "—"],
            ["Wages", num(s?.hr_complaint_wages, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_wages, 0), "—"],
            ["Customers", num(s?.grievances_filed, 0), num(s?.grievances_pending, 0), priorNum(prior, ps?.grievances_filed, 0), priorNum(prior, ps?.grievances_pending, 0)],
            ["Other human-rights issues", num(s?.hr_complaint_other, 0), UNDISCLOSED, priorNum(prior, ps?.hr_complaint_other, 0), "—"],
          ],
        },
        fields: [
          numField("Grievance channels", undefined, s?.grievance_channels_count, ps?.grievance_channels_count, prior, 0),
          textField("Grievance channel details", s?.grievance_channel_details, ps?.grievance_channel_details, prior),
        ],
      }),
      disc("A-26", "General", "Overview of material responsible business conduct issues", {
        source: "Stakeholder & HR",
        fields: [
          yesField("Materiality assessment conducted", s?.materiality_conducted, ps?.materiality_conducted, prior),
          numField("Material ESG topics identified", undefined, s?.material_topics_count, ps?.material_topics_count, prior, 0),
          textField("Material topics", s?.material_topics_text, ps?.material_topics_text, prior),
          textField("Materiality review frequency", s?.materiality_review_freq, ps?.materiality_review_freq, prior),
        ],
        note: "Risk versus opportunity, mitigation approach and financial implication are not stored as a materiality register.",
      }),
    ],
  };

  return {
    id: "A",
    title: "Section A · General disclosures",
    summary: "Entity identity, products, operations, employees, CSR and transparency, in the SEBI Annexure II order.",
    chapters: [entity, products, operations, employees, holdings, csr, transparency],
  };
}

function sectionB(sources: BrsrSources, prior: BrsrSources | null): BrsrPart {
  const g = sources.governance?.inputs;
  const pg = prior?.governance?.inputs;
  const matrix = policyByPrinciple(sources);
  const principles = BRSR_PRINCIPLES.map((p) => p.id);

  const policyGrid = (label: string, key: keyof PolicyMatrixRow): string[] => [
    label,
    ...principles.map((id) => policyCell(matrix.get(id), key)),
  ];

  const policy: BrsrChapter = {
    id: "b-policy",
    code: "1–6",
    title: "Policy and management processes",
    intro: "Each cell is the Governance policy matrix for Principles 1 to 9.",
    disclosures: [
      disc("B-1a", "General", "Whether the entity’s policies cover each principle and its core elements of the NGRBCs", {
        source: "Governance",
        grid: {
          caption: "Policy coverage",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Policy covers the principle (Yes/No)", "policy_exists")],
        },
      }),
      disc("B-1b", "General", "Has the policy been approved by the Board?", {
        source: "Governance",
        grid: {
          caption: "Board approval",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Board approved (Yes/No)", "board_approved")],
        },
      }),
      disc("B-1c", "General", "Web link of the policies, if available", {
        source: "Governance",
        grid: {
          caption: "Policy web links",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Web link", "web_url")],
        },
      }),
      disc("B-2", "General", "Whether the entity has translated the policy into procedures", {
        source: "Governance",
        grid: {
          caption: "Written procedures",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Procedures in place (Yes/No)", "written_procedures")],
        },
      }),
      uncaptured("B-3", "General", "Do the enlisted policies extend to value chain partners?"),
      uncaptured("B-4", "General", "National and international codes, certifications, labels or standards mapped to each principle"),
      disc("B-5", "General", "Specific commitments, goals and targets set by the entity with defined timelines", {
        source: "Net Zero Emissions",
        fields: sources.netZero.length
          ? sources.netZero.map((t) =>
              field(
                t.name,
                `${t.target_type} · ${t.target_reduction_pct}% by ${t.target_year} · baseline ${t.baseline_year} (${fmtNum(t.baseline_emissions_tco2e)} tCO₂e)`,
                "—",
                true,
              ),
            )
          : [field("Net-zero or intensity target", UNDISCLOSED, "—", false)],
        note: "Only climate targets saved in Net Zero Emissions are listed. Other principle-wise goals are not stored.",
      }),
      uncaptured("B-6", "General", "Performance against the specific commitments, goals and targets, with reasons if not met"),
    ],
  };

  const governance: BrsrChapter = {
    id: "b-governance",
    code: "7–12",
    title: "Governance, leadership and oversight",
    intro: "Committee and Board details come from the Governance pillar.",
    disclosures: [
      uncaptured("B-7", "General", "Statement by the director responsible for the business responsibility report"),
      disc("B-8", "General", "Highest authority responsible for implementation and oversight of the Business Responsibility policies", {
        source: "Governance",
        fields: [
          yesField("ESG or sustainability committee exists", g?.esg_committee_exists, pg?.esg_committee_exists, prior),
          textField("Committee composition", g?.esg_committee_composition, pg?.esg_committee_composition, prior),
          yesField("Director with ESG expertise", g?.board_esg_expertise, pg?.board_esg_expertise, prior),
        ],
      }),
      disc("B-9", "General", "Does the entity have a specified Committee of the Board or Director responsible for sustainability decisions?", {
        source: "Governance",
        fields: [
          yesField("Specified committee", g?.esg_committee_exists, pg?.esg_committee_exists, prior),
          textField("Meeting frequency", g?.esg_committee_freq, pg?.esg_committee_freq, prior),
          numField("Independent members", undefined, g?.esg_committee_independent, pg?.esg_committee_independent, prior, 0),
          numField("Board size", undefined, g?.board_size_total, pg?.board_size_total, prior, 0),
          numField("Independent directors", undefined, g?.board_independent, pg?.board_independent, prior, 0),
          numField("Women directors", undefined, g?.board_women, pg?.board_women, prior, 0),
        ],
        grid: {
          caption: "Committee oversight by principle",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Committee oversight (Yes/No)", "committee_oversight")],
        },
      }),
      disc("B-10", "General", "Details of review of NGRBCs by the company", {
        source: "Governance",
        fields: [textField("Review frequency recorded for the ESG committee", g?.esg_committee_freq, pg?.esg_committee_freq, prior)],
        note: "Principle-wise reviewer and frequency for performance and statutory compliance are not stored separately.",
      }),
      uncaptured("B-11", "General", "Independent assessment or evaluation of the working of policies by an external agency"),
      disc("B-12", "General", "If policies do not cover all principles, reasons to be stated", {
        source: "Governance",
        grid: {
          caption: "Principles without a recorded policy",
          columns: ["Principle", "Policy recorded"],
          rows: BRSR_PRINCIPLES.map((p) => [ `${p.id} ${p.title}`, policyCell(matrix.get(p.id), "policy_exists") ]),
        },
        note: "The listed-entity reason codes (materiality, stage, resources, planned next year) are not stored.",
      }),
      disc("B-GR", "General", "Grievance mechanism mapped to each principle", {
        source: "Governance",
        grid: {
          caption: "Grievance mechanism",
          columns: ["Disclosure", ...principles],
          rows: [policyGrid("Grievance mechanism (Yes/No)", "grievance_mechanism")],
        },
      }),
    ],
  };

  return {
    id: "B",
    title: "Section B · Management and process disclosures",
    summary: "Policy coverage, Board oversight and grievance mechanisms across the nine NGRBC principles.",
    chapters: [policy, governance],
  };
}

function principleChapters(sources: BrsrSources, prior: BrsrSources | null): BrsrChapter[] {
  const g = sources.governance?.inputs;
  const pg = prior?.governance?.inputs;
  const w = sources.workforce?.inputs;
  const pw = prior?.workforce?.inputs;
  const s = sources.stakeholderHr?.inputs;
  const ps = prior?.stakeholderHr?.inputs;
  const i = sources.isf?.inputs;
  const pi = prior?.isf?.inputs;
  const d = env(sources);
  const pd = prior ? env(prior) : undefined;
  const isf = sources.isf;
  const pisf = prior?.isf;
  const [curFy, prevFy] = fyHead(sources, prior);

  const p1: BrsrChapter = {
    id: "c-p1",
    code: "P1",
    title: "Principle 1 · Ethics, transparency and accountability",
    intro: "Businesses should conduct and govern themselves with integrity, and in a manner that is ethical, transparent and accountable.",
    disclosures: [
      uncaptured("P1-E1", "Essential", "Percentage coverage by training and awareness programmes on any of the Principles"),
      disc("P1-E2", "Essential", "Fines, penalties, punishment or compounding fees paid in the financial year", {
        source: "Governance",
        fields: [numField("Fines and penalties paid", "INR lakhs", g?.fines_paid_inr_lakhs, pg?.fines_paid_inr_lakhs, prior)],
        note: "Regulator name, case brief and appeal status are not stored.",
      }),
      uncaptured("P1-E3", "Essential", "Appeal or revision preferred in cases where action has been appealed"),
      disc("P1-E4", "Essential", "Does the entity have an anti-corruption or anti-bribery policy?", {
        source: "Governance",
        fields: [
          yesField("Anti-corruption or anti-bribery policy", g?.anti_corruption_policy, pg?.anti_corruption_policy, prior),
          numField("Anti-corruption training hours", "hours", g?.anti_corruption_training_hrs, pg?.anti_corruption_training_hrs, prior),
        ],
      }),
      disc("P1-E5", "Essential", "Number of Directors, KMPs, employees or workers against whom disciplinary action was taken for bribery or corruption", {
        source: "Governance",
        fields: [numField("Disciplinary actions for corruption", undefined, g?.disciplinary_actions_corruption, pg?.disciplinary_actions_corruption, prior, 0)],
        note: "The workspace stores a combined count, not a Director / KMP / employee / worker split.",
      }),
      disc("P1-E6", "Essential", "Details of complaints with regard to conflict of interest", {
        source: "Governance",
        grid: {
          caption: "Conflict of interest complaints",
          columns: ["", curFy, prevFy],
          rows: [
            ["Complaints filed", num(g?.conflict_interest_filed, 0), priorNum(prior, pg?.conflict_interest_filed, 0)],
            ["Complaints pending", num(g?.conflict_interest_pending, 0), priorNum(prior, pg?.conflict_interest_pending, 0)],
          ],
        },
      }),
      uncaptured("P1-E7", "Essential", "Corrective action on fines, penalties or action related to corruption and conflicts of interest"),
      uncaptured("P1-E8", "Essential", "Number of days of accounts payables"),
      uncaptured("P1-E9", "Essential", "Open-ness of business: concentration of purchases, sales and related-party transactions"),
      disc("P1-WB", "Essential", "Whistle-blower complaints", {
        source: "Governance",
        fields: [
          numField("Whistle-blower complaints filed", undefined, g?.whistleblower_filed, pg?.whistleblower_filed, prior, 0),
          numField("Whistle-blower complaints resolved", undefined, g?.whistleblower_resolved, pg?.whistleblower_resolved, prior, 0),
        ],
      }),
      uncaptured("P1-L1", "Leadership", "Awareness programmes conducted for value chain partners on any of the Principles"),
      uncaptured("P1-L2", "Leadership", "Processes to avoid or manage conflict of interests involving members of the Board"),
    ],
  };

  const p2: BrsrChapter = {
    id: "c-p2",
    code: "P2",
    title: "Principle 2 · Sustainable and safe goods and services",
    intro: "Businesses should provide goods and services in a manner that is sustainable and safe.",
    disclosures: [
      uncaptured("P2-E1", "Essential", "Percentage of R&D and capex investments in technologies that improve environmental and social impacts"),
      disc("P2-E2", "Essential", "Sustainable sourcing", {
        source: "Workforce",
        fields: [pctField("Inputs sourced from local or nearby suppliers", w?.local_sourcing_pct, pw?.local_sourcing_pct, prior)],
        note: "The workspace records local sourcing percentage. A separate sustainable-sourcing procedure flag is not stored.",
      }),
      disc("P2-E3", "Essential", "Processes to reclaim products for reuse, recycling and disposal at end of life", {
        source: "Environmental",
        fields: [
          textField("Waste management practices", d?.waste_mgmt_practices, pd?.waste_mgmt_practices, prior),
          textField("Hazardous and plastic reduction strategy", d?.haz_plastic_reduction, pd?.haz_plastic_reduction, prior),
        ],
      }),
      uncaptured("P2-E4", "Essential", "Whether Extended Producer Responsibility is applicable, and alignment with the EPR plan"),
      disc("P2-WASTE", "Essential", "Plastic and e-waste quantities generated", {
        source: "Environmental",
        grid: {
          caption: "Plastic and e-waste",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["Plastic waste generated", "MT", num(i?.plastic_waste_mt), priorNum(prior, pi?.plastic_waste_mt)],
            ["E-waste generated", "MT", num(i?.ewaste_mt), priorNum(prior, pi?.ewaste_mt)],
            ["Waste recovery rate", "%", pct(isf?.waste_recovery?.recovery_rate_pct), priorPct(prior, pisf?.waste_recovery?.recovery_rate_pct)],
          ],
        },
      }),
      uncaptured("P2-L1", "Leadership", "Life cycle perspective or assessment for products or services"),
      uncaptured("P2-L2", "Leadership", "Significant social or environmental concerns from production or disposal, and action taken"),
      uncaptured("P2-L3", "Leadership", "Percentage of recycled or reused input material to total material"),
      disc("P2-L4", "Leadership", "Products and packaging reclaimed at end of life", {
        source: "ISF Calculator",
        grid: {
          caption: "Waste recovered and disposed",
          columns: ["Category", curFy, prevFy],
          rows: [
            ["Recycled (MT)", num(i?.recycled_mt), priorNum(prior, pi?.recycled_mt)],
            ["Re-used (MT)", num(i?.reused_mt), priorNum(prior, pi?.reused_mt)],
            ["Other recovery (MT)", num(sumKnown(i?.composted_mt, i?.coprocessed_mt, i?.other_recovery_mt)), priorNum(prior, sumKnown(pi?.composted_mt, pi?.coprocessed_mt, pi?.other_recovery_mt))],
            ["Safely disposed — landfill (MT)", num(i?.landfill_mt), priorNum(prior, pi?.landfill_mt)],
            ["Incineration (MT)", num(i?.incineration_mt), priorNum(prior, pi?.incineration_mt)],
          ],
        },
        note: "Recovery is stored by method, not by plastic / e-waste / hazardous product category.",
      }),
      uncaptured("P2-L5", "Leadership", "Reclaimed products and packaging as a percentage of products sold"),
    ],
  };

  const p3: BrsrChapter = {
    id: "c-p3",
    code: "P3",
    title: "Principle 3 · Employee wellbeing",
    intro: "Businesses should respect and promote the well-being of all employees, including those in their value chains.",
    disclosures: [
      disc("P3-E1a", "Essential", "Measures for the well-being of employees", {
        source: "Workforce",
        grid: {
          caption: "Employee well-being coverage",
          columns: ["Category", "Total (A)", "Health insurance %", "Accident insurance %"],
          rows: [
            ["Permanent employees", num(w?.perm_emp_total, 0), pct(w?.health_ins_emp_pct), pct(w?.accident_ins_emp_pct)],
            ["Other than permanent employees", num(w?.contract_emp_total, 0), UNDISCLOSED, UNDISCLOSED],
          ],
        },
        note: "Maternity, paternity and day-care coverage, and the male/female split of benefits, are not stored.",
      }),
      disc("P3-E1b", "Essential", "Measures for the well-being of workers", {
        source: "Workforce",
        grid: {
          caption: "Worker well-being coverage",
          columns: ["Category", "Total (A)", "Health insurance %", "Accident insurance %"],
          rows: [
            ["Permanent workers", num(w?.perm_worker_total, 0), pct(w?.health_ins_workers_pct), pct(w?.accident_ins_workers_pct)],
            ["Other than permanent workers", num(w?.contract_worker_total, 0), UNDISCLOSED, UNDISCLOSED],
          ],
        },
      }),
      disc("P3-E1c", "Essential", "Spending on well-being measures as a percentage of total revenue", {
        source: "Workforce",
        fields: [pctField("Well-being spend as % of revenue", w?.wellbeing_spend_pct, pw?.wellbeing_spend_pct, prior)],
      }),
      disc("P3-E2", "Essential", "Retirement benefits", {
        source: "Workforce",
        fields: [numField("Employees covered by PF or gratuity", undefined, w?.pf_gratuity_count, pw?.pf_gratuity_count, prior, 0)],
        note: "PF, gratuity and ESI are stored as a combined covered-employee count.",
      }),
      disc("P3-E3", "Essential", "Are the premises accessible to differently abled employees and workers?", {
        source: "Stakeholder & HR",
        fields: [yesField("Premises accessible", s?.premises_accessible, ps?.premises_accessible, prior)],
      }),
      uncaptured("P3-E4", "Essential", "Equal opportunity policy as per the Rights of Persons with Disabilities Act, 2016"),
      disc("P3-E5", "Essential", "Return to work and retention after parental leave", {
        source: "Workforce",
        fields: [pctField("Parental leave return rate", w?.parental_leave_return_pct, pw?.parental_leave_return_pct, prior)],
        note: "Retention rate and the male/female split are not stored.",
      }),
      uncaptured("P3-E6", "Essential", "Mechanism to receive and redress grievances of employees and workers"),
      uncaptured("P3-E7", "Essential", "Membership of employees and workers in recognised associations or unions"),
      disc("P3-E8", "Essential", "Training given to employees and workers", {
        source: "Workforce",
        grid: {
          caption: "Training coverage and hours",
          columns: ["Category", `${curFy} trained %`, `${curFy} hours`, `${prevFy} trained %`, `${prevFy} hours`],
          rows: [
            ["Employees", pct(w?.emp_trained_pct), num(w?.training_hrs_emp), priorPct(prior, pw?.emp_trained_pct), priorNum(prior, pw?.training_hrs_emp)],
            ["Workers", pct(w?.workers_trained_pct), num(w?.training_hrs_workers), priorPct(prior, pw?.workers_trained_pct), priorNum(prior, pw?.training_hrs_workers)],
          ],
        },
        note: "Health-and-safety versus skill-upgradation split, and gender split, are not stored.",
      }),
      uncaptured("P3-E9", "Essential", "Performance and career development reviews of employees and workers"),
      uncaptured("P3-E10", "Essential", "Occupational health and safety management system"),
      disc("P3-E11", "Essential", "Safety related incidents", {
        source: "Workforce",
        grid: {
          caption: "Safety incidents",
          columns: ["Safety incident", "Category", curFy, prevFy],
          rows: [
            ["LTIFR (per one million-person hours)", "Employees", num(w?.ltifr_employees), priorNum(prior, pw?.ltifr_employees)],
            ["LTIFR (per one million-person hours)", "Workers", num(w?.ltifr_workers), priorNum(prior, pw?.ltifr_workers)],
            ["Fatalities", "Employees", num(w?.fatalities_emp, 0), priorNum(prior, pw?.fatalities_emp, 0)],
            ["Fatalities", "Workers", num(w?.fatalities_workers, 0), priorNum(prior, pw?.fatalities_workers, 0)],
            ["High consequence injury or ill-health", "Employees", num(w?.high_consequence_inj_emp, 0), priorNum(prior, pw?.high_consequence_inj_emp, 0)],
            ["High consequence injury or ill-health", "Workers", num(w?.high_consequence_inj_workers, 0), priorNum(prior, pw?.high_consequence_inj_workers, 0)],
          ],
        },
        note: "Total recordable work-related injuries are not stored.",
      }),
      uncaptured("P3-E12", "Essential", "Measures taken to ensure a safe and healthy workplace"),
      disc("P3-E13", "Essential", "Complaints made by employees and workers", {
        source: "Workforce",
        grid: {
          caption: "POSH complaints",
          columns: ["", `${curFy} filed`, `${curFy} resolved`, `${curFy} pending`, `${prevFy} filed`],
          rows: [[
            "Sexual harassment (POSH)",
            num(w?.posh_filed, 0),
            num(w?.posh_resolved, 0),
            num(w?.posh_pending, 0),
            priorNum(prior, pw?.posh_filed, 0),
          ]],
        },
        note: "Working-condition and health-and-safety complaint counts are not stored separately from POSH.",
      }),
      uncaptured("P3-E14", "Essential", "Assessments of health and safety practices and working conditions"),
      uncaptured("P3-E15", "Essential", "Corrective action on safety-related incidents and assessment findings"),
      uncaptured("P3-L1", "Leadership", "Life insurance or compensatory package in the event of death of employees or workers"),
      uncaptured("P3-L2", "Leadership", "Measures to ensure statutory dues are deducted and deposited by value chain partners"),
      uncaptured("P3-L3", "Leadership", "Rehabilitation of employees or workers affected by high-consequence injury or fatality"),
      uncaptured("P3-L4", "Leadership", "Transition assistance programmes for retirement or termination"),
      uncaptured("P3-L5", "Leadership", "Assessment of value chain partners on health, safety and working conditions"),
      uncaptured("P3-L6", "Leadership", "Corrective action on value-chain health and safety findings"),
    ],
  };

  const p4: BrsrChapter = {
    id: "c-p4",
    code: "P4",
    title: "Principle 4 · Stakeholder engagement",
    intro: "Businesses should respect the interests of and be responsive to all its stakeholders.",
    disclosures: [
      disc("P4-E1", "Essential", "Processes for identifying key stakeholder groups", {
        source: "Stakeholder & HR",
        fields: [numField("Stakeholder groups identified", undefined, s?.stakeholder_groups_count, ps?.stakeholder_groups_count, prior, 0)],
      }),
      disc("P4-E2", "Essential", "Stakeholder groups identified as key, and frequency of engagement", {
        source: "Stakeholder & HR",
        fields: [
          textField("Engagement frequency", s?.stakeholder_freq_text, ps?.stakeholder_freq_text, prior),
          textField("Channels of communication", s?.stakeholder_channels_text, ps?.stakeholder_channels_text, prior),
          textField("Engagement with vulnerable or marginalised groups", s?.vulnerable_engagement_text, ps?.vulnerable_engagement_text, prior),
        ],
        note: "A named stakeholder-group register is not stored; the workspace keeps narrative frequency and channels.",
      }),
      disc("P4-L1", "Leadership", "Consultation between stakeholders and the Board on economic, environmental and social topics", {
        source: "Stakeholder & HR",
        fields: [textField("Board consultation process", s?.board_consultation_process, ps?.board_consultation_process, prior)],
      }),
      disc("P4-L2", "Leadership", "Whether stakeholder consultation is used to identify and manage environmental and social topics", {
        source: "Stakeholder & HR",
        fields: [
          yesField("Materiality assessment conducted", s?.materiality_conducted, ps?.materiality_conducted, prior),
          textField("Material topics", s?.material_topics_text, ps?.material_topics_text, prior),
        ],
      }),
      disc("P4-L3", "Leadership", "Engagement with vulnerable or marginalised stakeholder groups", {
        source: "Stakeholder & HR",
        fields: [
          textField("Vulnerable group engagement", s?.vulnerable_engagement_text, ps?.vulnerable_engagement_text, prior),
          textField("Vulnerable populations", s?.vulnerable_populations_text, ps?.vulnerable_populations_text, prior),
        ],
      }),
    ],
  };

  const femaleShare = ratioPct(w?.female_wage_bill_inr, w?.total_wage_bill_inr);
  const priorFemaleShare = ratioPct(pw?.female_wage_bill_inr, pw?.total_wage_bill_inr);

  const p5: BrsrChapter = {
    id: "c-p5",
    code: "P5",
    title: "Principle 5 · Human rights",
    intro: "Businesses should respect and promote human rights.",
    disclosures: [
      disc("P5-E1", "Essential", "Employees and workers trained on human rights issues and policies", {
        source: "Stakeholder & HR",
        grid: {
          caption: "Human-rights training coverage",
          columns: ["Category", `${curFy} sessions`, `${curFy} coverage %`, `${prevFy} coverage %`],
          rows: [
            ["Employees", num(s?.hr_training_sessions_emp, 0), pct(s?.hr_training_coverage_emp_pct), priorPct(prior, ps?.hr_training_coverage_emp_pct)],
            ["Workers", num(s?.hr_training_sessions_workers, 0), pct(s?.hr_training_coverage_workers_pct), priorPct(prior, ps?.hr_training_coverage_workers_pct)],
          ],
        },
      }),
      disc("P5-E2", "Essential", "Minimum wages paid to employees and workers", {
        source: "Workforce",
        fields: [
          pctField("Employees paid at least minimum wage", w?.min_wage_compliance_emp_pct, pw?.min_wage_compliance_emp_pct, prior),
          pctField("Workers paid at least minimum wage", w?.min_wage_compliance_workers_pct, pw?.min_wage_compliance_workers_pct, prior),
        ],
      }),
      disc("P5-E3", "Essential", "Median remuneration and wages, and share of wages paid to females", {
        source: "Workforce",
        fields: [
          numField("Median wage — male", "INR", w?.median_wage_male_inr, pw?.median_wage_male_inr, prior, 0),
          numField("Median wage — female", "INR", w?.median_wage_female_inr, pw?.median_wage_female_inr, prior, 0),
          pctField("Gross wages paid to females as % of total wages", femaleShare, priorFemaleShare, prior),
        ],
        note: "Board and KMP median remuneration is not stored.",
      }),
      disc("P5-E4", "Essential", "Focal point responsible for addressing human rights impacts", {
        source: "Stakeholder & HR",
        fields: [yesField("Human-rights focal point exists", s?.hr_focal_point_exists, ps?.hr_focal_point_exists, prior)],
      }),
      disc("P5-E5", "Essential", "Internal mechanisms to redress grievances related to human rights", {
        source: "Stakeholder & HR",
        fields: [
          numField("Grievance channels", undefined, s?.grievance_channels_count, ps?.grievance_channels_count, prior, 0),
          textField("Channel details", s?.grievance_channel_details, ps?.grievance_channel_details, prior),
        ],
      }),
      disc("P5-E6", "Essential", "Complaints made by employees and workers", {
        source: "Stakeholder & HR",
        grid: {
          caption: "Human-rights complaints filed",
          columns: ["Issue", curFy, prevFy],
          rows: [
            ["Sexual harassment", num(s?.hr_complaint_sexual_harassment, 0), priorNum(prior, ps?.hr_complaint_sexual_harassment, 0)],
            ["Discrimination at workplace", num(s?.hr_complaint_discrimination, 0), priorNum(prior, ps?.hr_complaint_discrimination, 0)],
            ["Child labour", num(s?.hr_complaint_child_labour, 0), priorNum(prior, ps?.hr_complaint_child_labour, 0)],
            ["Forced or involuntary labour", num(s?.hr_complaint_forced_labour, 0), priorNum(prior, ps?.hr_complaint_forced_labour, 0)],
            ["Wages", num(s?.hr_complaint_wages, 0), priorNum(prior, ps?.hr_complaint_wages, 0)],
            ["Other human rights issues", num(s?.hr_complaint_other, 0), priorNum(prior, ps?.hr_complaint_other, 0)],
          ],
        },
      }),
      disc("P5-E7", "Essential", "Complaints filed under the POSH Act, 2013", {
        source: "Workforce",
        fields: [
          numField("POSH complaints reported", undefined, w?.posh_filed, pw?.posh_filed, prior, 0),
          numField("POSH complaints resolved", undefined, w?.posh_resolved, pw?.posh_resolved, prior, 0),
        ],
      }),
      uncaptured("P5-E8", "Essential", "Mechanisms to prevent adverse consequences to the complainant"),
      uncaptured("P5-E9", "Essential", "Do human rights requirements form part of business agreements and contracts?"),
      uncaptured("P5-E10", "Essential", "Assessments of plants and offices for child labour, forced labour, sexual harassment, discrimination and wages"),
      uncaptured("P5-E11", "Essential", "Corrective actions arising from human-rights assessments"),
      disc("P5-POL", "Essential", "Human-rights policies", {
        source: "Stakeholder & HR",
        fields: [
          yesField("Human rights policy", s?.hr_policy_exists, ps?.hr_policy_exists, prior),
          yesField("Child labour prevention policy", s?.child_labour_policy_exists, ps?.child_labour_policy_exists, prior),
          yesField("Forced labour prevention policy", s?.forced_labour_policy_exists, ps?.forced_labour_policy_exists, prior),
        ],
      }),
      uncaptured("P5-L1", "Leadership", "Business process modified or introduced as a result of human-rights grievances"),
      disc("P5-L2", "Leadership", "Scope and coverage of human-rights due diligence", {
        source: "Stakeholder & HR",
        fields: [yesField("Supply-chain human-rights due diligence", s?.supply_chain_hr_dd, ps?.supply_chain_hr_dd, prior)],
      }),
      disc("P5-L3", "Leadership", "Are the premises accessible to differently abled visitors?", {
        source: "Stakeholder & HR",
        fields: [yesField("Premises accessible", s?.premises_accessible, ps?.premises_accessible, prior)],
      }),
      uncaptured("P5-L4", "Leadership", "Assessment of value chain partners on human-rights topics"),
      uncaptured("P5-L5", "Leadership", "Corrective actions arising from value-chain human-rights assessments"),
    ],
  };

  const energyIntensity = intensityPerRupee(isf?.energy?.total_gj, sources);
  const waterIntensity = intensityPerRupee(isf?.water?.water_consumption_kl, sources);
  const wasteIntensity = intensityPerRupee(isf?.waste_recovery?.total_generated_mt, sources);
  const ghgIntensityRevenue = isf?.emission_intensity?.intensity_revenue ?? null;
  const priorEnergyIntensity = prior ? intensityPerRupee(pisf?.energy?.total_gj, prior) : null;
  const priorWaterIntensity = prior ? intensityPerRupee(pisf?.water?.water_consumption_kl, prior) : null;
  const priorWasteIntensity = prior ? intensityPerRupee(pisf?.waste_recovery?.total_generated_mt, prior) : null;

  const p6: BrsrChapter = {
    id: "c-p6",
    code: "P6",
    title: "Principle 6 · Environment",
    intro: "Businesses should respect and make efforts to protect and restore the environment. Energy is in GJ, GHG in tCO₂e, water in KL and waste in MT.",
    disclosures: [
      disc("P6-E1", "Essential", "Total energy consumption and energy intensity", {
        source: "ISF Calculator",
        grid: {
          caption: "Energy consumption",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["Total energy consumed", "GJ", num(isf?.energy?.total_gj), priorNum(prior, pisf?.energy?.total_gj)],
            ["Energy from renewable sources", "GJ", num(isf?.energy?.renewable_gj), priorNum(prior, pisf?.energy?.renewable_gj)],
            ["Energy from non-renewable sources", "GJ", num(isf?.energy?.non_renewable_gj), priorNum(prior, pisf?.energy?.non_renewable_gj)],
            ["Renewable share", "%", pct(isf?.energy?.renewable_pct), priorPct(prior, pisf?.energy?.renewable_pct)],
            ["Electricity consumption", "kWh", num(i?.electricity_kwh, 0), priorNum(prior, pi?.electricity_kwh, 0)],
            ["Solar electricity", "kWh", num(i?.solar_kwh, 0), priorNum(prior, pi?.solar_kwh, 0)],
            ["Wind electricity", "kWh", num(i?.wind_kwh, 0), priorNum(prior, pi?.wind_kwh, 0)],
            ["Biomass electricity", "kWh", num(i?.biomass_kwh, 0), priorNum(prior, pi?.biomass_kwh, 0)],
            ["Diesel (HSD)", "litres", num(i?.diesel_hsd_litres, 0), priorNum(prior, pi?.diesel_hsd_litres, 0)],
            ["Petrol (MS)", "litres", num(i?.petrol_ms_litres, 0), priorNum(prior, pi?.petrol_ms_litres, 0)],
            ["Furnace oil", "litres", num(i?.furnace_oil_litres, 0), priorNum(prior, pi?.furnace_oil_litres, 0)],
            ["LPG", "kg", num(i?.lpg_kg, 0), priorNum(prior, pi?.lpg_kg, 0)],
            ["CNG", "kg", num(i?.cng_kg, 0), priorNum(prior, pi?.cng_kg, 0)],
            ["Natural gas", "m³", num(i?.natural_gas_m3, 0), priorNum(prior, pi?.natural_gas_m3, 0)],
            ["Energy intensity per rupee of turnover", "GJ / INR", num(energyIntensity, 8), priorNum(prior, priorEnergyIntensity, 8)],
            ["Energy intensity per revenue (calculator)", "GJ / INR cr", num(isf?.energy?.intensity_revenue, 4), priorNum(prior, pisf?.energy?.intensity_revenue, 4)],
          ],
        },
        note: "Independent assurance of energy figures is not recorded. PPP-adjusted energy intensity is not computed in the workspace.",
      }),
      disc("P6-E2", "Essential", "Designated consumers under the PAT scheme", {
        source: "Environmental",
        fields: [
          yesField("Designated consumer under PAT", d?.is_designated_consumer, pd?.is_designated_consumer, prior),
          numField("PAT target", "toe", d?.pat_target_toe, pd?.pat_target_toe, prior),
          numField("PAT ESCerts", undefined, d?.pat_escerts, pd?.pat_escerts, prior),
        ],
      }),
      disc("P6-E3", "Essential", "Water withdrawal, consumption and intensity", {
        source: "Environmental / ISF Calculator",
        grid: {
          caption: "Water withdrawal and consumption",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["Surface water", "KL", num(i?.surface_water_kl), priorNum(prior, pi?.surface_water_kl)],
            ["Groundwater", "KL", num(i?.groundwater_kl), priorNum(prior, pi?.groundwater_kl)],
            ["Third party water (municipal)", "KL", num(i?.municipal_water_kl), priorNum(prior, pi?.municipal_water_kl)],
            ["Others (rainwater)", "KL", num(i?.rainwater_kl), priorNum(prior, pi?.rainwater_kl)],
            ["Others", "KL", num(i?.other_water_kl), priorNum(prior, pi?.other_water_kl)],
            ["Total water withdrawal", "KL", num(isf?.water?.total_water_kl), priorNum(prior, pisf?.water?.total_water_kl)],
            ["Total water consumption", "KL", num(isf?.water?.water_consumption_kl), priorNum(prior, pisf?.water?.water_consumption_kl)],
            ["Withdrawal in water-stressed areas", "KL", num(i?.water_withdrawal_stressed_kl), priorNum(prior, pi?.water_withdrawal_stressed_kl)],
            ["Consumption in water-stressed areas", "KL", num(i?.water_consumption_stressed_kl), priorNum(prior, pi?.water_consumption_stressed_kl)],
            ["Water intensity per rupee of turnover", "KL / INR", num(waterIntensity, 8), priorNum(prior, priorWaterIntensity, 8)],
          ],
        },
        fields: [textField("Water stress level at PIN", isf?.water?.stress_level, pisf?.water?.stress_level, prior)],
      }),
      disc("P6-E4", "Essential", "Water discharged", {
        source: "Environmental",
        grid: {
          caption: "Water discharge",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["To surface water", "KL", num(i?.discharge_surface_kl), priorNum(prior, pi?.discharge_surface_kl)],
            ["To groundwater", "KL", num(i?.discharge_groundwater_kl), priorNum(prior, pi?.discharge_groundwater_kl)],
            ["To seawater", "KL", num(i?.discharge_seawater_kl), priorNum(prior, pi?.discharge_seawater_kl)],
            ["Sent to third parties", "KL", num(i?.discharge_thirdparty_kl), priorNum(prior, pi?.discharge_thirdparty_kl)],
            ["Treated discharge", "KL", num(i?.discharge_treated_kl), priorNum(prior, pi?.discharge_treated_kl)],
            ["Total water discharged", "KL", num(i?.water_discharged_kl), priorNum(prior, pi?.water_discharged_kl)],
          ],
        },
      }),
      disc("P6-E5", "Essential", "Has the entity implemented a mechanism for Zero Liquid Discharge?", {
        source: "Environmental",
        fields: [yesField("Zero liquid discharge implemented", i?.zid_implemented, pi?.zid_implemented, prior)],
      }),
      disc("P6-E6", "Essential", "Air emissions other than GHG emissions", {
        source: "Environmental",
        grid: {
          caption: "Air emissions",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["NOx", "kg", num(i?.nox_kg ?? isf?.air_emissions?.nox_kg), priorNum(prior, pi?.nox_kg ?? pisf?.air_emissions?.nox_kg)],
            ["SOx", "kg", num(i?.sox_kg ?? isf?.air_emissions?.sox_kg), priorNum(prior, pi?.sox_kg ?? pisf?.air_emissions?.sox_kg)],
            ["Particulate matter (PM)", "kg", num(i?.pm_kg ?? isf?.air_emissions?.pm_kg), priorNum(prior, pi?.pm_kg ?? pisf?.air_emissions?.pm_kg)],
            ["Persistent organic pollutants (POP)", "kg", num(i?.pop_kg ?? isf?.air_emissions?.pop_kg), priorNum(prior, pi?.pop_kg ?? pisf?.air_emissions?.pop_kg)],
            ["Volatile organic compounds (VOC)", "kg", num(i?.voc_kg ?? isf?.air_emissions?.voc_kg), priorNum(prior, pi?.voc_kg ?? pisf?.air_emissions?.voc_kg)],
            ["Hazardous air pollutants (HAP)", "kg", num(i?.hap_kg ?? isf?.air_emissions?.hap_kg), priorNum(prior, pi?.hap_kg ?? pisf?.air_emissions?.hap_kg)],
            ["Others", "kg", num(i?.other_air_kg ?? isf?.air_emissions?.other_air_kg), priorNum(prior, pi?.other_air_kg ?? pisf?.air_emissions?.other_air_kg)],
          ],
        },
      }),
      disc("P6-E7", "Essential", "Greenhouse gas emissions (Scope 1 and Scope 2) and intensity", {
        source: "ISF Calculator",
        grid: {
          caption: "Scope 1 and Scope 2 emissions",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["Total Scope 1 emissions", "tCO₂e", num(i?.scope1_tco2e), priorNum(prior, pi?.scope1_tco2e)],
            ["Total Scope 2 emissions", "tCO₂e", num(i?.scope2_tco2e), priorNum(prior, pi?.scope2_tco2e)],
            ["Total Scope 1 and Scope 2", "tCO₂e", num(isf?.emission_intensity?.total_ghg_tco2e), priorNum(prior, pisf?.emission_intensity?.total_ghg_tco2e)],
            ["Intensity per revenue", "tCO₂e / INR cr", num(ghgIntensityRevenue, 4), priorNum(prior, pisf?.emission_intensity?.intensity_revenue, 4)],
            ["Intensity per physical output", isf?.inputs?.output_unit ? `tCO₂e / ${isf.inputs.output_unit}` : "tCO₂e / output", num(isf?.emission_intensity?.intensity_output, 4), priorNum(prior, pisf?.emission_intensity?.intensity_output, 4)],
            ["PPP-adjusted revenue", "INR", num(isf?.emission_intensity?.ppp_revenue, 2), priorNum(prior, pisf?.emission_intensity?.ppp_revenue, 2)],
          ],
        },
        note: "GHG break-up into CO2, CH4, N2O and fluorinated gases is not stored. Independent assurance is not recorded.",
      }),
      disc("P6-E8", "Essential", "Project related to reducing greenhouse gas emissions", {
        source: "Environmental",
        fields: [
          yesField("GHG reduction project", d?.ghg_reduction_project, pd?.ghg_reduction_project, prior),
          textField("Project details", d?.ghg_project_details, pd?.ghg_project_details, prior),
          numField("Emissions avoided", "tCO₂e", d?.emissions_avoided_tco2e, pd?.emissions_avoided_tco2e, prior),
        ],
      }),
      disc("P6-E9", "Essential", "Waste management", {
        source: "ISF Calculator / Environmental",
        grid: {
          caption: "Waste generated, recovered and disposed",
          columns: ["Parameter", "Unit", curFy, prevFy],
          rows: [
            ["Plastic waste (A)", "MT", num(i?.plastic_waste_mt), priorNum(prior, pi?.plastic_waste_mt)],
            ["E-waste (B)", "MT", num(i?.ewaste_mt), priorNum(prior, pi?.ewaste_mt)],
            ["Bio-medical waste (C)", "MT", num(i?.biomedical_waste_mt), priorNum(prior, pi?.biomedical_waste_mt)],
            ["Other hazardous waste (G)", "MT", num(i?.hazardous_waste_mt), priorNum(prior, pi?.hazardous_waste_mt)],
            ["Other non-hazardous waste (H)", "MT", num(i?.non_hazardous_waste_mt), priorNum(prior, pi?.non_hazardous_waste_mt)],
            ["Other waste", "MT", num(i?.other_waste_mt), priorNum(prior, pi?.other_waste_mt)],
            ["Total waste generated", "MT", num(isf?.waste_recovery?.total_generated_mt ?? i?.total_generated_mt), priorNum(prior, pisf?.waste_recovery?.total_generated_mt ?? pi?.total_generated_mt)],
            ["Waste intensity per rupee of turnover", "MT / INR", num(wasteIntensity, 8), priorNum(prior, priorWasteIntensity, 8)],
            ["Recycled", "MT", num(i?.recycled_mt), priorNum(prior, pi?.recycled_mt)],
            ["Re-used", "MT", num(i?.reused_mt), priorNum(prior, pi?.reused_mt)],
            ["Composted", "MT", num(i?.composted_mt), priorNum(prior, pi?.composted_mt)],
            ["Co-processed", "MT", num(i?.coprocessed_mt), priorNum(prior, pi?.coprocessed_mt)],
            ["Other recovery", "MT", num(i?.other_recovery_mt), priorNum(prior, pi?.other_recovery_mt)],
            ["Total recovered", "MT", num(isf?.waste_recovery?.total_recovered_mt), priorNum(prior, pisf?.waste_recovery?.total_recovered_mt)],
            ["Incineration", "MT", num(i?.incineration_mt), priorNum(prior, pi?.incineration_mt)],
            ["Landfilling", "MT", num(i?.landfill_mt), priorNum(prior, pi?.landfill_mt)],
            ["Other disposal", "MT", num(i?.other_disposal_mt), priorNum(prior, pi?.other_disposal_mt)],
            ["Total disposed", "MT", num(isf?.waste_recovery?.total_disposed_mt), priorNum(prior, pisf?.waste_recovery?.total_disposed_mt)],
            ["Recovery rate", "%", pct(isf?.waste_recovery?.recovery_rate_pct), priorPct(prior, pisf?.waste_recovery?.recovery_rate_pct)],
          ],
        },
        note: "Construction and demolition, battery and radioactive waste are not stored as separate categories.",
      }),
      disc("P6-E10", "Essential", "Waste management practices and strategy to reduce hazardous and toxic chemicals", {
        source: "Environmental",
        fields: [
          textField("Waste management practices", d?.waste_mgmt_practices, pd?.waste_mgmt_practices, prior),
          textField("Hazardous and plastic reduction", d?.haz_plastic_reduction, pd?.haz_plastic_reduction, prior),
        ],
      }),
      disc("P6-E11", "Essential", "Operations in or around ecologically sensitive areas", {
        source: "Environmental",
        fields: [
          yesField("Operations in ecologically sensitive areas", d?.in_eco_sensitive_area, pd?.in_eco_sensitive_area, prior),
          textField("Details", d?.eco_sensitive_details, pd?.eco_sensitive_details, prior),
          textField("Biodiversity impact", d?.biodiversity_impact, pd?.biodiversity_impact, prior),
        ],
      }),
      disc("P6-E12", "Essential", "Environmental impact assessments of projects undertaken in the current financial year", {
        source: "Environmental",
        fields: [
          textField("Project", d?.eia_project_name, pd?.eia_project_name, prior),
          textField("EIA notification", d?.eia_notification, pd?.eia_notification, prior),
          yesField("Conducted by independent external agency", d?.eia_external_agency, pd?.eia_external_agency, prior),
          yesField("Results communicated in public domain", d?.eia_public_domain, pd?.eia_public_domain, prior),
        ],
      }),
      disc("P6-E13", "Essential", "Compliance with applicable environmental law", {
        source: "Environmental",
        fields: [
          yesField("Environmental complaint or non-compliance recorded", d?.env_complaint, pd?.env_complaint, prior),
          textField("Non-compliance details", d?.env_noncompliance_details, pd?.env_noncompliance_details, prior),
        ],
      }),
      disc("P6-L1", "Leadership", "Water withdrawal, consumption and discharge in areas of water stress", {
        source: "ISF Calculator",
        fields: [
          textField("Water stress level", isf?.water?.stress_level, pisf?.water?.stress_level, prior),
          numField("Withdrawal in stressed areas", "KL", i?.water_withdrawal_stressed_kl, pi?.water_withdrawal_stressed_kl, prior),
          numField("Consumption in stressed areas", "KL", i?.water_consumption_stressed_kl, pi?.water_consumption_stressed_kl, prior),
        ],
      }),
      disc("P6-L2", "Leadership", "Scope 3 emissions and intensity", {
        source: sources.scope3 ? "Scope 3 GHG" : "ISF Calculator",
        fields: [numField("Total Scope 3 emissions", "tCO₂e", scope3Total(sources), prior ? scope3Total(prior) : null, prior)],
        grid: sources.scope3
          ? {
              caption: "Scope 3 by category",
              columns: ["Category", "Method", "Material", `${curFy} tCO₂e`, `${prevFy} tCO₂e`],
              rows: sources.scope3.categories.map((c) => {
                const prevCat = prior?.scope3?.categories.find((p) => p.number === c.number);
                return [
                  `${c.number}. ${c.name}`,
                  c.method_used ? c.method_used.replace("_", " ") : UNDISCLOSED,
                  c.material ? "Yes" : "No",
                  num(c.emissions_tco2e),
                  priorNum(prior, prevCat?.emissions_tco2e),
                ];
              }),
            }
          : undefined,
        note: sources.scope3
          ? undefined
          : "A dedicated Scope 3 inventory is not saved. The figure, if shown, is the ISF spend-based estimate.",
      }),
      uncaptured("P6-L3", "Leadership", "Significant direct and indirect impact on biodiversity in ecologically sensitive areas"),
      uncaptured("P6-L4", "Leadership", "Resource efficiency initiatives and outcome"),
      uncaptured("P6-L5", "Leadership", "Business continuity and disaster management plan"),
      uncaptured("P6-L6", "Leadership", "Significant adverse impact from the value chain, and mitigation"),
      disc("P6-L7", "Leadership", "Percentage of value chain partners assessed for environmental impacts, and climate targets", {
        source: "Net Zero Emissions",
        fields: sources.netZero.length
          ? sources.netZero.map((t) =>
              field(
                t.name,
                `${t.sbti_aligned ? "SBTi aligned · " : ""}${t.target_reduction_pct}% reduction by ${t.target_year} from ${fmtNum(t.baseline_emissions_tco2e)} tCO₂e in ${t.baseline_year} · ${t.pathway_type} pathway · ${t.status}`,
                "—",
                true,
              ),
            )
          : [field("Climate target", UNDISCLOSED, "—", false)],
        note: "Value-chain environmental assessment coverage is not stored.",
      }),
    ],
  };

  const p7: BrsrChapter = {
    id: "c-p7",
    code: "P7",
    title: "Principle 7 · Public and regulatory policy",
    intro: "Businesses, when engaging in influencing public and regulatory policy, should do so in a manner that is responsible and transparent.",
    disclosures: [
      disc("P7-E1", "Essential", "Number of affiliations with trade and industry chambers or associations", {
        source: "Governance",
        fields: [
          numField("Trade and industry associations", undefined, g?.trade_assoc_count, pg?.trade_assoc_count, prior, 0),
          textField("Top associations", g?.trade_assoc_top10_text, pg?.trade_assoc_top10_text, prior),
        ],
      }),
      disc("P7-E2", "Essential", "Corrective action on issues related to anti-competitive conduct", {
        source: "Governance",
        fields: [yesField("Advocacy for public good through associations", g?.trade_assoc_advocacy, pg?.trade_assoc_advocacy, prior)],
        note: "Anti-competitive case details are not stored. Association advocacy is the related Governance field.",
      }),
      uncaptured("P7-L1", "Leadership", "Details of public policy positions advocated by the entity"),
    ],
  };

  const p8: BrsrChapter = {
    id: "c-p8",
    code: "P8",
    title: "Principle 8 · Inclusive growth and equitable development",
    intro: "Businesses should promote inclusive growth and equitable development.",
    disclosures: [
      uncaptured("P8-E1", "Essential", "Social Impact Assessments of projects under applicable law"),
      disc("P8-E2", "Essential", "Projects for which ongoing Rehabilitation and Resettlement is being undertaken", {
        source: "Stakeholder & HR",
        fields: [textField("Rehabilitation or resettlement measures", s?.rehabilitation_measures_text, ps?.rehabilitation_measures_text, prior)],
      }),
      uncaptured("P8-E3", "Essential", "Mechanisms to receive and redress grievances of the community"),
      disc("P8-E4", "Essential", "Percentage of input material sourced from suppliers", {
        source: "Workforce",
        fields: [pctField("Local sourcing", w?.local_sourcing_pct, pw?.local_sourcing_pct, prior)],
        note: "The workspace stores local sourcing. MSME / small-producer and district-wise splits are not stored.",
      }),
      uncaptured("P8-E5", "Essential", "Job creation in smaller towns"),
      disc("P8-CSR", "Essential", "CSR spend, beneficiaries and impact assessment", {
        source: "Governance",
        fields: [
          yesField("CSR applicable", g?.csr_applicable, pg?.csr_applicable, prior),
          numField("CSR obligation", "INR lakhs", g?.csr_obligation_inr_lakhs, pg?.csr_obligation_inr_lakhs, prior),
          numField("CSR spent", "INR lakhs", g?.csr_spent_inr_lakhs, pg?.csr_spent_inr_lakhs, prior),
          numField("Persons benefited", undefined, g?.csr_persons_benefited, pg?.csr_persons_benefited, prior, 0),
          yesField("CSR impact assessment", g?.csr_impact_assessment, pg?.csr_impact_assessment, prior),
        ],
      }),
      disc("P8-HIRE", "Essential", "Inclusive hiring", {
        source: "Workforce",
        fields: [
          numField("New hires", undefined, w?.new_hires_total, pw?.new_hires_total, prior, 0),
          numField("New hires — women", undefined, w?.new_hires_women, pw?.new_hires_women, prior, 0),
          numField("New hires from Tier 2 or Tier 3 cities", undefined, w?.new_hires_tier23, pw?.new_hires_tier23, prior, 0),
          numField("Differently abled employees", undefined, w?.diff_abled_emp, pw?.diff_abled_emp, prior, 0),
          numField("Differently abled workers", undefined, w?.diff_abled_workers, pw?.diff_abled_workers, prior, 0),
        ],
      }),
      disc("P8-L", "Leadership", "Operations in or near indigenous or vulnerable communities", {
        source: "Stakeholder & HR",
        fields: [
          yesField("Operations near indigenous communities", s?.indigenous_ops_flag, ps?.indigenous_ops_flag, prior),
          textField("Vulnerable populations", s?.vulnerable_populations_text, ps?.vulnerable_populations_text, prior),
        ],
      }),
    ],
  };

  const p9: BrsrChapter = {
    id: "c-p9",
    code: "P9",
    title: "Principle 9 · Consumer value",
    intro: "Businesses should engage with and provide value to their consumers in a responsible manner.",
    disclosures: [
      uncaptured("P9-E1", "Essential", "Mechanisms in place to receive and respond to consumer complaints and feedback"),
      uncaptured("P9-E2", "Essential", "Turnover of products and services that carry information on environmental and social parameters"),
      uncaptured("P9-E3", "Essential", "Number of consumer complaints in respect of data privacy, advertising, cyber-security, delivery of essential services, restrictive trade practices and unfair trade practices"),
      disc("P9-E4", "Essential", "Details of instances of product recalls", {
        source: "Stakeholder & HR",
        fields: [yesField("Business continuity plan", s?.bcp_exists, ps?.bcp_exists, prior)],
        note: "Product recall counts are not stored. The business continuity plan is the related Stakeholder & HR field.",
      }),
      disc("P9-E5", "Essential", "Framework or policy on cyber security and risks related to data privacy, and consumer grievances", {
        source: "Stakeholder & HR / Governance",
        fields: [
          numField("Grievances filed", undefined, s?.grievances_filed, ps?.grievances_filed, prior, 0),
          numField("Grievances resolved", undefined, s?.grievances_resolved, ps?.grievances_resolved, prior, 0),
          numField("Grievances pending", undefined, s?.grievances_pending, ps?.grievances_pending, prior, 0),
          numField("Average resolution time", "days", s?.grievance_avg_resolution_days, ps?.grievance_avg_resolution_days, prior),
          textField("Grievance channels", s?.grievance_channel_details, ps?.grievance_channel_details, prior),
          yesField("P9 policy in place", sources.governance?.inputs?.policy_matrix?.find((p) => p.principle === "P9")?.policy_exists, prior?.governance?.inputs?.policy_matrix?.find((p) => p.principle === "P9")?.policy_exists, prior),
        ],
      }),
      uncaptured("P9-E6", "Essential", "Corrective actions taken on issues relating to advertising, delivery of essential services, cyber security, data privacy, product recalls, or penalties"),
      uncaptured("P9-L1", "Leadership", "Channels or platforms where information on products can be accessed"),
      uncaptured("P9-L2", "Leadership", "Steps taken to inform and educate consumers about safe and responsible usage"),
      uncaptured("P9-L3", "Leadership", "Mechanisms in place to inform consumers of any risk of disruption or discontinuation of essential services"),
      uncaptured("P9-L4", "Leadership", "Does the entity display product information on the product over and above what is mandated as per local laws?"),
    ],
  };

  return [p1, p2, p3, p4, p5, p6, p7, p8, p9];
}

export function assembleFiling(sources: BrsrSources, previous: BrsrSources | null): BrsrPart[] {
  const prior = previous && previous.fiscalYear !== sources.fiscalYear ? previous : previous;
  return [
    sectionA(sources, prior),
    sectionB(sources, prior),
    {
      id: "C",
      title: "Section C · Principle-wise performance",
      summary: "Essential indicators are expected in a BRSR filing. Leadership indicators are voluntary and shown where the workspace holds the figure.",
      chapters: principleChapters(sources, prior),
    },
  ];
}
