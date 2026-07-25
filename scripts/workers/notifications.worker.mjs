#!/usr/bin/env node
/**
 * scripts/workers/notifications.worker.mjs
 *
 * Consumes que.notifications.* and dispatches via the app's server function.
 * Run as a systemd unit on the app tier (one instance per host is fine —
 * RabbitMQ handles fan-out).
 *
 * Env:
 *   AMQP_URL              amqp://que:pass@host:5672/que  (required)
 *   APP_BASE_URL          http://127.0.0.1:3000          (required)
 *   NOTIFICATIONS_CRON_SECRET  same value the app uses (required)
 *   QUEUE_PREFETCH        default 16
 */
import amqp from "amqplib";

const AMQP_URL = process.env.AMQP_URL;
const APP = process.env.APP_BASE_URL || "http://127.0.0.1:3000";
const SECRET = process.env.NOTIFICATIONS_CRON_SECRET;
const PREFETCH = parseInt(process.env.QUEUE_PREFETCH || "16", 10);

if (!AMQP_URL || !SECRET) {
  console.error("AMQP_URL and NOTIFICATIONS_CRON_SECRET required");
  process.exit(1);
}

const EXCHANGE = "que.notifications";
const QUEUE = "que.notifications.workers";
const DLX = "que.dlx";

async function main() {
  const conn = await amqp.connect(AMQP_URL);
  conn.on("error", (e) => console.error("[amqp]", e));
  const ch = await conn.createChannel();
  await ch.prefetch(PREFETCH);

  await ch.assertExchange(DLX, "topic", { durable: true });
  await ch.assertQueue("que.notifications.dlq", { durable: true });
  await ch.bindQueue("que.notifications.dlq", DLX, "notifications.*");

  await ch.assertExchange(EXCHANGE, "topic", { durable: true });
  await ch.assertQueue(QUEUE, {
    durable: true,
    deadLetterExchange: DLX,
    deadLetterRoutingKey: "notifications.dead",
  });
  await ch.bindQueue(QUEUE, EXCHANGE, "email.#");

  console.log("[worker] consuming", QUEUE);
  ch.consume(QUEUE, async (msg) => {
    if (!msg) return;
    try {
      const payload = JSON.parse(msg.content.toString());
      const res = await fetch(`${APP}/api/public/notifications.dispatch`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`app returned ${res.status}`);
      ch.ack(msg);
    } catch (e) {
      console.error("[worker] fail", e);
      // Requeue once, then DLQ via redelivered flag.
      ch.nack(msg, false, !msg.fields.redelivered);
    }
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
