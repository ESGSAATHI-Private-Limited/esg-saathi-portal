"use client";

import { useMemo } from "react";
import { useTheme } from "@/context/ThemeContext";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PILLARS } from "@/modules/platform/theme/tokens";
import { BRSR_PILLAR_LABELS } from "@/modules/brsr/domain/principles";
import type { BrsrPillarId, BrsrScoreResult, BrsrSourceStatus } from "@/modules/brsr/domain/types";

const PALETTE = {
  green: PILLARS.environment.base,
  blue: PILLARS.social.base,
  orange: PILLARS.governance.base,
  orangeBright: PILLARS.governance.soft,
  red: "#DC2626",
  redBright: "#F87171",
  black: "#0A0A0A",
  white: "#FFFFFF",
  slate: "#64748B",
  grid: "rgba(10, 10, 10, 0.08)",
} as const;

function ChartCard({
  title,
  subtitle,
  children,
  wide,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`lighthouse-chart-card${wide ? " lighthouse-chart-card--wide" : ""}`}>
      <div className="lighthouse-chart-card__head">
        <p className="lighthouse-chart-card__title">{title}</p>
        {subtitle && <p className="lighthouse-chart-card__sub">{subtitle}</p>}
      </div>
      <div className="lighthouse-chart-card__body report-chart-box">{children}</div>
    </div>
  );
}

function ReportTooltip({
  active,
  payload,
  label,
  textColor,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  textColor: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="lighthouse-chart-tooltip">
      {label && <p className="lighthouse-chart-tooltip__label">{label}</p>}
      {payload.map((entry) => (
        <p key={entry.name} style={{ color: entry.color ?? textColor }}>
          <span style={{ fontWeight: 600 }}>{entry.name}:</span>{" "}
          {typeof entry.value === "number" ? entry.value.toFixed(1) : entry.value}
        </p>
      ))}
    </div>
  );
}

function useChartTheme() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  return useMemo(
    () => ({
      text: isDark ? "#fafafa" : PALETTE.black,
      muted: isDark ? "#a3a3a3" : PALETTE.slate,
      grid: isDark ? "rgba(255, 255, 255, 0.1)" : PALETTE.grid,
      gaugeBg: isDark ? "rgba(255, 255, 255, 0.08)" : PALETTE.white,
      pieStroke: isDark ? "var(--color-card)" : PALETTE.white,
      pillarColors: {
        E: PALETTE.green,
        S: PALETTE.blue,
        G: isDark ? PALETTE.orangeBright : PALETTE.orange,
      } satisfies Record<BrsrPillarId, string>,
    }),
    [isDark],
  );
}

