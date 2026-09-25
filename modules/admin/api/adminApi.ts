import { apiFetch } from "@/modules/platform/api/client";

export type AdminContactTag = "DEMO" | "PRICING" | "BRSR" | "SUPPORT" | "OTHER";

export type AdminContact = {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  replied: boolean;
  tag?: string | null;
  assignedAdminId?: string | null;
  linkedUserId?: string | null;
  linkedMeetingId?: string | null;
  createdAt: string;
};

export type AdminWaitlistEntry = {
  id: string;
  email: string;
  createdAt: string;
};

export type AdminContactPage = {
  content: AdminContact[];
  last: boolean;
  number: number;
  totalElements: number;
};

export type AdminWaitlistPage = {
  content: AdminWaitlistEntry[];
  last: boolean;
  number: number;
  totalElements: number;
  totalPages: number;
};

export const ADMIN_CONTACT_PAGE_SIZE = 10;
export const CONTACT_TAGS: { id: AdminContactTag; label: string }[] = [
  { id: "DEMO", label: "Demo" },
  { id: "PRICING", label: "Pricing" },
  { id: "BRSR", label: "BRSR help" },
  { id: "SUPPORT", label: "Support" },
  { id: "OTHER", label: "Other" },
];

export function listAdminContacts(
  page: number,
  size = ADMIN_CONTACT_PAGE_SIZE,
  options?: { replied?: boolean; tag?: string; q?: string },
) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (options?.replied != null) params.set("replied", String(options.replied));
  if (options?.tag) params.set("tag", options.tag);
  if (options?.q) params.set("q", options.q);
  return apiFetch<AdminContactPage>(`/api/admin/contact-info?${params}`);
}

export function normalizeWaitlistPage(
  data: AdminWaitlistPage | AdminWaitlistEntry[] | null | undefined,
): { entries: AdminWaitlistEntry[]; totalElements: number } {
  if (!data) return { entries: [], totalElements: 0 };
  if (Array.isArray(data)) {
    return { entries: data, totalElements: data.length };
  }
  const entries = data.content ?? [];
  return { entries, totalElements: data.totalElements ?? entries.length };
}

export function listAdminWaitlist(page = 0, size = 50, q?: string) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (q) params.set("q", q);
  return apiFetch<AdminWaitlistPage | AdminWaitlistEntry[]>(`/api/admin/waitlist-info?${params}`);
}

