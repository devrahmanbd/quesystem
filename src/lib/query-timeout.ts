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
