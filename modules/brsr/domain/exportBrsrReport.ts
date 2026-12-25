/**
 * BRSR PDF and XBRL export, generated from the composed filing.
 */
import type { jsPDF } from "jspdf";
import type { BrsrDisclosure, BrsrReport } from "@/modules/brsr/domain/types";
import { formatFiscalYearLabel } from "@/modules/platform/utils/fiscalYear";

const LOGO_PATH = "/logoC.png";
const MARGIN = 16;
const FOOTER_H = 12;
const LINE_H = 5;
const REPORT_VERSION = "2.1";

const C = {
  ink: [27, 39, 64] as const,
  brass: [176, 137, 72] as const,
  body: [33, 33, 33] as const,
  muted: [97, 97, 97] as const,
  white: [255, 255, 255] as const,
  border: [214, 208, 196] as const,
  paper: [247, 244, 238] as const,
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
    this.doc.text("ESG Saathi · BRSR disclosure pack · Not an assurance opinion", this.margin, this.pageH - this.margin);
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

  heading(title: string) {
    this.ensureSpace(14);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(12);
    rgb(this.doc, "setTextColor", C.ink);
    this.doc.text(title, this.margin, this.y);
    this.y += 4;
    rgb(this.doc, "setDrawColor", C.brass);
    this.doc.setLineWidth(0.5);
    this.doc.line(this.margin, this.y, this.pageW - this.margin, this.y);
    this.y += 7;
  }

  kv(label: string, value: string) {
    this.ensureSpace(7);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(8.5);
    rgb(this.doc, "setTextColor", C.muted);
    const labelLines = wrapLines(this.doc, label, 72, 8.5);
    this.doc.text(labelLines[0] ?? label, this.margin, this.y);
    this.doc.setFont("helvetica", "bold");
    rgb(this.doc, "setTextColor", C.body);
    const lines = wrapLines(this.doc, value || "—", this.contentW - 78, 8.5);
    this.doc.text(lines[0] ?? "—", this.margin + 78, this.y);
    this.y += 5.5;
    for (const extra of lines.slice(1)) {
      this.ensureSpace(5);
      this.doc.text(extra, this.margin + 78, this.y);
      this.y += 5;
    }
  }

  table(columns: string[], rows: string[][]) {
    const colW = this.contentW / Math.max(columns.length, 1);
    const drawRow = (cells: string[], header: boolean) => {
      const wrapped = cells.map((cell) => wrapLines(this.doc, cell || "—", colW - 2, 7.5));
      const rowH = Math.max(6, ...wrapped.map((w) => w.length * 3.6 + 2));
      this.ensureSpace(rowH);
      if (header) {
        rgb(this.doc, "setFillColor", C.paper);
        this.doc.rect(this.margin, this.y - 3.5, this.contentW, rowH, "F");
      }
      rgb(this.doc, "setDrawColor", C.border);
      this.doc.setLineWidth(0.2);
      this.doc.rect(this.margin, this.y - 3.5, this.contentW, rowH);
      this.doc.setFont("helvetica", header ? "bold" : "normal");
      this.doc.setFontSize(7.5);
      rgb(this.doc, "setTextColor", C.body);
      wrapped.forEach((lines, i) => {
        lines.slice(0, 4).forEach((ln, li) => {
          this.doc.text(ln, this.margin + i * colW + 1, this.y + li * 3.6);
        });
      });
      this.y += rowH;
    };
    drawRow(columns, true);
    rows.forEach((row) => drawRow(row, false));
    this.y += 3;
  }
}

