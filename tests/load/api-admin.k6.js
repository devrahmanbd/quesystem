// k6 load test for admin/API surface.
// Run locally:
//   k6 run --vus 20 --duration 30s tests/load/api-admin.k6.js
// CI runs this against staging; thresholds gate the build.
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://localhost:8080";

const healthLatency = new Trend("health_latency", true);
const sitemapLatency = new Trend("sitemap_latency", true);
const apiErr = new Rate("api_errors");

export const options = {
  scenarios: {
    smoke: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "15s", target: 10 },
        { duration: "45s", target: 25 },
        { duration: "15s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<1200", "p(99)<2500"],
    health_latency: ["p(95)<400"],
    sitemap_latency: ["p(95)<1500"],
    api_errors: ["rate<0.02"],
  },
};

const ENDPOINTS = [
  { path: "/api/public/healthz",  metric: healthLatency },
  { path: "/sitemap.xml",          metric: sitemapLatency },
  { path: "/robots.txt",           metric: null },
  { path: "/api/public/metrics",   metric: null,
    headers: __ENV.PROMETHEUS_SCRAPE_TOKEN
      ? { Authorization: `Bearer ${__ENV.PROMETHEUS_SCRAPE_TOKEN}` }
      : undefined },
  { path: "/",                     metric: null },
  { path: "/pricing",              metric: null },
];

export default function () {
  for (const ep of ENDPOINTS) {
    const res = http.get(`${BASE}${ep.path}`, { headers: ep.headers, tags: { endpoint: ep.path } });
    if (ep.metric) ep.metric.add(res.timings.duration);
    apiErr.add(res.status >= 500);
    check(res, { [`${ep.path} <500`]: (r) => r.status < 500 });
  }
  sleep(0.5);
}
