"use client";

import type { BrsrDisclosure, BrsrPart, BrsrReport } from "@/modules/brsr/domain/types";
import { formatFiscalYearLabel } from "@/modules/platform/utils/fiscalYear";

function isBlank(value: string) {
  return value === "—" || value === "Not disclosed" || value === "Not captured in workspace";
}

function FieldTable({ disclosure }: { disclosure: BrsrDisclosure }) {
  if (!disclosure.fields?.length) return null;
  return (
    <div className="brsr-filing__table-wrap">
      <table className="brsr-filing__table">
        <thead>
          <tr>
            <th>Particulars</th>
            <th>Current FY</th>
            <th>Previous FY</th>
          </tr>
        </thead>
        <tbody>
          {disclosure.fields.map((field) => (
            <tr key={field.label}>
              <td>
                {field.label}
                {field.unit ? <span className="brsr-filing__unit"> · {field.unit}</span> : null}
              </td>
              <td className={isBlank(field.current) ? "brsr-filing__blank" : undefined}>{field.current}</td>
              <td className={isBlank(field.previous) ? "brsr-filing__blank" : undefined}>{field.previous}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GridTable({ disclosure }: { disclosure: BrsrDisclosure }) {
  if (!disclosure.grid) return null;
  return (
    <div className="brsr-filing__table-wrap">
      {disclosure.grid.caption ? <p className="brsr-filing__caption">{disclosure.grid.caption}</p> : null}
      <table className="brsr-filing__table">
        <thead>
          <tr>
            {disclosure.grid.columns.map((col) => (
              <th key={col}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {disclosure.grid.rows.map((row, idx) => (
            <tr key={`${disclosure.ref}-${idx}`}>
              {row.map((cell, cellIdx) => (
                <td key={`${disclosure.ref}-${idx}-${cellIdx}`} className={isBlank(cell) ? "brsr-filing__blank" : undefined}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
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
    <article className={`brsr-filing__disc${disclosure.mapped === false ? " brsr-filing__disc--open" : ""}`} id={disclosure.ref}>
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
      {part.chapters.map((chapter) => (
        <div key={chapter.id} className="brsr-filing__chapter" id={`brsr-${chapter.id}`}>
          <header className="brsr-filing__chapter-head">
            <span>{chapter.code}</span>
            <div>
              <h3>{chapter.title}</h3>
              <p>{chapter.intro}</p>
            </div>
          </header>
          {chapter.disclosures.map((disclosure) => (
            <DisclosureBlock key={disclosure.ref} disclosure={disclosure} />
          ))}
        </div>
      ))}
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
          <p className="brsr-filing__kicker">SEBI Annexure II · National Guidelines on Responsible Business Conduct</p>
          <h1>Business Responsibility and Sustainability Report</h1>
          <p className="brsr-filing__entity">{report.entity.companyName}</p>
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
              <dt>Financial year</dt>
              <dd>{formatFiscalYearLabel(report.fiscalYear)}</dd>
            </div>
            <div>
              <dt>Previous year</dt>
              <dd>{report.priorFiscalYear ? formatFiscalYearLabel(report.priorFiscalYear) : "—"}</dd>
            </div>
            <div>
              <dt>Reporting boundary</dt>
              <dd>Standalone</dd>
            </div>
            <div>
              <dt>Sector</dt>
              <dd>{report.entity.sector?.trim() || "Not on profile"}</dd>
            </div>
          </dl>
          <div className="brsr-filing__status">
            <div>
              <p className="brsr-filing__status-label">Filing status</p>
              <p className="brsr-filing__status-value">{report.scores.readiness}</p>
            </div>
            <div>
              <p className="brsr-filing__status-label">Essential indicators</p>
              <p className="brsr-filing__status-value">
                {report.coverage.essentialDisclosed} / {report.coverage.essentialTotal}
              </p>
              <div className="brsr-filing__bar" aria-hidden>
                <span style={{ width: `${essentialPct}%` }} />
              </div>
            </div>
            <div>
              <p className="brsr-filing__status-label">Leadership indicators</p>
              <p className="brsr-filing__status-value">
                {report.coverage.leadershipDisclosed} / {report.coverage.leadershipTotal}
              </p>
              <div className="brsr-filing__bar brsr-filing__bar--lead" aria-hidden>
                <span style={{ width: `${leadershipPct}%` }} />
              </div>
            </div>
          </div>
        </header>

        <nav className="brsr-filing__toc" aria-label="BRSR contents">
          <a href="#brsr-section-A">A · General disclosures</a>
          <a href="#brsr-section-B">B · Management and process</a>
          <a href="#brsr-section-C">C · Principle-wise performance</a>
          {principleChapters.map((chapter) => (
            <a key={chapter.id} href={`#brsr-${chapter.id}`}>
              {chapter.code}
            </a>
          ))}
        </nav>

        <section className="brsr-filing__register">
          <h2>Source register</h2>
          <p>Figures below are taken from saved Calculators and ESG Pillars. Empty cells are marked, not estimated.</p>
          <ul>
            {report.sources.map((source) => (
              <li key={source.key} className={source.available ? "is-in" : "is-out"}>
                <strong>{source.label}</strong>
                <span>{source.available ? source.detail : "Not saved for this year"}</span>
              </li>
            ))}
          </ul>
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
