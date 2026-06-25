// k6 load test for booking flow
// Run:  k6 run --vus 50 --duration 60s tests/load/booking.k6.js
//       BASE_URL=https://project--29cf85d3-6b6e-4f88-9982-71224f6623b8.lovable.app k6 run ...
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL || "http://localhost:8080";
const SLUG = __ENV.TENANT_SLUG || "demo";

export const options = {
  stages: [
    { duration: "20s", target: 25 },
    { duration: "40s", target: 50 },
    { duration: "20s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<800"],
  },
};

export default function () {
  const home = http.get(`${BASE}/`);
  check(home, { "home 200": (r) => r.status === 200 });

  const health = http.get(`${BASE}/api/public/healthz`);
  check(health, { "health ok": (r) => r.status === 200 });

  const book = http.get(`${BASE}/u/${SLUG}/book`);
  check(book, { "book page loads": (r) => r.status === 200 || r.status === 404 });

  const track = http.post(
    `${BASE}/api/public/track`,
    JSON.stringify({ session_id: `k6-${__VU}-${__ITER}`, event_type: "page_view", path: "/" }),
    { headers: { "Content-Type": "application/json" } },
  );
  check(track, { "track accepted": (r) => r.status === 204 || r.status === 429 });

  sleep(1);
}
