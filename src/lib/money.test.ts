import { describe, expect, it } from "vitest";
import { decimalAmount, parseAmount } from "./money";

describe("amount input", () => {
  it("preserves minor units for supported exponents", () => {
    for (const exponent of [0, 1, 2, 3]) {
      for (const amount of [0, 1, 101, 999999999999, 1000000000000]) {
        expect(parseAmount(decimalAmount(amount, exponent), exponent)).toBe(
          amount,
        );
      }
    }
  });
  it("rejects values that could silently change meaning", () => {
    for (const value of [
      "-1",
      "1,000",
      "1e3",
      "NaN",
      "1.001",
      "1000000000000.01",
      "",
    ]) {
      expect(() => parseAmount(value, 2)).toThrow();
    }
    expect(() => parseAmount("1.1", 0)).toThrow();
  });
});
