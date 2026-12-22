import { DayPicker } from "./MonthPicker";
import Choice, { choices } from "./Choice";
import TransactionTime from "./TransactionTime";
import { useState } from "react";
import { Button, Modal } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { today, parse, money } from "./model";
import { nowTime, numeric } from "./flow";
import type { Item, State } from "./reports";
import { Plus, Trash2 } from "lucide-react";

export default function Journal({
    initial,
    replace,
    data,
    expense,
    income,
    done,
    cancel,
}: {
    initial?: Item;
    replace?: number;
    data: State;
    expense: string[];
    income: string[];
    done: (s: State, date: string) => void;
    cancel: () => void;
}) {
    const options = [
        ...data.opening.rows.filter((a) =>
            ["银行", "现金", "电子钱包", "房贷", "车贷", "其他借款", "实物资产", "投资"].includes(a.kind),
        ),
        ...[...expense, "贷款利息"].map((name) => ({ name, kind: "支出" })),
        ...income.map((name) => ({ name, kind: "收入" })),
    ];
    for (const [name, kind] of initial?.lines ?? [])
        if (!options.some((o) => o.name === name && o.kind === kind)) options.push({ name, kind });
    const [rows, edit] = useState(() =>
        initial
            ? initial.lines.map(([name, kind, n]) => ({
                  index: options.findIndex((o) => o.name === name && o.kind === kind),
                  side: BigInt(n) > 0 ? 1 : -1,
                  amount: numeric(n.replace("-", "")),
              }))
            : [
                  {
                      index: options.findIndex((o) => o.kind === "支出"),
                      side: 1,
                      amount: "",
                  },
                  { index: 0, side: -1, amount: "" },
              ],
    );
    const [date, when] = useState(replace ? initial!.date : today);
    const [clock, time] = useState(replace ? (initial!.clock ?? "") : nowTime());
    const [note, write] = useState(initial?.note ?? "");
    const [activity, group] = useState(initial && initial.category !== "非现金" ? initial.category : "日常");
    const [error, fail] = useState("");
    const [busy, lock] = useState(false);

    const sum = (side: number) =>
        rows.reduce((s, r) => (r.side === side ? s + (parse(r.amount) ?? 0n) : s), 0n);

    const debit = sum(1),
        credit = sum(-1);
    const cash = rows.some((r) => ["银行", "现金", "电子钱包"].includes(options[r.index].kind));

    function change(i: number, patch: Partial<(typeof rows)[number]>) {
        edit(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
        fail("");
    }

    async function save() {
        if (!note.trim() || rows.some((r) => !parse(r.amount))) return fail("请填写摘要和每行正金额");
        if (debit !== credit) return fail("借贷不平衡，请核对金额");
        lock(true);
        try {
            const lines = rows.map((r) => [
                options[r.index].name,
                options[r.index].kind,
                String(BigInt(r.side) * parse(r.amount)!),
            ]);
            done(
                await invoke<State>("journal", {
                    revision: data.revision,
                    input: {
                        lines,
                        clock,
                        replace,
                        date,
                        note: note.trim(),
                        activity: cash ? activity : "非现金",
                    },
                }),
                date,
            );
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <Modal
            title={replace ? "编辑高级凭证" : "高级凭证"}
            width={690}
            open
            maskClosable={false}
            onCancel={() => {
                if (!busy) cancel();
            }}
            okText="保存凭证"
            cancelText="取消"
            confirmLoading={busy}
            onOk={save}
        >
            <p>适合拆分收支、资产转移或折旧。信用卡、预付与跨期收入请使用专用入口。</p>
            <div className="tools" style={{ margin: "18px 0" }}>
                <DayPicker
                    label="凭证日期"
                    min={data.opening.date}
                    max={today}
                    value={date}
                    change={(value) => when(value)}
                />
                <TransactionTime value={clock} change={time} />
                <input
                    style={{ flex: 1 }}
                    placeholder="凭证摘要（必填）"
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    maxLength={200}
                />
                <Choice
                    aria-label="现金流分组"
                    value={cash ? activity : "非现金"}
                    disabled={!cash}
                    onChange={(value) => group(value)}
                    options={
                        cash
                            ? ["日常", "投资", "借贷"].map((value) => ({
                                  value,
                                  label: value + "活动",
                              }))
                            : choices(["非现金"])
                    }
                />
            </div>
            {rows.map((r, i) => (
                <div className="tools" key={i} style={{ margin: "8px 0" }}>
                    <Choice
                        aria-label="借贷方向"
                        value={r.side}
                        onChange={(value) => change(i, { side: value })}
                        options={[
                            { value: 1, label: "借" },
                            { value: -1, label: "贷" },
                        ]}
                    />
                    <Choice
                        style={{ flex: 1, minWidth: 0 }}
                        aria-label="科目"
                        value={r.index}
                        onChange={(value) => change(i, { index: value })}
                        options={options.map((o, value) => ({
                            value,
                            label: o.kind + " · " + o.name,
                        }))}
                    />
                    <input
                        style={{ textAlign: "right", width: 155 }}
                        inputMode="decimal"
                        aria-label="金额"
                        placeholder="0.00"
                        value={r.amount}
                        onChange={(e) => change(i, { amount: e.target.value })}
                    />
                    <Button
                        type="text"
                        title="移除分录"
                        disabled={rows.length <= 2}
                        onClick={() => edit(rows.filter((_, j) => j !== i))}
                    >
                        <Trash2 size={16} />
                    </Button>
                </div>
            ))}
            <Button
                disabled={rows.length >= 50}
                onClick={() => edit([...rows, { index: 0, side: 1, amount: "" }])}
            >
                <Plus size={15} />
                添加分录
            </Button>
            <p>
                借方 {money(debit)}　贷方 {money(credit)}　
                <span className={debit === credit ? "green" : "red"}>差额 {money(debit - credit)}</span>
            </p>
            {error && <p role="alert">{error}</p>}
        </Modal>
    );
}
