import type { IsfCalculationResponse } from "@/modules/isf-calculator/domain/types";
import type { Scope3SummaryResponse } from "@/modules/scope3-ghg/domain/types";
import type { NzeTargetResponse } from "@/modules/net-zero/domain/types";
import type { WorkforceReportResponse } from "@/modules/workforce/domain/types";
import type { StakeholderHrInputs } from "@/modules/stakeholder-hr/domain/types";
import type { GovernanceInputs, GovernanceKpis } from "@/modules/governance/domain/types";
import type { DisclosureReportResponse } from "@/modules/calculators/domain/disclosureTypes";

export type BrsrPillarId = "E" | "S" | "G";

export type BrsrReadiness =
  | "Draft"
  | "Partial filing"
  | "Substantially complete"
  | "Ready for review";

export type BrsrTier = "General" | "Essential" | "Leadership";

export type BrsrField = {
  label: string;
  unit?: string;
  current: string;
  previous: string;
  disclosed: boolean;
};

export type BrsrGrid = {
  caption: string;
  columns: string[];
  rows: string[][];
};

export type BrsrDisclosure = {
  ref: string;
  tier: BrsrTier;
  prompt: string;
  note?: string;
  source?: string;
  mapped?: boolean;
  fields?: BrsrField[];
  grid?: BrsrGrid;
};

export type BrsrCoverage = {
  essentialDisclosed: number;
  essentialTotal: number;
  leadershipDisclosed: number;
  leadershipTotal: number;
  parts: Record<"A" | "B" | "C", number>;
};

export type BrsrStatRow = {
  group: string;
  label: string;
  unit: string;
  current: number | null;
  previous: number | null;
  currentText: string;
  previousText: string;
  changeText: string;
  changePctText: string;
};

export type BrsrMixSlice = {
  label: string;
  value: number;
  sharePct: number;
};

export type BrsrMix = {
  id: string;
  title: string;
  unit: string;
  total: number | null;
  slices: BrsrMixSlice[];
};

export type BrsrPrincipleCoverage = {
  id: string;
  title: string;
  disclosed: number;
  total: number;
  pct: number;
};

export type BrsrStats = {
  highlights: Array<{ label: string; value: string; hint: string }>;
  indicators: BrsrStatRow[];
  mixes: BrsrMix[];
  principles: BrsrPrincipleCoverage[];
  notes: string[];
};

export type BrsrChapter = {
  id: string;
  code: string;
  title: string;
  intro: string;
  disclosures: BrsrDisclosure[];
};

export type BrsrPart = {
  id: "A" | "B" | "C";
  title: string;
  summary: string;
  chapters: BrsrChapter[];
};

export type BrsrEntityProfile = {
  companyName: string;
  cin?: string | null;
  gstNumber?: string | null;
  address?: string | null;
  email?: string | null;
  sector?: string | null;
  subSector?: string | null;
  annualRevenue?: number | null;
};

export type BrsrSourceKey =
  | "isf"
  | "environmental"
  | "scope3"
  | "net-zero"
  | "workforce"
  | "stakeholder-hr"
  | "governance";

export type BrsrSourceStatus = {
  key: BrsrSourceKey;
  label: string;
  group: "Calculators" | "ESG Pillars";
  available: boolean;
  detail: string;
};

export type BrsrIndicator = {
  code: string;
  label: string;
  value: string;
  source: string;
  filled: boolean;
};

export type BrsrPrincipleReport = {
  id: string;
  title: string;
  pillar: BrsrPillarId;
  score: number;
  filled: number;
  total: number;
  summary: string;
  indicators: BrsrIndicator[];
  strengths: string[];
  gaps: string[];
};

export type BrsrSectionARow = {
  label: string;
  value: string;
  filled: boolean;
};

export type BrsrPolicyRow = {
  principle: string;
  title: string;
  policyExists: string;
  boardApproved: string;
  committeeOversight: string;
  writtenProcedures: string;
  grievanceMechanism: string;
  webUrl: string;
};

export type BrsrSources = {
  clientId: string | null;
  fiscalYear: string;
  entity: BrsrEntityProfile;
  isf: IsfCalculationResponse | null;
  scope3: Scope3SummaryResponse | null;
  netZero: NzeTargetResponse[];
  workforce: WorkforceReportResponse | null;
  stakeholderHr: DisclosureReportResponse<StakeholderHrInputs> | null;
  governance: DisclosureReportResponse<GovernanceInputs> | null;
};

export type BrsrScoreResult = {
  totalScore: number;
  completenessPct: number;
  readiness: BrsrReadiness;
  weights: { e: number; s: number; g: number };
  pillarScores: Record<BrsrPillarId, number>;
  principleScores: Array<{ id: string; label: string; score: number; pillar: BrsrPillarId }>;
};

export type BrsrReport = {
  id: string;
  clientId: string | null;
  fiscalYear: string;
  priorFiscalYear: string | null;
  generatedAt: string;
  entity: BrsrEntityProfile;
  scores: BrsrScoreResult;
  coverage: BrsrCoverage;
  stats: BrsrStats;
  sources: BrsrSourceStatus[];
  parts: BrsrPart[];
  sectionA: BrsrSectionARow[];
  sectionB: {
    policies: BrsrPolicyRow[];
    committee: BrsrSectionARow[];
    board: BrsrSectionARow[];
  };
  principles: BrsrPrincipleReport[];
  strengths: string[];
  gaps: string[];
  kpis: GovernanceKpis | Record<string, unknown> | undefined;
};

export type BrsrReportIndexItem = {
  id: string;
  clientId: string | null;
  clientCompanyName: string;
  fiscalYear: string;
  updatedAt?: string;
  sourceCount: number;
};
