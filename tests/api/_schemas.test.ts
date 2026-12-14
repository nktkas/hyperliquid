// deno-lint-ignore-file no-import-prefix

import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import * as v from "@valibot/valibot";
import { Decimal, UnsignedDecimal } from "../../src/api/_schemas.ts";

Deno.test("UnsignedDecimal", async (t) => {
  await t.step("normalizes plain decimals", () => {
    assertEquals(v.parse(UnsignedDecimal, "00123.4500"), "123.45");
    assertEquals(v.parse(UnsignedDecimal, 0.5), "0.5");
  });

  await t.step("accepts numbers that stringify to exponential notation", () => {
    // `String(1e-7)` is "1e-7" and `String(1e21)` is "1e+21"
    assertEquals(v.parse(UnsignedDecimal, 1e-7), "0.0000001");
    assertEquals(v.parse(UnsignedDecimal, 0.00000123), "0.00000123");
    assertEquals(v.parse(UnsignedDecimal, 1.5e-8), "0.000000015");
    assertEquals(v.parse(UnsignedDecimal, 1e21), "1000000000000000000000");
    assertEquals(v.parse(UnsignedDecimal, 1.25e22), "12500000000000000000000");
  });

  await t.step("rejects negative and malformed values", () => {
    assertThrows(() => v.parse(UnsignedDecimal, -1e-7));
    assertThrows(() => v.parse(UnsignedDecimal, "1e"));
    assertThrows(() => v.parse(UnsignedDecimal, "e5"));
    assertThrows(() => v.parse(UnsignedDecimal, "1e-99999"));
  });
});

Deno.test("Decimal", async (t) => {
  await t.step("accepts numbers that stringify to exponential notation", () => {
    assertEquals(v.parse(Decimal, -1e-7), "-0.0000001");
    assertEquals(v.parse(Decimal, 2.5e-7), "0.00000025");
    assertEquals(v.parse(Decimal, -1e21), "-1000000000000000000000");
  });
});
