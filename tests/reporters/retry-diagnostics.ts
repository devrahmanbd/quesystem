/**
 * Playwright reporter that logs WHY a test retried.
 * Surfaces the first error message + the retry index so flake patterns are visible
 * in CI logs and JUnit consumers without digging into traces.
 */
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";

class RetryDiagnosticsReporter implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.retry > 0 || (result.status !== "passed" && result.status !== "skipped")) {
      const firstErr = result.errors[0]?.message?.split("\n")[0] ?? "(no error message)";
      // eslint-disable-next-line no-console
      console.log(
        `[retry-diag] ${test.titlePath().slice(2).join(" › ")} ` +
          `attempt=${result.retry} status=${result.status} duration=${result.duration}ms :: ${firstErr}`,
      );
    }
  }
}

export default RetryDiagnosticsReporter;
