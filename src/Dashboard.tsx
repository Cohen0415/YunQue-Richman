import Choice, { choices } from "./Choice";
import TransactionTime from "./TransactionTime";
import Reconcile from "./Reconcile";
import { Fragment } from "react";
import { nowTime, numeric, sorts, sorted, statement, totals, minutes } from "./flow";
import type { Item } from "./reports";
import MonthPicker, { DayPicker } from "./MonthPicker";
import { isMac } from "./platform";
import { AssetOverview, categories } from "./Assets";
import { Holdings, portfolioRows, positionUnits } from "./Holdings";
import { decimal, micros, market, price } from "./positions";
import SettingsPage from "./SettingsPage";
import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button, Modal, Dropdown, Empty, Segmented } from "antd";
import {
    Plus,
    ChevronLeft,
    ChevronRight,
    ChartPie,
    Search,
    Utensils,
    House,
    TramFront,
    ShoppingBag,
    HeartPulse,
    Popcorn,
    BriefcaseBusiness,
    TrendingUp,
    GraduationCap,
    Gift,
    Shield,
    ReceiptText,
    type LucideIcon,
    LayoutDashboard,
    ChartNoAxesCombined,
    BookOpen,
    Settings,
    Wallet,
    ArrowUpRight,
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowRight,
    CreditCard,
    Pencil,
    Ellipsis,
    Undo2,
    Copy,
    Trash2,
} from "lucide-react";
import { money, parse, assets, debts, today } from "./model";
import bird from "../src-tauri/icons/icon.png";
import "./dashboard.css";
import "./workspace.css";

const modes = [
    "支出",
    "收入",
    "转账",
    "信用卡还款",
    "偿还贷款",
    "预付分摊",
    "跨期收入",
    "投资买入",
    "投资赎回",
    "资产估值",
    "取得借款",
    "借出款项",
    "收回借款",
    "非现金赠与",
    "投资卖出",
];
const icons = [ArrowUpRight, ArrowDownLeft, ArrowLeftRight, CreditCard];
const symbols = new Map<string, LucideIcon>(
    Object.entries({
        餐饮: Utensils,
        居住: House,
        交通: TramFront,
        购物: ShoppingBag,
        教育: GraduationCap,
        医疗: HeartPulse,
        娱乐: Popcorn,
        人情: Gift,
        保险: Shield,
        税费: ReceiptText,
        工资: BriefcaseBusiness,
        奖金: Gift,
        投资收益: TrendingUp,
        租金: House,
    }),
);
const expense = ["餐饮", "居住", "交通", "购物", "教育", "医疗", "娱乐", "人情", "保险", "税费", "其他支出"];
const income = ["工资", "奖金", "经营收入", "投资收益", "租金", "利息", "分红", "其他收入"];
import PhysicalForm from "./PhysicalForm";
import { physicalModes, archivedAssets, automatic, report, type State } from "./reports";
import Review, { Reminder } from "./Review";
import BookManagement from "./BookManagement";
import Reports from "./ReportPage";
import { QuickLock } from "./Protection";
import Journal from "./Journal";
import Budget from "./Budget";
import Trend from "./Trend";
const pages = {
    日常记账: LayoutDashboard,
    财务报表: ChartNoAxesCombined,
    财务复盘: TrendingUp,
    账本管理: BookOpen,
    软件设置: Settings,
};
export type Page = keyof typeof pages;

