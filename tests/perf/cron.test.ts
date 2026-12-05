import { test, expect } from "vitest";
import { performance } from "perf_hooks";

// A mock of supabase Admin

interface BookingRow {
  company_id: string;
  service_id: string;
  scheduled_at: string;
}

interface WaiterRow {
  id: string;
  company_id: string;
  service_id: string;
  customer_email: string;
  notify_token: string;
}

type WaiterPick = Pick<WaiterRow, "id" | "customer_email" | "notify_token">;

/** Chain returned for the bookings table: terminal via gte/maybeSingle, or awaited directly. */
interface MockQueryChain {
  select: (...args: unknown[]) => MockQueryChain;
  eq: (...args: unknown[]) => MockQueryChain;
  gte: (...args: unknown[]) => Promise<{ data: BookingRow[] }>;
  order: (...args: unknown[]) => MockQueryChain;
  limit: (...args: unknown[]) => MockQueryChain;
  in: (...args: unknown[]) => MockQueryChain;
  maybeSingle: (...args: unknown[]) => Promise<{ data: BookingRow[] }>;
  then: (
    onfulfilled: (value: { data: BookingRow[] }) => unknown,
    onrejected?: (reason: unknown) => unknown,
  ) => void;
}

/** Chain returned for waitlist selects: 1-arg order continues the chain,
 *  2-arg order (with options) is the terminal list fetch. */
interface WaitlistSelectChain {
  eq: (...args: unknown[]) => WaitlistSelectChain;
  in: (...args: unknown[]) => WaitlistSelectChain;
  order: {
    (column: string): WaitlistSelectChain;
    (column: string, options: { ascending: boolean }): PromiseLike<{ data: WaiterRow[] }>;
  };
  limit: (...args: unknown[]) => WaitlistSelectChain;
  maybeSingle: (...args: unknown[]) => Promise<{ data: WaiterPick }>;
}

interface WaitlistUpdateChain {
  eq: (...args: unknown[]) => Promise<void>;
  in: (...args: unknown[]) => Promise<void>;
}

interface WaitlistTable {
  select: (...args: unknown[]) => WaitlistSelectChain;
  update: (values: Record<string, unknown>) => WaitlistUpdateChain;
}

interface MockSupabaseDb {
  from: {
    (table: "bookings"): MockQueryChain;
    (table: "waitlist"): WaitlistTable;
  };
}

