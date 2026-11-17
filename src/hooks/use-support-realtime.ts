import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface IncomingSupportMessage {
  id: string;
  role: string;
  sessionId: string;
}

/**
 * WebSocket live feed for the merchant support queue (TODO 10.2).
 *
 * Subscribes to postgres_changes on conversation_messages (INSERT) and
 * conversation_sessions (UPDATE). Both tables are in the supabase_realtime
 * publication and carry tenant-member RLS policies, so an authenticated
 * operator receives only their own company's rows. The callback receives
 * every inserted message; the caller decides what alerts (customer messages
 * only). The polling refetch intervals in the page stay as a fallback.
 */
export function useSupportRealtime(opts: {
  onCustomerMessage: (msg: IncomingSupportMessage) => void;
  sessionsKey?: readonly unknown[];
  messagesKeyPrefix?: readonly unknown[];
}): void {
  const qc = useQueryClient();
  const callbackRef = useRef(opts.onCustomerMessage);
  callbackRef.current = opts.onCustomerMessage;
  // Keys are static per surface (merchant queue vs admin console); read them
  // from a ref so inline array literals never resubscribe the channels.
  const keysRef = useRef({
    sessionsKey: opts.sessionsKey ?? ["merchant-support-sessions"],
    messagesKeyPrefix: opts.messagesKeyPrefix ?? ["session-messages"],
  });
  keysRef.current = {
    sessionsKey: opts.sessionsKey ?? ["merchant-support-sessions"],
    messagesKeyPrefix: opts.messagesKeyPrefix ?? ["session-messages"],
  };

  useEffect(() => {
    const messagesChannel = supabase
      .channel("rt:support-queue:conversation_messages")
      .on(
        "postgres_changes" as never,
        { event: "INSERT", schema: "public", table: "conversation_messages" } as never,
        ((payload: { new: Record<string, unknown> }) => {
          const row = payload.new ?? {};
          const id = row.id;
          const role = row.role;
          const sessionId = row.session_id;
          qc.invalidateQueries({ queryKey: keysRef.current.sessionsKey as unknown[] });
          if (typeof sessionId === "string") {
            qc.invalidateQueries({
              queryKey: [...keysRef.current.messagesKeyPrefix, sessionId] as unknown[],
            });
          }
          if (typeof id === "string" && typeof role === "string" && typeof sessionId === "string") {
            callbackRef.current({ id, role, sessionId });
          }
        }) as never,
      )
      .subscribe();

    const sessionsChannel = supabase
      .channel("rt:support-queue:conversation_sessions")
      .on(
        "postgres_changes" as never,
        { event: "UPDATE", schema: "public", table: "conversation_sessions" } as never,
        (() => {
          qc.invalidateQueries({ queryKey: keysRef.current.sessionsKey as unknown[] });
        }) as never,
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(messagesChannel);
      void supabase.removeChannel(sessionsChannel);
    };
  }, [qc]);
}
