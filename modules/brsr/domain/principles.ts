import type { BrsrPillarId } from "@/modules/brsr/domain/types";

export const BRSR_PRINCIPLES: Array<{
  id: string;
  title: string;
  short: string;
  pillar: BrsrPillarId;
}> = [
  { id: "P1", title: "Ethics, transparency and accountability", short: "Ethics", pillar: "G" },
  { id: "P2", title: "Sustainable and safe goods and services", short: "Products", pillar: "E" },
  { id: "P3", title: "Employee wellbeing", short: "Employees", pillar: "S" },
  { id: "P4", title: "Stakeholder engagement", short: "Stakeholders", pillar: "S" },
  { id: "P5", title: "Human rights", short: "Human rights", pillar: "S" },
  { id: "P6", title: "Environment", short: "Environment", pillar: "E" },
  { id: "P7", title: "Public and regulatory policy", short: "Policy", pillar: "G" },
  { id: "P8", title: "Inclusive growth and equitable development", short: "Inclusive growth", pillar: "S" },
  { id: "P9", title: "Consumer value", short: "Consumers", pillar: "G" },
];

export const BRSR_PILLAR_LABELS: Record<BrsrPillarId, string> = {
  E: "Environmental",
  S: "Social",
  G: "Governance",
};

export const DEFAULT_BRSR_WEIGHTS = { e: 0.35, s: 0.35, g: 0.3 };

const SECTOR_PILLAR_WEIGHTS: Record<string, { e: number; s: number; g: number }> = {
  "Energy & Utilities": { e: 0.5, s: 0.25, g: 0.25 },
  "Metals & Mining": { e: 0.45, s: 0.3, g: 0.25 },
  "Chemicals & Fertilizers": { e: 0.45, s: 0.3, g: 0.25 },
  "Automobile & Auto Components": { e: 0.4, s: 0.35, g: 0.25 },
  "Textiles & Apparel": { e: 0.4, s: 0.35, g: 0.25 },
  "Agriculture & Allied": { e: 0.4, s: 0.35, g: 0.25 },
  "Banking & Financial Services": { e: 0.2, s: 0.35, g: 0.45 },
  "Information Technology": { e: 0.25, s: 0.4, g: 0.35 },
  "Pharmaceuticals & Healthcare": { e: 0.3, s: 0.4, g: 0.3 },
};

export function getBrsrPillarWeights(sector?: string | null) {
  if (!sector) return DEFAULT_BRSR_WEIGHTS;
  return SECTOR_PILLAR_WEIGHTS[sector] ?? DEFAULT_BRSR_WEIGHTS;
}