function createMockSupabase(delay: number) {
  let queryCount = 0;

  // We need to support nested calls like .from().select().eq().eq().eq().order().limit().maybeSingle()
  // and .from().select().in().in().eq().order()

  const createChain = (terminalResult: { data: BookingRow[] }): MockQueryChain => {
    const chain: MockQueryChain = {
      select: () => chain,
      eq: () => chain,
      gte: async () => {
        queryCount++;
        await new Promise((r) => setTimeout(r, delay));
        // return mock cancels
        return {
          data: Array(50).fill({
            company_id: "c1",
            service_id: "s1",
            scheduled_at: new Date().toISOString(),
          }),
        };
      },
      order: () => chain,
      limit: () => chain,
      in: () => chain,
      maybeSingle: async () => {
        queryCount++;
        await new Promise((r) => setTimeout(r, delay));
        return terminalResult;
      },
      then: (
        resolve: (value: { data: BookingRow[] }) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => {
        // Resolve promises directly (for terminal calls like .in() or .update())
        queryCount++;
        new Promise((r) => setTimeout(r, delay)).then(() => resolve(terminalResult)).catch(reject);
      },
    };
    return chain;
  };

  const db: MockSupabaseDb = {
    from: ((table: string) => {
      if (table === "bookings") {
        return createChain({
          data: Array(50).fill({
            company_id: "c1",
            service_id: "s1",
            scheduled_at: new Date().toISOString(),
          }),
        });
      } else if (table === "waitlist") {
        return {
          select: () => {
            const chain: WaitlistSelectChain = {
              eq: () => chain,
              in: () => chain,
              // The runtime order has two branches (chain vs terminal
              // list fetch); a single implementation signature cannot
              // express the overload, so it is asserted to the
              // overloaded type.
              order: ((param: string, options?: { ascending: boolean }) => {
                if (options) {
                  // Optimized approach terminal
                  return {
                    then: (resolve: (value: { data: WaiterRow[] }) => unknown) => {
                      queryCount++;
                      new Promise((r) => setTimeout(r, delay)).then(() =>
                        resolve({
                          data: Array(50)
                            .fill(0)
                            .map((_, i) => ({
                              id: `w${i}`,
                              company_id: "c1",
                              service_id: "s1",
                              customer_email: "test@example.com",
                              notify_token: "tok",
                            })),
                        }),
                      );
                    },
                  };
                }
                return chain; // Sequential approach continues to .limit().maybeSingle()
              }) as unknown as WaitlistSelectChain["order"],
              limit: () => chain,
              maybeSingle: async () => {
                queryCount++;
                await new Promise((r) => setTimeout(r, delay));
                return {
                  data: { id: "w1", customer_email: "test@example.com", notify_token: "tok" },
                };
              },
            };
            return chain;
          },
          update: () => {
            const chain: WaitlistUpdateChain = {
              eq: async () => {
                queryCount++;
                await new Promise((r) => setTimeout(r, delay));
              },
              in: async () => {
                queryCount++;
                await new Promise((r) => setTimeout(r, delay));
              },
            };
            return chain;
          },
        };
      }
    }) as unknown as MockSupabaseDb["from"],
  };
  return { db, getQueryCount: () => queryCount };
}

const sendMock = async () => {
  await new Promise((r) => setTimeout(r, 10)); // simulated 10ms delay for sending email
};

test("Cron Waitlist Promotion Performance", async () => {
  // Test sequential approach
  const { db: dbSeq, getQueryCount: getQueryCountSeq } = createMockSupabase(5); // 5ms per DB query

  const startSeq = performance.now();
  const cancelsSeqObj = await dbSeq
    .from("bookings")
    .select("*")
    .eq("status", "cancelled")
    .gte("updated_at", "since");
  const cancelsSeq = cancelsSeqObj.data;
  for (const c of cancelsSeq ?? []) {
    const waiterObj = await dbSeq
      .from("waitlist")
      .select("*")
      .eq("company_id", c.company_id)
      .eq("service_id", c.service_id)
      .eq("status", "waiting")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    const waiter = waiterObj.data;
    if (!waiter) continue;
    await sendMock();
    await dbSeq.from("waitlist").update({ status: "notified" }).eq("id", waiter.id);
  }
  const endSeq = performance.now();
  const seqTime = endSeq - startSeq;
  const seqQueries = getQueryCountSeq();

  // Test optimized approach
  const { db: dbOpt, getQueryCount: getQueryCountOpt } = createMockSupabase(5);

  const startOpt = performance.now();
  const cancelsOptObj = await dbOpt
    .from("bookings")
    .select("*")
    .eq("status", "cancelled")
    .gte("updated_at", "since");
  const cancelsOpt = cancelsOptObj.data;
  if (cancelsOpt && cancelsOpt.length > 0) {
    const cancelGroups = new Map<string, number>();
    const serviceIds = new Set<string>();
    const companyIds = new Set<string>();

    for (const c of cancelsOpt) {
      if (!c.service_id) continue;
      const key = `${c.company_id}_${c.service_id}`;
      cancelGroups.set(key, (cancelGroups.get(key) || 0) + 1);
      companyIds.add(c.company_id);
      serviceIds.add(c.service_id);
    }

    if (serviceIds.size > 0) {
      const waitersObj = await dbOpt
        .from("waitlist")
        .select("*")
        .in("company_id", Array.from(companyIds))
        .in("service_id", Array.from(serviceIds))
        .eq("status", "waiting")
        .order("created_at", { ascending: true });
      const waiters = waitersObj.data;

      const waitersToNotify: WaiterRow[] = [];
      const waiterGroups = new Map<string, WaiterRow[]>();
      for (const w of waiters ?? []) {
        const key = `${w.company_id}_${w.service_id}`;
        if (!waiterGroups.has(key)) waiterGroups.set(key, []);
        waiterGroups.get(key)!.push(w);
      }

      for (const [key, count] of cancelGroups.entries()) {
        const ws = waiterGroups.get(key) || [];
        waitersToNotify.push(...ws.slice(0, count));
      }

      if (waitersToNotify.length > 0) {
        await Promise.allSettled(
          waitersToNotify.map(async (waiter) => {
            await sendMock();
          }),
        );

        const waiterIds = waitersToNotify.map((w) => w.id);
        for (let i = 0; i < waiterIds.length; i += 500) {
          await dbOpt
            .from("waitlist")
            .update({ status: "notified" })
            .in("id", waiterIds.slice(i, i + 500));
        }
      }
    }
  }
  const endOpt = performance.now();
  const optTime = endOpt - startOpt;
  const optQueries = getQueryCountOpt();

  console.log(`Sequential: ${seqTime.toFixed(2)}ms, Queries: ${seqQueries}`);
  console.log(`Optimized: ${optTime.toFixed(2)}ms, Queries: ${optQueries}`);

  expect(optTime).toBeLessThan(seqTime);
  expect(optQueries).toBeLessThan(seqQueries);
});
