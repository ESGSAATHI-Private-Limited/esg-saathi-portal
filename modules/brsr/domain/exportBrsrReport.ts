/**
 * BRSR PDF and XBRL export, generated from the composed report JSON.
 * Layout follows the Lighthouse investor-style report.
 */
import type { jsPDF } from "jspdf";
import type { BrsrReport } from "@/modules/brsr/domain/types";

const LOGO_PATH = "/logoC.png";
const MARGIN = 18;
const FOOTER_H = 12;
const LINE_H = 5;
const REPORT_VERSION = "1.0";

const C = {
  primary: [211, 47, 47] as const,
  green: [0, 121, 107] as const,
  blue: [25, 118, 210] as const,
  orange: [234, 88, 12] as const,
  body: [33, 33, 33] as const,
  muted: [97, 97, 97] as const,
  white: [255, 255, 255] as const,
  border: [224, 224, 224] as const,
};

type Rgb = readonly [number, number, number];

let logoDataUrlCache: string | null = null;
let logoAspectRatio = 1.35;

function rgb(doc: jsPDF, method: "setFillColor" | "setDrawColor" | "setTextColor", c: Rgb) {
  doc[method](c[0], c[1], c[2]);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function reportFilename(report: BrsrReport, ext: string) {
  const stamp = report.fiscalYear.replace("-", "");
  const slug = report.entity.companyName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 24);
  return `ESGSaathi-BRSR-${slug || "report"}-FY${stamp}.${ext}`;
}

function wrapLines(doc: jsPDF, text: string, maxW: number, fontSize: number): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  doc.setFontSize(fontSize);
  const out: string[] = [];
  let line = "";
  for (const word of t.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (doc.getTextWidth(next) <= maxW) line = next;
    else {
      if (line) out.push(line);
      line = doc.getTextWidth(word) > maxW ? word.slice(0, 48) : word;
    }
  }
  if (line) out.push(line);
  return out;
}

