/**
 * Super Admin Support AI Moderation Panel (Track 2: Phase 10.3)
 *
 * Provides platform owners at /root with:
 * - Cross-tenant conversation session list with search, status & priority filters.
 * - Live transcript inspector with token & reward metrics.
 * - Immediate human takeover switch (pause AI / resume AI).
 * - Operator reply console (inject human_agent responses).
 * - Triage manager (priority, status, internal staff notes).
 * - One-click "Download RLHF Training Dataset (.jsonl)" trigger to download fine-tuning JSONL pairs.
 * - Live stats strip: token consumption, average assistant latency, satisfaction rate.
 * - Coordination notes log: append-only audit_log entries per session.
 * - Realtime chime + unread pulses ride the console-level subscription;
 *   the console passes the shared state down as props.
 */

import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  MessageSquare,
  UserCheck,
  Play,
  Pause,
  Send,
  Clock,
  FileText,
  User,
  Download,
  Building2,
  Sparkles,
} from "@/components/icons";
import {
  listAdminSupportSessions,
  listAdminSessionMessages,
  getSupportModerationStats,
  listSupportNotes,
  addSupportNote,
  sendHumanAgentMessage,
  toggleHumanTakeover,
  updateSessionTriage,
} from "@/lib/ai/conversation.functions";
import { exportRlhfDataset } from "@/lib/ai/dataset-exporter.server";

const EMPTY_SET: ReadonlySet<string> = new Set();
const noop = () => {};

export interface SupportModerationPanelProps {
  newMessageSessionIds?: ReadonlySet<string>;
  onSessionOpened?: (sessionId: string) => void;
  onIncomingMessages?: (msgs: { id: string; role: string; sessionId: string }[]) => void;
  seedSeenMessages?: (ids: string[]) => void;
  onActiveSessionChange?: (sessionId: string | null) => void;
}