export default function BrsrReportVisuals({
  scores,
  sources,
  companyName,
  fiscalYear,
}: {
  scores: BrsrScoreResult;
  sources: BrsrSourceStatus[];
  companyName: string;
  fiscalYear: string;
}) {
  const chart = useChartTheme();

  const pillarBarData = (["E", "S", "G"] as const).map((p) => ({
    pillar: p,
    name: BRSR_PILLAR_LABELS[p],
    score: Math.round(scores.pillarScores[p] * 10) / 10,
    fill: chart.pillarColors[p],
  }));

  const principleBarData = scores.principleScores.map((p) => ({
    name: p.id,
    label: p.label,
    score: Math.round(p.score * 10) / 10,
    fill: chart.pillarColors[p.pillar],
  }));

  const coveragePie = [
    {
      name: "Disclosed",
      value: Math.round(scores.completenessPct),
      fill: PALETTE.green,
    },
    {
      name: "Gap",
      value: Math.max(0, 100 - Math.round(scores.completenessPct)),
      fill: PALETTE.slate,
    },
  ];

  const sourcePie = [
    {
      name: "Calculators ready",
      value: sources.filter((s) => s.group === "Calculators" && s.available).length,
      fill: PALETTE.green,
    },
    {
      name: "Pillars ready",
      value: sources.filter((s) => s.group === "ESG Pillars" && s.available).length,
      fill: PALETTE.blue,
    },
    {
      name: "Modules pending",
      value: sources.filter((s) => !s.available).length,
      fill: PALETTE.orange,
    },
  ].filter((s) => s.value > 0);

  const gaugeData = [{ name: "BRSR", score: scores.totalScore, fill: PALETTE.green }];
  const scoreBand =
    scores.totalScore >= 80
      ? { label: "Leader", color: PALETTE.green }
      : scores.totalScore >= 60
        ? { label: "Advanced", color: PALETTE.blue }
        : scores.totalScore >= 40
          ? { label: "Developing", color: PALETTE.slate }
          : scores.totalScore >= 20
            ? { label: "Beginner", color: PALETTE.redBright }
            : { label: "Laggard", color: PALETTE.red };

  return (
    <section className="lighthouse-report-dashboard" aria-label="BRSR visual summary">
      <div
        className="lighthouse-report-dashboard__banner"
        style={{
          background: `linear-gradient(135deg, ${PALETTE.green} 0%, ${PALETTE.blue} 55%, ${PALETTE.orange} 100%)`,
        }}
      >
        <div>
          <p className="lighthouse-report-dashboard__banner-label">BRSR disclosure report</p>
          <p className="lighthouse-report-dashboard__banner-score">{scores.totalScore.toFixed(1)}</p>
          <p className="lighthouse-report-dashboard__banner-sub">
            {companyName} · FY {fiscalYear} · {scores.readiness} · {scores.completenessPct.toFixed(0)}% disclosed
          </p>
        </div>
        <div className="lighthouse-report-dashboard__banner-pills">
          {(["E", "S", "G"] as const).map((p) => (
            <span
              key={p}
              className="lighthouse-report-dashboard__pill"
              style={{ background: chart.pillarColors[p], color: PALETTE.white }}
            >
              {p} {scores.pillarScores[p].toFixed(0)}
            </span>
          ))}
        </div>
      </div>

      <div className="lighthouse-report-dashboard__grid">
        <ChartCard title="Overall BRSR gauge" subtitle="Composite score from mapped principles">
          <ResponsiveContainer width="100%" height={220}>
            <RadialBarChart cx="50%" cy="50%" innerRadius="55%" outerRadius="95%" data={gaugeData} startAngle={180} endAngle={0}>
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar dataKey="score" cornerRadius={8} background={{ fill: chart.gaugeBg }} maxBarSize={14} />
              <text x="50%" y="48%" textAnchor="middle" dominantBaseline="middle" fill={chart.text} fontSize={28} fontWeight={700}>
                {scores.totalScore.toFixed(1)}
              </text>
            </RadialBarChart>
          </ResponsiveContainer>
          <p className="lighthouse-chart-card__footnote" style={{ color: scoreBand.color, fontWeight: 700 }}>
            {scoreBand.label} readiness band
          </p>
        </ChartCard>

        <ChartCard title="Pillar performance" subtitle="Score by E · S · G (0–100)">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={pillarBarData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.text }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: chart.muted }} />
              <Tooltip content={<ReportTooltip textColor={chart.text} />} />
              <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={48}>
                {pillarBarData.map((entry) => (
                  <Cell key={entry.pillar} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Disclosure completeness" subtitle="Mapped BRSR fields with saved values">
          <div className="lighthouse-pie-chart-wrap">
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={coveragePie} cx="50%" cy="50%" innerRadius="48%" outerRadius="72%" paddingAngle={3} dataKey="value" isAnimationActive={false}>
                  {coveragePie.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} stroke={chart.pieStroke} strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip content={<ReportTooltip textColor={chart.text} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="lighthouse-weight-legend" aria-label="Disclosure completeness">
            {coveragePie.map((item) => (
              <li key={item.name} className="lighthouse-weight-legend__item">
                <span className="lighthouse-weight-legend__dot" style={{ background: item.fill }} aria-hidden="true" />
                <span className="lighthouse-weight-legend__text">
                  <span className="lighthouse-weight-legend__name">{item.name}</span>
                  <span className="lighthouse-weight-legend__value">{item.value}%</span>
                </span>
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard title="Source module coverage" subtitle="Calculators and ESG Pillars feeding this report">
          <div className="lighthouse-pie-chart-wrap">
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={sourcePie} cx="50%" cy="50%" outerRadius="72%" dataKey="value" isAnimationActive={false}>
                  {sourcePie.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} stroke={chart.pieStroke} strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip content={<ReportTooltip textColor={chart.text} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="lighthouse-weight-legend" aria-label="Source coverage">
            {sourcePie.map((item) => (
              <li key={item.name} className="lighthouse-weight-legend__item">
                <span className="lighthouse-weight-legend__dot" style={{ background: item.fill }} aria-hidden="true" />
                <span className="lighthouse-weight-legend__text">
                  <span className="lighthouse-weight-legend__name">{item.name}</span>
                  <span className="lighthouse-weight-legend__value">{item.value}</span>
                </span>
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard title="Principle comparison" subtitle="NGRBC Principles 1–9" wide>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={principleBarData} margin={{ top: 8, right: 8, left: -8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.text }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: chart.muted }} />
              <Tooltip content={<ReportTooltip textColor={chart.text} />} />
              <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                {principleBarData.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </section>
  );
}
