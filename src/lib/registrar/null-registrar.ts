import type { RegistrarAdapter } from "./types";

/** Used when REGISTRAR_PROVIDER is unset — the "Buy domain" UI stays hidden. */
export const nullRegistrar: RegistrarAdapter = {
  name: "none",
  enabled: false,
  async search() {
    return [];
  },
  async register() {
    return { ok: false, error: "No registrar configured" };
  },
  async renew() {
    return { ok: false, error: "No registrar configured" };
  },
  async setRecords() {
    return { ok: false, error: "No registrar configured" };
  },
};
