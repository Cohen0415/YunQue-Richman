import { money, parse } from "./model";

export type Position = { unit: string; quantity: string; cost: string | null };
export function micros(s: string) {
  if (!/^\d{1,12}(\.\d{0,6})?$/.test(s)) return null;
  const [whole, part = ""] = s.split(".");
  return BigInt(whole + part.padEnd(6, "0"));
}
export function decimal(value: bigint) {
  const s = value.toString().padStart(7, "0");
  return (s.slice(0, -6) + "." + s.slice(-6)).replace(/\.?0+$/, "");
}
export function price(value: bigint, qty: bigint) {
  return qty ? decimal((value * 10000000000n + qty / 2n) / qty) : "";
}
export function market(qty: bigint, quote: string) {
  const p = micros(quote);
  return p === null
    ? ""
    : money((qty * p + 5000000000n) / 10000000000n).replaceAll(",", "");
}
export function pack(p: Position) {
  const quantity = micros(p.quantity);
  const cost = parse(p.cost ?? "");
  if (quantity === null || cost === null) return null;
  return {
    unit: p.unit,
    quantity: String(quantity),
    cost: p.cost ? String(cost) : null,
  };
}
export function profit(value: bigint, cost: bigint) {
  const diff = value - cost;
  return (
    (diff > 0n ? "+" : "") +
    money(diff) +
    (cost
      ? "（" + ((Number(diff) * 100) / Number(cost)).toFixed(2) + "%）"
      : "")
  );
}
