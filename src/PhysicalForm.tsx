import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "antd";
import { type Item, type State, physicalModes } from "./reports";
import { parse, money } from "./model";
import { decimal, micros } from "./positions";
import { numeric } from "./flow";
import Choice, { choices } from "./Choice";
import { categories } from "./Assets";
import { positionUnits } from "./Holdings";
import { DayPicker } from "./MonthPicker";
import TransactionTime from "./TransactionTime";
import { moneyKinds } from "./terms";

export default function PhysicalForm({
    data,
    mode,
    choose,
    editing,
    date,
    when,
    clock,
    time,
    busy,
    lock,
    done,
    back,
}: {
    data: State;
    mode: string;
    choose: (mode: string) => void;
    editing?: Item;
    date: string;
    when: (d: string) => void;
    clock: string;
    time: (t: string) => void;
    busy: boolean;
    lock: (on: boolean) => void;
    done: (s: State) => void;
    back: () => void;
}) {
    const buy = mode === "资产购置",
        sell = mode === "资产出售",
        cash = buy || sell;
    // 编辑时先还原原凭证对余额和持有数量的影响，预览与后端冲销后的算法一致。
    const rows = data.opening.rows.map((r, i) => {
        const old = BigInt(editing?.lines.find(([n, k]) => n === r.name && k === r.kind)?.[2] ?? 0);
        const book = BigInt(data.balances[i]) + (r.kind === "车贷" ? old : -old);
        const p = data.holdings?.[i];
        const qty =
            BigInt(p?.quantity ?? 0) +
            (editing?.target === r.name
                ? BigInt(editing.quantity ?? 0) * (editing.mode === "资产购置" ? -1n : 1n)
                : 0n);
        return { ...r, book, qty, unit: p?.unit };
    });
    const assets = rows.filter((r) => r.kind === "实物资产" && (buy || r.book > 0n));
    const wallets = rows.filter((r) => moneyKinds.includes(r.kind));
    const loans = rows.filter((r) => r.kind === "车贷" && r.book > 0n);
    const [dest, to] = useState(editing?.target ?? (buy ? "" : (assets[0]?.name ?? "")));
    const [account, select] = useState(editing?.account ?? wallets[0]?.name ?? "");
    const [name, rename] = useState("");
    const [kind, group] = useState("");
    const [unit, measure] = useState("");
    const [amount, fill] = useState(editing && cash ? numeric(editing.cents) : "");
    const [fee, charge] = useState(editing?.fee ? numeric(editing.fee) : "");
    const [loan, repay] = useState(editing?.loan ?? "");
    const [note, write] = useState(editing?.note ?? "");
    const [count, setCount] = useState(editing?.quantity ? decimal(BigInt(editing.quantity)) : undefined);
    const [error, fail] = useState("");
    const asset = assets.find((r) => r.name === dest);
    const creating = buy && !dest;
    const target = creating ? name.trim() : dest;
    const u = creating ? unit : asset?.unit;
    const qty = asset?.qty ?? 0n,
        book = asset?.book ?? 0n;
    const units = count ?? (!buy && qty ? decimal(qty) : "");
    const q = u ? micros(units) : null;
    const carrying = !u ? book : q && qty && q <= qty ? (book * q + qty / 2n) / qty : 0n;
    const price = cash ? parse(amount) : carrying;
    const cost = sell ? parse(fee) : 0n;
    const debt = loans.find((r) => r.name === loan)?.book ?? 0n;
    const valid = price && cost !== null && price > cost;
    const proceeds = valid ? price - cost : 0n;
    const diff = proceeds - carrying;

    async function submit() {
        if (busy) return;
        if (!target || (cash && !account)) return fail("请选择资产和资金账户");
        if (creating && rows.some((a) => a.name === target))
            return fail("账户名称已存在，请选择已有账户或更换名称");
        if (u && (!q || (!buy && q > qty))) return fail("请检查交易数量");
        if (!valid || (!buy && !carrying))
            return fail(sell ? "请填写有效成交价，手续费须小于成交价" : "请检查金额和资产账面价值");
        lock(true);
        fail("");
        try {
            const input = {
                mode,
                date,
                clock,
                note,
                account: cash ? account : "",
                target,
                cents: String(price),
                fee: String(cost),
                loan: sell && loan ? loan : null,
                quantity: q ? String(q) : null,
                new_investment: creating ? { category: kind, unit: unit || null } : null,
            };
            done(
                await invoke<State>("change_activity", {
                    revision: data.revision,
                    input,
                    undo: editing?.id ?? null,
                }),
            );
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <form
            id="entry"
            className="physical-form"
            onSubmit={(e) => {
                e.preventDefault();
                submit();
            }}
        >
            <div className="modes">
                {!editing && (
                    <Button disabled={busy} onClick={back}>
                        返回记账
                    </Button>
                )}
                {physicalModes.map((m) => (
                    <Button
                        key={m}
                        disabled={busy || (!!editing && m !== mode)}
                        type={m === mode ? "primary" : "default"}
                        onClick={() => choose(m)}
                    >
                        {m}
                    </Button>
                ))}
            </div>
            {!buy && !assets.length ? (
                <p>没有可处置的实物资产。可在「资产购置」登记新购资产。</p>
            ) : (
                <>
                    <label>
                        实物资产
                        <Choice
                            aria-label="实物资产"
                            value={dest}
                            onChange={(v) => {
                                to(v);
                                setCount(undefined);
                                fail("");
                            }}
                            options={[
                                ...assets.map((a) => ({
                                    value: a.name,
                                    label: a.name + " · " + money(a.book) + " 元",
                                })),
                                ...(buy ? [{ value: "", label: "＋ 新增实物资产" }] : []),
                            ]}
                        />
                    </label>
                    {creating && (
                        <div className="new-investment">
                            <label>
                                资产名称
                                <input
                                    required
                                    placeholder="输入资产名称"
                                    maxLength={40}
                                    value={name}
                                    onChange={(e) => rename(e.target.value)}
                                />
                            </label>
                            <div>
                                <label>
                                    子分类
                                    <Choice
                                        aria-label="资产子分类"
                                        options={[
                                            { value: "", label: "未细分" },
                                            ...choices(categories.实物资产),
                                        ]}
                                        value={kind}
                                        onChange={group}
                                    />
                                </label>
                                <label>
                                    计量单位
                                    <Choice
                                        aria-label="单位"
                                        options={[
                                            { value: "", label: "仅记金额" },
                                            ...choices(positionUnits),
                                        ]}
                                        value={unit}
                                        onChange={measure}
                                    />
                                </label>
                            </div>
                        </div>
                    )}
                    {u && (
                        <label>
                            数量（{u}）
                            <input
                                required
                                inputMode="decimal"
                                value={units}
                                onChange={(e) => setCount(e.target.value)}
                            />
                        </label>
                    )}
                    {cash && (
                        <>
                            <label>
                                {buy ? "购置总价" : "成交价格"}
                                <input
                                    id="amount"
                                    required
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={amount}
                                    onChange={(e) => fill(e.target.value)}
                                />
                            </label>
                            {sell && (
                                <label>
                                    交易费用
                                    <input
                                        inputMode="decimal"
                                        value={fee}
                                        placeholder="选填，单位：元"
                                        onChange={(e) => charge(e.target.value)}
                                    />
                                </label>
                            )}
                            <label>
                                {sell ? "收款账户" : "付款账户"}
                                <Choice
                                    aria-label="资金账户"
                                    value={account}
                                    onChange={select}
                                    options={wallets.map((a) => ({
                                        value: a.name,
                                        label: a.name + " · " + money(a.book),
                                    }))}
                                />
                            </label>
                        </>
                    )}
                    {sell && loans.length > 0 && (
                        <label>
                            结清车贷
                            <Choice
                                aria-label="结清车贷"
                                value={loan}
                                onChange={repay}
                                options={[
                                    { value: "", label: "不同时还款" },
                                    ...loans.map((a) => ({
                                        value: a.name,
                                        label: a.name + " · 结清本金 " + money(a.book),
                                    })),
                                ]}
                            />
                        </label>
                    )}
                    {!buy && (
                        <div className="disposal-preview">
                            <div>
                                结转账面价值<strong>{money(carrying)} 元</strong>
                            </div>
                            {sell && (
                                <>
                                    <div>
                                        扣费后净收款
                                        <strong>{valid ? money(proceeds) + " 元" : "—"}</strong>
                                    </div>
                                    {loan && (
                                        <div>
                                            还本后账户变动
                                            <strong>{valid ? money(proceeds - debt) + " 元" : "—"}</strong>
                                        </div>
                                    )}
                                </>
                            )}
                            <div>
                                {sell ? "资产处置损益" : "净资产变动"}
                                <strong className={valid ? (sell && diff >= 0n ? "green" : "red") : ""}>
                                    {valid ? money(sell ? diff : -carrying) + " 元" : "—"}
                                </strong>
                            </div>
                            <p>
                                {loan ? "仅结清车贷本金，利息另记。" : ""}
                                {!u || q === qty
                                    ? "全部处置后自动归档，保留历史流水。"
                                    : "按处置数量比例结转账面价值。"}
                            </p>
                        </div>
                    )}
                    <label>
                        交易日期
                        <DayPicker
                            label="交易日期"
                            value={date}
                            min={data.opening.date}
                            max={new Date().toLocaleDateString("sv-SE")}
                            change={when}
                        />
                    </label>
                    <label>
                        交易时间
                        <TransactionTime value={clock} change={time} />
                    </label>
                    <label>
                        备注
                        <input
                            value={note}
                            placeholder="选填"
                            maxLength={200}
                            onChange={(e) => write(e.target.value)}
                        />
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <Button type="primary" size="large" htmlType="submit" loading={busy}>
                        {editing ? "保存修改" : "确认" + mode.slice(2)}
                    </Button>
                </>
            )}
        </form>
    );
}
