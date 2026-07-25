#!/usr/bin/env node
/**
 * scripts/workers/webhooks.worker.mjs
 * Consumes que.webhooks.outbound.# and POSTs each delivery to
 * /api/public/webhooks.deliver on the app.
 */
import amqp from "amqplib";

const { AMQP_URL, APP_BASE_URL = "http://127.0.0.1:3000",
        NOTIFICATIONS_CRON_SECRET: SECRET,
        QUEUE_PREFETCH = "8" } = process.env;
if (!AMQP_URL || !SECRET) {
  console.error("AMQP_URL and NOTIFICATIONS_CRON_SECRET required"); process.exit(1);
}

const EX = "que.webhooks", Q = "que.webhooks.workers", DLX = "que.dlx";
const conn = await amqp.connect(AMQP_URL);
conn.on("error", (e) => console.error("[amqp]", e));
const ch = await conn.createChannel();
await ch.prefetch(parseInt(QUEUE_PREFETCH, 10));
await ch.assertExchange(DLX, "topic", { durable: true });
await ch.assertExchange(EX, "topic", { durable: true });
await ch.assertQueue(Q, { durable: true, deadLetterExchange: DLX, deadLetterRoutingKey: "webhooks.dead" });
await ch.bindQueue(Q, EX, "outbound.#");

console.log("[worker] consuming", Q);
ch.consume(Q, async (msg) => {
  if (!msg) return;
  try {
    const payload = JSON.parse(msg.content.toString());
    const res = await fetch(`${APP_BASE_URL}/api/public/webhooks.deliver`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
      body: JSON.stringify(payload),
    });
    if (!res.ok && res.status >= 500) throw new Error(`app ${res.status}`);
    ch.ack(msg);
  } catch (e) {
    console.error("[worker]", e);
    ch.nack(msg, false, !msg.fields.redelivered);
  }
});