export default function Dashboard({
    onEdit: editBook,
    page,
    view,
}: {
    onEdit: (opening: State["opening"]) => void;
    page: Page;
    view: (page: Page) => void;
}) {
    const [data, set] = useState<State>();
    const [panel, switchPanel] = useState("预算");
    const [structure, showStructure] = useState(false);
    const [editing, edit] = useState<Item>();
    const [original, from] = useState<Item>();
    const [clock, time] = useState(nowTime);
    const [checking, check] = useState("");
    const [order, sort] = useState(() => {
        const n = Number(localStorage.getItem("yunque.order"));
        return sorts[n] ? n : 0;
    });
    const [manual, journal] = useState(false);
    const [transferFee, setTransferFee] = useState("");
    const [included, setIncluded] = useState(false);
    const [interest, rate] = useState("");
    const [months, spread] = useState("12");
    const [occurrence, attribute] = useState("");
    const [paid, setPaid] = useState(false);
    const [error, fail] = useState("");
    const [mode, choose] = useState("");
    const transfer = mode === "转账";
    const [source, select] = useState("");
    const [dest, to] = useState("");
    const [creating, setCreating] = useState(false);
    const [investmentName, setInvestmentName] = useState("");
    const [investmentKind, setInvestmentKind] = useState("");
    const [unit, setUnit] = useState("");
    useEffect(() => {
        if (mode !== "投资买入") {
            setCreating(false);
            setInvestmentName("");
            setInvestmentKind("");
            setUnit("");
        }
    }, [mode]);
    const [buyPrice, setBuyPrice] = useState("");
    const [units, setUnits] = useState("");
    const [amount, fill] = useState("");
    const [date, when] = useState(today);
    const [note, write] = useState("");
    const [month, period] = useState(today.slice(0, 7));
    const [filter, filterBy] = useState("");
    const [search, query] = useState("");
    const [kind, type] = useState("");
    const [busy, lock] = useState(false);
    const [limit, more] = useState(30);
    const [modal, context] = Modal.useModal();
    useEffect(() => {
        invoke<State>("activity")
            .then(set)
            .catch((e) => fail(String(e)));
    }, []);

    function open() {
        edit(undefined);
        from(undefined);
        time(nowTime());
        spread("12");
        choose("支出");
        setUnits("");
        setBuyPrice("");
        fill("");
        rate("");
        setTransferFee("");
        setIncluded(false);
        attribute("");
        to("");
        write("");
        when(new Date().toLocaleDateString("sv-SE"));
        fail("");
    }

    useEffect(() => {
        function key(e: KeyboardEvent) {
            if (
                !(isMac ? e.metaKey : e.ctrlKey) ||
                e.altKey ||
                e.shiftKey ||
                e.repeat ||
                structure ||
                checking ||
                document.querySelector(".help-dialog,.transfer-dialog,.password-dialog,.review-dialog")
            )
                return;
            if (e.key.toLowerCase() === "n" && !manual && !mode && data && !busy) {
                e.preventDefault();
                open();
            }
            if (e.key.toLowerCase() === "s" && mode && !busy) {
                if (document.querySelector(".ant-modal-confirm")) return;
                e.preventDefault();
                document.querySelector<HTMLFormElement>("#entry")?.requestSubmit();
            }
        }

        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    }, [mode, data, busy, manual, structure, checking]);
    if (!data) return <div className="loading">{error || "正在读取流水…"}</div>;
    const { opening, entries, balances, revision } = data;

    const onEdit = () => editBook(opening);

    const accounts = [...opening.rows, ...automatic]
        .map((r, i) => ({
            ...r,
            value: BigInt(balances[i]),
        }))
        .filter((a, i) => i < opening.rows.length || a.value !== 0n);
    const archived = archivedAssets(data);
    const portfolio = portfolioRows(data).filter((a) => !archived.has(a.name));
    const panels = [
        ...(month && month >= opening.date.slice(0, 7) ? ["预算"] : []),
        "账户",
        ...(portfolio.length ? ["持仓"] : []),
    ];
    const active = panels.includes(panel) ? panel : "账户";
    const cash = assets.slice(0, 3);

    const sum = (types: string[]) =>
        accounts.reduce((s, a) => (types.includes(a.kind) ? s + a.value : s), 0n);

    function displayBalance(a: { kind: string; value: bigint }) {
        if (a.kind === "信用卡" && a.value < 0n) return "溢缴 " + money(-a.value);
        return (debts.includes(a.kind) ? "欠 " : "") + money(a.value);
    }

    const total = sum(assets),
        debt = sum(debts);
    const list = entries.filter((e) => !e.parent && e.date.startsWith(month));
    const { incoming, out, issues, settled, passive } = report(data, month, paid, today);
    const shown = list.filter(
        (e) =>
            (!search ||
                [
                    ...e.lines.map((line) => line[0]),
                    e.note,
                    e.account,
                    e.target,
                    e.category,
                    e.mode,
                    money(BigInt(e.cents)).replaceAll(",", ""),
                ]
                    .join(" ")
                    .toLowerCase()
                    .includes(search.trim().toLowerCase())) &&
            (!kind || kind === e.mode) &&
            (!filter ||
                e.lines.some(([name, k]) => name === filter && !["收入", "支出", "净资产"].includes(k))),
    );

    function shiftMonth(delta: number) {
        const d = new Date((month || today.slice(0, 7)) + "-01T12:00:00");
        d.setMonth(d.getMonth() + delta);
        period(d.toLocaleDateString("sv-SE").slice(0, 7));
    }

    const checkedIds = new Set(data.checks?.[filter]?.checked);
    sorted(shown, order);
    const days = totals(shown);
    const running = statement(data, filter);
    const selected = opening.rows.find((a) => a.name === filter);
    const lockedParents = new Set(
        entries.filter((e) => e.parent && e.date.slice(0, 7) <= data.closed).map((e) => e.parent),
    );
    const refunded = new Map<number, bigint>();
    for (const e of entries)
        if (e.refund_of) refunded.set(e.refund_of, (refunded.get(e.refund_of) ?? 0n) + BigInt(e.cents));

    function orderBy(n: number) {
        sort(n);
        localStorage.setItem("yunque.order", String(n));
        more(30);
    }

    function populate(e: Item, copy = false) {
        open();
        from(e);
        if (!copy) {
            edit(e);
            when(e.date);
            time(e.clock ?? "");
        }
        if (e.mode === "高级凭证") {
            choose("");
            journal(true);
            return;
        }
        const children = entries.filter((v) => v.parent === e.id);
        choose(e.mode);
        select(e.account);
        to(["预付分摊", "跨期收入"].includes(e.mode) ? e.category : e.target);
        const extraFee = e.mode === "转账" && !e.fee_included ? BigInt(e.fee ?? 0) : 0n;
        if (e.mode === "转账") {
            setIncluded(!!e.fee_included);
            setTransferFee(e.fee ? numeric(e.fee) : "");
        } else rate(numeric(e.fee ?? (e.interest || "0")));
        write(e.note);
        spread(String(children.length || 12));
        attribute(children[0]?.date ?? "");
        if (e.quantity) setUnits(decimal(BigInt(e.quantity)));
        const pos = data?.holdings?.[opening.rows.findIndex((a) => a.name === e.account)];
        fill(
            e.valuation && pos
                ? price(BigInt(e.valuation), BigInt(pos.quantity))
                : numeric(e.valuation ?? String(BigInt(e.cents) - extraFee)),
        );
    }

    const valuation = mode === "资产估值";
    const gift = mode === "非现金赠与",
        sale = mode === "投资卖出",
        receivable = ["借出款项", "收回借款"].includes(mode),
        borrowing = mode === "取得借款";
    const sources =
        valuation || gift
            ? accounts.filter(
                  (a) =>
                      ["投资", "实物资产"].includes(a.kind) &&
                      (!archived.has(a.name) || editing?.account === a.name),
              )
            : accounts.filter((a) => cash.includes(a.kind) || (mode === "支出" && a.kind === "信用卡"));
    const account =
        mode === "退款" && original
            ? original.account
            : (sources.find((a) => a.name === source)?.name ?? sources[0]?.name ?? "");
    const isIncome = mode === "收入" || mode === "跨期收入";
    const category = isIncome || mode === "支出" || mode === "预付分摊";
    const options = category
        ? isIncome
            ? income
            : expense
        : accounts
              .filter((a) =>
                  mode === "转账"
                      ? cash.includes(a.kind) && a.name !== account
                      : receivable
                        ? a.kind === "应收款" && opening.rows.some((row) => row.name === a.name)
                        : sale
                          ? a.kind === "投资" &&
                            !!data.holdings?.[opening.rows.findIndex((row) => row.name === a.name)]
                          : mode === "偿还贷款" || borrowing
                            ? ["房贷", "车贷", "其他借款"].includes(a.kind)
                            : mode.startsWith("投资")
                              ? a.kind === "投资"
                              : a.kind === "信用卡",
              )
              .map((a) => a.name);
    const addingInvestment = mode === "投资买入" && (creating || !options.length);
    const target = addingInvestment
        ? investmentName.trim()
        : mode === "退款" && original
          ? original.target
          : gift
            ? "非现金赠与"
            : valuation
              ? "估值变动"
              : options.includes(dest)
                ? dest
                : (options[0] ?? "");
    const index = addingInvestment
        ? -1
        : opening.rows.findIndex((r) => r.name === (valuation || gift ? account : target));
    const holding = addingInvestment
        ? unit
            ? { unit, quantity: "0" }
            : undefined
        : valuation || gift || mode.startsWith("投资")
          ? data.holdings?.[index]
          : undefined;
    const qty = BigInt(holding?.quantity ?? 0),
        current = BigInt(balances[index] ?? 0);
    const sold = mode === "投资赎回" || sale;
    const count = micros(units);
    const buying = holding && mode === "投资买入";
    const priorSale = editing?.mode === mode && sold && editing.target === target && editing.quantity;
    const available = qty + (priorSale ? BigInt(priorSale) : 0n);
    const saleValue = current + (priorSale ? BigInt(editing!.cents) : 0n);
    const gross = sale && buyPrice && count ? parse(market(count, buyPrice)) : null;
    const fee = sale ? parse(interest) : 0n;
    const computed = sale
        ? buyPrice
            ? gross && fee !== null && gross > fee
                ? numeric(String(gross - fee))
                : ""
            : amount
        : editing?.valuation &&
            valuation &&
            account === editing.account &&
            holding &&
            amount === price(BigInt(editing.valuation), qty)
          ? numeric(editing.valuation)
          : buying && buyPrice
            ? count
                ? market(count, buyPrice)
                : ""
            : holding && valuation
              ? market(qty, amount)
              : holding && sold
                ? priorSale && count === BigInt(priorSale)
                    ? numeric(editing!.cents)
                    : available && count
                      ? money((saleValue * count + available / 2n) / available).replaceAll(",", "")
                      : ""
                : amount;
    const charge = transfer ? parse(transferFee) : 0n;
    const requested = parse(computed);
    const deduction =
        requested && charge !== null ? requested + (included && transfer ? 0n : charge) : requested;
    const arrival = deduction && charge !== null ? deduction - charge : null;

    async function save(undo: number | null = null) {
        if (!undo && mode === "跨期收入" && (!occurrence || occurrence > date || occurrence < opening.date))
            return fail("请选择起账日至到账日期之间的归属日期");
        if (!undo && addingInvestment && opening.rows.some((row) => row.name === target))
            return fail("账户名称已存在，请选择已有账户或更换名称");
        const n = deduction;
        if (!undo && transfer) {
            if (charge === null) return fail("手续费请填写非负金额，最多两位小数");
            if (arrival !== null && arrival <= 0n) return fail("手续费必须小于转账金额");
            if (n && n > 99999999999999n) return fail("实际扣款超出金额上限");
        }
        if (!undo && sale && (fee === null || (buyPrice && gross === null)))
            return fail("请检查卖出单价和手续费");
        if (!undo && holding) {
            if (valuation && (!qty || micros(amount) === null)) return fail("请检查持仓和单价，最多六位小数");
            if (!valuation && (!count || (sold && count > available && !priorSale)))
                return fail("请检查交易数量，最多六位小数，不能超出可赎回数量");
            if (buying && buyPrice && micros(buyPrice) === null)
                return fail("买入单价最多 12 位整数、6 位小数");
            if (sold && !n) return fail("赎回市值不足一分，请检查估值和赎回数量");
        }
        if (!undo && mode === "偿还贷款" && (parse(interest) === null || !interest))
            return fail("请输入利息金额，纯本金请填 0");
        if (!undo && ((!n && !(valuation && amount !== "" && n === 0n)) || !target || !account))
            return fail("请填写大于零的金额（最多两位小数），并选择可用账户。");
        if (!undo && !editing && n) {
            const similar = entries.find(
                (e) =>
                    !e.parent &&
                    e.account === account &&
                    e.mode === mode &&
                    e.date === date &&
                    BigInt(e.cents) === n &&
                    e.clock &&
                    clock &&
                    Math.abs(minutes(e.clock) - minutes(clock)) <= 10,
            );
            if (
                similar &&
                !(await modal.confirm({
                    title: "发现相似流水，是否重复记账？",
                    content: [
                        similar.date,
                        similar.clock,
                        account,
                        similar.note || similar.category,
                        money(n),
                    ].join(" · "),
                    okText: "仍然保存",
                    cancelText: "返回检查",
                }))
            )
                return;
        }
        lock(true);
        fail("");
        try {
            set(
                await invoke<State>("change_activity", {
                    revision,
                    input: undo
                        ? null
                        : {
                              date,
                              clock,
                              new_investment: addingInvestment
                                  ? { category: investmentKind, unit: unit || null }
                                  : null,
                              refund_of: mode === "退款" ? (editing?.refund_of ?? original?.id) : null,
                              mode,
                              account,
                              target,
                              cents: String(n),
                              quantity: holding && !valuation ? String(count) : null,
                              note: note.trim(),
                              interest: sale ? "0" : String(parse(interest) ?? 0n),
                              fee: transfer ? String(charge) : sale ? String(fee) : null,
                              fee_included: transfer && included,
                              months: mode === "预付分摊" ? Number(months) : 0,
                              occurrence,
                          },
                    undo: undo ?? editing?.id ?? null,
                }),
            );
            if (!undo) {
                if (page !== "财务复盘" || !valuation) view("日常记账");
                choose("");
                period(date.slice(0, 7));
                if (!editing || (filter && filter !== account && filter !== target)) filterBy("");
                query("");
                type("");
                select(account);
            }
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <>
            {context}
            {checking && (
                <Reconcile
                    data={data}
                    initial={checking}
                    close={() => check("")}
                    done={(s) => {
                        set(s);
                        check("");
                    }}
                />
            )}
            <header>
                <div>
                    <img src={bird} alt="" />
                    云雀记账
                    <nav className="primary-nav" aria-label="主导航">
                        {(Object.keys(pages) as Page[]).map((item) => {
                            const Icon = pages[item];
                            return (
                                <button
                                    key={item}
                                    aria-current={page === item ? "page" : undefined}
                                    onClick={() => {
                                        view(item);
                                        window.scrollTo(0, 0);
                                    }}
                                >
                                    <Icon size={17} />
                                    {item}
                                </button>
                            );
                        })}
                    </nav>
                    <QuickLock />
                </div>
            </header>
            <main className="dash">
                <div className="intro">
                    {page === "日常记账" ? (
                        <div className="month-tools">
                            <Button type="text" aria-label="上个月" onClick={() => shiftMonth(-1)}>
                                <ChevronLeft size={19} />
                            </Button>
                            <MonthPicker label="月份" allowAll value={month} change={period} />
                            <Button type="text" aria-label="下个月" onClick={() => shiftMonth(1)}>
                                <ChevronRight size={19} />
                            </Button>
                            <Button
                                type={!month ? "primary" : "default"}
                                onClick={() => period(month ? "" : today.slice(0, 7))}
                            >
                                {month ? "全部月份" : "返回本月"}
                            </Button>
                            {month && month !== today.slice(0, 7) && (
                                <Button aria-label="本月" onClick={() => period(today.slice(0, 7))}>
                                    本月
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div>
                            <h1>{page}</h1>
                            {page === "财务报表" && <p>起账于 {opening.date}　·　人民币（元）</p>}
                        </div>
                    )}
                    {manual && (
                        <Journal
                            initial={original}
                            replace={editing?.id}
                            data={data}
                            expense={expense}
                            income={income}
                            cancel={() => journal(false)}
                            done={(s, d) => {
                                set(s);
                                period(d.slice(0, 7));
                                query("");
                                filterBy("");
                                type("");
                                fail("");
                                view("日常记账");
                                journal(false);
                            }}
                        />
                    )}
                    {page === "日常记账" && (
                        <div className="tools">
                            <Button
                                size="large"
                                onClick={() => check(selected?.name ?? opening.rows[0].name)}
                            >
                                账户对账
                            </Button>
                            <Button
                                size="large"
                                disabled={busy}
                                onClick={() => {
                                    edit(undefined);
                                    from(undefined);
                                    journal(true);
                                }}
                            >
                                高级凭证
                            </Button>
                            <Button type="primary" size="large" onClick={open} disabled={busy}>
                                <Plus size={18} />
                                记一笔
                            </Button>
                        </div>
                    )}
                </div>
                {page === "日常记账" && <Reminder data={data} set={set} go={() => view("财务复盘")} />}
                {page === "财务复盘" ? (
                    <Review
                        data={data}
                        set={set}
                        categories={expense}
                        check={check}
                        estimate={(name, d) => {
                            open();
                            choose("资产估值");
                            select(name);
                            when(d);
                        }}
                    />
                ) : page === "软件设置" ? (
                    <SettingsPage data={data} />
                ) : page === "账本管理" ? (
                    <BookManagement
                        edit={onEdit}
                        data={data}
                        set={set}
                        initial={month || today.slice(0, 7)}
                    />
                ) : page === "财务报表" ? (
                    <Reports data={data} paid={paid} setPaid={setPaid} initial={month || today.slice(0, 7)} />
                ) : (
                    <>
                        {!!issues.length && <p role="alert">{issues.join("；")}</p>}
                        <Modal
                            title="资产结构"
                            width={740}
                            open={structure}
                            footer={null}
                            onCancel={() => showStructure(false)}
                        >
                            <AssetOverview
                                accounts={accounts}
                                total={total}
                                month={month}
                                passive={passive}
                                spending={settled.out}
                                edit={onEdit}
                                busy={busy}
                            />
                        </Modal>
                        <div className="layout">
                            <section className="history">
                                <div className="basis">
                                    <h2>{month ? "月度收支" : "累计收支"}</h2>
                                    <Choice
                                        aria-label="收支口径"
                                        value={paid ? "paid" : "incurred"}
                                        onChange={(value) => setPaid(value === "paid")}
                                        options={[
                                            { value: "incurred", label: "按归属月" },
                                            { value: "paid", label: "按实际收付" },
                                        ]}
                                    />
                                    <span>
                                        {paid
                                            ? "信用卡按还款日计支出，含期初欠款"
                                            : "含跨期归属和本月摊销，明细按交易日列示"}
                                    </span>
                                </div>
                                <div className="metrics">
                                    {["收入", "支出", "结余"].map((label, i) => (
                                        <div key={label}>
                                            {label}
                                            <strong className={["green", "red", ""][i]}>
                                                {money([incoming, out, incoming - out][i])}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                                <div className="filters">
                                    <h2>
                                        交易流水 <small>{shown.length} 笔</small>
                                    </h2>
                                    <label className="find">
                                        <Search size={16} />
                                        <input
                                            type="search"
                                            aria-label="搜索流水"
                                            placeholder="搜索流水"
                                            value={search}
                                            onChange={(e) => query(e.target.value)}
                                        />
                                    </label>
                                    <Choice
                                        aria-label="筛选账户"
                                        value={filter}
                                        onChange={(value) => filterBy(value)}
                                        options={[
                                            { value: "", label: "全部账户" },
                                            ...choices(accounts.map((a) => a.name)),
                                        ]}
                                    />
                                    <Choice
                                        aria-label="筛选类型"
                                        value={kind}
                                        onChange={(value) => type(value)}
                                        options={[
                                            { value: "", label: "全部类型" },
                                            ...choices([...modes, ...physicalModes, "退款", "高级凭证"]),
                                        ]}
                                    />
                                    <Choice
                                        aria-label="流水排序"
                                        value={order}
                                        onChange={(value) => orderBy(value)}
                                        options={sorts.map((label, value) => ({ value, label }))}
                                    />
                                </div>
                                {(search || filter || kind) && (
                                    <div className="filtered">
                                        仅筛选流水，收支合计不变
                                        <Button
                                            type="link"
                                            onClick={() => {
                                                query("");
                                                filterBy("");
                                                type("");
                                            }}
                                        >
                                            清空筛选
                                        </Button>
                                    </div>
                                )}
                                <div className="line columns">
                                    <button onClick={() => orderBy(order === 0 ? 1 : 0)}>
                                        {order < 2 ? "时间" : "日期时间"}
                                        {order < 2 ? (order ? " ↑" : " ↓") : ""}
                                    </button>
                                    <span>分类 / 类型</span>
                                    <span>账户</span>
                                    <span>备注</span>
                                    <button onClick={() => orderBy(order === 4 ? 5 : 4)}>
                                        金额{order >= 4 ? (order === 4 ? " ↓" : " ↑") : "（元）"}
                                    </button>
                                    <span>交易后余额</span>
                                    <span />
                                </div>
                                {!mode && error && <p role="alert">{error}</p>}

                                {shown.slice(0, limit).map((e, index) => {
                                    const day = days.get(e.date)!;
                                    const movement = running.get(e.id);
                                    const left = BigInt(e.cents) - (refunded.get(e.id) ?? 0n);
                                    const locked =
                                        e.date.slice(0, 7) <= data.closed ||
                                        refunded.has(e.id) ||
                                        lockedParents.has(e.id);
                                    const refund = e.mode === "退款";
                                    const delta = selected ? movement?.[0].delta : undefined;
                                    const checked = selected && checkedIds.has(e.id);
                                    const isTransfer = e.mode === "转账";
                                    const isSale = e.mode === "资产出售";
                                    const transferCharge = isTransfer ? BigInt(e.fee ?? 0) : 0n;
                                    const saleResult = isSale
                                        ? -BigInt(e.lines.find(([, k]) => k === "净资产")?.[2] ?? 0)
                                        : 0n;

                                    const i = modes.indexOf(e.mode),
                                        Icon =
                                            (i < 2 && i >= 0 ? symbols.get(e.target) : undefined) ??
                                            icons[i] ??
                                            Wallet;
                                    return (
                                        <Fragment key={e.id}>
                                            {order < 2 && shown[index - 1]?.date !== e.date && (
                                                <div className="day-title">
                                                    <strong>
                                                        {e.date}
                                                        {" · "}
                                                        {new Date(e.date + "T12:00:00").toLocaleDateString(
                                                            "zh-CN",
                                                            { weekday: "short" },
                                                        )}
                                                    </strong>
                                                    <span>
                                                        {day.income !== 0n &&
                                                            "收入 " + money(day.income) + "　"}
                                                        支出 {money(day.expense)}
                                                    </span>
                                                </div>
                                            )}
                                            <div
                                                className="line"
                                                title={e.recorded ? "记账时间 " + e.recorded : undefined}
                                            >
                                                <time dateTime={e.date}>
                                                    {order >= 2 && (
                                                        <div>{month ? e.date.slice(5) : e.date}</div>
                                                    )}
                                                    {e.clock || <span title="未记录交易时间">—</span>}
                                                    {checked && <p className="green">已核对</p>}
                                                </time>
                                                <div className="category">
                                                    <div className={"symbol s" + i}>
                                                        <Icon size={17} />
                                                    </div>
                                                    <strong>{i >= 0 && i < 2 ? e.target : e.mode}</strong>
                                                </div>
                                                {isTransfer || isSale ? (
                                                    <div className="account-route">
                                                        <span>{isSale ? e.target : e.account}</span>
                                                        <span>
                                                            <ArrowRight
                                                                size={14}
                                                                aria-label={isSale ? "出售收款至" : "转入"}
                                                            />
                                                            {isSale ? e.account : e.target}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        {e.account}
                                                        {refund && " · " + e.target + " #" + e.refund_of}
                                                        {refunded.has(e.id) && (
                                                            <p>已退 {money(refunded.get(e.id)!)}</p>
                                                        )}

                                                        {physicalModes.includes(e.mode) &&
                                                        e.account !== e.target
                                                            ? " · " + e.target
                                                            : i >= 2
                                                              ? " · " +
                                                                (e.mode === "预付分摊" ||
                                                                e.mode === "跨期收入"
                                                                    ? e.category
                                                                    : e.target)
                                                              : ""}
                                                        {e.mode === "偿还贷款" &&
                                                            " · 利息 " + money(BigInt(e.interest))}
                                                        {e.mode === "跨期收入" &&
                                                            " · 归属 " +
                                                                entries.find((x) => x.parent === e.id)?.date}
                                                        {e.mode === "预付分摊" &&
                                                            " · " +
                                                                entries.filter((x) => x.parent === e.id)
                                                                    .length +
                                                                " 期"}
                                                    </div>
                                                )}
                                                <div className="detail">
                                                    {e.note || (transferCharge > 0n ? null : "—")}
                                                    {transferCharge > 0n && (
                                                        <p>手续费 {money(transferCharge)}</p>
                                                    )}
                                                    {e.quantity && (
                                                        <p>
                                                            {decimal(BigInt(e.quantity))}{" "}
                                                            {
                                                                data.holdings?.[
                                                                    opening.rows.findIndex(
                                                                        (a) =>
                                                                            a.name ===
                                                                            (e.mode === "非现金赠与"
                                                                                ? e.account
                                                                                : e.target),
                                                                    )
                                                                ]?.unit
                                                            }
                                                        </p>
                                                    )}
                                                    {isSale && (
                                                        <>
                                                            {saleResult !== 0n && (
                                                                <p
                                                                    className={
                                                                        saleResult > 0n ? "green" : "red"
                                                                    }
                                                                >
                                                                    {saleResult > 0n
                                                                        ? "处置收益"
                                                                        : "处置损失"}{" "}
                                                                    {money(
                                                                        saleResult > 0n
                                                                            ? saleResult
                                                                            : -saleResult,
                                                                    )}{" "}
                                                                    元
                                                                </p>
                                                            )}
                                                            {BigInt(e.fee ?? 0) > 0n && (
                                                                <p>费用 {money(BigInt(e.fee!))} 元</p>
                                                            )}
                                                            {e.loan && (
                                                                <p>
                                                                    结清 {e.loan} 本金{" "}
                                                                    {money(
                                                                        BigInt(
                                                                            e.lines.find(
                                                                                ([, k]) => k === "车贷",
                                                                            )?.[2] ?? 0,
                                                                        ),
                                                                    )}{" "}
                                                                    元
                                                                </p>
                                                            )}
                                                        </>
                                                    )}
                                                    {e.realized != null && (
                                                        <p>已实现 {money(BigInt(e.realized))} 元</p>
                                                    )}
                                                    {e.mode === "高级凭证" && (
                                                        <details>
                                                            <summary>查看 {e.lines.length} 条分录</summary>
                                                            {e.lines.map(([a, k, n], j) => (
                                                                <p key={j}>
                                                                    {BigInt(n) > 0n ? "借" : "贷"} · {k} · {a}
                                                                    　
                                                                    {money(
                                                                        BigInt(n) > 0n
                                                                            ? BigInt(n)
                                                                            : -BigInt(n),
                                                                    )}
                                                                </p>
                                                            ))}
                                                        </details>
                                                    )}
                                                    {!!e.allocation.length && (
                                                        <p>
                                                            抵扣：
                                                            {e.allocation
                                                                .map(
                                                                    ([label, n]) =>
                                                                        label + " " + money(BigInt(n)),
                                                                )
                                                                .join("、")}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="entry-amount">
                                                    <strong
                                                        className={
                                                            delta !== undefined
                                                                ? delta < 0n
                                                                    ? "red"
                                                                    : "green"
                                                                : refund
                                                                  ? "green"
                                                                  : ["red", "green"][i]
                                                        }
                                                    >
                                                        {delta !== undefined
                                                            ? (delta > 0n ? "+" : "") + money(delta)
                                                            : (refund
                                                                  ? "+"
                                                                  : e.mode === "资产估值"
                                                                    ? e.lines[0][1] === "净资产"
                                                                        ? "−"
                                                                        : "+"
                                                                    : (["−", "+"][i] ?? "")) +
                                                              money(BigInt(e.cents))}
                                                    </strong>
                                                    {transferCharge > 0n && (
                                                        <p>
                                                            {delta !== undefined && delta > 0n
                                                                ? "扣款 " + money(BigInt(e.cents))
                                                                : "到账 " +
                                                                  money(BigInt(e.cents) - transferCharge)}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="after-balance">
                                                    {movement?.map((m) => (
                                                        <div key={m.name}>
                                                            {(movement.length > 1 ||
                                                                m.name !== e.account) && <p>{m.name}</p>}
                                                            {money(m.balance)}
                                                        </div>
                                                    )) ?? "—"}
                                                </div>
                                                <div className="entry-actions">
                                                    <Button
                                                        type="text"
                                                        title={locked ? "已结账或有关联退款" : "编辑流水"}
                                                        aria-label="编辑流水"
                                                        disabled={busy || locked}
                                                        onClick={() => populate(e)}
                                                    >
                                                        <Pencil size={15} />
                                                    </Button>
                                                    <Dropdown
                                                        trigger={["click"]}
                                                        menu={{
                                                            items: [
                                                                ...(!refund && !physicalModes.includes(e.mode)
                                                                    ? [
                                                                          {
                                                                              key: "copy",
                                                                              label: "复制记账",
                                                                              icon: <Copy size={15} />,
                                                                              onClick: () =>
                                                                                  populate(e, true),
                                                                          },
                                                                      ]
                                                                    : []),
                                                                ...(e.mode === "支出" && left > 0n
                                                                    ? [
                                                                          {
                                                                              key: "refund",
                                                                              label: "登记退款",
                                                                              icon: <Undo2 size={15} />,
                                                                              onClick: () => {
                                                                                  open();
                                                                                  from(e);
                                                                                  choose("退款");
                                                                                  fill(numeric(String(left)));
                                                                                  write(e.note);
                                                                              },
                                                                          },
                                                                      ]
                                                                    : []),
                                                                {
                                                                    key: "remove",
                                                                    label: "撤销流水",
                                                                    danger: true,
                                                                    disabled: locked,
                                                                    icon: <Trash2 size={15} />,
                                                                    onClick: () => {
                                                                        modal.confirm({
                                                                            title: "撤销这笔" + e.mode + "？",
                                                                            content:
                                                                                e.date +
                                                                                "　" +
                                                                                e.account +
                                                                                " · " +
                                                                                e.target +
                                                                                "　¥" +
                                                                                money(BigInt(e.cents)),
                                                                            okText: "确认撤销",
                                                                            cancelText: "取消",
                                                                            onOk: () => save(e.id),
                                                                        });
                                                                    },
                                                                },
                                                            ],
                                                        }}
                                                    >
                                                        <Button
                                                            type="text"
                                                            aria-label="更多操作"
                                                            disabled={busy}
                                                        >
                                                            <Ellipsis size={17} />
                                                        </Button>
                                                    </Dropdown>
                                                </div>
                                            </div>
                                        </Fragment>
                                    );
                                })}
                                {shown.length === 0 && (
                                    <Empty
                                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                                        description="所选范围暂无流水"
                                    />
                                )}
                                {shown.length > limit && (
                                    <Button block onClick={() => more(limit + 30)}>
                                        加载更多
                                    </Button>
                                )}
                            </section>
                            <aside className="overview-side">
                                <div className="summary">
                                    <div className="hero">
                                        <div>
                                            当前净资产（元）
                                            <Button type="text" onClick={() => showStructure(true)}>
                                                <ChartPie size={16} />
                                                资产结构
                                                <ChevronRight size={14} />
                                            </Button>
                                        </div>
                                        <b>{money(total - debt)}</b>
                                    </div>
                                    <article>
                                        <div>
                                            总资产<strong>{money(total)}</strong>
                                        </div>
                                        <div>
                                            总负债<strong>{money(debt)}</strong>
                                        </div>
                                        <div>
                                            可用现金<strong>{money(sum(cash))}</strong>
                                        </div>
                                    </article>
                                    <Trend data={data} value={total - debt} />
                                </div>
                                {panels.length > 1 && (
                                    <Segmented block options={panels} value={active} onChange={switchPanel} />
                                )}
                                {active === "持仓" && (
                                    <Holdings
                                        rows={portfolio}
                                        estimate={(name) => {
                                            open();
                                            choose("资产估值");
                                            select(name);
                                        }}
                                    />
                                )}
                                {active === "预算" && (
                                    <Budget key={month} month={month} data={data} categories={expense} />
                                )}
                                {active === "账户" && (
                                    <section>
                                        <h2>
                                            <Wallet size={19} />
                                            当前余额
                                        </h2>
                                        {accounts
                                            .filter((a) => !archived.has(a.name))
                                            .map((a) => (
                                                <div className="balance" key={a.name}>
                                                    <span>{a.name}</span>
                                                    <strong
                                                        className={
                                                            debts.includes(a.kind) || a.value < 0n
                                                                ? "red"
                                                                : ""
                                                        }
                                                    >
                                                        {displayBalance(a)}
                                                    </strong>
                                                </div>
                                            ))}
                                        <Button block onClick={onEdit} disabled={busy}>
                                            管理账户与期初余额
                                        </Button>
                                    </section>
                                )}
                            </aside>
                        </div>
                    </>
                )}{" "}
            </main>
            <Modal
                open={!!mode}
                title={editing ? "编辑流水" : mode === "退款" ? "登记退款" : original ? "复制记账" : "记一笔"}
                footer={null}
                width={580}
                maskClosable={false}
                onCancel={() => {
                    if (!busy) {
                        choose("");
                        fail("");
                    }
                }}
                afterOpenChange={(v) => {
                    if (v && !document.querySelector("#entry :focus"))
                        document.getElementById("amount")?.focus();
                }}
            >
                {physicalModes.includes(mode) ? (
                    <PhysicalForm
                        key={mode}
                        data={data}
                        mode={mode}
                        editing={editing}
                        date={date}
                        when={when}
                        clock={clock}
                        time={time}
                        choose={choose}
                        back={() => choose("支出")}
                        busy={busy}
                        lock={lock}
                        done={(s) => {
                            set(s);
                            period(date.slice(0, 7));
                            filterBy("");
                            type("");
                            query("");
                            view("日常记账");
                            choose("");
                            fail("");
                        }}
                    />
                ) : (
                    <form
                        id="entry"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!busy) save();
                        }}
                    >
                        {mode === "退款" ? (
                            <p>
                                原路退回 {account} · {target}　原支出 #{editing?.refund_of ?? original?.id}
                                {!editing &&
                                    original &&
                                    "　可退 " +
                                        money(BigInt(original.cents) - (refunded.get(original.id) ?? 0n)) +
                                        " 元"}
                            </p>
                        ) : (
                            <>
                                {" "}
                                <div className="modes">
                                    {modes.map((m) => (
                                        <Button
                                            key={m}
                                            type={mode === m ? "primary" : "default"}
                                            onClick={() => {
                                                if (m === mode) return;
                                                setUnits("");
                                                setBuyPrice("");
                                                if (
                                                    holding ||
                                                    ["资产估值", "投资卖出", "非现金赠与"].includes(m)
                                                )
                                                    fill("");
                                                choose(m);
                                                rate("");
                                                setTransferFee("");
                                                setIncluded(false);
                                                attribute("");
                                                to("");
                                                fail("");
                                            }}
                                        >
                                            {m}
                                        </Button>
                                    ))}
                                </div>
                                {!editing && (
                                    <div className="asset-links">
                                        {physicalModes.map((m) => (
                                            <Button key={m} onClick={() => choose(m)}>
                                                {m}
                                            </Button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                        <input
                            id="amount"
                            aria-label={
                                transfer
                                    ? "转账金额"
                                    : sale
                                      ? "实际到账"
                                      : gift
                                        ? "受赠市值"
                                        : holding && valuation
                                          ? "最新单价"
                                          : buying
                                            ? "买入总成本"
                                            : "金额"
                            }
                            inputMode="decimal"
                            readOnly={!!holding && sold && !sale}
                            placeholder={
                                transfer
                                    ? "转账金额（元）"
                                    : sale
                                      ? "实际到账（扣除手续费后）"
                                      : gift
                                        ? "受赠市值（元）"
                                        : buying
                                          ? "买入总成本（元）"
                                          : holding && valuation
                                            ? "最新单价（元 / " + holding.unit + "）"
                                            : holding && sold
                                              ? "按赎回数量计算"
                                              : valuation
                                                ? "新的资产总价值"
                                                : "¥ 0.00"
                            }
                            value={valuation ? amount : computed}
                            onChange={(e) => {
                                setBuyPrice("");
                                fill(e.target.value);
                            }}
                            required
                        />
                        {category && (
                            <div className="categories">
                                {options.map((o) => (
                                    <Button
                                        key={o}
                                        type={target === o ? "primary" : "default"}
                                        onClick={() => to(o)}
                                    >
                                        {o}
                                    </Button>
                                ))}
                            </div>
                        )}
                        {mode !== "退款" && (
                            <label>
                                {gift
                                    ? "受赠账户"
                                    : valuation
                                      ? "估值账户"
                                      : isIncome || sold || borrowing || mode === "收回借款"
                                        ? "收款账户"
                                        : transfer
                                          ? "转出账户"
                                          : "付款账户"}
                                <Choice
                                    value={account}
                                    onChange={(value) => {
                                        if (valuation || gift) {
                                            fill("");
                                            setUnits("");
                                        }
                                        select(value);
                                        if (!category && mode !== "投资买入") to("");
                                    }}
                                    aria-label="交易账户"
                                    options={sources.map((a) => ({
                                        value: a.name,
                                        label: a.name + " · " + displayBalance(a),
                                    }))}
                                />
                            </label>
                        )}
                        {mode !== "退款" && !category && !valuation && !gift && (
                            <label>
                                {mode === "转账"
                                    ? "转入账户"
                                    : receivable
                                      ? "应收账户"
                                      : mode === "偿还贷款" || borrowing
                                        ? "贷款账户"
                                        : mode.startsWith("投资")
                                          ? "投资账户"
                                          : "信用卡"}
                                <Choice<string | number>
                                    value={addingInvestment ? -1 : target}
                                    onChange={(value) => {
                                        setUnits("");
                                        setBuyPrice("");
                                        fail("");
                                        if (sale) {
                                            fill("");
                                            rate("");
                                        }
                                        setCreating(value === -1);
                                        to(typeof value === "string" ? value : "");
                                    }}
                                    aria-label="目标账户"
                                    options={[
                                        ...options.map((o) => ({
                                            value: o,
                                            label:
                                                o + " · " + money(accounts.find((a) => a.name === o)!.value),
                                        })),
                                        ...(mode === "投资买入"
                                            ? [{ value: -1, label: "＋ 新增投资账户" }]
                                            : []),
                                    ]}
                                />
                            </label>
                        )}
                        {transfer && (
                            <>
                                <label>
                                    手续费
                                    <input
                                        aria-label="转账手续费"
                                        inputMode="decimal"
                                        placeholder="选填（元）"
                                        value={transferFee}
                                        onChange={(e) => setTransferFee(e.target.value)}
                                    />
                                </label>
                                {charge !== null && charge > 0n && (
                                    <>
                                        <Segmented
                                            block
                                            options={[
                                                { label: "额外扣除", value: "extra" },
                                                { label: "从转账金额内扣", value: "included" },
                                            ]}
                                            value={included ? "included" : "extra"}
                                            onChange={(v) => setIncluded(v === "included")}
                                        />
                                        {arrival !== null && (
                                            <div className="transfer-preview" aria-live="polite">
                                                {arrival > 0n ? (
                                                    <>
                                                        <span>
                                                            实际扣款 <b>{money(deduction!)} 元</b>
                                                        </span>
                                                        <span>
                                                            实际到账 <b>{money(arrival)} 元</b>
                                                        </span>
                                                    </>
                                                ) : (
                                                    "手续费必须小于转账金额"
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                        {addingInvestment && (
                            <div className="new-investment">
                                <label>
                                    账户名称
                                    <input
                                        required
                                        maxLength={40}
                                        placeholder="输入投资账户名称"
                                        value={investmentName}
                                        onChange={(e) => {
                                            setInvestmentName(e.target.value);
                                            fail("");
                                        }}
                                    />
                                </label>
                                <div>
                                    <label>
                                        子分类
                                        <Choice
                                            aria-label="投资子分类"
                                            value={investmentKind}
                                            options={[
                                                { value: "", label: "未细分" },
                                                ...choices(categories.投资),
                                            ]}
                                            onChange={(value) => {
                                                setInvestmentKind(value);
                                                setUnit(
                                                    (
                                                        { 贵金属: "克", 股票: "股", 基金: "份" } as Record<
                                                            string,
                                                            string
                                                        >
                                                    )[value] ?? "",
                                                );
                                                setUnits("");
                                                setBuyPrice("");
                                            }}
                                        />
                                    </label>
                                    <label>
                                        计量单位
                                        <Choice
                                            aria-label="计量单位"
                                            value={unit}
                                            options={[
                                                { value: "", label: "仅记金额" },
                                                ...choices(positionUnits),
                                            ]}
                                            onChange={(value) => {
                                                setUnit(value);
                                                setUnits("");
                                                setBuyPrice("");
                                            }}
                                        />
                                    </label>
                                </div>
                                <p>保存时创建零期初账户，并纳入投资持仓。</p>
                            </div>
                        )}
                        {holding && (
                            <>
                                {!valuation && (
                                    <div className={buying || sale ? "purchase-fields" : undefined}>
                                        <label className="trade-input">
                                            {gift ? "受赠" : sale ? "卖出" : sold ? "赎回" : "买入"}
                                            数量（{holding.unit}）
                                            <input
                                                value={units}
                                                onChange={(e) => setUnits(e.target.value)}
                                                inputMode="decimal"
                                                required
                                                placeholder="最多六位小数"
                                            />
                                        </label>
                                        {(buying || sale) && (
                                            <label className="trade-input">
                                                {sale ? "卖出" : "买入"}单价（元 / {holding.unit}）
                                                <input
                                                    inputMode="decimal"
                                                    value={buyPrice}
                                                    placeholder={
                                                        sale
                                                            ? "填单价自动计算到账金额"
                                                            : "填单价自动计算总成本"
                                                    }
                                                    onChange={(e) => {
                                                        setBuyPrice(e.target.value);
                                                        fill("");
                                                    }}
                                                />
                                            </label>
                                        )}
                                    </div>
                                )}
                                {sale && (
                                    <label>
                                        手续费
                                        <input
                                            value={interest}
                                            placeholder="选填，单位：元"
                                            inputMode="decimal"
                                            onChange={(e) => rate(e.target.value)}
                                        />
                                    </label>
                                )}
                                {!addingInvestment && (
                                    <p>
                                        持有 {decimal(qty)} {holding.unit} · 账面单价{" "}
                                        {price(current, qty) || "—"} 元
                                        {valuation && computed && parse(computed) !== null
                                            ? " · 新市值 " + money(parse(computed)!) + " 元"
                                            : ""}
                                    </p>
                                )}
                                <p>
                                    {gift
                                        ? "按受赠日市值登记；无法确定成本时不计算持仓盈亏。"
                                        : sale
                                          ? "填写单价自动扣除手续费，也可直接填写净到账金额。按平均成本结转。"
                                          : valuation
                                            ? "输入每" + holding.unit + "的最新价格，估值只调整净资产。"
                                            : sold
                                              ? "按账面市值比例转入收款账户。请先按成交价更新估值，已计入市值的收益不要重复记收入。"
                                              : "有手续费时，可直接修改上方总成本，以实际支付金额为准。"}
                                </p>
                            </>
                        )}
                        {((!target && !addingInvestment) || !account) && (
                            <p>
                                {sale && !target
                                    ? "按成交价卖出需要按数量管理的投资账户。仅记金额的投资请用「投资赎回」。"
                                    : "请先在「管理账户与期初余额」里添加所需账户。"}
                            </p>
                        )}
                        <label>
                            {mode === "跨期收入" ? "到账日期" : "交易日期"}
                            <DayPicker
                                label={mode === "跨期收入" ? "到账日期" : "交易日期"}

                                min={opening.date}
                                max={new Date().toLocaleDateString("sv-SE")}
                                value={date}
                                change={(value) => when(value)}
                            />
                        </label>
                        <div className="clock-tools">
                            <label>
                                交易时间
                                <TransactionTime value={clock} change={time} />
                            </label>
                            <Button onClick={() => time(nowTime())}>现在</Button>
                        </div>
                        {mode === "偿还贷款" && (
                            <label>
                                其中利息
                                <input
                                    required
                                    placeholder="上方填写还款总额，此处填利息"
                                    value={interest}
                                    onChange={(e) => rate(e.target.value)}
                                />
                            </label>
                        )}
                        {mode === "跨期收入" && (
                            <label>
                                归属日期
                                <DayPicker
                                    label="归属日期"

                                    min={opening.date}
                                    max={date}
                                    value={occurrence}
                                    change={(value) => attribute(value)}
                                />
                            </label>
                        )}
                        {mode === "预付分摊" && (
                            <>
                                <label>
                                    分摊月数
                                    <input
                                        required
                                        type="number"
                                        min={2}
                                        max={360}
                                        value={months}
                                        onChange={(e) => spread(e.target.value)}
                                    />
                                </label>
                                <p>从付款当月开始，后续每月 1 日确认，尾差计入最后一期。</p>
                            </>
                        )}
                        {valuation && !holding && (
                            <p>
                                填写该项资产的新总价值。差额计入净资产调整，不计收支。每项资产请单独建一个账户。
                            </p>
                        )}
                        {mode.startsWith("投资") && !sale && !holding && (
                            <p>按本金记账，收益请另记「收入 → 投资收益」。</p>
                        )}
                        <label>
                            备注
                            <input
                                maxLength={200}
                                placeholder="选填"
                                value={note}
                                onChange={(e) => write(e.target.value)}
                            />
                        </label>
                        {mode === "信用卡还款" && (
                            <p>先抵扣期初欠款，再按消费先后抵扣。还款不重复计为支出。</p>
                        )}
                        {error && <p role="alert">{error}</p>}
                        <Button
                            type="primary"
                            htmlType="submit"
                            disabled={!target || !account}
                            loading={busy}
                            block
                            size="large"
                        >
                            {editing ? "保存修改" : "保存"}
                        </Button>
                    </form>
                )}
            </Modal>
        </>
    );
}
