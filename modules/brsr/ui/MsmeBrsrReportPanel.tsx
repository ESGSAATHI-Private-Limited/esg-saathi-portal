"use client";

import { useEffect, useState } from "react";
import { loadBrsrReport } from "@/modules/brsr/domain/loadBrsrSources";
import { encodeBrsrReportId } from "@/modules/brsr/domain/reportId";
import type { BrsrReport } from "@/modules/brsr/domain/types";
import { getCurrentFiscalYear } from "@/modules/platform/utils/fiscalYear";
import { useAuth } from "@/modules/platform/auth/AuthContext";
import { normalizeRole } from "@/modules/platform/rbac/roles";

export default function MsmeBrsrReportPanel({
  onNavigateView,
  onNavigateToReport,
}: {
  onNavigateView?: (view: string) => void;
  onNavigateToReport?: (category: string, reportId: string, extra?: { clientId?: string | null }) => void;
}) {
  const { user } = useAuth();
  const role = normalizeRole(user?.role);
  const fiscalYear = getCurrentFiscalYear();
  const [report, setReport] = useState<BrsrReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void loadBrsrReport({ role, clientId: null, fiscalYear })
      .then((next) => {
        if (!cancelled) setReport(next);
      })
      .catch(() => {
        if (!cancelled) setReport(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fiscalYear, role]);

  return (
    <div className="card card--elevated assessment-brsr-notice">
      <p className="assessment-brsr-notice__title">BRSR filing</p>
      <p className="assessment-brsr-notice__text">
        Your BRSR is compiled from Calculators and ESG Pillars for FY {fiscalYear} in the SEBI
        Section A, B and C order. Save ISF, Scope 3, Net Zero, Environmental, Workforce, Stakeholder
        & HR, and Governance, then open the full filing to download PDF or XBRL.
      </p>
      {loading && <p className="dash-muted">Building your BRSR report…</p>}
      {report && (
        <div className="report-metrics-grid" style={{ marginTop: 12 }}>
          {[
            { label: "Filing status", value: report.scores.readiness },
            {
              label: "Essential",
              value: `${report.coverage.essentialDisclosed}/${report.coverage.essentialTotal}`,
            },
            {
              label: "Leadership",
              value: `${report.coverage.leadershipDisclosed}/${report.coverage.leadershipTotal}`,
            },
            { label: "Section C", value: `${Math.round(report.coverage.parts.C)}%` },
          ].map((item) => (
            <div key={item.label} className="card" style={{ padding: "0.85rem" }}>
              <p className="dash-muted" style={{ fontSize: "0.7rem" }}>
                {item.label}
              </p>
              <p className="dash-section-title" style={{ fontSize: "1.1rem" }}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}
      <div className="assessment-brsr-notice__actions">
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={() =>
            onNavigateToReport?.("brsr", encodeBrsrReportId(null, fiscalYear), { clientId: null })
          }
        >
          View full BRSR report
        </button>
        {onNavigateView && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => onNavigateView("reports")}>
            View saved reports
          </button>
        )}
      </div>
    </div>
  );
}
