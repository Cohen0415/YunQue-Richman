import { useEffect, useState } from "react";
import { Button, Modal } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { money, parse, today } from "./model";
import { report, type State } from "./reports";
import "./budget.css";

type Limits = Record<string, string>;
const all = "全部支出";

function previous(m: string) {
    const date = new Date(m + "-01T12:00:00");
    date.setMonth(date.getMonth() - 1);
    return date.toLocaleDateString("sv-SE").slice(0, 7);
}

const display = (s: string) => money(BigInt(s)).replaceAll(",", "");

export default function Budget({
    data,
    month,
    categories,
}: {
    data: State;
    month: string;
    categories: string[];
}) {
    const [limits, set] = useState<Limits>({});
    const [draft, edit] = useState<Limits | null>(null);
    const [notice, error] = useState("");
    const [busy, lock] = useState(false);
    const [ready, loaded] = useState(false);
    const [modal, context] = Modal.useModal();
    const names = [all, ...categories, "贷款利息", "转账手续费"];
    useEffect(() => {
        let live = true;
        invoke<Limits>("budget", { month, values: null })
            .then((v) => {
                if (live) {
                    set(v);
                    loaded(true);
                }
            })
            .catch((e) => {
                if (live) error(String(e));
            });
        return () => {
            live = false;
        };
    }, [month]);
    const summary = report(data, month, false, today);
    const lines = summary.accrual.lines;
    const spent = new Map(
        lines
            .slice(lines.findIndex((r) => r.name === "收入合计" && r.bold) + 1)
            .map((r) => [r.name, r.value]),
    );
    spent.set(all, summary.out);
    const configured = names.filter((name) => limits[name]);
    const locked = month <= data.closed;

    function form(v: Limits) {
        edit(Object.fromEntries(Object.entries(v).map(([k, n]) => [k, display(n)])));
    }

    async function copy() {
        lock(true);
        try {
            const prior = await invoke<Limits>("budget", {
                month: previous(month),
                values: null,
            });
            if (!Object.keys(prior).length) return error("上月还没有预算。");
            form(prior);
            error("");
        } catch (e) {
            error(String(e));
        } finally {
            lock(false);
        }
    }

    async function save() {
        if (!draft || busy) return;
        const values: Limits = {};
        for (const [label, value] of Object.entries(draft)) {
            if (!value.trim()) continue;
            const amount = parse(value);
            if (!amount) return error(label + "：请填写正金额，最多两位小数；留空取消限额。");
            values[label] = String(amount);
        }
        if (
            Object.keys(limits).some((k) => !values[k]) &&
            !(await modal.confirm({
                title: "确认取消留空项目的预算？",
                okText: "确认取消限额",
                cancelText: "返回",
            }))
        )
            return;
        lock(true);
        try {
            set(await invoke<Limits>("budget", { month, values }));
            edit(null);
            error("");
        } catch (e) {
            error(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <section className="budget">
            {context}
            <h2>
                月度预算 <small>{month}</small>
                <Button
                    type="text"
                    disabled={locked || !ready}
                    onClick={() => {
                        form(limits);
                        error("");
                    }}
                >
                    {locked ? "已结账" : configured.length ? "调整" : "设置"}
                </Button>
            </h2>
            <p>按归属月统计 · 已用 {money(summary.out)} 元</p>
            {configured.map((label) => {
                const used = spent.get(label) ?? 0n,
                    cap = BigInt(limits[label]),
                    left = cap - used;
                const pct = Number((used * 100n) / cap);
                return (
                    <div key={label} className="limit">
                        <div>
                            <strong>{label}</strong>
                            <span className={left < 0n ? "red" : "green"}>
                                {left < 0n ? "超出 " : "剩余 "}
                                {money(left < 0n ? -left : left)}
                            </span>
                        </div>
                        <progress
                            max={100}
                            value={Math.min(pct, 100)}
                            style={{ accentColor: left < 0n ? "#be4636" : "var(--primary)" }}
                        />
                        <div>
                            <span>
                                {money(used)} / {money(cap)}
                            </span>
                            <span>{pct}%</span>
                        </div>
                    </div>
                );
            })}
            {!draft && notice && <p role="alert">{notice}</p>}
            <Modal
                open={!!draft}
                title={month + " 月度预算"}
                onCancel={() => {
                    if (!busy) {
                        edit(null);
                        error("");
                    }
                }}
                onOk={save}
                okText="保存预算"
                cancelText="取消"
                confirmLoading={busy}
                maskClosable={false}
            >
                <p>总预算和分类限额独立计算。留空表示不限额。</p>
                <Button disabled={busy} onClick={copy}>
                    套用上月预算
                </Button>
                <div className="budget-grid">
                    {names.map((label) => (
                        <label key={label}>
                            {label}
                            <input
                                inputMode="decimal"
                                placeholder="不限额"
                                value={draft?.[label] ?? ""}
                                disabled={busy}
                                onChange={(e) => edit({ ...draft, [label]: e.target.value })}
                            />
                        </label>
                    ))}
                </div>
                {notice && <p role="alert">{notice}</p>}
            </Modal>
        </section>
    );
}
