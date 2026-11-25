/**
 * Wallet ledger balance semantics (M-3, backend half).
 *
 * The ledger holds several kinds of rows and the old dashboard formula
 * summed `amount_cents` per kind, which was wrong in two ways:
 *
 * 1. `earning` rows store the GROSS amount in `amount_cents`
 *    (`session.amount_total` from the Stripe webhook) while the net the
 *    business actually keeps sits beside it in `net_to_tenant_cents`.
 *    Summing `amount_cents` overstated earnings by the platform fee.
 *    The correct contribution of an earning row is its NET:
 *    `net_to_tenant_cents` when present, else
 *    `amount_cents - platform_fee_cents`.
 * 2. `domain_addon` / `domain_addon_credit` rows are real charges and
 *    credits against the same wallet, but the old formula excluded them.
 *
 * Correct balance (single currency — see below):
 *   earning            + net_to_tenant_cents (gross − platform fee)
 *   refund             + amount_cents (negative)
 *   domain_addon       + amount_cents (positive charge)
 *   domain_addon_credit+ amount_cents (negative credit)
 *   payout             + amount_cents (negative — money paid out to the
 *                        tenant; written by `recordPayout`, see
 *                        payments-accounts.functions.ts)
 *
 * GATED kinds: `adjustment` has no writer anywhere in the codebase and
 * no defined semantics, so it is EXCLUDED from the balance and reported
 * in `gatedKinds` instead of being silently counted. Any future kind
 * with no writer is likewise excluded and surfaced — a balance must
 * never silently absorb a row whose meaning is undefined. (The page
 * formula itself is Codex's work; this module is the ledger-side
 * definition it should consume.)
 *
 * Currency: rows carry a currency. `byCurrency` is always exact;
 * `balanceCents` is the total only when every counted row shares one
 * currency, and `null` otherwise — summing USD and CAD into one number
 * would be a wrong number, and this module refuses to produce one.
 */
export type WalletLedgerRowLike = {
  kind: string;
  amount_cents: number;
  gross_cents?: number | null;
  platform_fee_cents?: number | null;
  net_to_tenant_cents?: number | null;
  currency?: string | null;
};

/** Kinds with no writer and no defined semantics — never counted. */
export const WALLET_BALANCE_GATED_KINDS = ["adjustment"] as const;

export type WalletBalance = {
  /** Net balance, or null when counted rows span multiple currencies. */
  balanceCents: number | null;
  /** Net contribution per kind (counted kinds only). */
  byKind: Record<string, number>;
  /** Net balance per currency (always exact). */
  byCurrency: Record<string, number>;
  /** Currencies present on counted rows. */
  currencies: string[];
  /** Gated kinds seen on rows that were excluded from the balance. */
  gatedKinds: string[];
  /** Number of rows excluded as gated/unknown. */
  gatedRowCount: number;
};

/** Net contribution of one ledger row. Gated/unknown kinds contribute 0. */
export function walletRowNetCents(row: WalletLedgerRowLike): number {
  switch (row.kind) {
    case "earning":
      // amount_cents is gross; the business keeps the net.
      return (
        row.net_to_tenant_cents ??
        row.amount_cents - (row.platform_fee_cents ?? 0)
      );
    case "refund":
    case "domain_addon":
    case "domain_addon_credit":
    case "payout":
      return row.amount_cents;
    default:
      return 0;
  }
}

/** True when the row's kind has defined balance semantics. */
export function isCountedWalletKind(kind: string): boolean {
  return (
    kind === "earning" ||
    kind === "refund" ||
    kind === "domain_addon" ||
    kind === "domain_addon_credit" ||
    kind === "payout"
  );
}

export function computeWalletBalance(rows: WalletLedgerRowLike[]): WalletBalance {
  const byKind: Record<string, number> = {};
  const byCurrency: Record<string, number> = {};
  const gatedKinds = new Set<string>();
  let gatedRowCount = 0;

  for (const row of rows) {
    if (!isCountedWalletKind(row.kind)) {
      gatedKinds.add(row.kind);
      gatedRowCount += 1;
      continue;
    }
    const net = walletRowNetCents(row);
    const currency = row.currency ?? "usd";
    byKind[row.kind] = (byKind[row.kind] ?? 0) + net;
    byCurrency[currency] = (byCurrency[currency] ?? 0) + net;
  }

  const currencies = Object.keys(byCurrency).sort();
  return {
    balanceCents:
      currencies.length <= 1
        ? (byCurrency[currencies[0]] ?? 0)
        : null,
    byKind,
    byCurrency,
    currencies,
    gatedKinds: [...gatedKinds].sort(),
    gatedRowCount,
  };
}