export function SupportModerationPanel(props: SupportModerationPanelProps) {
  const {
    newMessageSessionIds = EMPTY_SET,
    onSessionOpened = noop,
    onIncomingMessages = noop,
    seedSeenMessages = noop,
    onActiveSessionChange = noop,
  } = props;
  const qc = useQueryClient();
  const listSessions = useServerFn(listAdminSupportSessions);
  const listMsgs = useServerFn(listAdminSessionMessages);
  const sendHumanMsg = useServerFn(sendHumanAgentMessage);
  const toggleTakeover = useServerFn(toggleHumanTakeover);
  const updateTriage = useServerFn(updateSessionTriage);
  const exportDataset = useServerFn(exportRlhfDataset);
  const statsFn = useServerFn(getSupportModerationStats);
  const listNotes = useServerFn(listSupportNotes);
  const addNote = useServerFn(addSupportNote);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [operatorReply, setOperatorReply] = useState("");
  const [internalNoteDraft, setInternalNoteDraft] = useState("");
  const [filterTenant, setFilterTenant] = useState("");
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const primedSessionRef = useRef<string | null>(null);

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ["admin-support-sessions"],
    queryFn: () => listSessions(),
    refetchInterval: 5_000,
  });

  const filteredSessions = sessions.filter((s) => {
    if (!filterTenant) return true;
    const q = filterTenant.toLowerCase();
    const tenantName = s.companies?.name?.toLowerCase() || "";
    const tenantSlug = s.companies?.slug?.toLowerCase() || "";
    return tenantName.includes(q) || tenantSlug.includes(q) || s.id.toLowerCase().includes(q);
  });

  const activeSession =
    filteredSessions.find((s) => s.id === selectedSessionId) || filteredSessions[0] || null;

  const { data: messages = [], isLoading: msgsLoading } = useQuery({
    queryKey: ["admin-session-messages", activeSession?.id],
    queryFn: () => listMsgs({ data: { sessionId: activeSession.id } }),
    enabled: Boolean(activeSession?.id),
    refetchInterval: 3_000,
  });

  const sendReplyMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!activeSession?.id) return;
      return sendHumanMsg({
        data: {
          sessionId: activeSession.id,
          content: text,
        },
      });
    },
    onSuccess: () => {
      setOperatorReply("");
      qc.invalidateQueries({ queryKey: ["admin-session-messages", activeSession?.id] });
      qc.invalidateQueries({ queryKey: ["admin-support-sessions"] });
    },
  });

  const toggleTakeoverMutation = useMutation({
    mutationFn: async (pause: boolean) => {
      if (!activeSession?.id) return;
      return toggleTakeover({
        data: {
          sessionId: activeSession.id,
          pause,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-support-sessions"] });
    },
  });

  const updateTriageMutation = useMutation({
    mutationFn: async (payload: {
      priority?: "low" | "medium" | "high" | "urgent";
      status?:
        "active" | "human_takeover" | "escalated" | "waiting_customer" | "resolved" | "closed";
      internalNotes?: string;
    }) => {
      if (!activeSession?.id) return;
      return updateTriage({
        data: {
          sessionId: activeSession.id,
          ...payload,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-support-sessions"] });
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      return exportDataset({
        data: {
          minReward: 0.0,
          limit: 500,
        },
      });
    },
    onSuccess: (data) => {
      const blob = new Blob([data.jsonl], { type: "application/x-jsonlines;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `rlhf_alignment_dataset_${new Date().toISOString().slice(0, 10)}.jsonl`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportNotice(`Exported ${data.count} alignment pairs successfully!`);
      setTimeout(() => setExportNotice(null), 5000);
    },
  });

  const { data: stats } = useQuery({
    queryKey: ["admin-support-stats"],
    queryFn: () => statsFn(),
    refetchInterval: 30_000,
  });

  const { data: notes = [] } = useQuery({
    queryKey: ["admin-support-notes", activeSession?.id],
    queryFn: () => listNotes({ data: { sessionId: activeSession.id } }),
    enabled: Boolean(activeSession?.id),
    refetchInterval: 5_000,
  });

  const addNoteMutation = useMutation({
    mutationFn: async (note: string) => {
      if (!activeSession?.id) return;
      return addNote({ data: { sessionId: activeSession.id, note } });
    },
    onSuccess: () => {
      setNoteDraft("");
      qc.invalidateQueries({ queryKey: ["admin-support-notes", activeSession?.id] });
    },
  });

  useEffect(() => {
    onActiveSessionChange(activeSession?.id ?? null);
  }, [activeSession?.id, onActiveSessionChange]);

  // Polling fallback for the chime/pulse path: if the console socket is
  // down, new user messages in the open session still alert via this
  // diff. First load seeds the shared seen-set silently so history
  // never chimes; the console handler deduplicates against Realtime.
  useEffect(() => {
    if (!activeSession || msgsLoading) return;
    if (primedSessionRef.current !== activeSession.id) {
      seedSeenMessages(messages.map((m) => m.id));
      primedSessionRef.current = activeSession.id;
      return;
    }
    onIncomingMessages(
      messages.map((m) => ({ id: m.id, role: m.role, sessionId: activeSession.id })),
    );
  }, [messages, activeSession, msgsLoading, onIncomingMessages, seedSeenMessages]);

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorReply.trim() || sendReplyMutation.isPending) return;
    sendReplyMutation.mutate(operatorReply);
  };

  const handleSaveNotes = () => {
    if (!activeSession?.id) return;
    updateTriageMutation.mutate({ internalNotes: internalNoteDraft });
  };

  return (
    <div className="space-y-6">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-primary" />
            Support AI Moderation Console
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor, moderate, and intervene in live AI customer support sessions across all
            platform tenants.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {exportNotice && (
            <span className="text-xs font-medium text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
              {exportNotice}
            </span>
          )}
          <button
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/80 transition-colors"
          >
            <Download className="w-4 h-4" />
            {exportMutation.isPending ? "Exporting..." : "Download RLHF Training Dataset (.jsonl)"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Tokens used
          </p>
          <p className="mt-1 text-xl font-semibold text-foreground">
            {stats ? String(stats.totalTokens) : "…"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {stats?.messagesCapped ? "latest 5,000 messages" : "all messages"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Avg assistant latency
          </p>
          <p className="mt-1 text-xl font-semibold text-foreground">
            {stats?.avgLatencyMs == null ? "—" : `${stats.avgLatencyMs.toFixed(0)} ms`}
          </p>
          <p className="text-[11px] text-muted-foreground">assistant replies only</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Satisfaction rate
          </p>
          <p className="mt-1 text-xl font-semibold text-foreground">
            {stats?.satisfactionAvg == null ? "—" : `${stats.satisfactionAvg.toFixed(1)} / 5`}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {stats ? `${stats.ratedSessions} rated sessions` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Cross-tenant Session Directory */}
        <div className="lg:col-span-4 rounded-xl border border-border bg-card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Global Sessions</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
              {filteredSessions.length} active
            </span>
          </div>

          <div>
            <input
              type="text"
              placeholder="Filter by tenant or session ID..."
              value={filterTenant}
              onChange={(e) => setFilterTenant(e.target.value)}
              className="w-full text-xs rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {sessionsLoading ? (
              <div className="p-4 text-center text-xs text-muted-foreground">Loading sessions…</div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                No sessions found.
              </div>
            ) : (
              filteredSessions.map((s) => {
                const isSelected = activeSession?.id === s.id;
                const tenantName = s.companies?.name || "Platform Tenant";

                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setSelectedSessionId(s.id);
                      setInternalNoteDraft(s.internal_notes || "");
                      onSessionOpened(s.id);
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      isSelected
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "border-border/60 hover:border-border bg-background/50 hover:bg-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-foreground flex items-center gap-1.5 truncate">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{tenantName}</span>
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
                          className={`px-1.5 py-0.5 text-[10px] font-semibold rounded uppercase ${
                            s.priority === "urgent"
                              ? "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                              : s.priority === "high"
                                ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                                : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {s.priority}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <div className="flex items-center gap-1.5 truncate">
                        <Clock className="w-3 h-3" />
                        <span>
                          {new Date(s.last_message_at || s.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span>•</span>
                        <span>{s.turn_count} turns</span>
                      </div>

                      {s.agent_paused ? (
                        <span className="text-[10px] font-medium text-amber-500 flex items-center gap-1">
                          <Pause className="w-3 h-3" /> Paused
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-emerald-500 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> AI Active
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Live Transcript Inspector & Triage Intervention */}
        <div className="lg:col-span-8 space-y-4">
          {activeSession ? (
            <>
              {/* Session Control Header */}
              <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground text-sm">
                      {activeSession.companies?.name || "Support Session"}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      ({activeSession.id.slice(0, 8)})
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Tenant ID: {activeSession.company_id} • Status:{" "}
                    <span className="capitalize">{activeSession.status}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleTakeoverMutation.mutate(!activeSession.agent_paused)}
                    disabled={toggleTakeoverMutation.isPending}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      activeSession.agent_paused
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-amber-600 hover:bg-amber-700 text-white"
                    }`}
                  >
                    {activeSession.agent_paused ? (
                      <>
                        <Play className="w-3.5 h-3.5" /> Resume AI Agent
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" /> Intervene & Pause AI
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Message Transcript & Triage Panel */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Conversation Dialogue Transcript (2 cols) */}
                <div className="md:col-span-2 rounded-xl border border-border bg-card p-4 flex flex-col h-[520px]">
                  <div className="flex items-center justify-between pb-3 border-b border-border/60 text-xs font-semibold text-foreground">
                    <span>Live Dialogue Feed</span>
                    {activeSession.agent_paused && (
                      <span className="text-amber-500 font-medium flex items-center gap-1 text-[11px]">
                        <UserCheck className="w-3.5 h-3.5" /> Human Takeover Active
                      </span>
                    )}
                  </div>

                  {/* Messages Scroll Area */}
                  <div className="flex-1 overflow-y-auto space-y-3 py-3 pr-1">
                    {msgsLoading ? (
                      <div className="text-center text-xs text-muted-foreground p-6">
                        Loading transcript…
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="text-center text-xs text-muted-foreground p-6">
                        No messages in session.
                      </div>
                    ) : (
                      messages.map((m) => {
                        const isUser = m.role === "user";
                        const isAgent = m.role === "assistant";
                        const isHuman = m.role === "human_agent";

                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col text-xs ${
                              isUser ? "items-start" : "items-end"
                            }`}
                          >
                            <div className="flex items-center gap-1 mb-1 text-[10px] text-muted-foreground font-medium">
                              {isUser && <User className="w-3 h-3" />}
                              {isAgent && <Sparkles className="w-3 h-3 text-primary" />}
                              {isHuman && <UserCheck className="w-3 h-3 text-amber-500" />}
                              <span className="capitalize">{m.role.replace("_", " ")}</span>
                              <span>•</span>
                              <span>
                                {new Date(m.created_at).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </span>
                              {m.reward_score !== null && m.reward_score !== undefined && (
                                <span
                                  className={`px-1 rounded text-[9px] ${m.reward_score > 0 ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"}`}
                                >
                                  R: {m.reward_score > 0 ? `+${m.reward_score}` : m.reward_score}
                                </span>
                              )}
                            </div>

                            <div
                              className={`p-3 rounded-xl max-w-[85%] leading-relaxed ${
                                isUser
                                  ? "bg-accent text-accent-foreground rounded-tl-sm"
                                  : isHuman
                                    ? "bg-amber-500/15 border border-amber-500/30 text-foreground rounded-tr-sm"
                                    : "bg-primary text-primary-foreground rounded-tr-sm"
                              }`}
                            >
                              {m.content}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Operator Reply Input */}
                  <form
                    onSubmit={handleSendReply}
                    className="pt-3 border-t border-border/60 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      placeholder={
                        activeSession.agent_paused
                          ? "Type response as human operator..."
                          : "Take over or pause AI to message customer directly..."
                      }
                      value={operatorReply}
                      onChange={(e) => setOperatorReply(e.target.value)}
                      className="flex-1 text-xs rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="submit"
                      disabled={!operatorReply.trim() || sendReplyMutation.isPending}
                      className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>

                {/* Triage & Staff Notes (1 col) */}
                <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Session Triage
                    </h4>

                    {/* Priority Selector */}
                    <div>
                      <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                        Triage Priority
                      </label>
                      <select
                        value={activeSession.priority || "medium"}
                        onChange={(e) =>
                          updateTriageMutation.mutate({
                            priority: e.target.value as "low" | "medium" | "high" | "urgent",
                          })
                        }
                        className="w-full text-xs rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>

                    {/* Status Selector */}
                    <div>
                      <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                        Lifecycle Status
                      </label>
                      <select
                        value={activeSession.status || "active"}
                        onChange={(e) =>
                          updateTriageMutation.mutate({
                            status: e.target.value as
                              | "active"
                              | "human_takeover"
                              | "escalated"
                              | "waiting_customer"
                              | "resolved"
                              | "closed",
                          })
                        }
                        className="w-full text-xs rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
                      >
                        <option value="active">Active</option>
                        <option value="human_takeover">Human Takeover</option>
                        <option value="waiting_customer">Waiting on Customer</option>
                        <option value="escalated">Escalated</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>

                    {/* Internal Staff Notes */}
                    <div>
                      <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                        Internal Staff Notes
                      </label>
                      <textarea
                        rows={6}
                        placeholder="Internal comments, escalation context, or agent behavioral notes..."
                        value={internalNoteDraft}
                        onChange={(e) => setInternalNoteDraft(e.target.value)}
                        className="w-full text-xs rounded-lg border border-border bg-background p-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleSaveNotes}
                    disabled={updateTriageMutation.isPending}
                    className="w-full py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/80 transition-colors"
                  >
                    Save Internal Notes
                  </button>

                  <div className="pt-3 border-t border-border/50 space-y-2">
                    <h4 className="text-xs font-semibold text-foreground">Coordination log</h4>
                    {notes.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        No coordination notes yet.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                        {notes.map((n) => (
                          <li key={n.id} className="text-[11px] leading-relaxed">
                            <span className="text-foreground">{n.note}</span>{" "}
                            <span className="text-muted-foreground">
                              —{" "}
                              {n.authorId
                                ? `operator ${String(n.authorId).slice(0, 8)}`
                                : "operator"}{" "}
                              · {new Date(n.createdAt).toLocaleString()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (noteDraft.trim()) addNoteMutation.mutate(noteDraft.trim());
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Add a coordination note for the team..."
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="submit"
                        disabled={!noteDraft.trim() || addNoteMutation.isPending}
                        className="rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-semibold text-background disabled:opacity-50"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-border bg-card p-12 text-center text-muted-foreground text-xs">
              Select a support session from the directory to inspect transcripts and manage triage.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