async function loadLogoDataUrl(): Promise<string | null> {
  if (logoDataUrlCache) return logoDataUrlCache;
  try {
    const res = await fetch(`${window.location.origin}${LOGO_PATH}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    logoDataUrlCache = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        logoAspectRatio = natW / natH;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(natW * Math.min(1, 320 / natW)));
        canvas.height = Math.max(1, Math.round(natH * Math.min(1, 320 / natW)));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
    return logoDataUrlCache;
  } catch {
    return null;
  }
}

class PdfBuilder {
  doc: jsPDF;
  y: number;
  page = 1;
  logoUrl: string | null;
  readonly margin = MARGIN;
  readonly pageW: number;
  readonly pageH: number;
  readonly contentW: number;
  readonly bodyBottom: number;

  constructor(doc: jsPDF, logoUrl: string | null) {
    this.doc = doc;
    this.logoUrl = logoUrl;
    this.pageW = doc.internal.pageSize.getWidth();
    this.pageH = doc.internal.pageSize.getHeight();
    this.contentW = this.pageW - this.margin * 2;
    this.bodyBottom = this.pageH - this.margin - FOOTER_H;
    this.y = this.margin;
  }

  drawFooter() {
    const lineY = this.pageH - this.margin - 4;
    rgb(this.doc, "setDrawColor", C.border);
    this.doc.setLineWidth(0.3);
    this.doc.line(this.margin, lineY, this.pageW - this.margin, lineY);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(8);
    rgb(this.doc, "setTextColor", C.muted);
    this.doc.text("ESG Saathi · BRSR disclosure pack · Internal use", this.margin, this.pageH - this.margin);
    this.doc.text(`Page ${this.page}`, this.pageW - this.margin, this.pageH - this.margin, { align: "right" });
  }

  newPage() {
    this.doc.addPage();
    this.page += 1;
    this.y = this.margin;
    this.drawFooter();
  }

  ensureSpace(h: number) {
    if (this.y + h <= this.bodyBottom) return;
    this.newPage();
  }

  paragraph(text: string, opts?: { fontSize?: number; color?: Rgb; bold?: boolean }) {
    const fs = opts?.fontSize ?? 10;
    this.doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    for (const line of wrapLines(this.doc, text, this.contentW, fs)) {
      this.ensureSpace(LINE_H);
      rgb(this.doc, "setTextColor", opts?.color ?? C.body);
      this.doc.setFontSize(fs);
      this.doc.text(line, this.margin, this.y);
      this.y += LINE_H;
    }
    this.y += 2;
  }

  heading(num: number, title: string, color: Rgb = C.body) {
    this.ensureSpace(14);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(13);
    rgb(this.doc, "setTextColor", color);
    this.doc.text(`${num}. ${title}`, this.margin, this.y);
    this.y += 5;
    rgb(this.doc, "setDrawColor", color);
    this.doc.setLineWidth(0.5);
    this.doc.line(this.margin, this.y, this.pageW - this.margin, this.y);
    this.y += 8;
  }

  kv(label: string, value: string) {
    this.ensureSpace(7);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(9);
    rgb(this.doc, "setTextColor", C.muted);
    this.doc.text(label, this.margin, this.y);
    this.doc.setFont("helvetica", "bold");
    rgb(this.doc, "setTextColor", C.body);
    const lines = wrapLines(this.doc, value || "—", this.contentW - 78, 9);
    this.doc.text(lines[0] ?? "—", this.margin + 78, this.y);
    this.y += 6;
    for (const extra of lines.slice(1)) {
      this.ensureSpace(5);
      this.doc.text(extra, this.margin + 78, this.y);
      this.y += 5;
    }
  }

  bullet(text: string, color: Rgb) {
    this.ensureSpace(LINE_H + 1);
    rgb(this.doc, "setFillColor", color);
    this.doc.circle(this.margin + 2, this.y - 1.2, 1.1, "F");
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(10);
    rgb(this.doc, "setTextColor", C.body);
    for (const ln of wrapLines(this.doc, text, this.contentW - 8, 10)) {
      this.doc.text(ln, this.margin + 6, this.y);
      this.y += LINE_H;
    }
  }
}

function addCover(b: PdfBuilder, report: BrsrReport) {
  const maxW = 54;
  let logoW = maxW;
  let logoH = logoW / logoAspectRatio;
  if (logoH > 28) {
    logoH = 28;
    logoW = logoH * logoAspectRatio;
  }
  if (b.logoUrl) {
    try {
      b.doc.addImage(b.logoUrl, "JPEG", (b.pageW - logoW) / 2, 36, logoW, logoH);
    } catch {
      /* skip */
    }
  }
  const titleY = 36 + logoH + 14;
  b.doc.setFont("helvetica", "bold");
  b.doc.setFontSize(16);
  rgb(b.doc, "setTextColor", C.body);
  b.doc.text("Business Responsibility and Sustainability Report", b.pageW / 2, titleY, { align: "center" });
  b.doc.setFontSize(12);
  rgb(b.doc, "setTextColor", C.primary);
  b.doc.text(report.entity.companyName, b.pageW / 2, titleY + 10, { align: "center" });
  b.doc.setFont("helvetica", "normal");
  b.doc.setFontSize(10);
  rgb(b.doc, "setTextColor", C.muted);
  b.doc.text(`FY ${report.fiscalYear}  ·  SEBI BRSR format  ·  v${REPORT_VERSION}`, b.pageW / 2, titleY + 18, {
    align: "center",
  });
  b.doc.setFont("helvetica", "bold");
  b.doc.setFontSize(32);
  rgb(b.doc, "setTextColor", C.green);
  b.doc.text(report.scores.totalScore.toFixed(1), b.pageW / 2, titleY + 42, { align: "center" });
  b.doc.setFont("helvetica", "normal");
  b.doc.setFontSize(11);
  rgb(b.doc, "setTextColor", C.body);
  b.doc.text(`/ 100  ·  ${report.scores.readiness}  ·  ${report.scores.completenessPct.toFixed(0)}% disclosed`, b.pageW / 2, titleY + 52, {
    align: "center",
  });
  b.y = titleY + 64;
  b.paragraph(
    "This BRSR is compiled from saved Calculators (ISF, Scope 3 GHG, Net Zero) and ESG Pillars (Environmental, Workforce, Stakeholder & HR, Governance). It supports disclosure preparation and is not a statutory filing or assurance opinion.",
    { fontSize: 9, color: C.muted },
  );
  b.drawFooter();
}

async function buildPdf(report: BrsrReport): Promise<jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logoUrl = await loadLogoDataUrl();
  const b = new PdfBuilder(doc, logoUrl);
  addCover(b, report);

  b.newPage();
  b.heading(1, "Executive summary");
  b.kv("Total BRSR score", `${report.scores.totalScore.toFixed(1)} / 100`);
  b.kv("Readiness", report.scores.readiness);
  b.kv("Disclosure completeness", `${report.scores.completenessPct.toFixed(1)}%`);
  b.kv("Environmental", report.scores.pillarScores.E.toFixed(1));
  b.kv("Social", report.scores.pillarScores.S.toFixed(1));
  b.kv("Governance", report.scores.pillarScores.G.toFixed(1));
  b.y += 2;
  b.paragraph("Strengths", { bold: true, color: C.green });
  report.strengths.forEach((s) => b.bullet(s, C.green));
  b.y += 2;
  b.paragraph("Disclosure gaps", { bold: true, color: C.primary });
  report.gaps.forEach((s) => b.bullet(s, C.primary));

  b.newPage();
  b.heading(2, "Section A · General disclosures");
  report.sectionA.forEach((r) => b.kv(r.label, r.value));

  b.newPage();
  b.heading(3, "Section B · Management and process disclosures", C.orange);
  b.paragraph("Policy coverage across the nine NGRBC principles.", { fontSize: 9, color: C.muted });
  report.sectionB.policies.forEach((p) => {
    b.kv(`${p.principle} policy`, `${p.policyExists} · Board ${p.boardApproved} · Committee ${p.committeeOversight}`);
  });
  b.y += 2;
  b.paragraph("ESG committee", { bold: true });
  report.sectionB.committee.forEach((r) => b.kv(r.label, r.value));
  b.paragraph("Board structure", { bold: true });
  report.sectionB.board.forEach((r) => b.kv(r.label, r.value));

  report.principles.forEach((principle, idx) => {
    b.newPage();
    const color = principle.pillar === "E" ? C.green : principle.pillar === "S" ? C.blue : C.orange;
    b.heading(4 + idx, `Section C · ${principle.id} ${principle.title}`, color);
    b.kv("Principle score", `${principle.score.toFixed(1)} / 100`);
    b.kv("Indicators filled", `${principle.filled} / ${principle.total}`);
    b.paragraph(principle.summary);
    principle.indicators.forEach((ind) => b.kv(`${ind.code}  ${ind.label}`, `${ind.value}  (${ind.source})`));
  });

  b.newPage();
  b.heading(13, "Source modules");
  report.sources.forEach((s) => b.kv(`${s.group} · ${s.label}`, s.available ? s.detail : "Not saved"));
  b.paragraph(
    `Generated ${new Date(report.generatedAt).toLocaleString("en-IN")}. Refresh Calculators and ESG Pillars, then reopen this report to update figures.`,
    { fontSize: 9, color: C.muted },
  );

  return doc;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function downloadBrsrReportPdf(report: BrsrReport) {
  const doc = await buildPdf(report);
  const buffer = doc.output("arraybuffer");
  downloadBlob(new Blob([buffer], { type: "application/pdf" }), reportFilename(report, "pdf"));
}

export async function downloadBrsrReportXbrl(report: BrsrReport) {
  const ctx = `ctx-${report.id}`;
  const facts: string[] = [];
  const textFact = (name: string, value: string) =>
    `    <brsr:${name} contextRef="${ctx}">${escapeXml(value)}</brsr:${name}>`;
  const numFact = (name: string, value: number) =>
    `    <brsr:${name} contextRef="${ctx}" unitRef="u-pure" decimals="2">${value.toFixed(2)}</brsr:${name}>`;

  facts.push(textFact("ReportId", report.id));
  facts.push(textFact("EntityName", report.entity.companyName));
  facts.push(textFact("FiscalYear", report.fiscalYear));
  facts.push(textFact("CIN", report.entity.cin ?? ""));
  facts.push(textFact("GSTIN", report.entity.gstNumber ?? ""));
  facts.push(numFact("TotalScore", report.scores.totalScore));
  facts.push(numFact("CompletenessPct", report.scores.completenessPct));
  facts.push(numFact("EnvironmentalScore", report.scores.pillarScores.E));
  facts.push(numFact("SocialScore", report.scores.pillarScores.S));
  facts.push(numFact("GovernanceScore", report.scores.pillarScores.G));
  facts.push(textFact("Readiness", report.scores.readiness));

  for (const row of report.sectionA) {
    facts.push(textFact(`SectionA_${row.label.replace(/[^A-Za-z0-9]+/g, "")}`, row.value));
  }
  for (const p of report.sectionB.policies) {
    facts.push(textFact(`${p.principle}_PolicyExists`, p.policyExists));
    facts.push(textFact(`${p.principle}_BoardApproved`, p.boardApproved));
  }
  for (const principle of report.principles) {
    facts.push(numFact(`${principle.id}_Score`, principle.score));
    for (const ind of principle.indicators) {
      facts.push(
        `    <brsr:Indicator contextRef="${ctx}" brsr:code="${escapeXml(ind.code)}" brsr:principle="${principle.id}">${escapeXml(ind.value)}</brsr:Indicator>`,
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:brsr="https://esgsaathi.in/xbrl/brsr/2024">
  <context id="${ctx}">
    <entity><identifier scheme="https://esgsaathi.in">${escapeXml(report.entity.companyName)}</identifier></entity>
    <period><instant>${escapeXml(report.generatedAt)}</instant></period>
  </context>
  <unit id="u-pure"><measure>brsr:pure</measure></unit>
${facts.join("\n")}
</xbrl>`;

  downloadBlob(new Blob([xml], { type: "application/xml;charset=utf-8" }), reportFilename(report, "xbrl"));
}
