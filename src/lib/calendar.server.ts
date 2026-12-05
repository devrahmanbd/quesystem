// Google Calendar API helpers (server-only)
import { getPlatformSetting } from "./platform-settings.server";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API_BASE = "https://www.googleapis.com/calendar/v3";

async function googleClientId() {
  return (await getPlatformSetting("GOOGLE_OAUTH_CLIENT_ID")) ?? "";
}
async function googleClientSecret() {
  return (await getPlatformSetting("GOOGLE_OAUTH_CLIENT_SECRET")) ?? "";
}

export async function googleAuthUrl(state: string, redirectUri: string) {
  const params = new URLSearchParams({
    client_id: await googleClientId(),
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: "https://www.googleapis.com/auth/calendar.events openid email",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCode(code: string, redirectUri: string) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: await googleClientId(),
      client_secret: await googleClientSecret(),
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${await res.text()}`);
  return res.json() as Promise<{
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    id_token?: string;
  }>;
}

export async function refreshAccessToken(refreshToken: string) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: await googleClientId(),
      client_secret: await googleClientSecret(),
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google token refresh failed: ${await res.text()}`);
  return res.json() as Promise<{ access_token: string; expires_in: number }>;
}

function decodeIdTokenEmail(idToken?: string): string | null {
  if (!idToken) return null;
  try {
    const payload = idToken.split(".")[1];
    const json = JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
    return json.email ?? null;
  } catch {
    return null;
  }
}

export { decodeIdTokenEmail };

type EventBody = {
  summary: string;
  description?: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  attendees?: { email: string; displayName?: string }[];
  conferenceData?: {
    createRequest: { requestId: string; conferenceSolutionKey: { type: "hangoutsMeet" } };
  };
};

export async function gcalCreateEvent(
  accessToken: string,
  calendarId: string,
  body: EventBody,
  opts: { conferenceDataVersion?: 0 | 1; sendUpdates?: "all" | "none" } = {},
) {
  const params = new URLSearchParams();
  if (opts.conferenceDataVersion)
    params.set("conferenceDataVersion", String(opts.conferenceDataVersion));
  if (opts.sendUpdates) params.set("sendUpdates", opts.sendUpdates);
  const qs = params.toString();
  const res = await fetch(
    `${API_BASE}/calendars/${encodeURIComponent(calendarId)}/events${qs ? `?${qs}` : ""}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) throw new Error(`gcal create failed: ${await res.text()}`);
  return res.json() as Promise<{
    id: string;
    htmlLink: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: Array<{ entryPointType: string; uri: string }> };
  }>;
}

// ─── Zoom (Server-to-Server OAuth) ────────────────────────────────────────────
export async function zoomGetAccessToken(
  accountId: string,
  clientId: string,
  clientSecret: string,
) {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
    { method: "POST", headers: { Authorization: `Basic ${basic}` } },
  );
  if (!res.ok) throw new Error(`zoom token failed: ${await res.text()}`);
  return res.json() as Promise<{ access_token: string; expires_in: number }>;
}

export async function zoomCreateMeeting(
  accessToken: string,
  body: { topic: string; start_time: string; duration: number; timezone?: string; agenda?: string },
) {
  const res = await fetch("https://api.zoom.us/v2/users/me/meetings", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`zoom create failed: ${await res.text()}`);
  return res.json() as Promise<{ id: number; join_url: string; start_url: string }>;
}

export async function gcalDeleteEvent(accessToken: string, calendarId: string, eventId: string) {
  const res = await fetch(
    `${API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok && res.status !== 410 && res.status !== 404) {
    throw new Error(`gcal delete failed: ${await res.text()}`);
  }
}

export async function gcalListEvents(
  accessToken: string,
  calendarId: string,
  opts: { syncToken?: string; timeMin?: string; timeMax?: string; pageToken?: string },
) {
  const params = new URLSearchParams({
    singleEvents: "true",
    showDeleted: "true",
    maxResults: "2500",
  });
  if (opts.syncToken) params.set("syncToken", opts.syncToken);
  else if (opts.timeMin) params.set("timeMin", opts.timeMin);
  if (opts.timeMax) params.set("timeMax", opts.timeMax);
  if (opts.pageToken) params.set("pageToken", opts.pageToken);
  const res = await fetch(
    `${API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (res.status === 410) return { invalidSync: true as const };
  if (!res.ok) throw new Error(`gcal list failed: ${await res.text()}`);
  return res.json() as Promise<{
    items: Array<{
      id: string;
      status: string;
      transparency?: string;
      start?: { dateTime?: string; date?: string; timeZone?: string };
      end?: { dateTime?: string; date?: string; timeZone?: string };
      summary?: string;
    }>;
    nextSyncToken?: string;
    nextPageToken?: string;
  }>;
}