function addCover(b: PdfBuilder, report: BrsrReport) {
  rgb(b.doc, "setFillColor", C.paper);
  b.doc.rect(0, 0, b.pageW, 18, "F");
  rgb(b.doc, "setFillColor", C.brass);
  b.doc.rect(0, 18, b.pageW, 1.4, "F");

  const maxW = 42;
  let logoW = maxW;
  let logoH = logoW / logoAspectRatio;
  if (logoH > 22) {
    logoH = 22;
    logoW = logoH * logoAspectRatio;
  }
  if (b.logoUrl) {
    try {
      b.doc.addImage(b.logoUrl, "JPEG", b.margin, 28, logoW, logoH);
    } catch {
      /* skip */
    }
  }

  b.doc.setFont("helvetica", "bold");
  b.doc.setFontSize(9);
  rgb(b.doc, "setTextColor", C.brass);
  b.doc.text("SEBI ANNEXURE II  ·  NGRBC PRINCIPLES 1–9", b.margin, 58);
  b.doc.setFontSize(16);
  rgb(b.doc, "setTextColor", C.ink);
  b.doc.text("Business Responsibility and", b.margin, 70);
  b.doc.text("Sustainability Report", b.margin, 78);
  b.doc.setFontSize(13);
  b.doc.text(report.entity.companyName, b.margin, 90);
  b.doc.setFont("helvetica", "normal");
  b.doc.setFontSize(10);
  rgb(b.doc, "setTextColor", C.muted);
  b.doc.text(`${formatFiscalYearLabel(report.fiscalYear)}  ·  Standalone  ·  v${REPORT_VERSION}`, b.margin, 98);

  b.y = 112;
  b.kv("CIN", report.entity.cin?.trim() || "Not on profile");
  b.kv("GSTIN", report.entity.gstNumber?.trim() || "Not on profile");
  b.kv("Sector", report.entity.sector?.trim() || "Not on profile");
  b.kv("Filing status", report.scores.readiness);
  b.kv("Essential indicators", `${report.coverage.essentialDisclosed} / ${report.coverage.essentialTotal}`);
  b.kv("Leadership indicators", `${report.coverage.leadershipDisclosed} / ${report.coverage.leadershipTotal}`);
  report.stats.highlights.forEach((item) => b.kv(item.label, `${item.value} · ${item.hint}`));
  b.y += 4;
  b.paragraph(
    "This pack is compiled from saved Calculators (ISF, Scope 3 GHG, Net Zero) and ESG Pillars (Environmental, Workforce, Stakeholder & HR, Governance). Figures that the workspace does not hold are marked, not estimated. It is not a stock-exchange filing or an assurance opinion.",
    { fontSize: 9, color: C.muted },
  );
  b.drawFooter();
}

function writeDisclosure(b: PdfBuilder, disclosure: BrsrDisclosure) {
  b.ensureSpace(16);
  b.paragraph(`${disclosure.ref}  ·  ${disclosure.tier}`, { bold: true, fontSize: 9, color: C.ink });
  b.paragraph(disclosure.prompt, { fontSize: 9 });
  disclosure.fields?.forEach((field) => {
    b.kv(field.unit ? `${field.label} (${field.unit})` : field.label, `${field.current}   |   previous: ${field.previous}`);
  });
  if (disclosure.grid) {
    if (disclosure.grid.caption) b.paragraph(disclosure.grid.caption, { fontSize: 8, color: C.muted, bold: true });
    if (disclosure.grid.columns.length <= 6) {
      b.table(disclosure.grid.columns, disclosure.grid.rows);
    } else {
      disclosure.grid.rows.forEach((row) => {
        b.kv(row[0] ?? "", row.slice(1).map((cell, i) => `${disclosure.grid?.columns[i + 1] ?? ""}: ${cell}`).join(" · "));
      });
    }
  }
  if (disclosure.note) b.paragraph(disclosure.note, { fontSize: 8, color: C.muted });
  b.y += 1;
}

