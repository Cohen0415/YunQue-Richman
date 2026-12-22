const assets = ["现金", "银行", "电子钱包", "投资", "实物资产", "应收款", "预付"];
const debts = ["信用卡", "房贷", "车贷", "其他借款", "应付款"];
export type Profile = {
    category: string;
    liquid: boolean;
    earning: boolean;
    upkeep: boolean;
    depreciating: boolean;
    personal: boolean;
    portfolio?: boolean | null;
};
type Row = {
    profile?: Profile | null;
    position?: import("./positions").Position | null;
    quote?: string;
    name: string;
    kind: string;
    cents: string;
};
type Book = { revision: number; date: string; rows: Row[] };
const today = new Date().toLocaleDateString("sv-SE");
const initial: Book = {
    revision: 0,
    date: today,
    rows: [
        ["现金", "现金"],
        ["银行", "银行卡"],
        ["电子钱包", "微信"],
        ["电子钱包", "支付宝"],
        ["信用卡", "信用卡"],
    ].map(([kind, name]) => ({ kind, name, cents: "" })),
};

function parse(s: string) {
    if (!s) return 0n;
    if (!/^\d{1,12}(\.\d{0,2})?$/.test(s)) return null;
    const [a, b = ""] = s.split(".");
    return BigInt(a + b.padEnd(2, "0"));
}

function money(n: bigint) {
    const a = n < 0n ? -n : n;
    return (n < 0n ? "−" : "") + (a / 100n).toLocaleString("en-US") + "." + String(a % 100n).padStart(2, "0");
}

export { money, parse, assets, debts, today, initial };
export type { Book, Row };
