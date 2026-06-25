import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Subscribe to postgres changes on a table and invalidate a TanStack Query key
 * whenever a row changes. Pairs with the canonical loader + useSuspenseQuery
 * pattern so the UI refetches automatically.
 *
 * Requires the table to be in the `supabase_realtime` publication.
 */
export function useRealtime(
  table: string,
  queryKey: readonly unknown[],
  opts: { schema?: string; filter?: string; event?: "*" | "INSERT" | "UPDATE" | "DELETE" } = {},
) {
  const qc = useQueryClient();
  const schema = opts.schema ?? "public";
  const event = opts.event ?? "*";
  const filter = opts.filter;
  const keySig = JSON.stringify(queryKey);

  useEffect(() => {
    const channel = supabase
      .channel(`rt:${schema}:${table}:${keySig}`)
      .on(
        // @ts-expect-error - postgres_changes event name is a literal
        "postgres_changes",
        { event, schema, table, ...(filter ? { filter } : {}) },
        () => {
          qc.invalidateQueries({ queryKey: queryKey as unknown[] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [table, schema, event, filter, keySig, qc, queryKey]);
}
