"use client";

import BrsrReportVisuals from "@/modules/brsr/ui/BrsrReportVisuals";
import type { BrsrPillarId, BrsrPrincipleReport, BrsrReport } from "@/modules/brsr/domain/types";

const PILLAR_SECTION_CLASS: Record<BrsrPillarId, string> = {
  E: "lighthouse-report-section--green",
  S: "lighthouse-report-section--blue",
  G: "lighthouse-report-section--orange",
};

const PILLAR_CARD_CLASS: Record<BrsrPillarId, string> = {
  E: "lighthouse-pillar-card--e",
  S: "lighthouse-pillar-card--s",
  G: "lighthouse-pillar-card--g",
};

function KeyValueTable({ rows }: { rows: Array<{ label: string; value: string }> }) {
  return (
    <div className="card card--elevated" style={{ padding: 0, overflow: "hidden" }}>
      <table className="dash-data-table" style={{ width: "100%" }}>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td style={{ width: "42%", fontWeight: 600 }}>{r.label}</td>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PrincipleCard({ principle }: { principle: BrsrPrincipleReport }) {
  return (
    <div className={`card card--elevated lighthouse-pillar-card ${PILLAR_CARD_CLASS[principle.pillar]}`}>
      <div className={`lighthouse-report-section ${PILLAR_SECTION_CLASS[principle.pillar]}`}>
        <p className="lighthouse-insight-card__title" style={{ color: "var(--pillar-accent)" }}>
          {principle.id} · {principle.title}
          <span style={{ color: "var(--color-text-muted)", fontWeight: 500 }}>
            {" "}
            · {principle.score.toFixed(1)} / 100
          </span>
        </p>
      </div>
      <p className="lighthouse-insight-card__body">{principle.summary}</p>
      <ul style={{ marginTop: 10, paddingLeft: 0, listStyle: "none" }}>
        {principle.indicators.map((ind) => (
          <li key={ind.code} className="lighthouse-pillar-kpi-item">
            <strong>
              {ind.code}: {ind.label}
            </strong>
            <span className="lighthouse-pillar-kpi-item__score">, {ind.value}</span>
            <p className="lighthouse-pillar-kpi-item__insight">Source: {ind.source}</p>
          </li>
        ))}
      </ul>
      {principle.strengths.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <p className="lighthouse-pillar-mini-label">Available disclosures</p>
          <ul className="lighthouse-insight-list">
            {principle.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {principle.gaps.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <p className="lighthouse-pillar-mini-label lighthouse-insight-card__title--improvement">Gaps</p>
          <ul className="lighthouse-insight-list">
            {principle.gaps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function BrsrReportDetail({ report }: { report: BrsrReport }) {
  return (
    <div className="dash-content report-detail-root">
      <BrsrReportVisuals
        scores={report.scores}
        sources={report.sources}
        companyName={report.entity.companyName}
        fiscalYear={report.fiscalYear}
      />

      <div>
        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "var(--color-text-muted)",
          }}
        >
          Narrative insights
        </p>

        <div className="card card--elevated lighthouse-insight-card lighthouse-insight-card--strength">
          <div className="lighthouse-report-section lighthouse-report-section--green">
            <p className="lighthouse-insight-card__title lighthouse-insight-card__title--strength">BRSR strengths</p>
          </div>
          <ul className="lighthouse-insight-list">
            {report.strengths.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="card card--elevated lighthouse-insight-card lighthouse-insight-card--improvement">
          <div className="lighthouse-report-section lighthouse-report-section--red">
            <p className="lighthouse-insight-card__title lighthouse-insight-card__title--improvement">
              Disclosure gaps
            </p>
          </div>
          <ul className="lighthouse-insight-list">
            {report.gaps.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "var(--color-text-muted)",
            marginTop: 8,
          }}
        >
          Source modules
        </p>
        <div className="report-metrics-grid">
          {report.sources.map((source) => (
            <div key={source.key} className="card" style={{ padding: "1rem" }}>
              <p className="dash-muted" style={{ fontSize: "0.7rem" }}>
                {source.group}
              </p>
              <p className="dash-section-title" style={{ fontSize: "1rem" }}>
                {source.label}
              </p>
              <p className="dash-muted" style={{ fontSize: "0.75rem", marginTop: 6 }}>
                {source.available ? source.detail : "Not saved for this year"}
              </p>
            </div>
          ))}
        </div>

        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "var(--color-text-muted)",
            marginTop: 16,
          }}
        >
          Section A · General disclosures
        </p>
        <KeyValueTable rows={report.sectionA} />

        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "var(--color-text-muted)",
            marginTop: 16,
          }}
        >
          Section B · Management and process disclosures
        </p>
        <div className="card card--elevated" style={{ padding: 0, overflowX: "auto" }}>
          <table className="dash-data-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>Principle</th>
                <th>Policy</th>
                <th>Board approved</th>
                <th>Committee</th>
                <th>Procedures</th>
                <th>Grievance</th>
              </tr>
            </thead>
            <tbody>
              {report.sectionB.policies.map((p) => (
                <tr key={p.principle}>
                  <td>
                    <strong>{p.principle}</strong> {p.title}
                  </td>
                  <td>{p.policyExists}</td>
                  <td>{p.boardApproved}</td>
                  <td>{p.committeeOversight}</td>
                  <td>{p.writtenProcedures}</td>
                  <td>{p.grievanceMechanism}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", marginTop: 12 }}>
          <KeyValueTable rows={report.sectionB.committee} />
          <KeyValueTable rows={report.sectionB.board} />
        </div>

        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "var(--color-text-muted)",
            marginTop: 16,
          }}
        >
          Section C · Principle-wise performance
        </p>
        {report.principles.map((principle) => (
          <PrincipleCard key={principle.id} principle={principle} />
        ))}

        <p style={{ fontSize: 11, color: "var(--color-text-muted)", lineHeight: 1.5 }}>
          Report generated {new Date(report.generatedAt).toLocaleString("en-IN")} from Calculators and ESG Pillars
          for FY {report.fiscalYear}. Figures update when those modules are saved again.
        </p>
      </div>
    </div>
  );
}
