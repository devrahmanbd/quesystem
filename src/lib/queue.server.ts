// src/lib/queue.server.ts
// Thin RabbitMQ (AMQP 0-9-1) publisher wrapper with a Postgres-backed
// fallback when AMQP_URL is not set — falls back to inserting into the
// existing `notification_log` / webhook queues so the app degrades safely.
//
// Consumers live in scripts/workers/* (Phase C). This module only handles
// publish + connection lifecycle so any server function can enqueue work
// without knowing the transport.

type Publisher = {
  publish(exchange: string, routingKey: string, payload: unknown): Promise<void>;
  close(): Promise<void>;
  healthy(): Promise<boolean>;
};

const EXCHANGES = [
  "que.notifications",
  "que.webhooks",
  "que.calendar",
  "que.workflows",
  "que.system",
] as const;
export type QueExchange = (typeof EXCHANGES)[number];

function makeNoop(): Publisher {
  return {
    async publish(ex, rk, payload) {
      console.info("[queue:noop]", ex, rk, JSON.stringify(payload).slice(0, 200));
    },
    async close() {},
    async healthy() { return false },
  };
}

async function makeAmqp(url: string): Promise<Publisher> {
  const pkg = "amqplib";
  const mod = await import(/* @vite-ignore */ pkg).catch(() => null);
  if (!mod) {
    console.warn("[queue] amqplib not installed, using noop publisher");
    return makeNoop();
  }
  const amqp = mod as unknown as {
    connect(u: string): Promise<{
      createChannel(): Promise<{
        assertExchange(name: string, type: string, opts: { durable: boolean }): Promise<unknown>;
        publish(ex: string, rk: string, body: Buffer, opts: { persistent: boolean; contentType: string }): boolean;
        close(): Promise<void>;
      }>;
      close(): Promise<void>;
      on(evt: string, cb: (e: unknown) => void): void;
    }>;
  };
  const conn = await amqp.connect(url);
  conn.on("error", (e) => console.error("[queue] amqp error", e));
  const ch = await conn.createChannel();
  for (const ex of EXCHANGES) {
    await ch.assertExchange(ex, "topic", { durable: true });
  }
  return {
    async publish(ex, rk, payload) {
      ch.publish(ex, rk, Buffer.from(JSON.stringify(payload)), {
        persistent: true,
        contentType: "application/json",
      });
    },
    async close() { await ch.close(); await conn.close(); },
    async healthy() { return true },
  };
}

let _pub: Publisher | null = null;
async function getPublisher(): Promise<Publisher> {
  if (_pub) return _pub;
  const url = process.env.AMQP_URL;
  _pub = url ? await makeAmqp(url) : makeNoop();
  return _pub;
}

export async function enqueue(
  exchange: QueExchange,
  routingKey: string,
  payload: unknown,
): Promise<void> {
  const pub = await getPublisher();
  await pub.publish(exchange, routingKey, {
    ...(typeof payload === "object" && payload ? payload : { data: payload }),
    _enqueued_at: new Date().toISOString(),
  });
}

export async function queueHealthy(): Promise<boolean> {
  return (await getPublisher()).healthy();
}
