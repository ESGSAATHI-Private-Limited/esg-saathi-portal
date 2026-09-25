"use client";

import { useCallback, useEffect, useState } from "react";
import { listAdminAudit, type AdminAuditItem } from "@/modules/admin/api/adminApi";
import { AdminEmpty, AdminPage, AdminSurface } from "@/modules/admin/ui/AdminChrome";
import { useToastOnValue } from "@/modules/dashboard/hooks/useToastOnValue";

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function actionLabel(action: string) {
  return action.replaceAll("_", " ").toLowerCase();
}

export default function AdminAuditView() {
  const [rows, setRows] = useState<AdminAuditItem[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useToastOnValue(error, "error");

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError("");
    try {
      const result = await listAdminAudit(targetPage);
      setRows(result.content ?? []);
      setPage(result.number ?? targetPage);
      setTotalPages(Math.max(1, result.totalPages ?? 1));
      setTotalElements(result.totalElements ?? 0);
    } catch (ex: unknown) {
      setError(ex instanceof Error ? ex.message : "Failed to load audit log");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(0);
  }, [load]);

  return (
    <AdminPage title="Audit" meta={loading ? "Loading…" : `${totalElements.toLocaleString()} events`}>
      <AdminSurface>
        {loading && rows.length === 0 ? (
          <AdminEmpty title="Loading audit log…" />
        ) : rows.length === 0 ? (
          <AdminEmpty title="No admin actions recorded yet" />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="When">{formatWhen(row.createdAt)}</td>
                    <td className="admin-table__primary" data-label="Actor">
                      {row.actorEmail ?? "—"}
                    </td>
                    <td data-label="Action">{actionLabel(row.action)}</td>
                    <td data-label="Target">
                      {row.entityType ?? "—"}
                      {row.entityId ? <span className="admin-table__sub">{row.entityId}</span> : null}
                    </td>
                    <td data-label="Detail">{row.detail ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && rows.length > 0 && totalPages > 1 ? (
          <div className="admin-footer">
            <span className="admin-quiet">
              Page {page + 1} of {totalPages}
            </span>
            <div className="admin-toolbar__actions">
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={page === 0}
                onClick={() => void load(page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={page >= totalPages - 1}
                onClick={() => void load(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </AdminSurface>
    </AdminPage>
  );
}
