import { apiFetch } from "@/modules/platform/api/client";
import { listClients, type Client } from "@/modules/clients/api/clientsApi";
import { getIsfById, getIsfHistory, getIsfRecord } from "@/modules/isf-calculator/api/isfApi";
import { getScope3History, getScope3Record, getScope3Summary } from "@/modules/scope3-ghg/api/scope3Api";
import { listNzeTargets } from "@/modules/net-zero/api/nzeApi";
import {
  getWorkforceHistory,
  getWorkforceRecord,
  getWorkforceReportById,
} from "@/modules/workforce/api/workforceApi";
import {
  getStakeholderHrHistory,
  getStakeholderHrMsmeRecord,
  getStakeholderHrRecord,
} from "@/modules/stakeholder-hr/api/stakeholderHrApi";
import {
  getGovernanceHistory,
  getGovernanceMsmeRecord,
  getGovernanceRecord,
} from "@/modules/governance/api/governanceApi";
import { listBrsrAssessments, type BrsrAssessment } from "@/modules/brsr/api/brsrApi";
import { buildBrsrReport } from "@/modules/brsr/domain/buildBrsrReport";
import { encodeBrsrReportId, parseBrsrReportId } from "@/modules/brsr/domain/reportId";
import type { BrsrEntityProfile, BrsrReport, BrsrReportIndexItem, BrsrSources } from "@/modules/brsr/domain/types";
import type { RoleKey } from "@/modules/platform/rbac/roles";
import { getCurrentFiscalYear, priorFiscalYear } from "@/modules/platform/utils/fiscalYear";

const CLIENT_ROLES = new Set<RoleKey>(["ca", "cs", "esg_consultant", "assurer_auditor"]);

type MsmeProfile = {
  companyName?: string | null;
  gstNumber?: string | null;
  cinNumber?: string | null;
  sector?: string | null;
  subsector?: string | null;
  annualRevenue?: number | null;
  user?: { email?: string | null; city?: string | null; state?: string | null };
};

async function settled<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch {
    return fallback;
  }
}

function clientToEntity(client: Client): BrsrEntityProfile {
  return {
    companyName: client.companyName,
    cin: client.cin,
    gstNumber: client.gstNumber,
    address: client.address,
    email: client.companyEmail,
    sector: client.sector,
    subSector: client.subSector,
    annualRevenue: client.annualRevenue,
  };
}

async function loadMsmeEntity(): Promise<BrsrEntityProfile> {
  const profile = await settled(apiFetch<MsmeProfile>("/api/profile/msme"), null);
  const location = [profile?.user?.city, profile?.user?.state].filter(Boolean).join(", ");
  return {
    companyName: profile?.companyName?.trim() || "MSME Organisation",
    cin: profile?.cinNumber,
    gstNumber: profile?.gstNumber,
    address: location || null,
    email: profile?.user?.email,
    sector: profile?.sector,
    subSector: profile?.subsector,
    annualRevenue: profile?.annualRevenue,
  };
}

async function loadClientEntity(clientId: string): Promise<BrsrEntityProfile> {
  const page = await settled(listClients(0, 100), { content: [], totalPages: 1, number: 0, totalElements: 0 });
  const client = page.content.find((c) => c.id === clientId);
  if (client) return clientToEntity(client);
  return { companyName: "Client organisation" };
}

export function usesClientScope(role: RoleKey): boolean {
  return CLIENT_ROLES.has(role);
}

