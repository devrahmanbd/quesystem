// Microsoft Graph / Outlook Calendar + Teams meeting helpers (server-only)
import { getPlatformSetting } from "./platform-settings.server";

const TOKEN_URL = (tenant = "common") =>
  `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = [
  "offline_access",
  "openid",
  "email",
  "Calendars.ReadWrite",
  "OnlineMeetings.ReadWrite",
].join(" ");

async function msClientId() {
  return (await getPlatformSetting("MICROSOFT_OAUTH_CLIENT_ID")) ?? "";
}
async function msClientSecret() {
  return (await getPlatformSetting("MICROSOFT_OAUTH_CLIENT_SECRET")) ?? "";
}

export async function microsoftAuthUrl(state: string, redirectUri: string) {
  const params = new URLSearchParams({
    client_id: await msClientId(),
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: SCOPES,
    state,
  });
  return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
}

export async function msftExchangeCode(code: string, redirectUri: string) {
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: await msClientId(),
      client_secret: await msClientSecret(),
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      scope: SCOPES,
    }),
  });
  if (!res.ok) throw new Error(`microsoft token exchange failed: ${await res.text()}`);
  return res.json() as Promise<{
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    id_token?: string;
  }>;
}

export async function msftRefresh(refreshToken: string) {
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: await msClientId(),
      client_secret: await msClientSecret(),
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: SCOPES,
    }),
  });
  if (!res.ok) throw new Error(`microsoft token refresh failed: ${await res.text()}`);
  return res.json() as Promise<{
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  }>;
}

export async function msftCreateEvent(
  accessToken: string,
  body: {
    subject: string;
    bodyText?: string;
    start: { dateTime: string; timeZone: string };
    end: { dateTime: string; timeZone: string };
    attendees?: { emailAddress: { address: string; name?: string }; type?: "required" }[];
    withTeams?: boolean;
  },
) {
  const payload: Record<string, unknown> = {
    subject: body.subject,
    body: { contentType: "HTML", content: body.bodyText ?? "" },
    start: body.start,
    end: body.end,
    attendees: body.attendees ?? [],
  };
  if (body.withTeams) {
    payload.isOnlineMeeting = true;
    payload.onlineMeetingProvider = "teamsForBusiness";
  }
  const res = await fetch(`${GRAPH}/me/events`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`graph create failed: ${await res.text()}`);
  return res.json() as Promise<{
    id: string;
    webLink: string;
    onlineMeeting?: { joinUrl: string };
  }>;
}

export async function msftDeleteEvent(accessToken: string, eventId: string) {
  const res = await fetch(`${GRAPH}/me/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`graph delete failed: ${await res.text()}`);
}

export async function msftListEvents(accessToken: string, from: string, to: string) {
  const url = `${GRAPH}/me/calendarView?startDateTime=${encodeURIComponent(from)}&endDateTime=${encodeURIComponent(to)}&$top=200`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`graph list failed: ${await res.text()}`);
  return res.json() as Promise<{
    value: Array<{
      id: string;
      subject?: string;
      start: { dateTime: string };
      end: { dateTime: string };
    }>;
  }>;
}
