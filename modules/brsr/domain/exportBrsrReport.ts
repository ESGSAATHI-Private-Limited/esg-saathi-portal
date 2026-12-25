/**
 * BRSR PDF and XBRL export, generated from the composed filing.
 */
import type { jsPDF } from "jspdf";
import { parseDisplayNumber } from "@/modules/brsr/domain/format";
import type { BrsrDisclosure, BrsrReport } from "@/modules/brsr/domain/types";
import { formatFiscalYearLabel } from "@/modules/platform/utils/fiscalYear";

const LOGO_PATH = "/logoC.png";
const REPORT_VERSION = "2.3";

const MARGIN_X = 16;
const BODY_TOP = 26;
const BODY_BOTTOM = 276;
const HEADER_RULE_Y = 21.5;
const FOOTER_RULE_Y = 282;
const FOOTER_TEXT_Y = 288;

const C = {
  ink: [24, 24, 27] as const,
  body: [39, 39, 42] as const,
  muted: [113, 113, 122] as const,
  white: [255, 255, 255] as const,
  line: [228, 228, 231] as const,
  head: [244, 244, 245] as const,
  alt: [250, 250, 250] as const,
  accent: [0, 108, 73] as const,
};

type Rgb = readonly [number, number, number];
type Align = "left" | "right" | "center";
type TocEntry = { title: string; page: number; level: 1 | 2 };

type PdfColumn = {
  header: string;
  width: number;
  align?: Align;
};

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

/** Helvetica uses WinAnsi; keep statutory labels readable without missing glyphs. */
function pdfSafe(text: string): string {
  return text
    .replace(/\u2082/g, "2")
    .replace(/\u2083/g, "3")
    .replace(/\u2212/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/\u2014/g, "-")
    .replace(/\u00B7/g, " | ")
    .replace(/\u20B9/g, "Rs.")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ");
}

function lineStep(fontSize: number) {
  return fontSize * 0.48;
}

function wrapLines(
  doc: jsPDF,
  text: string,
  maxW: number,
  fontSize: number,
  style: "normal" | "bold" = "normal",
): string[] {
  const t = pdfSafe(text).replace(/\s+/g, " ").trim();
  if (!t) return [];
  doc.setFont("helvetica", style);
  doc.setFontSize(fontSize);
  const out: string[] = [];
  let line = "";

  const pushChunk = (word: string) => {
    if (doc.getTextWidth(word) <= maxW) {
      const next = line ? `${line} ${word}` : word;
      if (doc.getTextWidth(next) <= maxW) line = next;
      else {
        if (line) out.push(line);
        line = word;
      }
      return;
    }
    if (line) {
      out.push(line);
      line = "";
    }
    let chunk = "";
    for (const ch of word) {
      const next = chunk + ch;
      if (doc.getTextWidth(next) <= maxW) chunk = next;
      else {
        if (chunk) out.push(chunk);
        chunk = ch;
      }
    }
    line = chunk;
  };

  for (const word of t.split(" ")) pushChunk(word);
  if (line) out.push(line);
  return out;
}

function looksNumeric(value: string): boolean {
  const t = value.trim().replace(/\u2212/g, "-");
  if (!t || t === "-" || t === "—" || t === "–") return false;
  if (parseDisplayNumber(t) != null) return true;
  return /^[+\-]?\d/.test(t.replace(/,/g, "")) || /%$/.test(t) || / pp$/.test(t);
}

function isBlank(value: string) {
  return value === "—" || value === "-" || value === "Not disclosed" || value === "Not captured in workspace";
}

function disclosureStatus(disclosure: BrsrDisclosure): "Disclosed" | "Incomplete" | "Not held" {
  if (disclosure.mapped === false) return "Not held";
  if (disclosure.fields?.some((field) => field.disclosed)) return "Disclosed";
  if (
    disclosure.grid?.rows.some((row) =>
      row.slice(1).some((cell) => cell !== "—" && cell !== "Not disclosed" && cell !== "Not captured in workspace"),
    )
  ) {
    return "Disclosed";
  }
  return "Incomplete";
}

function isPlainFyColumn(col: string): boolean {
  const t = col.trim();
  return /^FY \d{4}[-–]\d{2}$/.test(t) || t === "Previous FY";
}

function yearColumnIndexes(columns: string[]): [number, number] | null {
  if (columns.length < 2) return null;
  const current = columns[columns.length - 2] ?? "";
  const previous = columns[columns.length - 1] ?? "";
  if (isPlainFyColumn(current) && isPlainFyColumn(previous)) {
    return [columns.length - 2, columns.length - 1];
  }
  return null;
}

function bodyAlign(columnAlign: Align, value: string): Align {
  const t = value.trim();
  if (columnAlign === "center") return "center";
  if (/^(yes|no)$/i.test(t)) return columnAlign === "left" ? "left" : "center";
  if (columnAlign === "right") {
    if (looksNumeric(t) || isBlank(t) || / pp$/.test(t) || t.length <= 18) return "right";
    return "left";
  }
  return "left";
}

function decimalPlaces(value: string): number {
  const cleaned = value.replace(/,/g, "").replace(/%/g, "");
  const part = cleaned.split(".")[1];
  return part ? Math.min(8, part.length) : 0;
}

