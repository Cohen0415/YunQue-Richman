import type { Term } from "./plan";
export const moneyKinds = ["银行", "现金", "电子钱包"];

export function splitTerm(terms: Term[], a: { name: string; kind: string }, value: bigint, month: string) {
    const preset = moneyKinds.includes(a.kind) || a.kind === "信用卡" ? "current" : "unknown";
    const rule = terms
        .filter((t) => t.name === a.name && t.kind === a.kind && t.month <= month)
        .sort((a, b) => b.month.localeCompare(a.month))[0];
    const scope = rule?.scope ?? preset;
    const current =
        scope === "current"
            ? value
            : scope === "split"
              ? BigInt(rule!.amount) > value
                  ? value
                  : BigInt(rule!.amount)
              : 0n;
    const long = scope === "unknown" ? 0n : value - current;
    const reserve = rule?.reserve && current > 0n ? current : 0n;
    return {
        current,
        long,
        unknown: value - current - long,
        reserve,
        scope,
        rule,
    };
}
