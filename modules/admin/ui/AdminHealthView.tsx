"use client";

import { useCallback, useEffect, useState } from "react";
import { getAdminHealth, type AdminHealthPoint, type AdminPulse } from "@/modules/admin/api/adminApi";
import { AdminEmpty, AdminPage, AdminSurface } from "@/modules/admin/ui/AdminChrome";
import { useToastOnValue } from "@/modules/dashboard/hooks/useToastOnValue";

function toneLabel(tone?: string) {
  if (tone === "red") return "Incident";
  if (tone === "amber") return "Watch";
  return "Healthy";
}

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`dash-status-dot${ok ? "" : " dash-status-dot--ready"}`} aria-hidden />;
}

export default function AdminHealthView() {
  const [live, setLive] = useState<AdminPulse | null>(null);
  const [history, setHistory] = useState<AdminHealthPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useToastOnValue(error, "error");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await getAdminHealth();
      setLive(data.live);
      setHistory(data.history ?? data.live?.trend ?? []);
    } catch (ex: unknown) {
      setError(ex instanceof Error ? ex.message : "Failed to load health");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const traffic = live?.traffic;

  return (
    <AdminPage
      title="Health"
      meta={
        loading
          ? "Loading…"
          : `${toneLabel(live?.tone)} · last cron ${formatWhen(live?.lastCronAt)}`
      }
      actions={
        <button type="button" className="btn-ghost btn-sm" onClick={() => void load()}>
          Refresh
        </button>
      }
    >
      <div className="admin-kpis">
        <div className="admin-kpi">
          <p className="admin-kpi__label">Database</p>
          <p className="admin-kpi__value">
            {live ? `${live.dbLatencyMs} ms` : "…"}
          </p>
          <p className="admin-kpi__hint">{live?.dbUp ? "Up" : "Down"}</p>
        </div>
        <div className="admin-kpi">
          <p className="admin-kpi__label">Redis</p>
          <p className="admin-kpi__value">{live ? `${live.redisLatencyMs} ms` : "…"}</p>
          <p className="admin-kpi__hint">{live?.redisUp ? "Up" : "Down"}</p>
        </div>
        <div className="admin-kpi">
          <p className="admin-kpi__label">This hour</p>
          <p className="admin-kpi__value">{traffic?.totalRequests ?? "…"}</p>
          <p className="admin-kpi__hint">
            {traffic ? `${traffic.serverErrors} 5xx · ${traffic.slowRequests} slow` : "Requests"}
          </p>
        </div>
        <div className="admin-kpi">
          <p className="admin-kpi__label">Heap / avg</p>
          <p className="admin-kpi__value">{live ? `${live.heapUsedPct}%` : "…"}</p>
          <p className="admin-kpi__hint">{traffic ? `${traffic.avgLatencyMs} ms avg` : "Latency"}</p>
        </div>
      </div>

      <AdminSurface>
        {loading ? (
          <AdminEmpty title="Loading snapshots…" />
        ) : history.length === 0 ? (
          <AdminEmpty
            title="No hourly snapshots yet"
            hint="The next Discord health cron will store a row here."
          />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>DB</th>
                  <th>Redis</th>
                  <th>Requests</th>
                  <th>5xx</th>
                  <th>Slow</th>
                  <th>Avg</th>
                  <th>Heap</th>
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().map((row) => (
                  <tr key={row.id}>
                    <td className="admin-table__primary" data-label="Time">
                      <StatusDot ok={row.healthy} /> {formatWhen(row.reportedAt)}
                    </td>
                    <td data-label="DB">{row.dbLatencyMs ?? "—"} ms</td>
                    <td data-label="Redis">{row.redisLatencyMs ?? "—"} ms</td>
                    <td data-label="Requests">{row.totalRequests ?? "—"}</td>
                    <td data-label="5xx">{row.serverErrors ?? "—"}</td>
                    <td data-label="Slow">{row.slowRequests ?? "—"}</td>
                    <td data-label="Avg">{row.avgLatencyMs ?? "—"} ms</td>
                    <td data-label="Heap">{row.heapUsedPct ?? "—"}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSurface>
    </AdminPage>
  );
}
