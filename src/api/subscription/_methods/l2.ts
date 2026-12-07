import * as v from "@valibot/valibot";

// ============================================================
// API Schemas
// ============================================================

/**
 * Subscription to incremental L2 order book events for a specific asset.
 * @see https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions
 */
export const L2Request = /* @__PURE__ */ (() => {
  return v.object({
    /** Type of subscription. */
    type: v.literal("l2"),
    /** Asset symbol (e.g., BTC). */
    c: v.string(),
    /** Number of significant figures. */
    s: v.nullish(v.picklist([2, 3, 4, 5])),
    /** Mantissa for aggregation (if `s` is 5). */
    m: v.nullish(v.picklist([2, 5])),
  });
})();
export type L2Request = v.InferOutput<typeof L2Request>;

/** Price level with order count, as sent in a snapshot. */
type L2SnapshotLevel = {
  /**
   * Price.
   * @pattern ^[0-9]+(\.[0-9]+)?$
   */
  px: string;
  /**
   * Total size.
   * @pattern ^[0-9]+(\.[0-9]+)?$
   */
  sz: string;
  /** Number of individual orders. */
  n: number;
};

/** Price level added or changed by a diff. */
type L2DiffLevel = {
  /**
   * Price.
   * @pattern ^[0-9]+(\.[0-9]+)?$
   */
  p: string;
  /**
   * Total size.
   * @pattern ^[0-9]+(\.[0-9]+)?$
   */
  s: string;
};

/** Order book diff. */
type L2Diff = {
  /** Asset symbol (e.g., BTC). */
  c: string;
  /** Timestamp of the diff (in ms since epoch). */
  t: number;
  /** Levels added or changed (index 0 = bids, index 1 = asks). Does not include order counts. */
  l: [
    /** Bid levels. */
    bids: L2DiffLevel[],
    /** Ask levels. */
    asks: L2DiffLevel[],
  ];
  /** Indexes of removed levels in the previous book (index 0 = bids, index 1 = asks). */
  r: [
    /** Bid level indexes. */
    bids: number[],
    /** Ask level indexes. */
    asks: number[],
  ];
  /**
   * Spread (only present when subscribed with a non-null `s`).
   * @pattern ^[0-9]+(\.[0-9]+)?$
   */
  s?: string;
};

/**
 * Event of incremental L2 order book updates.
 *
 * The first event is a snapshot (`s`) with up to 20 levels per side; later events are diffs (`u`).
 * To apply a diff, first remove the levels at the indexes in `r` (positions in the previous book),
 * then add or replace the levels in `l` by price.
 * @see https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions
 */
export type L2Event =
  | {
    /** Order book snapshot. */
    s: {
      /** Asset symbol (e.g., BTC). */
      coin: string;
      /** Timestamp of the snapshot (in ms since epoch). */
      time: number;
      /** Bid and ask levels (index 0 = bids, index 1 = asks). */
      levels: [
        /** Bid levels. */
        bids: L2SnapshotLevel[],
        /** Ask levels. */
        asks: L2SnapshotLevel[],
      ];
      /**
       * Spread (only present when subscribed with a non-null `s`).
       * @pattern ^[0-9]+(\.[0-9]+)?$
       */
      spread?: string;
    };
  }
  | {
    /** Order book diff (decompressed if the server sent it compressed). */
    u: L2Diff;
  };

// ============================================================
// Execution Logic
// ============================================================

import { parse } from "../../../_base.ts";
import type { ISubscription } from "../../../transport/mod.ts";
import { decompress, type SubscriptionConfig, type SubscriptionOptions } from "./_base/mod.ts";

/** Request parameters for the {@linkcode l2} function. */
export type L2Parameters = Omit<v.InferInput<typeof L2Request>, "type">;

/**
 * Subscribe to incremental L2 order book updates (snapshot, then diffs) for a specific asset.
 *
 * @param config General configuration for Subscription API subscriptions.
 * @param params Parameters specific to the API subscription.
 * @param listener A callback function to be called when the event is received.
 * @param options Options to control the subscription lifecycle.
 * @return A request-promise that resolves with a {@link ISubscription} object to manage the subscription lifecycle.
 *
 * @throws {ValidationError} When the request parameters fail validation (before sending).
 * @throws {TransportError} When the transport layer throws an error.
 *
 * @example
 * ```ts
 * import { WebSocketTransport } from "@nktkas/hyperliquid";
 * import { l2 } from "@nktkas/hyperliquid/api/subscription";
 *
 * const transport = new WebSocketTransport();
 *
 * const sub = await l2(
 *   { transport },
 *   { c: "ETH" },
 *   (data) => console.log(data),
 * );
 * ```
 *
 * @see https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions
 */
export function l2(
  config: SubscriptionConfig,
  params: L2Parameters,
  listener: (data: L2Event) => void,
  options?: SubscriptionOptions,
): Promise<ISubscription> {
  const payload = parse(L2Request, {
    type: "l2",
    ...params,
    s: params.s ?? null,
    m: params.m ?? null,
  });
  // Diffs may arrive as `{ c: string }`: a base64 + raw DEFLATE (RFC 1951) compressed diff, whose coin is only known
  // after decompression. Decode them into `u` and process frames sequentially so events reach the listener in order.
  let queue = Promise.resolve();
  return config.transport.subscribe<L2Event | { c: string }>(payload.type, payload, (e) => {
    const data = e.detail;
    queue = queue.then(async () => {
      const event = "c" in data ? { u: await decompress<L2Diff>(data.c) } : data;
      const coin = "s" in event ? event.s.coin : event.u.c;
      if (coin === payload.c) {
        listener(event);
      }
    });
  }, options);
}
