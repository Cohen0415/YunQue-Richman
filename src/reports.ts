import { splitTerm } from "./terms.ts";
import type { Book } from "./model";
export const physicalModes = ["资产购置", "资产出售", "资产报废", "资产赠出"];
export const disposalModes = physicalModes.slice(1);

export function isArchived(balance: bigint, items: Item[]) {
    return balance === 0n && !!items.length && disposalModes.includes(items[0].mode);
}

export function archivedAssets(data: State) {
    const names = new Set<string>();
    data.opening.rows.forEach((a, i) => {
        if (
            a.kind === "实物资产" &&
            BigInt(data.balances[i]) === 0n &&
            disposalModes.includes(
                data.entries.find((e) => e.lines.some(([n, k]) => n === a.name && k === a.kind))?.mode ?? "",
            )
        )
            names.add(a.name);
    });
    return names;
}

export type Item = {
    loan?: string | null;
    realized?: string | null;
    holding_cost?: string | null;
    fee?: string | null;
    fee_included?: boolean;
    clock?: string;
    recorded?: string;
    valuation?: string;
    refund_of?: number;
    quantity?: string | null;
    id: number;
    mode: string;
    account: string;
    target: string;
    note: string;
    date: string;
    cents: string;
    allocation: [string, string][];
    parent: number | null;
    category: string;
    interest: string;
    lines: [string, string, string][];
};
export type State = {
    plan?: import("./plan").Plan;
    checks?: Record<string, { checked: number[]; completed: string | null; balance: string | null }>;
    holdings?: (import("./positions").Position | null)[];
    opening: Book;
    revision: number;
    balances: string[];
    entries: Item[];
    closed: string;
    issues: string[];
};
export type Line = {
    name: string;
    value: bigint;
    items: Item[];
    bold?: boolean;
};
export const automatic = [
    { name: "待摊余额（自动）", kind: "预付", cents: "0" },
    { name: "待收收入（自动）", kind: "应收款", cents: "0" },
];
const liability = ["信用卡", "房贷", "车贷", "其他借款", "应付款"];
const cash = ["银行", "现金", "电子钱包"];

const row = (name: string, value = 0n, items: Item[] = [], bold = false): Line => ({
    name,
    value,
    items,
    bold,
});

function add(map: Map<string, Line>, key: string, amount: bigint, item: Item) {
    const r = map.get(key) ?? row(key);
    r.value += amount;
    if (r.items.at(-1) !== item) r.items.push(item);
    map.set(key, r);
}

function total(name: string, rows: Line[]) {
    return row(
        name,
        rows.reduce((s, r) => s + r.value, 0n),
        [...new Set(rows.flatMap((r) => r.items))],
        true,
    );
}

