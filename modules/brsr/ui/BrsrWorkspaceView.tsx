"use client";

import { useEffect, useState } from "react";
import type { BrsrAssessment } from "@/modules/brsr/api/brsrApi";
import { brsrStatusLabel } from "@/modules/brsr/api/brsrApi";
import { loadBrsrReport } from "@/modules/brsr/domain/loadBrsrSources";
import type { BrsrReport } from "@/modules/brsr/domain/types";
import { useAuth } from "@/modules/platform/auth/AuthContext";
import { normalizeRole } from "@/modules/platform/rbac/roles";

export default function BrsrWorkspaceView({
  assessment,
  onOpenReport,
}: {
  assessment: BrsrAssessment;
  onOpenReport?: () => void;
}) {
  const { user } = useAuth();
  const role = normalizeRole(user?.role);
  const [report, setReport] = useState<BrsrReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadBrsrReport({
      role,
      clientId: assessment.clientId,
      fiscalYear: assessment.fiscalYear,
    })
      .then((next) => {
        if (!cancelled) {
          setReport(next);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not build BRSR report");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [assessment.clientId, assessment.fiscalYear, role]);

  const pct = report
    ? Math.round(report.scores.completenessPct)
    : Math.round(assessment.completionPct);

  return (
    <div className="workspace-stack">
      <div className="card card--elevated" style={{ padding: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <p style={{ fontSize: 11, color: "var(--color-text-muted)", marginBottom: 4 }}>
              BRSR · FY {assessment.fiscalYear}
            </p>
            <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--color-text)", marginBottom: 8 }}>
              {assessment.clientCompanyName}
            </h2>
            <span className="dash-badge">{brsrStatusLabel(assessment.status)}</span>
          </div>
          {onOpenReport && (
            <button type="button" className="btn-primary" style={{ padding: "8px 14px", fontSize: 12 }} onClick={onOpenReport}>
              View full report
            </button>
          )}
        </div>
      </div>

      <div className="card card--elevated" style={{ padding: 16 }}>
        <p style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text)", marginBottom: 12 }}>
          Essential indicator coverage
        </p>
        <div style={{ height: 8, borderRadius: 999, background: "var(--color-border)", overflow: "hidden" }}>
          <div
            style={{
              width: `${Math.min(100, pct)}%`,
              height: "100%",
              background: "var(--color-primary)",
              borderRadius: 999,
            }}
          />
        </div>
        <p style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>
          {loading
            ? "Building the BRSR filing from Calculators and ESG Pillars…"
            : report
              ? `${report.scores.readiness} · ${report.coverage.essentialDisclosed} of ${report.coverage.essentialTotal} essential indicators have a saved figure`
              : `${pct}% of mapped BRSR fields are disclosed`}
        </p>
        {error && (
          <p style={{ fontSize: 12, color: "var(--color-danger, #b91c1c)", marginTop: 8 }}>{error}</p>
        )}
      </div>

      {report && (
        <div
          className="card card--elevated"
          style={{
            padding: 16,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
            gap: 12,
          }}
        >
          {[
            { label: "Section A", value: `${Math.round(report.coverage.parts.A)}%` },
            { label: "Section B", value: `${Math.round(report.coverage.parts.B)}%` },
            { label: "Section C", value: `${Math.round(report.coverage.parts.C)}%` },
            {
              label: "Leadership",
              value: `${report.coverage.leadershipDisclosed}/${report.coverage.leadershipTotal}`,
            },
          ].map((item) => (
            <div key={item.label}>
              <p style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-muted)", textTransform: "uppercase" }}>
                {item.label}
              </p>
              <p style={{ fontSize: 16, fontWeight: 700, color: "var(--color-text)", marginTop: 4 }}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {report && (
        <div className="card card--elevated" style={{ padding: 16 }}>
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Source modules</p>
          <div style={{ display: "grid", gap: 8 }}>
            {report.sources.map((source) => (
              <div key={source.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12 }}>
                <span>
                  {source.group} · {source.label}
                </span>
                <span style={{ color: source.available ? "var(--color-primary)" : "var(--color-text-muted)" }}>
                  {source.available ? "Included" : "Pending"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 16, background: "var(--brand-tint-06)", borderColor: "rgba(0,108,73,0.15)" }}>
        <p style={{ fontSize: 12, color: "var(--color-text-muted)", lineHeight: 1.7 }}>
          This BRSR filing is generated from saved Calculators (ISF, Scope 3 GHG, Net Zero) and ESG Pillars
          (Environmental, Workforce, Stakeholder & HR, Governance). Open the full report to review
          Sections A–C in the SEBI order and download PDF or XBRL.
        </p>
      </div>
    </div>
  );
}