export async function loadBrsrSources(opts: {
  role: RoleKey;
  clientId?: string | null;
  fiscalYear: string;
}): Promise<BrsrSources> {
  const clientScoped = usesClientScope(opts.role);
  const clientId = clientScoped ? opts.clientId ?? null : null;
  const fiscalYear = opts.fiscalYear;

  if (clientScoped && !clientId) {
    throw new Error("Select a client to generate the BRSR report.");
  }

  const entityPromise = clientId ? loadClientEntity(clientId) : loadMsmeEntity();

  const isfPromise = clientId
    ? settled(getIsfRecord(clientId, fiscalYear), null)
    : settled(
        getIsfHistory({ fiscalYear }).then(async (rows) => (rows[0]?.id ? getIsfById(rows[0].id) : null)),
        null,
      );

  const scope3Promise = clientId
    ? settled(getScope3Record(clientId, fiscalYear), null)
    : settled(
        getScope3Summary(fiscalYear).then((summary) =>
          summary.categories?.some((c) => c.emissions_tco2e != null) || summary.total_scope3_tco2e
            ? summary
            : null,
        ),
        null,
      );

  const workforcePromise = clientId
    ? settled(getWorkforceRecord(clientId, fiscalYear), null)
    : settled(
        getWorkforceHistory({ fiscalYear }).then(async (rows) =>
          rows[0]?.id ? getWorkforceReportById(rows[0].id) : null,
        ),
        null,
      );

  const stakeholderPromise = clientId
    ? settled(getStakeholderHrRecord(clientId, fiscalYear), null)
    : settled(getStakeholderHrMsmeRecord(fiscalYear), null);

  const governancePromise = clientId
    ? settled(getGovernanceRecord(clientId, fiscalYear), null)
    : settled(getGovernanceMsmeRecord(fiscalYear), null);

  const nzePromise = settled(listNzeTargets(clientId ?? undefined), []);

  const [entity, isf, scope3, workforce, stakeholderHr, governance, netZeroAll] = await Promise.all([
    entityPromise,
    isfPromise,
    scope3Promise,
    workforcePromise,
    stakeholderPromise,
    governancePromise,
    nzePromise,
  ]);

  const netZero = netZeroAll.filter((t) => !clientId || t.client_id === clientId);

  return {
    clientId,
    fiscalYear,
    entity,
    isf,
    scope3,
    netZero,
    workforce,
    stakeholderHr,
    governance,
  };
}

