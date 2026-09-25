"use client";

import { useCallback, useEffect, useState } from "react";
import { impersonateAdminUser, listAdminUsage, type AdminUsageRow } from "@/modules/admin/api/adminApi";
import { AdminEmpty, AdminPage, AdminSurface } from "@/modules/admin/ui/AdminChrome";
import { useConfirm } from "@/modules/dashboard/components/ConfirmProvider";
import { useToast } from "@/modules/dashboard/components/ToastProvider";
import { useToastOnValue } from "@/modules/dashboard/hooks/useToastOnValue";

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function modulesTouched(row: AdminUsageRow) {
  const parts: string[] = [];
  if (row.lighthouse) parts.push(`LH ${row.lighthouse}`);
  if (row.brsr) parts.push(`BRSR ${row.brsr}`);
  if (row.isf) parts.push(`ISF ${row.isf}`);
  if (row.scope3) parts.push(`S3 ${row.scope3}`);
  if (row.workforce) parts.push(`WF ${row.workforce}`);
  if (row.governance) parts.push(`Gov ${row.governance}`);
  return parts.length ? parts.join(" · ") : "None yet";
}

export default function AdminUsageView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<AdminUsageRow[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);

  useToastOnValue(error, "error");

  const load = useCallback(async (targetPage: number, q: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await listAdminUsage(targetPage, q);
      setRows(result.content ?? []);
      setPage(result.number ?? targetPage);
      setTotalPages(Math.max(1, result.totalPages ?? 1));
      setTotalElements(result.totalElements ?? 0);
    } catch (ex: unknown) {
      setError(ex instanceof Error ? ex.message : "Failed to load usage");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(0, query);
  }, [load, query]);

  async function openAsUser(row: AdminUsageRow) {
    const ok = await confirm({
      title: `Open as ${row.name}?`,
      description: `You will see ${row.email}'s workspace for 30 minutes. Pending accounts can still be opened.`,
      confirmLabel: "Open workspace",
    });
    if (!ok) return;
    setActingId(row.userId);
    try {
      await impersonateAdminUser(row.userId);
      window.location.assign("/user/dashboard");
    } catch (ex: unknown) {
      toast.error(ex instanceof Error ? ex.message : "Could not open workspace");
      setActingId(null);
    }
  }

  return (
    <AdminPage
      title="Usage"
      meta={loading ? "Loading…" : `${totalElements.toLocaleString()} accounts`}
    >
      <AdminSurface>
        <div className="admin-surface__head">
          <form
            className="admin-search"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search.trim());
            }}
          >
            <i className="ti ti-search" aria-hidden="true" />
            <input
              type="search"
              className="dash-input"
              placeholder="Search name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>
        </div>
        {loading && rows.length === 0 ? (
          <AdminEmpty title="Loading product usage…" />
        ) : rows.length === 0 ? (
          <AdminEmpty title={query ? "No accounts match your search" : "No accounts yet"} />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Last activity</th>
                  <th>Last login</th>
                  <th>Modules</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.userId}>
                    <td className="admin-table__primary" data-label="Account">
                      {row.name}
                      <span className="admin-table__sub">
                        {row.email} · {row.role} · {row.accountStatus}
                      </span>
                    </td>
                    <td data-label="Last activity">{formatWhen(row.lastActivityAt)}</td>
                    <td data-label="Last login">{formatWhen(row.lastLoginAt)}</td>
                    <td data-label="Modules">{modulesTouched(row)}</td>
                    <td data-label="Open">
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={actingId === row.userId}
                        onClick={() => void openAsUser(row)}
                      >
                        Open as user
                      </button>
                    </td>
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
                onClick={() => void load(page - 1, query)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={page >= totalPages - 1}
                onClick={() => void load(page + 1, query)}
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
