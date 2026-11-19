/**
 * Phase 2.2 — public server functions for the confirm/release/waitlist flow.
 *
 * The waitlist offer token is the secret (as with a booking management
 * token), so these are public — no auth middleware. All database access
 * goes through the service-role store in confirm-release.server.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  acceptWaitlistOffer as acceptOffer,
  declineWaitlistOffer as declineOffer,
  getWaitlistOfferByToken as getOffer,
} from "./confirm-release.server";

/** Public: load a waitlist offer by its notify token. Null when unknown. */
export const getWaitlistOffer = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ token: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    return getOffer(data.token);
  });

/**
 * Public: accept a waitlist offer — claim the freed slot. Returns
 * `{ ok: true, bookingId }` on success, or `{ ok: false, unavailable: true }`
 * when the offer expired or the slot is gone (the entry re-queues).
 */
export const acceptWaitlistOffer = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ token: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    return acceptOffer(data.token);
  });

/**
 * Public: decline a waitlist offer — the waiter opts out of this entry
 * and will not be offered again for it.
 */
export const declineWaitlistOffer = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ token: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    return declineOffer(data.token);
  });
