import { amount } from "../config/limits";

export function parseAmount(value: string, exponent: number): number {
  const text = value.trim();
  if (
    !Number.isInteger(exponent) ||
    exponent < 0 ||
    exponent > amount.maxDecimalPlaces ||
    !/^\d+(\.\d+)?$/.test(text)
  ) {
    throw new Error("Enter an amount with digits and a decimal point.");
  }
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > exponent)
    throw new Error(`Use no more than ${exponent} decimal places.`);
  if (whole.length > amount.maxWholeDigits) throw new Error("This amount is too large.");
  const minor =
    BigInt(whole) * 10n ** BigInt(exponent) +
    BigInt(fraction.padEnd(exponent, "0") || "0");
  if (minor > amount.maxMinorUnits)
    throw new Error("This amount is too large.");
  return Number(minor);
}

export function decimalAmount(amount: number, exponent: number): string {
  const scale = 10 ** exponent;
  const absolute = Math.abs(amount);
  return `${amount < 0 ? "-" : ""}${Math.floor(absolute / scale)}${exponent ? `.${String(absolute % scale).padStart(exponent, "0")}` : ""}`;
}

export function formatMoney(
  amount: number,
  currency: string,
  exponent: number,
): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(amount / 10 ** exponent);
}

export function localDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
