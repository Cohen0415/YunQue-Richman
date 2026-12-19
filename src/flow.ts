import type { Item, State } from "./reports";
import { debts, money } from "./model";

export const nowTime = () => new Date().toTimeString().slice(0, 5);
export const numeric = (s: string) => money(BigInt(s)).replaceAll(",", "");
export const sorts = [
  "交易时间 ↓",
  "交易时间 ↑",
  "记账时间 ↓",
  "记账时间 ↑",
  "金额 ↓",
  "金额 ↑",
];

export function sorted(rows: Item[], order: number) {
  // 后端按交易时间、原始顺序倒序返回，余额始终以该顺序计算。
  if (order < 2) return order ? rows.reverse() : rows;
  const direction = order % 2 ? 1 : -1;
  return rows.sort(
    (a, b) =>
      direction *
      (order < 4 ? a.id - b.id : Number(BigInt(a.cents) - BigInt(b.cents))),
  );
}

export function statement(data: State, name: string) {
  const account = data.opening.rows.find((a) => a.name === name);
  const result = new Map<number, { delta: bigint; balance: bigint }>();
  if (!account) return result;
  let balance = BigInt(account.cents);
  for (let i = data.entries.length - 1; i >= 0; i--) {
    const e = data.entries[i];
    if (e.parent) continue;
    const line = e.lines.find(([n, k]) => n === name && k === account.kind);
    if (!line) continue;
    const delta = BigInt(line[2]) * (debts.includes(account.kind) ? -1n : 1n);
    balance += delta;
    result.set(e.id, { delta, balance });
  }
  return result;
}

export function totals(rows: Item[]) {
  const days = new Map<string, { income: bigint; expense: bigint }>();
  for (const e of rows) {
    const day = days.get(e.date) ?? { income: 0n, expense: 0n };
    for (const [, kind, n] of e.lines) {
      if (kind === "收入") day.income -= BigInt(n);
      if (kind === "支出") day.expense += BigInt(n);
    }
    if (e.mode === "跨期收入") day.income += BigInt(e.cents);
    if (e.mode === "预付分摊") day.expense += BigInt(e.cents);
    days.set(e.date, day);
  }
  return days;
}
export function minutes(clock: string) {
  const [h, m] = clock.split(":").map(Number);
  return h * 60 + m;
}