export function report(data: State, period: string, paid: boolean, asOf: string, fromMonth?: string) {
    const accounts = [...data.opening.rows, ...automatic];
    const balances = new Map(accounts.map((a) => [a.name, row(a.name, BigInt(a.cents))]));
    const earned = new Map<string, Line>(),
        spent = new Map<string, Line>(),
        received = new Map<string, Line>(),
        paidOut = new Map<string, Line>();
    const flows = ["日常活动", "投资活动", "借贷活动"].map(() => new Map<string, Line>());
    let startCash = 0n,
        startNet = 0n,
        noncash = 0n,
        adjustment = 0n,
        prepaid = 0n,
        receivable = 0n,
        card = 0n,
        capital = 0n;
    for (const a of accounts) {
        const n = BigInt(a.cents);
        if (cash.includes(a.kind)) startCash += n;
        startNet += liability.includes(a.kind) ? -n : n;
    }
    const issues = [...data.issues];
    const active: Item[] = [];
    const changes = new Map<string, Line>();
    for (const e of data.entries) {
        if (e.date > asOf || e.date.slice(0, period.length) > period) continue;
        const inside = fromMonth ? e.date.slice(0, 7) >= fromMonth : e.date.startsWith(period);
        if (inside) active.push(e);
        let movement = 0n,
            check = 0n;
        for (const [name, kind, cents] of e.lines) {
            const n = BigInt(cents);
            check += n;
            if (kind === "净资产") {
                if (inside) {
                    adjustment -= n;
                    const reason =
                        e.mode === "资产出售"
                            ? "资产处置损益"
                            : disposalModes.includes(e.mode)
                              ? e.mode
                              : e.mode === "非现金赠与"
                                ? "非现金赠与"
                                : e.mode === "投资卖出"
                                  ? "卖出净额与账面差额"
                                  : e.lines.some(([, k]) => k === "实物资产")
                                    ? "实物资产估值变动"
                                    : "投资估值变动";
                    add(changes, reason, -n, e);
                }
                continue;
            }
            if (kind === "收入" || kind === "支出") {
                if (inside && e.mode === "高级凭证") {
                    if (e.category === "非现金") noncash += n;
                    else add(kind === "收入" ? received : paidOut, name, kind === "收入" ? -n : n, e);
                }
                if (inside) add(kind === "收入" ? earned : spent, name, kind === "收入" ? -n : n, e);
                continue;
            }
            const r = balances.get(name);
            if (!r) {
                issues.push("账户缺失：" + name);
                continue;
            }
            r.value += liability.includes(kind) ? -n : n;
            r.items.push(e);
            if (cash.includes(kind)) movement += n;
            if (!inside) {
                startNet += n;
                continue;
            }
            if (kind === "预付") prepaid -= n;
            if (kind === "应收款" && !["借出款项", "收回借款"].includes(e.mode)) receivable -= n;
            if (kind === "信用卡") card -= n;
            if (
                !["资产估值", "非现金赠与", "投资卖出", ...disposalModes].includes(e.mode) &&
                e.category !== "非现金" &&
                (["投资", "实物资产", "房贷", "车贷", "其他借款"].includes(kind) ||
                    (kind === "应收款" && ["借出款项", "收回借款"].includes(e.mode)))
            )
                capital -= n;
        }
        if (check) issues.push("凭证 #" + e.id + " 借贷不平：" + check + " 分");
        if (!inside) {
            startCash += movement;
            continue;
        }
        if (e.mode === "资产出售") {
            const proceeds = BigInt(e.cents) - BigInt(e.fee ?? 0);
            const principal = e.lines.reduce((v, [, k, n]) => (k === "车贷" ? v + BigInt(n) : v), 0n);
            add(flows[1], "资产出售净收款", proceeds, e);
            if (principal) add(flows[2], "偿还贷款本金", -principal, e);
            capital += proceeds - principal;
            continue;
        }
        if (!movement) continue;
        const m = e.mode;
        if (m === "转账") {
            add(flows[0], "转账手续费", movement, e);
            add(paidOut, "转账手续费", -movement, e);
            continue;
        }
        const label = e.category || e.target;
        if (m === "高级凭证") {
            add(flows[["日常", "投资", "借贷"].indexOf(e.category)], e.category + " · 高级凭证", movement, e);
            continue;
        }
        if (m === "投资卖出") capital += movement;
        const group = ["偿还贷款", "信用卡还款", "取得借款"].includes(m)
            ? 2
            : ["资产购置", "投资买入", "投资卖出", "投资赎回", "借出款项", "收回借款"].includes(m) ||
                ["投资收益", "利息", "分红", "租金"].includes(label)
              ? 1
              : 0;
        if (m === "偿还贷款") {
            add(flows[group], "偿还贷款本金", movement + BigInt(e.interest), e);
            if (BigInt(e.interest)) add(flows[group], "支付贷款利息", -BigInt(e.interest), e);
        } else
            add(
                flows[group],
                ["退款", "支出", "收入", "预付分摊", "跨期收入"].includes(m) ? label : m,
                movement,
                e,
            );
        if (m === "收入" || m === "跨期收入") add(received, label, movement, e);
        if (m === "支出" || m === "退款" || m === "预付分摊") add(paidOut, label, -movement, e);
        if (m === "偿还贷款") add(paidOut, "贷款利息", BigInt(e.interest), e);
        if (m === "信用卡还款")
            for (const [label, cents] of e.allocation) add(paidOut, label, BigInt(cents), e);
    }

    function statement(a: Map<string, Line>, b: Map<string, Line>) {
        const i = [...a.values()],
            o = [...b.values()];
        const income = total("收入合计", i),
            out = total("支出合计", o);
        return {
            incoming: income.value,
            out: out.value,
            net: income.value - out.value,
            lines: [...i, income, ...o, out, row("本期结余", income.value - out.value, active, true)],
        };
    }

    const accrual = statement(earned, spent),
        settled = statement(received, paidOut);
    const assets: Line[] = [],
        debts: Line[] = [];
    let endCash = 0n;
    for (const a of accounts) {
        const r = balances.get(a.name)!;
        if (cash.includes(a.kind)) endCash += r.value;
        if (r.value || r.items.length || !automatic.includes(a))
            (liability.includes(a.kind) ? debts : assets).push(r);
    }
    const A = total("资产合计", assets),
        D = total("负债合计", debts);
    const net = startNet + accrual.net + adjustment;
    const groups = flows.map((map, i) =>
        total(["日常活动净额", "投资活动净额", "借贷活动净额"][i], [...map.values()]),
    );
    const delta = total("现金净增加额", groups);

    function verify(name: string, n: bigint) {
        if (n) issues.push(name + "，差额 " + n + " 分，请核对相关凭证。");
    }

    verify("资产与负债、净资产不平", A.value - D.value - net);
    verify("现金变动不符", endCash - startCash - delta.value);
    verify("收支口径调节不符", accrual.net + noncash + prepaid + receivable + card - settled.net);
    verify("现金结余与现金流不符", settled.net + capital - delta.value);
    const passive = ["租金", "利息", "分红", "投资收益"].reduce(
        (sum, key) => sum + (received.get(key)?.value ?? 0n),
        0n,
    );
    const selected = paid ? settled : accrual;
    const endMonth = period.length === 4 ? period + "-12" : period;
    const cutoff = endMonth > asOf.slice(0, 7) ? asOf.slice(0, 7) : endMonth;
    const terms = accounts.map((a) => ({
        ...a,
        ...splitTerm(data.plan?.terms ?? [], a, balances.get(a.name)!.value, cutoff),
    }));

    function byTerm(rows: Line[], label: string) {
        return (["current", "long", "unknown"] as const).flatMap((k, i) => {
            const group: Line[] = [];
            for (const r of rows) {
                const term = terms.find((t) => t.name === r.name)!;
                if (
                    term[k] !== 0n ||
                    (r.value === 0n && (term.scope === k || (term.scope === "split" && k === "current")))
                )
                    group.push({
                        ...r,
                        name: r.name + " · " + ["一年内", "一年后", "待分类"][i],
                        value: term[k],
                    });
            }
            return [...group, total(["流动", "非流动", "待分类"][i] + label, group)];
        });
    }

    const details = (map: Map<string, Line>, group: (name: string) => string) => {
        const sets = new Map<string, Line[]>();
        for (const line of map.values()) {
            const key = group(line.name);
            if (!sets.has(key)) sets.set(key, []);
            sets.get(key)!.push(line);
        }
        return [...sets].flatMap(([name, rows]) => [...rows, total(name + "小计", rows)]);
    };

    const incomeRows = paid ? received : earned,
        expenseRows = paid ? paidOut : spent;
    const statementRows = [
        ...details(incomeRows, (name) =>
            ["工资", "奖金"].includes(name)
                ? "劳动收入"
                : ["租金", "分红", "利息", "投资收益"].includes(name)
                  ? "资产收入"
                  : name === "经营收入"
                    ? "经营收入"
                    : "其他收入",
        ),
        total("收入合计", [...incomeRows.values()]),
        ...details(expenseRows, (name) =>
            name === "贷款利息" || name === "转账手续费"
                ? "财务费用"
                : data.plan?.essential.includes(name)
                  ? "必要支出"
                  : "其他支出",
        ),
        total("支出合计", [...expenseRows.values()]),
        row("本期结余", selected.net, active, true),
    ];
    const bridge = [
        row("期初净资产", startNet),
        row("本期权责结余", accrual.net, active),
        ...changes.values(),
        row("净资产增减", net - startNet, active, true),
        row("期末净资产", net, active, true),
    ];

    const matching = (kinds: string[]) => active.filter((e) => e.lines.some(([, k]) => kinds.includes(k)));

    return {
        ...selected,
        startNet,
        endNet: net,
        assetTotal: A.value,
        debtTotal: D.value,
        terms,
        active,
        groups,
        changes,
        balances,
        earned,
        spent,
        received,
        paidOut,
        passive,
        issues,
        accrual,
        settled,
        endCash,
        delta: delta.value,
        tables: [
            [
                ...byTerm(assets, "资产"),
                A,
                ...byTerm(debts, "负债"),
                D,
                row("期初净资产", startNet),
                row("本期权责结余", accrual.net, active),
                row("估值、受赠及交易差额", adjustment, matching(["净资产"])),
                row("期末净资产", net, active, true),
            ],
            statementRows,
            [
                row("期初现金", startCash),
                ...flows.flatMap((m, i) => [...m.values(), groups[i]]),
                delta,
                row("期末现金", endCash, active, true),
            ],
            [
                row("权责结余", accrual.net, active, true),
                row("预付减少 / 增加", prepaid, matching(["预付"])),
                row("应收减少 / 增加", receivable, matching(["应收款"])),
                row(
                    "非现金收支调节",
                    noncash,
                    active.filter((e) => e.category === "非现金"),
                ),
                row("信用卡欠款变化", card, matching(["信用卡"])),
                row("实际收付结余", settled.net, active, true),
                row(
                    "投资与借贷本金净流量",
                    capital,
                    matching(["投资", "实物资产", "房贷", "车贷", "其他借款", "应收款"]).filter(
                        (e) =>
                            ![
                                "资产估值",
                                "非现金赠与",
                                "资产报废",
                                "资产赠出",
                                "跨期收入",
                                "确认收入",
                            ].includes(e.mode),
                    ),
                ),
                delta,
            ],
            bridge,
        ],
    };
}
