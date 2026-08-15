// Adapter registry — one place to inspect which drivers are active.
export * from "./cache";
export * from "./queue";
export * from "./storage";
export * from "./mail";
export * from "./errors";

import { cacheDriver } from "./cache";
import { queueDriver } from "./queue";
import { storageDriver } from "./storage";
import { mailDriver } from "./mail";
import { errorDriver } from "./errors";

export function activeDrivers() {
  return {
    cache: cacheDriver(),
    queue: queueDriver(),
    storage: storageDriver(),
    mail: mailDriver(),
    errors: errorDriver(),
  };
}
