"use client";

import type { BrsrDisclosure, BrsrPart, BrsrReport } from "@/modules/brsr/domain/types";
import { parseDisplayNumber } from "@/modules/brsr/domain/format";
import { formatFiscalYearLabel } from "@/modules/platform/utils/fiscalYear";

function isBlank(value: string) {
  return value === "—" || value === "Not disclosed" || value === "Not captured in workspace";
}

function cellClass(value: string, numeric = false) {
  return [numeric || parseDisplayNumber(value) != null ? "brsr-filing__num" : "", isBlank(value) ? "brsr-filing__blank" : ""]
    .filter(Boolean)
    .join(" ") || undefined;
}

function yearColumnIndexes(columns: string[]): [number, number] | null {
  const indexes = columns
    .map((col, idx) => (col.startsWith("FY ") ? idx : -1))
    .filter((idx) => idx >= 0);
  return indexes.length >= 2 ? [indexes[0], indexes[1]] : null;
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
  const changeText = `${change > 0 ? "+" : change < 0 ? "−" : ""}${changeBody}${current.includes("%") || previous.includes("%") ? " pp" : ""}`;
  const pctText =
    pct == null
      ? "—"
      : `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
  return [changeText, pctText];
}

function FieldTable({ disclosure }: { disclosure: BrsrDisclosure }) {
  if (!disclosure.fields?.length) return null;
  const numeric = disclosure.fields.some((f) => parseDisplayNumber(f.current) != null || parseDisplayNumber(f.previous) != null);
  return (
    <div className="brsr-filing__table-wrap">
      <table className="brsr-filing__table">
        <thead>
          <tr>
            <th>Particulars</th>
            <th className={numeric ? "brsr-filing__num" : undefined}>Current FY</th>
            <th className={numeric ? "brsr-filing__num" : undefined}>Previous FY</th>
            {numeric ? <th className="brsr-filing__num">Change</th> : null}
            {numeric ? <th className="brsr-filing__num">% change</th> : null}
          </tr>
        </thead>
        <tbody>
          {disclosure.fields.map((field) => {
            const [change, pct] = changeCells(field.current, field.previous);
            return (
              <tr key={field.label}>
                <td>
                  {field.label}
                  {field.unit ? <span className="brsr-filing__unit"> · {field.unit}</span> : null}
                </td>
                <td className={cellClass(field.current, numeric)}>{field.current}</td>
                <td className={cellClass(field.previous, numeric)}>{field.previous}</td>
                {numeric ? <td className={cellClass(change, true)}>{change}</td> : null}
                {numeric ? <td className={cellClass(pct, true)}>{pct}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GridTable({ disclosure }: { disclosure: BrsrDisclosure }) {
  if (!disclosure.grid) return null;
  const years = yearColumnIndexes(disclosure.grid.columns);
  const columns = years ? [...disclosure.grid.columns, "Change", "% change"] : disclosure.grid.columns;
  return (
    <div className="brsr-filing__table-wrap">
      {disclosure.grid.caption ? <p className="brsr-filing__caption">{disclosure.grid.caption}</p> : null}
      <table className="brsr-filing__table">
        <thead>
          <tr>
            {columns.map((col, idx) => (
              <th
                key={`${col}-${idx}`}
                className={
                  col.startsWith("FY ") || col === "Change" || col === "% change" || /No\.|%|Total/.test(col)
                    ? "brsr-filing__num"
                    : undefined
                }
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {disclosure.grid.rows.map((row, idx) => {
            const extra = years ? changeCells(row[years[0]] ?? "—", row[years[1]] ?? "—") : [];
            const cells = [...row, ...extra];
            return (
              <tr key={`${disclosure.ref}-${idx}`}>
                {cells.map((cell, cellIdx) => (
                  <td
                    key={`${disclosure.ref}-${idx}-${cellIdx}`}
                    className={cellClass(cell, parseDisplayNumber(cell) != null || (years != null && cellIdx >= years[0]))}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DisclosureBlock({ disclosure }: { disclosure: BrsrDisclosure }) {
  const tierClass =
    disclosure.tier === "Essential"
      ? "brsr-filing__tier--essential"
      : disclosure.tier === "Leadership"
        ? "brsr-filing__tier--leadership"
        : "brsr-filing__tier--general";
  return (
    <article className="brsr-filing__disc" id={disclosure.ref}>
      <header className="brsr-filing__disc-head">
        <span className="brsr-filing__ref">{disclosure.ref}</span>
        <span className={`brsr-filing__tier ${tierClass}`}>{disclosure.tier}</span>
        {disclosure.source ? <span className="brsr-filing__source">{disclosure.source}</span> : null}
      </header>
      <p className="brsr-filing__prompt">{disclosure.prompt}</p>
      <FieldTable disclosure={disclosure} />
      <GridTable disclosure={disclosure} />
      {disclosure.note ? <p className="brsr-filing__note">{disclosure.note}</p> : null}
    </article>
  );
}

function PartSection({ part }: { part: BrsrPart }) {
  return (
    <section className="brsr-filing__part" id={`brsr-section-${part.id}`}>
      <header className="brsr-filing__part-head">
        <p className="brsr-filing__part-code">Section {part.id}</p>
        <h2>{part.title.replace(/^Section [ABC] · /, "")}</h2>
        <p>{part.summary}</p>
      </header>
      {part.chapters.map((chapter) => {
        const shown = chapter.disclosures.filter((d) => d.mapped !== false);
        const heldBack = chapter.disclosures.filter((d) => d.mapped === false);
        return (
          <div key={chapter.id} className="brsr-filing__chapter" id={`brsr-${chapter.id}`}>
            <header className="brsr-filing__chapter-head">
              <span>{chapter.code}</span>
              <div>
                <h3>{chapter.title}</h3>
                <p>{chapter.intro}</p>
              </div>
            </header>
            {shown.map((disclosure) => (
              <DisclosureBlock key={disclosure.ref} disclosure={disclosure} />
            ))}
            {heldBack.length > 0 && (
              <details className="brsr-filing__held">
                <summary>
                  {heldBack.length} SEBI item{heldBack.length === 1 ? "" : "s"} not held in this workspace
                </summary>
                <ul>
                  {heldBack.map((d) => (
                    <li key={d.ref}>
                      <strong>{d.ref}</strong> {d.prompt}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}

function StatsSection({ report }: { report: BrsrReport }) {
  const groups = [...new Set(report.stats.indicators.map((r) => r.group))];
  return (
    <section className="brsr-filing__stats" id="brsr-stats">
      <header className="brsr-filing__part-head">
        <p className="brsr-filing__part-code">Statistical summary</p>
        <h2>Key figures and year-on-year change</h2>
        <p>Computed only from saved calculator and pillar records. Empty cells are left blank.</p>
      </header>

      <div className="brsr-filing__highlights">
        {report.stats.highlights.map((item) => (
          <div key={item.label}>
            <p className="brsr-filing__status-label">{item.label}</p>
            <p className="brsr-filing__status-value">{item.value}</p>
            <p className="brsr-filing__hint">{item.hint}</p>
          </div>
        ))}
      </div>

      {groups.map((group) => (
        <div key={group} className="brsr-filing__table-wrap">
          <p className="brsr-filing__caption">{group}</p>
          <table className="brsr-filing__table">
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Unit</th>
                <th className="brsr-filing__num">{formatFiscalYearLabel(report.fiscalYear)}</th>
                <th className="brsr-filing__num">
                  {report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "Previous FY"}
                </th>
                <th className="brsr-filing__num">Change</th>
                <th className="brsr-filing__num">% change</th>
              </tr>
            </thead>
            <tbody>
              {report.stats.indicators
                .filter((row) => row.group === group)
                .map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>{row.unit}</td>
                    <td className={cellClass(row.currentText, true)}>{row.currentText}</td>
                    <td className={cellClass(row.previousText, true)}>{row.previousText}</td>
                    <td className={cellClass(row.changeText, true)}>{row.changeText}</td>
                    <td className={cellClass(row.changePctText, true)}>{row.changePctText}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ))}

      {report.stats.mixes.length > 0 && (
        <div className="brsr-filing__mixes">
          {report.stats.mixes.map((mix) => (
            <div key={mix.id} className="brsr-filing__mix">
              <p className="brsr-filing__caption">
                {mix.title}
                {mix.total != null ? ` · ${mix.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${mix.unit}` : ""}
              </p>
              {mix.slices.map((slice) => (
                <div key={slice.label} className="brsr-filing__mix-row">
                  <span>{slice.label}</span>
                  <div className="brsr-filing__mix-bar" aria-hidden>
                    <span style={{ width: `${Math.max(2, slice.sharePct)}%` }} />
                  </div>
                  <strong>
                    {slice.sharePct.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%
                  </strong>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="brsr-filing__table-wrap">
        <p className="brsr-filing__caption">Essential indicator coverage by principle</p>
        <table className="brsr-filing__table">
          <thead>
            <tr>
              <th>Principle</th>
              <th>Subject</th>
              <th className="brsr-filing__num">Disclosed</th>
              <th className="brsr-filing__num">Mapped</th>
              <th className="brsr-filing__num">Coverage</th>
            </tr>
          </thead>
          <tbody>
            {report.stats.principles.map((row) => (
              <tr key={row.id}>
                <td>{row.id}</td>
                <td>{row.title}</td>
                <td className="brsr-filing__num">{row.disclosed}</td>
                <td className="brsr-filing__num">{row.total}</td>
                <td className="brsr-filing__num">{row.pct.toLocaleString("en-IN", { maximumFractionDigits: 0 })}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="brsr-filing__notes">
        {report.stats.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

export default function BrsrReportDetail({ report }: { report: BrsrReport }) {
  const essentialPct = report.coverage.essentialTotal
    ? Math.round((report.coverage.essentialDisclosed / report.coverage.essentialTotal) * 100)
    : 0;
  const leadershipPct = report.coverage.leadershipTotal
    ? Math.round((report.coverage.leadershipDisclosed / report.coverage.leadershipTotal) * 100)
    : 0;
  const principleChapters = report.parts.find((p) => p.id === "C")?.chapters ?? [];

  return (
    <div className="dash-content report-detail-root">
      <article className="brsr-filing">
        <header className="brsr-filing__mast">
          <p className="brsr-filing__kicker">Business Responsibility and Sustainability Report</p>
          <h1>{report.entity.companyName}</h1>
          <p className="brsr-filing__entity">
            {formatFiscalYearLabel(report.fiscalYear)} · Standalone · SEBI Annexure II
          </p>
          <dl className="brsr-filing__meta">
            <div>
              <dt>CIN</dt>
              <dd>{report.entity.cin?.trim() || "Not on profile"}</dd>
            </div>
            <div>
              <dt>GSTIN</dt>
              <dd>{report.entity.gstNumber?.trim() || "Not on profile"}</dd>
            </div>
            <div>
              <dt>Previous year</dt>
              <dd>{report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "—"}</dd>
            </div>
            <div>
              <dt>Sector</dt>
              <dd>{report.entity.sector?.trim() || "Not on profile"}</dd>
            </div>
            <div>
              <dt>Filing status</dt>
              <dd>{report.scores.readiness}</dd>
            </div>
            <div>
              <dt>Essential indicators</dt>
              <dd>
                {report.coverage.essentialDisclosed} / {report.coverage.essentialTotal} · {essentialPct}%
              </dd>
            </div>
          </dl>
          <div className="brsr-filing__status">
            <div>
              <p className="brsr-filing__status-label">Essential coverage</p>
              <div className="brsr-filing__bar" aria-hidden>
                <span style={{ width: `${essentialPct}%` }} />
              </div>
            </div>
            <div>
              <p className="brsr-filing__status-label">
                Leadership coverage · {report.coverage.leadershipDisclosed} / {report.coverage.leadershipTotal}
              </p>
              <div className="brsr-filing__bar brsr-filing__bar--lead" aria-hidden>
                <span style={{ width: `${leadershipPct}%` }} />
              </div>
            </div>
          </div>
        </header>

        <nav className="brsr-filing__toc" aria-label="BRSR contents">
          <a href="#brsr-stats">Summary</a>
          <a href="#brsr-section-A">A · General</a>
          <a href="#brsr-section-B">B · Management</a>
          <a href="#brsr-section-C">C · Principles</a>
          {principleChapters.map((chapter) => (
            <a key={chapter.id} href={`#brsr-${chapter.id}`}>
              {chapter.code}
            </a>
          ))}
        </nav>

        <StatsSection report={report} />

        <section className="brsr-filing__register">
          <h2>Source register</h2>
          <div className="brsr-filing__table-wrap">
            <table className="brsr-filing__table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Group</th>
                  <th>Status</th>
                  <th>Figures used</th>
                </tr>
              </thead>
              <tbody>
                {report.sources.map((source) => (
                  <tr key={source.key}>
                    <td>{source.label}</td>
                    <td>{source.group}</td>
                    <td>{source.available ? "Included" : "Not saved"}</td>
                    <td className={source.available ? undefined : "brsr-filing__blank"}>
                      {source.available ? source.detail : "Not saved for this year"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {report.parts.map((part) => (
          <PartSection key={part.id} part={part} />
        ))}

        <footer className="brsr-filing__foot">
          Prepared {new Date(report.generatedAt).toLocaleString("en-IN")} from workspace records for{" "}
          {formatFiscalYearLabel(report.fiscalYear)}. This pack supports BRSR preparation. It is not a stock-exchange
          filing and not an assurance opinion.
        </footer>
      </article>
    </div>
  );
}
