import http from "k6/http";
import { check } from "k6";

/**
 * SNI storm: hammer the edge with many distinct Host headers to make sure
 * on-demand TLS + the allow-list gate reject unknown hostnames cheaply and
 * do not stampede the ACME client.
 *
 * BASE=https://edge.example.com k6 run tests/load/sni-storm.k6.js
 */
const BASE = __ENV.BASE || "http://localhost:8080";
const KNOWN = (__ENV.KNOWN_HOSTS || "").split(",").filter(Boolean);

export const options = {
  scenarios: {
    unknown_sni: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE || 200),
      timeUnit: "1s",
      duration: __ENV.DURATION || "2m",
      preAllocatedVUs: 100,
      maxVUs: 500,
    },
  },
  thresholds: {
    "http_req_duration{kind:unknown}": ["p(95)<300"],
    "http_req_duration{kind:known}": ["p(95)<800"],
    checks: ["rate>0.98"],
  },
};

export default function () {
  const useKnown = KNOWN.length > 0 && Math.random() < 0.1;
  const host = useKnown
    ? KNOWN[Math.floor(Math.random() * KNOWN.length)]
    : `sni-${Math.floor(Math.random() * 1e6)}.example.net`;

  const res = http.get(`${BASE}/api/public/healthz`, {
    headers: { Host: host },
    tags: { kind: useKnown ? "known" : "unknown" },
  });

  check(res, {
    "edge answered without 5xx": (r) => r.status > 0 && r.status < 500,
    "unknown host refused": (r) =>
      useKnown || r.status === 404 || r.status === 421 || r.status === 403,
  });
}
