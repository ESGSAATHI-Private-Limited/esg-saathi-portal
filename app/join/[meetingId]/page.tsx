import { redirect } from "next/navigation";
import { API_URL } from "@/modules/platform/api/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Join demo | ESGSaathi Portal" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type JoinPageProps = {
  params: Promise<{ meetingId: string }>;
};

type JoinLookup = {
  redirectTo?: string;
  heading: string;
};

function isSafeMeetUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return (
      parsed.hostname === "meet.google.com" ||
      parsed.hostname === "meet.jit.si" ||
      parsed.hostname === "calendar.google.com"
    );
  } catch {
    return false;
  }
}

async function lookupJoin(meetingId: string): Promise<JoinLookup> {
  if (!UUID_RE.test(meetingId)) {
    return { heading: "This join link is not valid." };
  }
  try {
    const res = await fetch(`${API_URL}/api/public/meetings/${meetingId}/join`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      message?: string;
    };
    if (res.ok && data.url && isSafeMeetUrl(data.url)) {
      return { redirectTo: data.url, heading: "" };
    }
    if (data.message) {
      return { heading: data.message };
    }
    if (res.status === 404) {
      return { heading: "This join link is not valid." };
    }
    if (res.status >= 500) {
      return { heading: "We could not open this demo right now." };
    }
    return { heading: "This demo has ended." };
  } catch {
    return { heading: "We could not open this demo right now." };
  }
}

export default async function JoinMeetingPage({ params }: JoinPageProps) {
  const { meetingId } = await params;
  const result = await lookupJoin(meetingId);
  if (result.redirectTo) {
    redirect(result.redirectTo);
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-[var(--color-surface)] px-6 py-16">
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white px-8 py-10 text-center shadow-sm">
        <p className="text-sm font-medium text-[var(--brand-700)]">ESGSaathi</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--black)]">
          {result.heading}
        </h1>
      </div>
    </div>
  );
}