function changeCells(current: string, previous: string): [string, string] {
  const cur = parseDisplayNumber(current);
  const prev = parseDisplayNumber(previous);
  if (cur == null || prev == null) return ["—", "—"];
  const change = cur - prev;
  const pct = prev === 0 ? null : (change / Math.abs(prev)) * 100;
  const digits = Math.max(decimalPlaces(current), decimalPlaces(previous), 0);
  const changeBody = Math.abs(change).toLocaleString("en-IN", { maximumFractionDigits: digits });
  const changeText = `${change > 0 ? "+" : change < 0 ? "-" : ""}${changeBody}${current.includes("%") || previous.includes("%") ? " pp" : ""}`;
  const pctText =
    pct == null
      ? "—"
      : `${pct > 0 ? "+" : pct < 0 ? "-" : ""}${Math.abs(pct).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
  return [changeText, pctText];
}

function columnAlign(header: string, cells: string[]): Align {
  if (/^(yes\/no|p[1-9])$/i.test(header.trim())) return "center";
  if (
    header.startsWith("FY ") ||
    /change|share|coverage|disclosed|mapped|total|%|no\.|value/i.test(header)
  ) {
    return "right";
  }
  const filled = cells.filter((c) => c && !isBlank(c));
  if (filled.length && filled.filter(looksNumeric).length / filled.length >= 0.6) return "right";
  if (filled.length && filled.every((c) => /^(yes|no)$/i.test(c.trim()))) return "center";
  return "left";
}

function fitWidths(weights: number[], total: number): number[] {
  const sum = weights.reduce((s, w) => s + w, 0) || 1;
  const widths = weights.map((w) => (w / sum) * total);
  const drift = total - widths.reduce((s, w) => s + w, 0);
  widths[widths.length - 1] += drift;
  return widths;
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
  company: string;
  fyLabel: string;
  sectionLabel = "";
  toc: TocEntry[] = [];
  tocPage = 0;
  pageSections = new Map<number, string>();
  readonly pageW: number;
  readonly pageH: number;
  readonly contentW: number;

  constructor(doc: jsPDF, logoUrl: string | null, report: BrsrReport) {
    this.doc = doc;
    this.logoUrl = logoUrl;
    this.company = pdfSafe(report.entity.companyName);
    this.fyLabel = pdfSafe(formatFiscalYearLabel(report.fiscalYear));
    this.pageW = doc.internal.pageSize.getWidth();
    this.pageH = doc.internal.pageSize.getHeight();
    this.contentW = this.pageW - MARGIN_X * 2;
    this.y = BODY_TOP;
    this.pageSections.set(1, "Cover");
  }

  remaining() {
    return BODY_BOTTOM - this.y;
  }

  atTop() {
    return this.y <= BODY_TOP + 0.4;
  }

  gap(mm = 4) {
    this.y += mm;
  }

  continuePage() {
    this.doc.addPage();
    this.page += 1;
    this.pageSections.set(this.page, this.sectionLabel);
    this.y = BODY_TOP;
  }

  startSection(label: string, tocTitle?: string, tocLevel: 1 | 2 = 1) {
    this.doc.addPage();
    this.page += 1;
    this.sectionLabel = label;
    this.pageSections.set(this.page, label);
    this.y = BODY_TOP;
    if (tocTitle) this.toc.push({ title: tocTitle, page: this.page, level: tocLevel });
  }

  ensureSpace(h: number) {
    if (this.y + h <= BODY_BOTTOM) return;
    this.continuePage();
  }

  text(
    value: string,
    x: number,
    y: number,
    opts?: { size?: number; style?: "normal" | "bold"; color?: Rgb; align?: Align; maxW?: number },
  ) {
    const size = opts?.size ?? 9;
    this.doc.setFont("helvetica", opts?.style ?? "normal");
    this.doc.setFontSize(size);
    rgb(this.doc, "setTextColor", opts?.color ?? C.body);
    const safe = pdfSafe(value);
    this.doc.text(safe, x, y, { align: opts?.align ?? "left", baseline: "top", maxWidth: opts?.maxW });
  }

  paragraph(
    text: string,
    opts?: { size?: number; color?: Rgb; style?: "normal" | "bold"; width?: number; x?: number; after?: number },
  ) {
    const size = opts?.size ?? 9;
    const width = opts?.width ?? this.contentW;
    const x = opts?.x ?? MARGIN_X;
    const step = lineStep(size);
    const lines = wrapLines(this.doc, text, width, size, opts?.style ?? "normal");
    for (const line of lines) {
      this.ensureSpace(step);
      this.text(line, x, this.y, { size, style: opts?.style, color: opts?.color ?? C.body });
      this.y += step;
    }
    this.y += opts?.after ?? 2.4;
  }

  rule(color: Rgb = C.line, weight = 0.3) {
    this.ensureSpace(3);
    rgb(this.doc, "setDrawColor", color);
    this.doc.setLineWidth(weight);
    this.doc.line(MARGIN_X, this.y, this.pageW - MARGIN_X, this.y);
    this.y += 4;
  }

  sectionBanner(kicker: string, title: string, summary?: string) {
    this.text(kicker.toUpperCase(), MARGIN_X, this.y, { size: 8, style: "bold", color: C.accent });
    this.y += 6;
    this.paragraph(title, { size: 16, style: "bold", color: C.ink, after: 2 });
    if (summary) this.paragraph(summary, { size: 9, color: C.muted, after: 2 });
    this.rule(C.accent, 0.6);
  }

  chapterHead(code: string, title: string, intro?: string) {
    this.ensureSpace(18);
    this.text(code, MARGIN_X, this.y, { size: 9, style: "bold", color: C.accent });
    this.paragraph(title, { size: 12, style: "bold", color: C.ink, x: MARGIN_X + 14, width: this.contentW - 14, after: 1.6 });
    if (intro) this.paragraph(intro, { size: 8.5, color: C.muted, after: 3 });
    else this.gap(2);
  }

  table(columns: PdfColumn[], rows: string[][], opts?: { fontSize?: number; caption?: string; continued?: string }) {
    if (!columns.length) return;
    const fontSize = opts?.fontSize ?? (columns.length > 7 ? 7 : 8);
    const padX = columns.length > 7 ? 1.1 : 1.6;
    const padY = 1.7;
    const step = lineStep(fontSize);
    const aligns = columns.map((col, i) => col.align ?? columnAlign(col.header, rows.map((r) => r[i] ?? "")));

    const wrapCell = (value: string, width: number, header: boolean) => {
      const display = header ? value.trim() || "Particulars" : value || "—";
      return wrapLines(this.doc, display, Math.max(6, width - padX * 2), fontSize, header ? "bold" : "normal");
    };

    const rowHeight = (cells: string[], header: boolean) => {
      const lines = Math.max(1, ...cells.map((cell, i) => wrapCell(cell, columns[i].width, header).length));
      return lines * step + padY * 2;
    };

    const drawRow = (cells: string[], header: boolean, shade: boolean) => {
      const wrapped = cells.map((cell, i) => wrapCell(cell, columns[i].width, header));
      const h = Math.max(1, ...wrapped.map((w) => w.length)) * step + padY * 2;
      if (header) {
        rgb(this.doc, "setFillColor", C.ink);
        this.doc.rect(MARGIN_X, this.y, this.contentW, h, "F");
      } else if (shade) {
        rgb(this.doc, "setFillColor", C.alt);
        this.doc.rect(MARGIN_X, this.y, this.contentW, h, "F");
      }
      rgb(this.doc, "setDrawColor", C.line);
      this.doc.setLineWidth(0.2);
      this.doc.rect(MARGIN_X, this.y, this.contentW, h);
      let x = MARGIN_X;
      wrapped.forEach((lines, i) => {
        const col = columns[i];
        const color = header ? C.white : isBlank(cells[i] ?? "") ? C.muted : C.body;
        const cellAlign = header ? aligns[i] : bodyAlign(aligns[i], cells[i] ?? "");
        lines.forEach((ln, li) => {
          const ty = this.y + padY + li * step;
          if (cellAlign === "right") this.text(ln, x + col.width - padX, ty, { size: fontSize, style: header ? "bold" : "normal", color, align: "right" });
          else if (cellAlign === "center") this.text(ln, x + col.width / 2, ty, { size: fontSize, style: header ? "bold" : "normal", color, align: "center" });
          else this.text(ln, x + padX, ty, { size: fontSize, style: header ? "bold" : "normal", color });
        });
        x += col.width;
        if (i < columns.length - 1) {
          rgb(this.doc, "setDrawColor", header ? [63, 63, 70] : C.line);
          this.doc.setLineWidth(0.15);
          this.doc.line(x, this.y, x, this.y + h);
        }
      });
      this.y += h;
    };

    const headerH = rowHeight(columns.map((c) => c.header), true);
    const firstH = rows.length ? rowHeight(rows[0].map((c) => c ?? ""), false) : 0;
    const captionH = opts?.caption ? 8 : 0;
    this.ensureSpace(captionH + headerH + firstH + 1);
    if (opts?.caption) {
      this.paragraph(opts.caption, { size: 8, style: "bold", color: C.ink, after: 1.6 });
    }
    drawRow(columns.map((c) => c.header), true, false);

    rows.forEach((row, idx) => {
      const cells = columns.map((_, i) => row[i] ?? "—");
      const h = rowHeight(cells, false);
      if (this.y + h > BODY_BOTTOM) {
        this.continuePage();
        if (opts?.continued || opts?.caption) {
          this.paragraph(`${opts.continued ?? opts.caption} (continued)`, { size: 8, style: "bold", color: C.muted, after: 1.6 });
        }
        drawRow(columns.map((c) => c.header), true, false);
      }
      drawRow(cells, false, idx % 2 === 1);
    });
    this.y += 4.5;
  }

  kvTable(rows: Array<[string, string]>) {
    this.table(
      [
        { header: "Particulars", width: this.contentW * 0.38 },
        { header: "Details", width: this.contentW * 0.62 },
      ],
      rows.map(([k, v]) => [k, v || "—"]),
    );
  }

}

function addCover(b: PdfBuilder, report: BrsrReport) {
  rgb(b.doc, "setFillColor", C.accent);
  b.doc.rect(0, 0, b.pageW, 5, "F");

  const maxW = 36;
  let logoW = maxW;
  let logoH = logoW / logoAspectRatio;
  if (logoH > 16) {
    logoH = 16;
    logoW = logoH * logoAspectRatio;
  }
  if (b.logoUrl) {
    try {
      b.doc.addImage(b.logoUrl, "JPEG", MARGIN_X, 12, logoW, logoH);
    } catch {
      /* skip */
    }
  }

  b.text("ESG SAATHI", b.pageW - MARGIN_X, 14, { size: 9, style: "bold", color: C.ink, align: "right" });
  b.text("BRSR working paper", b.pageW - MARGIN_X, 19.5, { size: 8, color: C.muted, align: "right" });

  b.y = 38;
  b.text("SEBI ANNEXURE II  |  NGRBC PRINCIPLES 1-9", MARGIN_X, b.y, { size: 8, style: "bold", color: C.accent });
  b.y = 48;
  b.paragraph("Business Responsibility and Sustainability Report", { size: 20, style: "bold", color: C.ink, after: 3 });
  b.paragraph(report.entity.companyName, { size: 13, style: "bold", color: C.ink, after: 1.5 });
  b.paragraph(`${formatFiscalYearLabel(report.fiscalYear)}  |  Standalone  |  Version ${REPORT_VERSION}`, {
    size: 9.5,
    color: C.muted,
    after: 4,
  });
  b.rule(C.line, 0.3);

  const prior = report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "Not saved";
  b.kvTable([
    ["CIN", report.entity.cin?.trim() || "Not on profile"],
    ["GSTIN", report.entity.gstNumber?.trim() || "Not on profile"],
    ["Sector", report.entity.sector?.trim() || "Not on profile"],
    ["Previous year", prior],
    ["Filing status", report.scores.readiness],
    ["Essential indicators", `${report.coverage.essentialDisclosed} / ${report.coverage.essentialTotal}`],
    ["Leadership indicators", `${report.coverage.leadershipDisclosed} / ${report.coverage.leadershipTotal}`],
  ]);

  b.paragraph("Key figures", { size: 10, style: "bold", color: C.ink, after: 3 });
  const highlights = report.stats.highlights.slice(0, 4);
  const gap = 3;
  const cardW = (b.contentW - gap * Math.max(highlights.length - 1, 0)) / Math.max(highlights.length, 1);
  const cardH = 26;
  b.ensureSpace(cardH + 4);
  highlights.forEach((item, i) => {
    const x = MARGIN_X + i * (cardW + gap);
    rgb(b.doc, "setDrawColor", C.line);
    rgb(b.doc, "setFillColor", C.alt);
    b.doc.setLineWidth(0.3);
    b.doc.roundedRect(x, b.y, cardW, cardH, 1.2, 1.2, "FD");
    rgb(b.doc, "setFillColor", C.accent);
    b.doc.rect(x, b.y, 1.3, cardH, "F");
    b.text(item.label, x + 4, b.y + 3.2, { size: 7, color: C.muted });
    const valueLines = wrapLines(b.doc, item.value, cardW - 7, 10, "bold").slice(0, 2);
    valueLines.forEach((ln, li) => b.text(ln, x + 4, b.y + 8.4 + li * 4.4, { size: 10, style: "bold", color: C.ink }));
    const hintLines = wrapLines(b.doc, item.hint, cardW - 7, 7).slice(0, 2);
    hintLines.forEach((ln, li) => b.text(ln, x + 4, b.y + 18.2 + li * 3.2, { size: 7, color: C.muted }));
  });
  b.y += cardH + 8;

  const essentialPct = report.coverage.essentialTotal
    ? (report.coverage.essentialDisclosed / report.coverage.essentialTotal) * 100
    : 0;
  b.paragraph(`Essential coverage  ${essentialPct.toFixed(0)}%`, { size: 8, color: C.muted, after: 1.6 });
  rgb(b.doc, "setFillColor", C.head);
  b.doc.roundedRect(MARGIN_X, b.y, b.contentW, 2.8, 0.6, 0.6, "F");
  rgb(b.doc, "setFillColor", C.accent);
  b.doc.roundedRect(MARGIN_X, b.y, Math.max(1.5, (essentialPct / 100) * b.contentW), 2.8, 0.6, 0.6, "F");
  b.y += 10;

  b.paragraph(
    "This pack is compiled from saved Calculators (ISF, Scope 3 GHG, Net Zero) and ESG Pillars (Environmental, Workforce, Stakeholder & HR, Governance). Figures that the workspace does not hold are marked, not estimated. It is not a stock-exchange filing or an assurance opinion.",
    { size: 8.5, color: C.muted, after: 0 },
  );
}

function writeContents(b: PdfBuilder) {
  b.doc.setPage(b.tocPage);
  b.page = b.tocPage;
  b.sectionLabel = "Contents";
  b.y = BODY_TOP;
  b.sectionBanner("Contents", "How this report is organised", "Each section begins on a new page. Continuation pages keep the same heading.");

  const drawEntry = (entry: TocEntry) => {
    const indent = entry.level === 2 ? 6 : 0;
    const size = entry.level === 2 ? 9 : 10;
    const style = entry.level === 2 ? "normal" : "bold";
    const title = pdfSafe(entry.title);
    const pageLabel = String(entry.page);
    b.ensureSpace(7);
    b.doc.setFont("helvetica", style);
    b.doc.setFontSize(size);
    const titleW = b.doc.getTextWidth(title);
    const pageW = b.doc.getTextWidth(pageLabel);
    const left = MARGIN_X + indent;
    const right = b.pageW - MARGIN_X;
    b.text(title, left, b.y, { size, style, color: entry.level === 2 ? C.body : C.ink });
    b.text(pageLabel, right, b.y, { size, style, color: C.ink, align: "right" });
    const dotsStart = left + titleW + 2;
    const dotsEnd = right - pageW - 2;
    rgb(b.doc, "setFillColor", C.line);
    if (dotsEnd > dotsStart) {
      for (let x = dotsStart; x < dotsEnd; x += 1.6) {
        b.doc.circle(x, b.y + 2.6, 0.18, "F");
      }
    }
    const rowH = entry.level === 2 ? 5.6 : 6.6;
    b.doc.link(MARGIN_X, b.y - 0.6, b.contentW, rowH, { pageNumber: entry.page });
    b.y += rowH;
  };

  b.toc.forEach(drawEntry);
  b.gap(3);
  b.paragraph("Select a contents line to jump to that section. Bookmarks in the PDF reader follow the same order.", {
    size: 8,
    color: C.muted,
  });
}

function writeBriefing(b: PdfBuilder, report: BrsrReport) {
  b.sectionBanner(
    "Management briefing",
    "Filing position and next actions",
    "This page summarises what the workspace can already support and what still needs a saved figure. It does not score performance.",
  );

  const essentialPct = report.coverage.essentialTotal
    ? (report.coverage.essentialDisclosed / report.coverage.essentialTotal) * 100
    : 0;
  const leadershipPct = report.coverage.leadershipTotal
    ? (report.coverage.leadershipDisclosed / report.coverage.leadershipTotal) * 100
    : 0;
  const missingSources = report.sources.filter((source) => !source.available);
  const incompleteEssential = report.parts.flatMap((part) =>
    part.chapters.flatMap((chapter) =>
      chapter.disclosures
        .filter((disclosure) => disclosure.tier === "Essential" && disclosureStatus(disclosure) === "Incomplete")
        .map((disclosure) => [disclosure.ref, chapter.code, disclosure.prompt, disclosure.source ?? "—"]),
    ),
  );

  const statusWidths = fitWidths([2.2, 3.4], b.contentW);
  b.table(
    [
      { header: "Item", width: statusWidths[0] },
      { header: "Position", width: statusWidths[1] },
    ],
    [
      ["Filing status", report.scores.readiness],
      ["Essential indicators", `${report.coverage.essentialDisclosed} / ${report.coverage.essentialTotal}  |  ${essentialPct.toFixed(0)}%`],
      ["Leadership indicators", `${report.coverage.leadershipDisclosed} / ${report.coverage.leadershipTotal}  |  ${leadershipPct.toFixed(0)}%`],
      ["Section A coverage", `${report.coverage.parts.A.toFixed(0)}% of mapped items`],
      ["Section B coverage", `${report.coverage.parts.B.toFixed(0)}% of mapped items`],
      ["Section C coverage", `${report.coverage.parts.C.toFixed(0)}% of mapped items`],
      ["Previous year", report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "Not saved"],
      ["Modules included", `${report.sources.filter((source) => source.available).length} of ${report.sources.length}`],
    ],
    { caption: "Current filing position" },
  );

  b.paragraph("Essential coverage by principle", { size: 8.5, style: "bold", color: C.ink, after: 2.2 });
  report.stats.principles.forEach((row) => {
    b.ensureSpace(11);
    b.text(`${row.id}  ${row.title}`, MARGIN_X, b.y, { size: 8, color: C.body });
    b.text(`${row.disclosed}/${row.total}   ${row.pct.toFixed(0)}%`, b.pageW - MARGIN_X, b.y, {
      size: 8,
      style: "bold",
      color: C.ink,
      align: "right",
    });
    b.y += 4.4;
    const barW = b.contentW;
    rgb(b.doc, "setFillColor", C.head);
    b.doc.roundedRect(MARGIN_X, b.y, barW, 2.2, 0.5, 0.5, "F");
    if (row.pct > 0) {
      rgb(b.doc, "setFillColor", C.accent);
      b.doc.roundedRect(MARGIN_X, b.y, Math.max(1.2, (Math.min(100, row.pct) / 100) * barW), 2.2, 0.5, 0.5, "F");
    }
    b.y += 5.4;
  });
  b.gap(2);

  if (missingSources.length) {
    const widths = fitWidths([1.8, 1.3, 3], b.contentW);
    b.table(
      [
        { header: "Module", width: widths[0] },
        { header: "Group", width: widths[1] },
        { header: "Action", width: widths[2] },
      ],
      missingSources.map((source) => [source.label, source.group, `Save ${source.label} for ${formatFiscalYearLabel(report.fiscalYear)}`]),
      { caption: "Workspace records still missing" },
    );
  } else {
    b.paragraph("All calculator and pillar modules used by this filing have a saved record for the year.", {
      size: 8.5,
      color: C.muted,
    });
  }

  if (incompleteEssential.length) {
    const widths = fitWidths([1, 0.8, 3.4, 1.4], b.contentW);
    const shown = incompleteEssential.slice(0, 14);
    b.table(
      [
        { header: "Ref", width: widths[0] },
        { header: "Chapter", width: widths[1] },
        { header: "Essential item still open", width: widths[2] },
        { header: "Source", width: widths[3] },
      ],
      shown,
      { caption: "Essential indicators with no saved figure" },
    );
    if (incompleteEssential.length > shown.length) {
      b.paragraph(`${incompleteEssential.length - shown.length} further essential items are listed in the disclosure index.`, {
        size: 8,
        color: C.muted,
      });
    }
  } else {
    b.paragraph("Every mapped essential indicator has at least one saved figure.", { size: 8.5, color: C.muted });
  }

  report.gaps.slice(0, 6).forEach((gap) => b.paragraph(`- ${gap}`, { size: 8.5, color: C.body, after: 1.2 }));
}

function writeDisclosureIndex(b: PdfBuilder, report: BrsrReport) {
  b.sectionBanner(
    "Disclosure index",
    "Mapped items and whether a figure is saved",
    "Disclosed means the workspace holds at least one current-year value. Incomplete means the item is mapped but still blank. SEBI items that are not stored are counted, not invented.",
  );

  for (const part of report.parts) {
    for (const chapter of part.chapters) {
      const mapped = chapter.disclosures.filter((disclosure) => disclosure.mapped !== false);
      const held = chapter.disclosures.filter((disclosure) => disclosure.mapped === false).length;
      const disclosed = mapped.filter((disclosure) => disclosureStatus(disclosure) === "Disclosed").length;
      const caption = `${part.id} ${chapter.code}  ${chapter.title}  |  ${disclosed}/${mapped.length} disclosed${held ? `  |  ${held} not held` : ""}`;
      if (!mapped.length) {
        b.paragraph(caption, { size: 8, style: "bold", color: C.ink, after: 1.4 });
        b.paragraph("No mapped disclosure is stored for this chapter.", { size: 8, color: C.muted, after: 3 });
        continue;
      }
      const widths = fitWidths([1, 3.5, 1.1, 1.2], b.contentW);
      b.table(
        [
          { header: "Ref", width: widths[0] },
          { header: "Disclosure", width: widths[1] },
          { header: "Tier", width: widths[2] },
          { header: "Status", width: widths[3] },
        ],
        mapped.map((disclosure) => [disclosure.ref, disclosure.prompt, disclosure.tier, disclosureStatus(disclosure)]),
        { caption },
      );
    }
  }
}

function addOutline(b: PdfBuilder) {
  b.doc.outline.add(null, "Cover", { pageNumber: 1 });
  let currentParent: ReturnType<jsPDF["outline"]["add"]> | null = null;
  for (const entry of b.toc) {
    if (entry.level === 1) {
      currentParent = b.doc.outline.add(null, pdfSafe(entry.title), { pageNumber: entry.page });
    } else {
      b.doc.outline.add(currentParent, pdfSafe(entry.title), { pageNumber: entry.page });
    }
  }
}

function stampPages(b: PdfBuilder) {
  const total = b.doc.getNumberOfPages();
  for (let i = 1; i <= total; i += 1) {
    b.doc.setPage(i);
    if (i > 1) {
      b.text(b.company, MARGIN_X, 10, { size: 8, style: "bold", color: C.ink });
      b.text(`BRSR  ${b.fyLabel}`, b.pageW - MARGIN_X, 10, { size: 8, color: C.muted, align: "right" });
      b.text(b.pageSections.get(i) ?? "", MARGIN_X, 15.2, { size: 8, color: C.accent });
      rgb(b.doc, "setDrawColor", C.line);
      b.doc.setLineWidth(0.3);
      b.doc.line(MARGIN_X, HEADER_RULE_Y, b.pageW - MARGIN_X, HEADER_RULE_Y);
    }
    rgb(b.doc, "setDrawColor", C.line);
    b.doc.setLineWidth(0.3);
    b.doc.line(MARGIN_X, FOOTER_RULE_Y, b.pageW - MARGIN_X, FOOTER_RULE_Y);
    b.text("ESG Saathi  |  Working paper, not an assurance opinion", MARGIN_X, FOOTER_TEXT_Y, {
      size: 7.5,
      color: C.muted,
    });
    b.text(`Page ${i} of ${total}`, b.pageW - MARGIN_X, FOOTER_TEXT_Y, { size: 7.5, color: C.muted, align: "right" });
  }
}

function fieldColumns(b: PdfBuilder, numeric: boolean): PdfColumn[] {
  if (!numeric) {
    const widths = fitWidths([40, 30, 30], b.contentW);
    return [
      { header: "Particulars", width: widths[0] },
      { header: "Current FY", width: widths[1], align: "left" },
      { header: "Previous FY", width: widths[2], align: "left" },
    ];
  }
  const widths = fitWidths([34, 16, 16, 17, 17], b.contentW);
  return [
    { header: "Particulars", width: widths[0] },
    { header: "Current FY", width: widths[1], align: "right" },
    { header: "Previous FY", width: widths[2], align: "right" },
    { header: "Change", width: widths[3], align: "right" },
    { header: "% change", width: widths[4], align: "right" },
  ];
}

function gridColumns(b: PdfBuilder, headers: string[], rows: string[][]): PdfColumn[] {
  const weights = headers.map((header, idx) => {
    if (idx === 0) return headers.length > 6 ? 2.4 : 2.8;
    if (header.startsWith("FY ") || /change/i.test(header)) return 1.35;
    if (/^P[1-9]$/.test(header)) return 0.85;
    return 1.15;
  });
  const widths = fitWidths(weights, b.contentW);
  return headers.map((header, idx) => ({
    header,
    width: widths[idx],
    align: columnAlign(header, rows.map((r) => r[idx] ?? "")),
  }));
}

function writeDisclosure(b: PdfBuilder, disclosure: BrsrDisclosure) {
  const promptLines = wrapLines(b.doc, disclosure.prompt, b.contentW, 9.5, "normal");
  const minH = 8 + promptLines.length * lineStep(9.5) + 16;
  b.ensureSpace(minH);

  b.text(disclosure.ref, MARGIN_X, b.y, { size: 9, style: "bold", color: C.ink });
  b.text(disclosure.tier, b.pageW - MARGIN_X, b.y, {
    size: 8,
    style: "bold",
    color: disclosure.tier === "Essential" ? C.accent : C.muted,
    align: "right",
  });
  b.y += 5.2;
  b.paragraph(disclosure.prompt, { size: 9.5, color: C.body, after: 1.4 });
  if (disclosure.source) b.paragraph(disclosure.source, { size: 8, color: C.muted, after: 2 });

  if (disclosure.fields?.length) {
    const numeric = disclosure.fields.some(
      (f) => parseDisplayNumber(f.current) != null || parseDisplayNumber(f.previous) != null,
    );
    const rows = disclosure.fields.map((field) => {
      const label = field.unit ? `${field.label} (${field.unit})` : field.label;
      if (!numeric) return [label, field.current, field.previous];
      const [change, pct] = changeCells(field.current, field.previous);
      return [label, field.current, field.previous, change, pct];
    });
    b.table(fieldColumns(b, numeric), rows, { continued: disclosure.ref });
  }

  if (disclosure.grid) {
    const years = yearColumnIndexes(disclosure.grid.columns);
    const headers = years ? [...disclosure.grid.columns, "Change", "% change"] : disclosure.grid.columns;
    const rows = disclosure.grid.rows.map((row) => {
      if (!years) return row;
      return [...row, ...changeCells(row[years[0]] ?? "—", row[years[1]] ?? "—")];
    });
    b.table(gridColumns(b, headers, rows), rows, {
      caption: disclosure.grid.caption || undefined,
      continued: disclosure.grid.caption || disclosure.ref,
      fontSize: headers.length > 7 ? 7 : 8,
    });
  }

  if (disclosure.note) b.paragraph(disclosure.note, { size: 8, color: C.muted, after: 1.5 });
  b.gap(3.5);
}

function writeHeldBack(b: PdfBuilder, items: BrsrDisclosure[]) {
  if (!items.length) return;
  b.paragraph(
    `${items.length} SEBI item${items.length === 1 ? "" : "s"} not held in this workspace`,
    { size: 8.5, style: "bold", color: C.ink, after: 2 },
  );
  const widths = fitWidths([1.1, 5], b.contentW);
  b.table(
    [
      { header: "Ref", width: widths[0] },
      { header: "SEBI item", width: widths[1] },
    ],
    items.map((d) => [d.ref, d.prompt]),
    { fontSize: 7.5 },
  );
}

function writeStats(b: PdfBuilder, report: BrsrReport) {
  b.sectionBanner(
    "Statistical summary",
    "Key figures and year-on-year change",
    "Computed only from saved calculator and pillar records. Empty cells are left blank. Change is current year minus previous year.",
  );

  const currentFy = formatFiscalYearLabel(report.fiscalYear);
  const previousFy = report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "Previous FY";
  const groups = [...new Set(report.stats.indicators.map((r) => r.group))];
  const statWidths = fitWidths([2.35, 1.15, 1.3, 1.3, 1.25, 1.15], b.contentW);

  groups.forEach((group) => {
    const rows = report.stats.indicators
      .filter((row) => row.group === group)
      .map((row) => [row.label, row.unit, row.currentText, row.previousText, row.changeText, row.changePctText]);
    b.table(
      [
        { header: "Indicator", width: statWidths[0] },
        { header: "Unit", width: statWidths[1] },
        { header: currentFy, width: statWidths[2], align: "right" },
        { header: previousFy, width: statWidths[3], align: "right" },
        { header: "Change", width: statWidths[4], align: "right" },
        { header: "% change", width: statWidths[5], align: "right" },
      ],
      rows,
      { caption: group },
    );
  });

  if (report.stats.mixes.length) {
    b.ensureSpace(36);
    b.paragraph("Composition", { size: 11, style: "bold", color: C.ink, after: 3 });
    report.stats.mixes.forEach((mix) => {
      const total = mix.total != null ? ` | ${mix.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${mix.unit}` : "";
      const mixWidths = fitWidths([3, 1.4, 1.2], b.contentW);
      b.table(
        [
          { header: "Component", width: mixWidths[0] },
          { header: mix.unit, width: mixWidths[1], align: "right" },
          { header: "Share", width: mixWidths[2], align: "right" },
        ],
        mix.slices.map((slice) => [
          slice.label,
          slice.value.toLocaleString("en-IN", { maximumFractionDigits: 2 }),
          `${slice.sharePct.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`,
        ]),
        { caption: `${mix.title}${total}` },
      );
    });
  }

  const covWidths = fitWidths([1, 3.4, 1.1, 1.1, 1.1], b.contentW);
  b.ensureSpace(78);
  b.table(
    [
      { header: "Principle", width: covWidths[0] },
      { header: "Subject", width: covWidths[1] },
      { header: "Disclosed", width: covWidths[2], align: "right" },
      { header: "Mapped", width: covWidths[3], align: "right" },
      { header: "Coverage", width: covWidths[4], align: "right" },
    ],
    report.stats.principles.map((row) => [row.id, row.title, String(row.disclosed), String(row.total), `${row.pct.toFixed(0)}%`]),
    { caption: "Essential indicator coverage by principle" },
  );

  report.stats.notes.forEach((note) => b.paragraph(note, { size: 8, color: C.muted, after: 1.4 }));
}

function writeSources(b: PdfBuilder, report: BrsrReport) {
  b.sectionBanner(
    "Source register",
    "Workspace records used in this filing",
    "Each module is listed with the figures taken into the disclosure tables.",
  );
  const widths = fitWidths([1.6, 1.2, 1.1, 2.6], b.contentW);
  b.table(
    [
      { header: "Module", width: widths[0] },
      { header: "Group", width: widths[1] },
      { header: "Status", width: widths[2] },
      { header: "Figures used", width: widths[3] },
    ],
    report.sources.map((source) => [
      source.label,
      source.group,
      source.available ? "Included" : "Not saved",
      source.available ? source.detail : "Not saved for this year",
    ]),
  );
}

function writeChapter(b: PdfBuilder, chapter: { code: string; title: string; intro: string; disclosures: BrsrDisclosure[] }) {
  b.chapterHead(chapter.code, chapter.title, chapter.intro);
  const shown = chapter.disclosures.filter((d) => d.mapped !== false);
  const heldBack = chapter.disclosures.filter((d) => d.mapped === false);
  shown.forEach((disclosure) => writeDisclosure(b, disclosure));
  writeHeldBack(b, heldBack);
}

export async function createBrsrPdfDocument(report: BrsrReport, logoUrl: string | null = null): Promise<jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.setProperties({
    title: `${report.entity.companyName} BRSR ${formatFiscalYearLabel(report.fiscalYear)}`,
    subject: "Business Responsibility and Sustainability Report working paper",
    author: "ESG Saathi",
    keywords: "BRSR, SEBI, NGRBC, ESG",
    creator: "ESG Saathi",
  });
  const b = new PdfBuilder(doc, logoUrl, report);
  addCover(b, report);

  b.startSection("Contents", "Contents", 1);
  b.tocPage = b.page;

  b.startSection("Management briefing", "Management briefing", 1);
  writeBriefing(b, report);

  b.startSection("Statistical summary", "Statistical summary", 1);
  writeStats(b, report);

  b.startSection("Disclosure index", "Disclosure index", 1);
  writeDisclosureIndex(b, report);

  b.startSection("Source register", "Source register", 1);
  writeSources(b, report);

  for (const part of report.parts) {
    const sectionTitle = part.title.replace(/^Section [ABC] · /, "");
    part.chapters.forEach((chapter, idx) => {
      b.startSection(
        idx === 0 ? part.title : `${part.id}  |  ${chapter.code}  ${chapter.title}`,
        idx === 0 ? part.title : undefined,
        1,
      );
      b.toc.push({ title: `${chapter.code}  ${chapter.title}`, page: b.page, level: 2 });
      if (idx === 0) {
        b.sectionBanner(`Section ${part.id}`, sectionTitle, part.summary);
      }
      writeChapter(b, chapter);
    });
  }

  b.gap(2);
  b.paragraph(
    `Prepared ${new Date(report.generatedAt).toLocaleString("en-IN")} from workspace records for ${formatFiscalYearLabel(report.fiscalYear)}. Refresh Calculators and ESG Pillars, then reopen this report to update figures.`,
    { size: 8, color: C.muted },
  );

  writeContents(b);
  addOutline(b);
  stampPages(b);
  return doc;
}

async function buildPdf(report: BrsrReport): Promise<jsPDF> {
  const logoUrl = await loadLogoDataUrl();
  return createBrsrPdfDocument(report, logoUrl);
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
