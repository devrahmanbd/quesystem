/** Phase 8: a truthful, side-effect-free response shared by retired legacy routes. */
export function retiredDeveloperPlatformResponse() {
  return new Response(
    JSON.stringify({
      error: {
        code: "DEVELOPER_PLATFORM_RETIRED",
        message:
          "Developer API and webhook delivery are not enabled. This retired endpoint cannot authenticate credentials or perform work.",
      },
    }),
    {
      status: 410,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-que-capability-state": "retired",
      },
    },
  );
}
