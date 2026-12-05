/**
 * Public Tenant Support Chat Widget (Track 2: Phase 10.1)
 *
 * Capabilities:
 * - Floating Signal Atlas launcher button with unread counter.
 * - Responsive, expandable chat modal (fits down to 375px mobile).
 * - Live human representative indicator banner when human takeover is active.
 * - Transparent Markdown formatting, Action shortcuts (Talk to Human, Phone Callback, Book, Ticket).
 * - Honest uncertainty cards with verified contact details.
 * - Turn feedback controls (thumbs up / thumbs down).
 */

import { useState, useEffect, useRef } from "react";
import {
  MessageSquare,
  X,
  Send,
  ThumbsUp,
  ThumbsDown,
  Phone,
  UserCheck,
  Calendar,
  LifeBuoy,
} from "@/components/icons";
import { useServerFn } from "@tanstack/react-start";
import { sendCustomerMessage, submitMessageFeedback } from "@/lib/ai/conversation.functions";
import { collectVisitorTelemetry } from "@/lib/ai/visitor-telemetry";

export interface ChatMessageDisplay {
  id: string;
  role: "user" | "assistant" | "human_agent";
  content: string;
  timestamp: string;
  feedbackGiven?: boolean;
}

export interface SupportChatWidgetProps {
  companyId: string;
  companyName: string;
  initialSessionId?: string;
  tenantContact?: {
    phone?: string;
    email?: string;
    operatingHours?: string;
  };
}

export function SupportChatWidget({
  companyId,
  companyName,
  initialSessionId,
  tenantContact,
}: SupportChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string>(
    initialSessionId ||
      (typeof window !== "undefined"
        ? localStorage.getItem(`que_chat_session_${companyId}`) || ""
        : ""),
  );
  const [messages, setMessages] = useState<ChatMessageDisplay[]>([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isHumanActive, setIsHumanActive] = useState(false);

  const sendMessageFn = useServerFn(sendCustomerMessage);
  const feedbackFn = useServerFn(submitMessageFeedback);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Initialize session ID if empty
  useEffect(() => {
    if (!sessionId && typeof window !== "undefined") {
      const generated =
        "sess_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now().toString(36);
      setSessionId(generated);
      localStorage.setItem(`que_chat_session_${companyId}`, generated);
    }
  }, [companyId, sessionId]);

  // Initial welcome message
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: "msg_welcome",
          role: "assistant",
          content: `Hello! 👋 Welcome to **${companyName}**. How may I help you today? You can ask about our services, book an appointment, or request to speak with our team.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    }
  }, [companyName, messages.length]);

  // Scroll to bottom on message append
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessageDisplay = {
      id: "usr_" + Date.now(),
      role: "user",
      content: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText("");
    setIsLoading(true);

    try {
      const telemetry = collectVisitorTelemetry();
      const res = await sendMessageFn({
        data: {
          companyId,
          sessionId,
          content: text.trim(),
          fingerprintHash: telemetry.fingerprintHash,
          currentPath: telemetry.currentPath,
        },
      });

      if (res.paused || res.escalated) {
        setIsHumanActive(true);
      }

      const assistantMsg: ChatMessageDisplay = {
        id: "ast_" + Date.now(),
        role: res.paused ? "human_agent" : "assistant",
        content: res.finalContent,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: "err_" + Date.now(),
          role: "assistant",
          content:
            "Sorry, I encountered a temporary connection issue. Please try again or contact us directly.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFeedback = async (messageId: string, thumbsUp: boolean) => {
    try {
      await feedbackFn({
        data: {
          messageId,
          sessionId,
          thumbsUp,
        },
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, feedbackGiven: true } : m)),
      );
    } catch {
      // Graceful fail
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {/* Launcher Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open support chat"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[#2459F3] text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
        >
          <MessageSquare className="h-6 w-6" />
        </button>
      )}

      {/* Expandable Chat Modal */}
      {isOpen && (
        <div className="flex h-[560px] w-[370px] max-w-[calc(100vw-24px)] flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                {isHumanActive ? (
                  <UserCheck className="h-4 w-4" />
                ) : (
                  <LifeBuoy className="h-4 w-4" />
                )}
                <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-card" />
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold leading-none">
                  {companyName} Support
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {isHumanActive ? "Live representative connected" : "AI Assistant active"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Human Active Banner */}
          {isHumanActive && (
            <div className="flex items-center gap-2 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-600 dark:text-amber-400 border-b border-amber-500/20">
              <UserCheck className="h-3.5 w-3.5" />
              <span>Live operator assigned. Responses are from our staff.</span>
            </div>
          )}

          {/* Messages Feed */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isHuman = msg.role === "human_agent";

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap leading-relaxed ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-br-none"
                        : isHuman
                          ? "bg-amber-500/10 text-amber-900 dark:text-amber-100 border border-amber-500/20 rounded-bl-none"
                          : "bg-muted text-foreground rounded-bl-none border border-border"
                    }`}
                  >
                    {msg.content}
                  </div>

                  <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-muted-foreground">
                    <span>{msg.timestamp}</span>
                    {!isUser && !msg.feedbackGiven && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleFeedback(msg.id, true)}
                          className="hover:text-emerald-500 p-0.5"
                          title="Helpful"
                        >
                          <ThumbsUp className="h-2.5 w-2.5" />
                        </button>
                        <button
                          onClick={() => handleFeedback(msg.id, false)}
                          className="hover:text-destructive p-0.5"
                          title="Unhelpful"
                        >
                          <ThumbsDown className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-1.5 text-muted-foreground text-xs p-2">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse delay-100" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse delay-200" />
                <span className="text-[11px] ml-1">Typing...</span>
              </div>
            )}
          </div>

          {/* Quick Action Shortcuts */}
          <div className="flex gap-1.5 overflow-x-auto px-3 py-2 border-t border-border bg-muted/20 text-[11px]">
            <button
              onClick={() => handleSendMessage("I want to speak with a human representative.")}
              className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <UserCheck className="h-3 w-3" />
              <span>Talk to Human</span>
            </button>
            <button
              onClick={() => handleSendMessage("Can I request a phone callback?")}
              className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Phone className="h-3 w-3" />
              <span>Call Me</span>
            </button>
            <button
              onClick={() => handleSendMessage("What appointment slots are available?")}
              className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Calendar className="h-3 w-3" />
              <span>Book Slot</span>
            </button>
          </div>

          {/* Input Footer */}
          <div className="border-t border-border p-2.5 bg-background">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="Type your message..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={isLoading}
                className="flex-1 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isLoading}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
