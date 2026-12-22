import type { Item, State } from "./reports";
import { debts, money } from "./model";

export const nowTime = () => new Date().toTimeString().slice(0, 5);

export const numeric = (s: string) => money(BigInt(s)).replaceAll(",", "");

export const sorts = ["交易时间 ↓", "交易时间 ↑", "记账时间 ↓", "记账时间 ↑", "金额 ↓", "金额 ↑"];

export function sorted(rows: Item[], order: number) {
    // 后端按交易时间、原始顺序倒序返回，余额始终以该顺序计算。
    if (order < 2) return order ? rows.reverse() : rows;
    const direction = order % 2 ? 1 : -1;
    return rows.sort(
        (a, b) => direction * (order < 4 ? a.id - b.id : Number(BigInt(a.cents) - BigInt(b.cents))),
    );
}

type Movement = { name: string; delta: bigint; balance: bigint };

// 流水由后端按交易时间倒序返回。先按账户逐笔结算，再做展示筛选和排序。
export function statement(data: State, filter = "") {
    const accounts = new Map(
        data.opening.rows
            .filter((a) => !filter || a.name === filter)
            .map((a) => [a.name, { kind: a.kind, balance: BigInt(a.cents) }]),
    );
    const result = new Map<number, Movement[]>();
    for (let i = data.entries.length - 1; i >= 0; i--) {
        const e = data.entries[i];
        if (e.parent) continue;
        const changes: Movement[] = [];
        for (const [name, kind, cents] of e.lines) {
            const account = accounts.get(name);
            if (!account || account.kind !== kind) continue;
            const delta = BigInt(cents) * (debts.includes(kind) ? -1n : 1n);
            account.balance += delta;
            const item = { name, delta, balance: account.balance };
            if (name === e.account) changes.unshift(item);
            else changes.push(item);
        }
        if (changes.length) result.set(e.id, changes);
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
