import { type L2Event, type L2Parameters, L2Request } from "@nktkas/hyperliquid/api/subscription";
import * as v from "@valibot/valibot";
import { assertEquals } from "jsr:@std/assert@1";
import { schemaCoverage } from "../_utils/schemaCoverage.ts";
import { typeToJsonSchema } from "../_utils/typeToJsonSchema.ts";
import { valibotToJsonSchema } from "../_utils/valibotToJsonSchema.ts";
import { collectEventsOverTime, runTest } from "./_t.ts";

const sourceFile = new URL("../../../src/api/subscription/_methods/l2.ts", import.meta.url).pathname;
const responseSchema = typeToJsonSchema(sourceFile, "L2Event");
const paramsSchema = valibotToJsonSchema(v.omit(L2Request, ["type"]));

runTest({
  name: "l2",
  mode: "api",
  fn: async (_t, client) => {
    const params: L2Parameters[] = [
      { c: "BTC" },
      { c: "ETH", s: 2 },
      { c: "SOL", s: 3 },
      { c: "BTC", s: 4 },
      { c: "ETH", s: 5, m: 2 },
      { c: "SOL", s: 5, m: 5 },
      { c: "BTC", s: null, m: null },
    ];

    // All `l2` frames share one channel, so each listener must only receive its own coin
    const foreignCoins: string[] = [];
    const data = await collectEventsOverTime<L2Event>(async (cb) => {
      await Promise.all(params.map((p) =>
        client.l2(p, (e) => {
          const coin = "s" in e ? e.s.coin : e.u.c;
          if (coin !== p.c) foreignCoins.push(coin);
          cb(e);
        })
      ));
    }, 10_000);

    schemaCoverage(paramsSchema, params);
    schemaCoverage(responseSchema, data);
    assertEquals(foreignCoins, []);
  },
});
