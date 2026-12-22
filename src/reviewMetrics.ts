import { report, type State, type Line } from "./reports.ts";
import { debts, money } from "./model.ts";
import { range, shift, type Period } from "./recap.ts";

const ratio = (n: bigint, d: bigint) => (d > 0n ? ((Number(n) * 100) / Number(d)).toFixed(1) + "%" : "—");

const amount = (items: Map<string, Line>, keys: string[]) =>
    keys.reduce((s, k) => s + (items.get(k)?.value ?? 0n), 0n);

export function review(data: State, month: string, kind: Period, today: string) {
    const { first, last, width, key } = range(month, kind);
    const end = last > today.slice(0, 7) ? today.slice(0, 7) : last;
    const begin = first < data.opening.date.slice(0, 7) ? data.opening.date.slice(0, 7) : first;
    const result = report(data, end, false, today, begin);
    const { active, terms, earned, incoming, out, net, assetTotal, debtTotal, endNet, startNet } = result;
    const priorEnd = shift(first, -1),
        priorStart = shift(first, -width);
    const comparable =
        end === last &&
        (end < today.slice(0, 7) ||
            Number(today.slice(-2)) ===
                new Date(Number(end.slice(0, 4)), Number(end.slice(5)), 0).getDate()) &&
        priorStart + "-01" >= data.opening.date;
    const prior = comparable ? report(data, priorEnd, false, today, priorStart) : undefined;
    const reserve = terms.reduce((s, t) => s + t.reserve, 0n);

    const current = (isDebt: boolean) =>
        terms.filter((t) => debts.includes(t.kind) === isDebt).reduce((s, t) => s + t.current, 0n);

    const missing = terms.filter((t) => t.unknown !== 0n);
    const liquid = current(false),
        short = current(true);
    const months = Array.from({ length: width }, (_, i) => shift(first, i)).filter(
        (m) => m >= begin && m <= end,
    );
    const required = data.plan?.essential ?? [];
    const necessary = amount(result.paidOut, required);
    const hasReserve = terms.some((t) => t.rule?.reserve);
    const paidOff = active
        .filter((e) => e.mode === "资产出售")
        .reduce((v, e) => v + BigInt(e.lines.find(([, k]) => k === "车贷")?.[2] ?? 0), 0n);
    const service =
        paidOff +
        active
            .filter((e) => ["偿还贷款", "信用卡还款"].includes(e.mode))
            .reduce((s, e) => s + BigInt(e.cents), 0n);
    const recurring = amount(result.received, ["租金", "利息", "分红"]);
    const sales = active.filter((e) => ["投资卖出", "投资赎回"].includes(e.mode));
    const realized = sales.reduce((s, e) => s + BigInt(e.realized ?? 0), 0n);
    const top = [...result.spent.values()].sort((a, b) => Number(b.value - a.value))[0];
    const growth = endNet - startNet;
    const notes = [
        "净资产变动 " +
            money(growth) +
            " 元，其中收支结余 " +
            money(net) +
            " 元，估值、交易差额及受赠 " +
            money(growth - net) +
            " 元。",
    ];
    if (prior)
        notes.push(
            "与上期相比，收入变动 " +
                money(incoming - prior.incoming) +
                " 元，支出变动 " +
                money(out - prior.out) +
                " 元，结余变动 " +
                money(net - prior.net) +
                " 元。",
        );
    if (top && top.value > 0n)
        notes.push(
            "最大支出为" +
                top.name +
                "，共 " +
                money(top.value) +
                " 元，占支出 " +
                ratio(top.value, out) +
                "。",
        );
    if (net > 0n && result.delta < 0n) notes.push("本期有结余但现金减少，请检查投资、还本与跨期收付。");
    if (missing.length) notes.push(missing.length + " 项账户尚未设置期限，流动比率暂不计算。");
    else if (liquid < short)
        notes.push("流动资产低于短期负债 " + money(short - liquid) + " 元，请核对近期到期日。");
    let floating = 0n,
        unknownCost = false;
    for (const a of data.opening.rows) {
        if (!a.position || a.kind !== "投资") continue;
        const balance = result.balances.get(a.name)!;
        const cost = balance.items.length ? balance.items[0].holding_cost : a.position.cost;
        if (cost == null) {
            if (balance.value || balance.items.length || BigInt(a.position.quantity)) unknownCost = true;
        } else floating += balance.value - BigInt(cost);
    }
    const metrics = [
        ["期末持仓浮盈亏", unknownCost ? "成本未知" : money(floating), "按数量管理的投资市值减剩余成本"],
        ["净资产增长率", ratio(growth, startNet), "净资产增减 / 期初净资产"],
        [
            "现金比率",
            missing.some((t) => debts.includes(t.kind)) ? "待分类" : ratio(result.endCash, short),
            "期末现金 / 流动负债",
        ],
        ["储蓄率", ratio(net, incoming), "本期结余 / 收入"],
        ["劳动收入占比", ratio(amount(earned, ["工资", "奖金"]), incoming), "工资及奖金 / 收入"],
        ["资产负债率", ratio(debtTotal, assetTotal), "期末负债 / 总资产"],
        ["流动比率", missing.length ? "待分类" : ratio(liquid, short), "流动资产 / 流动负债"],
        ["实际偿债支出比", ratio(service, result.settled.incoming), "贷款本息及信用卡还款 / 实收收入"],
        [
            "应急资金覆盖",
            !hasReserve
                ? "待设储备"
                : !required.length
                  ? "待选分类"
                  : necessary > 0n
                    ? ((Number(reserve) * months.length) / Number(necessary)).toFixed(1) + " 个月"
                    : "—",
            "应急储备 / 本期月均必要实支",
        ],
        [
            "经常性资产收入覆盖率",
            ratio(recurring, result.settled.out),
            "实收租金、利息、分红 / 实支（未扣相关费用）",
        ],
        [
            "已实现卖出收益",
            sales.some((s) => s.realized == null) ? "成本未知" : money(realized),
            "实际到账减结转成本，已扣卖出手续费",
        ],
        ["卖出手续费", money(sales.reduce((s, e) => s + BigInt(e.fee ?? 0), 0n)), "仅统计已登记的卖出费用"],
    ];
    const targets = [
        ["净资产", endNet],
        ["应急储备", reserve],
        [
            "年度结余",
            kind === "年度"
                ? net
                : report(data, end.slice(0, 4), false, end + "-31" < today ? end + "-31" : today).net,
        ],
    ] as const;
    return {
        result,
        prior,
        months,
        notes,
        metrics,
        targets,
        key,
        begin,
        end,
        growth,
        reserve,
    };
}
