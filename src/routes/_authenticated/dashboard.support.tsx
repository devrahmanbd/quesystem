/**
 * Merchant Dashboard Support Queue (Track 2: Phase 10.2)
 *
 * Capabilities:
 * - Live customer conversation transcript feed with triage filters.
 * - Real-time "Take Over Chat" / "Resume AI" instant toggle.
 * - Live operator reply input emitting messages with role: 'human_agent'.
 * - Session triage switcher: Status (active, human_takeover, escalated, waiting_customer, resolved, closed),
 *   Priority dropdown (urgent, high, medium, low), and Private Internal Staff Notes editor.
 * - WebSocket realtime via Supabase Realtime postgres_changes (polling fallback kept).
 * - Auditory chime + pulsing unread indicator on incoming customer messages.
 */

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageSquare,
  UserCheck,
  Play,
  Pause,
  AlertCircle,
  Send,
  Clock,
  CheckCircle2,
  FileText,
  User,
} from "@/components/icons";
import {
  sendHumanAgentMessage,
  toggleHumanTakeover,
  updateSessionTriage,
} from "@/lib/ai/conversation.functions";
import { useSupportRealtime } from "@/hooks/use-support-realtime";
import { findNewUserMessages, playSupportChime } from "@/lib/support-chime";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";

// Server function to fetch active support sessions for merchant
export const listMerchantSupportSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Merchant companies: membership rows AND owned companies
    // (owners do not always hold a company_members row; the
    // conversation-operator authorization already allows both).
    const [{ data: members }, { data: owned }] = await Promise.all([
      supabaseAdmin.from("company_members").select("company_id").eq("user_id", context.userId),
      supabaseAdmin.from("companies").select("id").eq("owner_id", context.userId),
    ]);
    const companyIds = [
      ...new Set([...(members ?? []).map((m) => m.company_id), ...(owned ?? []).map((c) => c.id)]),
    ];
    if (companyIds.length === 0) return [];

    const { data: sessions, error } = await supabaseAdmin
      .from("conversation_sessions")
      .select(
        `
        id,
        channel,
        status,
        priority,
        agent_paused,
        internal_notes,
        unread_staff_messages,
        last_message_at,
        turn_count,
        created_at
      `,
      )
      .in("company_id", companyIds)
      .order("last_message_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return sessions ?? [];
  });

// Server function to fetch messages for a specific session
export const listSessionMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Wave 4: session must belong to a company the caller operates.
    const { data: session } = await supabaseAdmin
      .from("conversation_sessions")
      .select("company_id")
      .eq("id", data.sessionId)
      .maybeSingle();
    if (!session?.company_id) throw new Error("Conversation session not found");
    const [{ data: member }, { data: owned }] = await Promise.all([
      supabaseAdmin
        .from("company_members")
        .select("id")
        .eq("user_id", context.userId)
        .eq("company_id", session.company_id)
        .maybeSingle(),
      supabaseAdmin
        .from("companies")
        .select("id")
        .eq("id", session.company_id)
        .eq("owner_id", context.userId)
        .maybeSingle(),
    ]);
    if (!member && !owned) throw new Error("Forbidden: not an operator for this conversation");

    const { data: messages, error } = await supabaseAdmin
      .from("conversation_messages")
      .select("id, role, content, tokens_used, created_at")
      .eq("session_id", data.sessionId)
      .order("created_at", { ascending: true })
      .limit(100);

    if (error) throw error;
    return messages ?? [];
  });

export const Route = createFileRoute("/_authenticated/dashboard/support")({
  component: DashboardSupportPage,
});

