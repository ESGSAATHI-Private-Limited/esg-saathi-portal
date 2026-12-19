import type { IsfCalculationResponse } from "@/modules/isf-calculator/domain/types";
import type { Scope3SummaryResponse } from "@/modules/scope3-ghg/domain/types";
import type { NzeTargetResponse } from "@/modules/net-zero/domain/types";
import type { WorkforceReportResponse } from "@/modules/workforce/domain/types";
import type { StakeholderHrInputs } from "@/modules/stakeholder-hr/domain/types";
import type { GovernanceInputs, GovernanceKpis } from "@/modules/governance/domain/types";
import type { DisclosureReportResponse } from "@/modules/calculators/domain/disclosureTypes";

export type BrsrPillarId = "E" | "S" | "G";

export type BrsrReadiness = "Leader" | "Advanced" | "Developing" | "Beginner" | "Laggard";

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
  generatedAt: string;
  entity: BrsrEntityProfile;
  scores: BrsrScoreResult;
  sources: BrsrSourceStatus[];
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