export function updateAdminContact(
  contactId: number,
  payload: {
    tag?: string | null;
    assignToMe?: boolean;
    linkedUserEmail?: string;
    linkedMeetingId?: string;
  },
) {
  return apiFetch<AdminContact>(`/api/admin/contacts/${contactId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function sendAdminContactReply(payload: {
  contactId: number;
  to: string;
  subject: string;
  message: string;
}) {
  return apiFetch<void>("/api/admin/reply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendWaitlistUpdate(payload: { subject: string; message: string }) {
  return apiFetch<{ count?: number }>("/api/admin/send-waitlist-update", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type AdminUserRole =
  | "MSME"
  | "CA"
  | "CS"
  | "ESG_CONSULTANT"
  | "ASSURER_AUDITOR";

export type AdminUserListItem = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  role: AdminUserRole;
  sector: string | null;
  subSector: string | null;
  icaiMemberNumber: string | null;
  icsiMemberNumber: string | null;
  consultantId: string | null;
  frmId: string | null;
  organizationName: string | null;
  expertiseArea: string | null;
  accreditationNo: string | null;
  active: boolean;
  accountStatus?: "PENDING" | "ACTIVE" | "REJECTED";
  createdAt: string;
};

export type AdminUserColumn = {
  key: string;
  label: string;
  getValue: (user: AdminUserListItem) => string | null | undefined;
};

export const ADMIN_USER_COLUMNS: Record<AdminUserRole, AdminUserColumn[]> = {
  MSME: [
    { key: "sector", label: "Sector", getValue: (u) => u.sector },
    { key: "subSector", label: "Sub-sector", getValue: (u) => u.subSector },
  ],
  CA: [
    { key: "icai", label: "ICAI member no.", getValue: (u) => u.icaiMemberNumber },
  ],
  CS: [
    { key: "icsi", label: "ICSI member no.", getValue: (u) => u.icsiMemberNumber },
  ],
  ESG_CONSULTANT: [
    { key: "consultantId", label: "Consultant ID", getValue: (u) => u.consultantId },
    { key: "organization", label: "Organization", getValue: (u) => u.organizationName },
    { key: "expertise", label: "Expertise", getValue: (u) => u.expertiseArea },
  ],
  ASSURER_AUDITOR: [
    { key: "accreditation", label: "Accreditation no.", getValue: (u) => u.accreditationNo },
    { key: "organization", label: "Organization", getValue: (u) => u.organizationName },
  ],
};

export type AdminUserPage = {
  content: AdminUserListItem[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
};

export type AdminUserAnalytics = {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  newUsersLast10Days: number;
  usersByRole: Record<string, number>;
};

export const ADMIN_USER_PAGE_SIZE = 20;

/** Dashboard admin nav view slug → API role */
export const ADMIN_VIEW_TO_ROLE: Record<string, AdminUserRole> = {
  msmes: "MSME",
  cas: "CA",
  css: "CS",
  esgs: "ESG_CONSULTANT",
  auditors: "ASSURER_AUDITOR",
};

export const ADMIN_ROLE_LABELS: Record<AdminUserRole, string> = {
  MSME: "MSME",
  CA: "Chartered Accountant",
  CS: "Company Secretary",
  ESG_CONSULTANT: "ESG Consultant",
  ASSURER_AUDITOR: "Assurer / Auditor",
};

export function getAdminAnalytics() {
  return apiFetch<AdminUserAnalytics>("/api/admin/users/analytics");
}

export function listAdminUsers(role: AdminUserRole, page: number, size = ADMIN_USER_PAGE_SIZE) {
  return apiFetch<AdminUserPage>(
    `/api/admin/users?role=${encodeURIComponent(role)}&page=${page}&size=${size}`,
  );
}

export function listPendingAdminUsers(page: number, size = ADMIN_USER_PAGE_SIZE) {
  return apiFetch<AdminUserPage>(
    `/api/admin/users/pending?page=${page}&size=${size}`,
  );
}

export function approveAdminUser(userId: string) {
  return apiFetch<{ message: string }>(`/api/admin/users/${encodeURIComponent(userId)}/approve`, {
    method: "POST",
  });
}

export function rejectAdminUser(userId: string) {
  return apiFetch<{ message: string }>(`/api/admin/users/${encodeURIComponent(userId)}/reject`, {
    method: "POST",
  });
}

export type DemoMeetingStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export type MeetingDecision = "DEFER" | "APPROVE" | "REJECT";

export type DemoMeeting = {
  id: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  userRole: AdminUserRole | string | null;
  accountStatus: "PENDING" | "ACTIVE" | "REJECTED" | null;
  scheduledBy: string;
  title: string;
  notes: string | null;
  startsAt: string;
  endsAt: string;
  status: DemoMeetingStatus;
  googleEventId: string | null;
  calendarHtmlLink: string | null;
  meetLink: string | null;
  googleSynced: boolean;
  conclusion: string | null;
  decision: MeetingDecision | null;
  createdAt: string;
};

export type DemoMeetingPage = {
  content: DemoMeeting[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
};

export type GoogleCalendarStatus = {
  configured: boolean;
  connected: boolean;
  googleEmail: string | null;
};

export type ScheduleMeetingPayload = {
  userId: string;
  startsAt: string;
  durationMinutes: number;
  title?: string;
  notes?: string;
};

export function getGoogleCalendarStatus() {
  return apiFetch<GoogleCalendarStatus>("/api/admin/google/status");
}

export function getGoogleCalendarConnectUrl() {
  return apiFetch<{ url: string }>("/api/admin/google/connect");
}

export function disconnectGoogleCalendar() {
  return apiFetch<{ message: string }>("/api/admin/google/disconnect", { method: "DELETE" });
}

export function listAdminMeetings(status: DemoMeetingStatus | "ALL", page: number, size = ADMIN_USER_PAGE_SIZE) {
  const q = status === "ALL" ? "" : `status=${encodeURIComponent(status)}&`;
  return apiFetch<DemoMeetingPage>(`/api/admin/meetings?${q}page=${page}&size=${size}`);
}

export function scheduleAdminMeeting(payload: ScheduleMeetingPayload) {
  return apiFetch<DemoMeeting>("/api/admin/meetings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function rescheduleAdminMeeting(meetingId: string, payload: ScheduleMeetingPayload) {
  return apiFetch<DemoMeeting>(`/api/admin/meetings/${encodeURIComponent(meetingId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function cancelAdminMeeting(meetingId: string) {
  return apiFetch<DemoMeeting>(`/api/admin/meetings/${encodeURIComponent(meetingId)}/cancel`, {
    method: "POST",
  });
}

export function completeAdminMeeting(
  meetingId: string,
  payload: { conclusion: string; decision: MeetingDecision },
) {
  return apiFetch<DemoMeeting>(`/api/admin/meetings/${encodeURIComponent(meetingId)}/complete`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function impersonateAdminUser(userId: string) {
  return apiFetch<{ redirect: string; email: string; role: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/impersonate`,
    { method: "POST" },
  );
}

export function stopImpersonation() {
  return apiFetch<{ redirect: string }>("/api/auth/stop-impersonation", { method: "POST" });
}

export type AdminPulse = {
  healthy: boolean;
  tone: "green" | "amber" | "red" | string;
  environment: string;
  hostName: string;
  dbUp: boolean;
  dbLatencyMs: number;
  redisUp: boolean;
  redisLatencyMs: number;
  heapUsedPct: number;
  traffic: {
    totalRequests: number;
    serverErrors: number;
    clientErrors: number;
    slowRequests: number;
    verySlowRequests: number;
    avgLatencyMs: number;
    maxLatencyMs: number;
    uniqueIps: number;
  };
  platform: {
    reportsSavedLastHour: number;
    lighthouseLastHour: number;
    brsrLastHour: number;
    calculatorReportsLastHour: number;
    pendingUsers: number;
    uniqueIps?: number;
  };
  lastCronAt: string | null;
  lastCronHealthy: boolean | null;
  overdueInbox: number;
  pendingAfterDemo: number;
  trend: AdminHealthPoint[];
};

export type AdminHealthPoint = {
  id: string;
  reportedAt: string;
  healthy: boolean;
  dbUp: boolean | null;
  dbLatencyMs: number | null;
  redisUp: boolean | null;
  redisLatencyMs: number | null;
  heapUsedPct: number | null;
  totalRequests: number | null;
  serverErrors: number | null;
  clientErrors: number | null;
  slowRequests: number | null;
  avgLatencyMs: number | null;
  uniqueIps: number | null;
};

export type AdminPipeline = {
  scheduled: number;
  overdue: number;
  completed: number;
  cancelled: number;
  noShow: number;
  approved: number;
  rejected: number;
  deferred: number;
  stillPendingAfterDemo: number;
  avgHoursToApprove: number | null;
  pendingAfterDemo: {
    meetingId: string;
    userId: string;
    userName: string;
    userEmail: string;
    completedAt: string;
  }[];
};

export type AdminUsageRow = {
  userId: string;
  name: string;
  email: string;
  role: string;
  accountStatus: string;
  lastLoginAt: string | null;
  lastActivityAt: string | null;
  lighthouse: number;
  brsr: number;
  isf: number;
  scope3: number;
  workforce: number;
  governance: number;
};

export type AdminUsagePage = {
  content: AdminUsageRow[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
};

export type AdminAuditItem = {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  detail: string | null;
  createdAt: string;
};

export type AdminAuditPage = {
  content: AdminAuditItem[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
};

export function getAdminPulse() {
  return apiFetch<AdminPulse>("/api/admin/ops/pulse");
}

export function getAdminHealth() {
  return apiFetch<{ live: AdminPulse; history: AdminHealthPoint[] }>("/api/admin/ops/health");
}

export function getAdminPipeline() {
  return apiFetch<AdminPipeline>("/api/admin/ops/pipeline");
}

export function listAdminUsage(page: number, q?: string, size = 20) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (q) params.set("q", q);
  return apiFetch<AdminUsagePage>(`/api/admin/ops/usage?${params}`);
}

export function listAdminAudit(page: number, size = 40) {
  return apiFetch<AdminAuditPage>(`/api/admin/ops/audit?page=${page}&size=${size}`);
}