function DashboardSupportPage() {
  const qc = useQueryClient();
  const listSessions = useServerFn(listMerchantSupportSessions);
  const listMsgs = useServerFn(listSessionMessages);
  const sendHumanMsg = useServerFn(sendHumanAgentMessage);
  const toggleTakeover = useServerFn(toggleHumanTakeover);
  const updateTriage = useServerFn(updateSessionTriage);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const onActionError = (e: unknown) =>
    setActionError(e instanceof Error ? e.message : "Action failed. Please retry.");
  const [operatorReply, setOperatorReply] = useState("");
  const [newMessageSessionIds, setNewMessageSessionIds] = useState<ReadonlySet<string>>(new Set());
  const seenMessageIds = useRef<Set<string>>(new Set());
  const primedSessionRef = useRef<string | null>(null);

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ["merchant-support-sessions"],
    queryFn: () => listSessions(),
    refetchInterval: 5_000,
  });

  const activeSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0];

  const { data: messages = [], isLoading: msgsLoading } = useQuery({
    queryKey: ["session-messages", activeSession?.id],
    queryFn: () => listMsgs({ data: { sessionId: activeSession.id } }),
    enabled: Boolean(activeSession?.id),
    refetchInterval: 3_000,
  });

  const sendMut = useMutation({
    mutationFn: (content: string) =>
      sendHumanMsg({ data: { sessionId: activeSession.id, content } }),
    onSuccess: () => {
      setActionError(null);
      setOperatorReply("");
      qc.invalidateQueries({ queryKey: ["session-messages", activeSession.id] });
    },
    onError: onActionError,
  });

  const takeoverMut = useMutation({
    mutationFn: (pause: boolean) =>
      toggleTakeover({ data: { sessionId: activeSession.id, pause } }),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: ["merchant-support-sessions"] });
    },
    onError: onActionError,
  });

  const triageMut = useMutation({
    mutationFn: (
      payload: Omit<NonNullable<Parameters<typeof updateTriage>[0]>["data"], "sessionId">,
    ) => updateTriage({ data: { sessionId: activeSession.id, ...payload } }),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: ["merchant-support-sessions"] });
    },
    onError: onActionError,
  });

  // Incoming customer messages: chime once per unseen user message and mark
  // its session with a pulsing indicator until the operator opens it. Both
  // the Realtime event and the polling refetch feed this handler; the
  // seen-set deduplicates so a message never chimes twice.
  const handleIncomingMessages = useCallback(
    (incoming: { id: string; role: string; sessionId: string }[]) => {
      const fresh = findNewUserMessages(seenMessageIds.current, incoming);
      if (fresh.length === 0) return;
      for (const m of fresh) seenMessageIds.current.add(m.id);
      playSupportChime();
      setNewMessageSessionIds((prev) => {
        const next = new Set(prev);
        for (const m of fresh) {
          if (m.sessionId !== activeSession?.id) next.add(m.sessionId);
        }
        return next;
      });
    },
    [activeSession?.id],
  );

  useSupportRealtime({
    onCustomerMessage: (msg) => handleIncomingMessages([msg]),
  });

  // Polling fallback: the messages query refetches every 3s. If the socket
  // is down, new user messages in the open session still chime via this
  // diff. The first load for a session seeds the seen-set silently so
  // history never chimes.
  useEffect(() => {
    if (!activeSession || msgsLoading) return;
    if (primedSessionRef.current !== activeSession.id) {
      for (const m of messages) seenMessageIds.current.add(m.id);
      primedSessionRef.current = activeSession.id;
      return;
    }
    handleIncomingMessages(
      messages.map((m) => ({ id: m.id, role: m.role, sessionId: activeSession.id })),
    );
  }, [messages, activeSession, msgsLoading, handleIncomingMessages]);

  if (sessionsLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading support queue...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Customer Engagement
        </p>
        <h1 className="font-display text-2xl sm:text-3xl">Support Queue & Live Chat</h1>
        <p className="text-sm text-muted-foreground">
          Monitor customer inquiries, take over chat sessions live, and assign triage statuses.
        </p>
        {actionError && (
          <p
            role="alert"
            className="mt-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {actionError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[620px] rounded-2xl border border-border bg-card overflow-hidden">
        {/* Sessions Sidebar */}
        <div className="lg:col-span-4 border-r border-border flex flex-col bg-muted/20">
          <div className="p-4 border-b border-border bg-card/60">
            <h3 className="font-display text-sm font-semibold flex items-center justify-between">
              <span>Active Dialogues</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary font-mono">
                {sessions.length}
              </span>
            </h3>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {sessions.map((s) => {
              const isSelected = s.id === activeSession?.id;
              const isUrgent = s.priority === "urgent";

              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setSelectedSessionId(s.id);
                    setNewMessageSessionIds((prev) => {
                      if (!prev.has(s.id)) return prev;
                      const next = new Set(prev);
                      next.delete(s.id);
                      return next;
                    });
                  }}
                  className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1.5 ${
                    isSelected ? "bg-muted/80" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium">
                      Session {s.id.slice(0, 8)}
                    </span>
                    <span className="flex items-center gap-2">
                      {newMessageSessionIds.has(s.id) && (
                        <span
                          className="relative flex h-2.5 w-2.5"
                          title="New customer message"
                          aria-label="New customer message"
                        >
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase ${
                          isUrgent
                            ? "bg-destructive/10 text-destructive"
                            : s.priority === "high"
                              ? "bg-amber-500/10 text-amber-600"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {s.priority}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      {s.agent_paused ? (
                        <span className="flex items-center gap-1 text-amber-600 font-medium">
                          <UserCheck className="h-3 w-3" /> Live Agent
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-emerald-600 font-medium">
                          <Play className="h-3 w-3" /> AI Active
                        </span>
                      )}
                    </span>
                    <span>
                      {new Date(s.last_message_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </button>
              );
            })}

            {sessions.length === 0 && (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No active conversations yet.
              </div>
            )}
          </div>
        </div>

        {/* Conversation & Triage View */}
        {activeSession ? (
          <div className="lg:col-span-8 flex flex-col bg-card">
            {/* Control Bar */}
            <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-muted/10">
              <div className="flex items-center gap-3">
                <div className="font-mono text-xs font-semibold">
                  Session: {activeSession.id.slice(0, 8)}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={activeSession.priority}
                    onChange={(e) => triageMut.mutate({ priority: e.target.value })}
                    className="rounded border border-border bg-background px-2 py-1 text-xs"
                  >
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent Priority</option>
                  </select>

                  <select
                    value={activeSession.status}
                    onChange={(e) => triageMut.mutate({ status: e.target.value })}
                    className="rounded border border-border bg-background px-2 py-1 text-xs"
                  >
                    <option value="active">Active</option>
                    <option value="human_takeover">Human Takeover</option>
                    <option value="escalated">Escalated</option>
                    <option value="waiting_customer">Waiting Customer</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              {/* Take Over / Resume Toggle */}
              <div>
                {activeSession.agent_paused ? (
                  <button
                    onClick={() => takeoverMut.mutate(false)}
                    disabled={takeoverMut.isPending}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Resume AI Agent</span>
                  </button>
                ) : (
                  <button
                    onClick={() => takeoverMut.mutate(true)}
                    disabled={takeoverMut.isPending}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    <span>Take Over Chat</span>
                  </button>
                )}
              </div>
            </div>

            {/* Messages Transcript */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-muted/5">
              {messages.map((m) => {
                const isUser = m.role === "user";
                const isHumanAgent = m.role === "human_agent";

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isUser ? "items-start" : "items-end"}`}
                  >
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground mb-0.5">
                      {isUser ? (
                        <User className="h-2.5 w-2.5" />
                      ) : (
                        <MessageSquare className="h-2.5 w-2.5" />
                      )}
                      <span className="capitalize">{isHumanAgent ? "Live Staff" : m.role}</span>
                      <span>·</span>
                      <span>
                        {new Date(m.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[80%] rounded-xl px-3.5 py-2.5 leading-relaxed ${
                        isUser
                          ? "bg-muted text-foreground border border-border"
                          : isHumanAgent
                            ? "bg-amber-500/10 text-amber-950 dark:text-amber-100 border border-amber-500/30"
                            : "bg-primary text-primary-foreground"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}

              {msgsLoading && (
                <div className="text-xs text-muted-foreground">Loading dialogue...</div>
              )}
            </div>

            {/* Operator Reply & Staff Notes */}
            <div className="border-t border-border p-3 space-y-3 bg-card">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (operatorReply.trim()) sendMut.mutate(operatorReply.trim());
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder={
                    activeSession.agent_paused
                      ? "Type message to customer as live representative..."
                      : "Tip: Click 'Take Over Chat' to pause the AI before replying"
                  }
                  value={operatorReply}
                  onChange={(e) => setOperatorReply(e.target.value)}
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <button
                  type="submit"
                  disabled={!operatorReply.trim() || sendMut.isPending}
                  className="flex items-center gap-1.5 rounded-xl bg-foreground px-3.5 py-2 text-xs font-medium text-background disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Reply</span>
                </button>
              </form>

              {/* Internal Notes Accordion/Editor */}
              <div className="flex items-center gap-2 pt-1 border-t border-border/50 text-[11px] text-muted-foreground">
                <FileText className="h-3 w-3 shrink-0" />
                <input
                  key={activeSession.id}
                  type="text"
                  placeholder="Private staff handover notes (not visible to customer)..."
                  defaultValue={activeSession.internal_notes ?? ""}
                  onBlur={(e) => triageMut.mutate({ internalNotes: e.target.value })}
                  className="flex-1 bg-transparent focus:outline-none text-foreground font-mono text-[11px]"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-8 flex items-center justify-center p-12 text-sm text-muted-foreground">
            Select a session to begin live moderation.
          </div>
        )}
      </div>
    </div>
  );
}
