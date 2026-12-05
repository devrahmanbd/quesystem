import { test, expect } from "vitest";
import { performance } from "perf_hooks";

// A mock of supabase Admin
function createMockSupabase(delay: number) {
  let queryCount = 0;

  // We need to support nested calls like .from().select().eq().eq().eq().order().limit().maybeSingle()
  // and .from().select().in().in().eq().order()

  const createChain = (terminalResult: any) => {
    const chain: any = {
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
      then: (resolve: any, reject: any) => {
        // Resolve promises directly (for terminal calls like .in() or .update())
        queryCount++;
        new Promise((r) => setTimeout(r, delay)).then(() => resolve(terminalResult)).catch(reject);
      },
    };
    return chain;
  };

  const db = {
    from: (table: string) => {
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
            const chain: any = {
              eq: () => chain,
              in: () => chain,
              order: (param: any, options?: any) => {
                if (options) {
                  // Optimized approach terminal
                  return {
                    then: (resolve: any) => {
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
              },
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
            const chain: any = {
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
    },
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
  const cancelsSeq = (cancelsSeqObj as any).data;
  for (const c of cancelsSeq ?? []) {
    const waiterObj = await (dbSeq as any)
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
    await (dbSeq as any).from("waitlist").update({ status: "notified" }).eq("id", waiter.id);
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
  const cancelsOpt = (cancelsOptObj as any).data;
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
      const waitersObj = await (dbOpt as any)
        .from("waitlist")
        .select("*")
        .in("company_id", Array.from(companyIds))
        .in("service_id", Array.from(serviceIds))
        .eq("status", "waiting")
        .order("created_at", { ascending: true });
      const waiters = waitersObj.data;

      const waitersToNotify: any[] = [];
      const waiterGroups = new Map<string, any[]>();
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
          await (dbOpt as any)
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