function laterDate(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

export async function listBrsrReportIndex(opts: {
  role: RoleKey;
  clientId?: string | null;
}): Promise<BrsrReportIndexItem[]> {
  const clientScoped = usesClientScope(opts.role);
  const clientFilter = clientScoped ? opts.clientId ?? null : null;
  const currentFy = getCurrentFiscalYear();

  const [isf, scope3, workforce, stakeholder, governance, nze, assessments, clients] = await Promise.all([
    settled(getIsfHistory(clientFilter ? { clientId: clientFilter } : undefined), []),
    settled(getScope3History(clientFilter ?? undefined), []),
    settled(getWorkforceHistory(clientFilter ? { clientId: clientFilter } : undefined), []),
    settled(getStakeholderHrHistory(clientFilter ? { clientId: clientFilter } : undefined), []),
    settled(getGovernanceHistory(clientFilter ? { clientId: clientFilter } : undefined), []),
    settled(listNzeTargets(clientFilter ?? undefined), []),
    clientScoped ? settled(listBrsrAssessments(), [] as BrsrAssessment[]) : Promise.resolve([] as BrsrAssessment[]),
    clientScoped ? settled(listClients(0, 100), { content: [] as Client[], totalPages: 1, number: 0, totalElements: 0 }) : Promise.resolve({ content: [] as Client[], totalPages: 1, number: 0, totalElements: 0 }),
  ]);

  const clientName = new Map(clients.content.map((c) => [c.id, c.companyName]));
  const buckets = new Map<string, BrsrReportIndexItem>();

  const touch = (
    clientId: string | null | undefined,
    fiscalYear: string | undefined,
    companyName: string | undefined,
    updatedAt?: string,
  ) => {
    if (!fiscalYear) return;
    const scopedClient = clientScoped ? clientId ?? null : null;
    if (clientScoped && !scopedClient) return;
    if (clientFilter && scopedClient !== clientFilter) return;
    const id = encodeBrsrReportId(scopedClient, fiscalYear);
    const existing = buckets.get(id);
    const name =
      companyName ||
      (scopedClient ? clientName.get(scopedClient) : undefined) ||
      (clientScoped ? "Client organisation" : "MSME Organisation");
    if (!existing) {
      buckets.set(id, {
        id,
        clientId: scopedClient,
        clientCompanyName: name,
        fiscalYear,
        updatedAt,
        sourceCount: 1,
      });
      return;
    }
    existing.sourceCount += 1;
    existing.updatedAt = laterDate(existing.updatedAt, updatedAt);
    if (name && existing.clientCompanyName === "Client organisation") {
      existing.clientCompanyName = name;
    }
  };

  for (const row of isf) touch(row.client_id, row.fiscal_year, row.client_company_name, row.created_at);
  for (const row of scope3) touch(row.client_id, row.fiscal_year, row.client_company_name, row.updated_at);
  for (const row of workforce) touch(row.client_id, row.fiscal_year, row.client_company_name, row.updated_at);
  for (const row of stakeholder) touch(row.client_id, row.fiscal_year, row.client_company_name, row.updated_at);
  for (const row of governance) touch(row.client_id, row.fiscal_year, row.client_company_name, row.updated_at);
  for (const row of nze) {
    const fy = currentFy;
    touch(row.client_id, fy, row.client_company_name, row.updated_at);
  }
  for (const row of assessments) {
    if (clientFilter && row.clientId !== clientFilter) continue;
    touch(row.clientId, row.fiscalYear, row.clientCompanyName, row.updatedAt ?? row.createdAt);
  }

  if (!clientScoped && buckets.size === 0) {
    const entity = await loadMsmeEntity();
    const id = encodeBrsrReportId(null, currentFy);
    buckets.set(id, {
      id,
      clientId: null,
      clientCompanyName: entity.companyName,
      fiscalYear: currentFy,
      sourceCount: 0,
    });
  }

  if (clientScoped && clientFilter && ![...buckets.values()].some((b) => b.clientId === clientFilter && b.fiscalYear === currentFy)) {
    buckets.set(encodeBrsrReportId(clientFilter, currentFy), {
      id: encodeBrsrReportId(clientFilter, currentFy),
      clientId: clientFilter,
      clientCompanyName: clientName.get(clientFilter) ?? "Client organisation",
      fiscalYear: currentFy,
      sourceCount: 0,
    });
  }

  return [...buckets.values()].sort((a, b) => {
    const fy = b.fiscalYear.localeCompare(a.fiscalYear);
    if (fy !== 0) return fy;
    return a.clientCompanyName.localeCompare(b.clientCompanyName);
  });
}

export async function loadBrsrReport(opts: {
  role: RoleKey;
  clientId?: string | null;
  fiscalYear: string;
}): Promise<BrsrReport> {
  const sources = await loadBrsrSources(opts);
  const previousYear = priorFiscalYear(opts.fiscalYear);
  const previous = previousYear
    ? await loadBrsrSources({ ...opts, fiscalYear: previousYear })
    : null;
  return buildBrsrReport(sources, previous);
}

export async function resolveBrsrReportTarget(opts: {
  reportId: string;
  role: RoleKey;
  clientId?: string | null;
}): Promise<{ clientId: string | null; fiscalYear: string } | null> {
  const generated = parseBrsrReportId(opts.reportId);
  if (generated) return generated;

  if (!usesClientScope(opts.role)) {
    return { clientId: null, fiscalYear: getCurrentFiscalYear() };
  }

  const assessments = await settled(listBrsrAssessments(), [] as BrsrAssessment[]);
  const match = assessments.find((a) => a.id === opts.reportId);
  if (match) return { clientId: match.clientId, fiscalYear: match.fiscalYear };
  if (opts.clientId) return { clientId: opts.clientId, fiscalYear: getCurrentFiscalYear() };
  return null;
}