async function buildPdf(report: BrsrReport): Promise<jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logoUrl = await loadLogoDataUrl();
  const b = new PdfBuilder(doc, logoUrl);
  addCover(b, report);

  b.newPage();
  b.heading("Statistical summary");
  b.paragraph("Year-on-year figures are computed only from saved records. Change is current year minus previous year.", {
    fontSize: 9,
    color: C.muted,
  });
  b.table(
    ["Indicator", "Unit", formatFiscalYearLabel(report.fiscalYear), report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "Previous FY", "Change", "% change"],
    report.stats.indicators.map((row) => [row.label, row.unit, row.currentText, row.previousText, row.changeText, row.changePctText]),
  );
  b.paragraph("Essential coverage by principle", { bold: true, fontSize: 10 });
  b.table(
    ["Principle", "Subject", "Disclosed", "Mapped", "Coverage"],
    report.stats.principles.map((row) => [row.id, row.title, String(row.disclosed), String(row.total), `${row.pct.toFixed(0)}%`]),
  );
  report.stats.mixes.forEach((mix) => {
    b.paragraph(mix.title, { bold: true, fontSize: 10 });
    b.table(
      ["Component", mix.unit, "Share"],
      mix.slices.map((slice) => [slice.label, slice.value.toFixed(2), `${slice.sharePct.toFixed(1)}%`]),
    );
  });
  report.stats.notes.forEach((note) => b.paragraph(note, { fontSize: 8, color: C.muted }));

  b.newPage();
  b.heading("Source register");
  report.sources.forEach((s) => b.kv(`${s.group} · ${s.label}`, s.available ? s.detail : "Not saved"));

  for (const part of report.parts) {
    b.newPage();
    b.heading(part.title);
    b.paragraph(part.summary, { fontSize: 9, color: C.muted });
    for (const chapter of part.chapters) {
      b.ensureSpace(12);
      b.paragraph(`${chapter.code}  ${chapter.title}`, { bold: true, fontSize: 11, color: C.ink });
      b.paragraph(chapter.intro, { fontSize: 8, color: C.muted });
      const shown = chapter.disclosures.filter((d) => d.mapped !== false);
      const heldBack = chapter.disclosures.filter((d) => d.mapped === false);
      shown.forEach((disclosure) => writeDisclosure(b, disclosure));
      if (heldBack.length) {
        b.paragraph(
          `${heldBack.length} SEBI item${heldBack.length === 1 ? "" : "s"} not held in this workspace: ${heldBack.map((d) => d.ref).join(", ")}.`,
          { fontSize: 8, color: C.muted },
        );
      }
    }
  }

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
  facts.push(textFact("PriorFiscalYear", report.priorFiscalYear ?? ""));
  facts.push(textFact("CIN", report.entity.cin ?? ""));
  facts.push(textFact("GSTIN", report.entity.gstNumber ?? ""));
  facts.push(textFact("FilingStatus", report.scores.readiness));
  facts.push(numFact("EssentialDisclosed", report.coverage.essentialDisclosed));
  facts.push(numFact("EssentialTotal", report.coverage.essentialTotal));
  facts.push(numFact("LeadershipDisclosed", report.coverage.leadershipDisclosed));
  facts.push(numFact("LeadershipTotal", report.coverage.leadershipTotal));
  facts.push(numFact("CompletenessPct", report.scores.completenessPct));
  for (const row of report.stats.indicators) {
    if (row.current != null) facts.push(numFact(`Stat_${row.label.replace(/[^A-Za-z0-9]+/g, "")}`, row.current));
  }
  for (const row of report.stats.principles) {
    facts.push(numFact(`${row.id}_CoveragePct`, row.pct));
  }

  for (const part of report.parts) {
    for (const chapter of part.chapters) {
      for (const disclosure of chapter.disclosures) {
        disclosure.fields?.forEach((field) => {
          facts.push(
            `    <brsr:Fact contextRef="${ctx}" brsr:ref="${escapeXml(disclosure.ref)}" brsr:tier="${disclosure.tier}" brsr:label="${escapeXml(field.label)}">${escapeXml(field.current)}</brsr:Fact>`,
          );
        });
        disclosure.grid?.rows.forEach((row, idx) => {
          facts.push(
            `    <brsr:Row contextRef="${ctx}" brsr:ref="${escapeXml(disclosure.ref)}" brsr:index="${idx}">${escapeXml(row.join(" | "))}</brsr:Row>`,
          );
        });
      }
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
