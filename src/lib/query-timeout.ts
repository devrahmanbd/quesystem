export class QueryTimeoutError extends Error {
  constructor(label: string, timeoutMs: number) {
    super(`${label} did not respond within ${Math.ceil(timeoutMs / 1000)} seconds.`);
    this.name = "QueryTimeoutError";
  }
}

/**
 * Limits the time a UI query can block a recovery boundary. This does not
 * cancel the underlying transport, but it attaches both promise handlers so a
 * late completion cannot become an unhandled rejection.
 */
export function withQueryTimeout<T>(request: Promise<T>, label: string, timeoutMs = 12_000) {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new QueryTimeoutError(label, timeoutMs)), timeoutMs);

    request.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

/**
 * Abortable variant: the timeout (and an optional outer signal, e.g. React
 * Query's) actually cancels the underlying transport instead of merely
 * abandoning the promise.
 */
export function withAbortableTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  label: string,
  timeoutMs = 12_000,
  outerSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort(outerSignal?.reason);
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort(outerSignal.reason);
    else outerSignal.addEventListener("abort", onOuterAbort, { once: true });
  }
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new QueryTimeoutError(label, timeoutMs));
  }, timeoutMs);
  return run(controller.signal).then(
    (value) => {
      clearTimeout(timeout);
      outerSignal?.removeEventListener("abort", onOuterAbort);
      return value;
    },
    (error) => {
      clearTimeout(timeout);
      outerSignal?.removeEventListener("abort", onOuterAbort);
      if (timedOut) throw new QueryTimeoutError(label, timeoutMs);
      throw error;
    },
  );
}
