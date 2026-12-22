import { useState } from "react";
import { Button, Checkbox, Modal, message } from "antd";
import Choice from "./Choice";
import { today, money, parse, debts } from "./model";
import { emptyPlan, savePlan, type Term } from "./plan";
import { splitTerm, moneyKinds } from "./terms";
import type { State } from "./reports";
import MonthPicker from "./MonthPicker";

export default function Terms({ data, set }: { data: State; set: (s: State) => void }) {
    const month = today.slice(0, 7),
        plan = data.plan ?? emptyPlan;
    const [draft, edit] = useState<Term>(),
        [busy, lock] = useState(false);
    const [api, context] = message.useMessage();
    const rows = data.opening.rows.map((a, i) => {
        const value = BigInt(data.balances[i]);
        return { ...a, value, ...splitTerm(plan.terms, a, value, month) };
    });

    const sum = (k: "current" | "long" | "unknown" | "reserve", debt = false) =>
        money(rows.filter((a) => debts.includes(a.kind) === debt).reduce((s, a) => s + a[k], 0n));

    async function save() {
        if (!draft) return;
        const amount = draft.scope === "split" ? parse(draft.amount) : 0n;
        const balance = rows.find((r) => r.name === draft.name)!.value;
        if (amount === null || (draft.scope === "split" && (!amount || amount >= balance)))
            return api.error("拆分金额须大于零且小于当前余额");
        const terms = plan.terms.filter(
            (t) => t.name !== draft.name || t.kind !== draft.kind || t.month !== draft.month,
        );
        try {
            lock(true);
            await savePlan(data, set, {
                terms: [
                    ...terms,
                    {
                        ...draft,
                        amount: String(amount),
                        reserve: draft.scope === "current" && draft.reserve,
                    },
                ],
            });
            edit(undefined);
        } catch (e) {
            api.error(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <section className="account-register">
            {context}
            <h2>期限与储备</h2>
            <p>
                按未来 12
                个月内预计变现、消耗或偿还的金额划分。设置只影响分析，不修改余额。应急储备仅统计指定的现金类账户。
            </p>
            <div className="asset-stats">
                <div>
                    流动资产<strong>{sum("current")}</strong>
                </div>
                <div>
                    流动负债<strong>{sum("current", true)}</strong>
                </div>
                <div>
                    应急储备<strong>{sum("reserve")}</strong>
                </div>
                <div>
                    待分类资产 / 负债
                    <strong>
                        {sum("unknown")} / {sum("unknown", true)}
                    </strong>
                </div>
            </div>
            <table>
                <thead>
                    <tr>
                        {["账户", "一年内（元）", "一年后（元）", "待分类（元）", "操作"].map((v) => (
                            <th key={v}>{v}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.name}>
                            <td>
                                {r.name} · {r.kind}
                                {r.reserve > 0n ? " · 应急" : ""}
                            </td>
                            <td>{money(r.current)}</td>
                            <td>{money(r.long)}</td>
                            <td>{money(r.unknown)}</td>
                            <td>
                                <Button
                                    onClick={() =>
                                        edit({
                                            name: r.name,
                                            kind: r.kind,
                                            scope: r.scope,
                                            amount: money(BigInt(r.rule?.amount ?? 0)).replaceAll(",", ""),
                                            reserve: !!r.rule?.reserve,
                                            month,
                                        })
                                    }
                                >
                                    设置
                                </Button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p>仅列手动登记的账户。按金额拆分时，短期部分不超过余额；请在每月盘点时更新。</p>
            {draft && (
                <Modal
                    open
                    title={draft.name + " · 期限设置"}
                    onCancel={() => edit(undefined)}
                    onOk={save}
                    confirmLoading={busy}
                    okText="保存"
                    cancelText="取消"
                >
                    <div className="transfer-body">
                        <label>
                            生效月份
                            <MonthPicker
                                label="生效月份"
                                value={draft.month}
                                min={data.opening.date.slice(0, 7)}
                                max={month}
                                change={(month) => edit({ ...draft, month })}
                            />
                        </label>
                        <Choice
                            aria-label="期限"
                            value={draft.scope}
                            options={[
                                { value: "unknown", label: "暂未确定" },
                                { value: "current", label: "全部在一年内" },
                                { value: "long", label: "全部在一年后" },
                                { value: "split", label: "按金额拆分" },
                            ]}
                            onChange={(scope) => edit({ ...draft, scope })}
                        />
                        {draft.scope === "split" && (
                            <label>
                                一年内金额（元）
                                <input
                                    value={draft.amount}
                                    onChange={(e) => edit({ ...draft, amount: e.target.value })}
                                />
                            </label>
                        )}
                        {draft.scope === "current" && moneyKinds.includes(draft.kind) && (
                            <Checkbox
                                checked={draft.reserve}
                                onChange={(e) => edit({ ...draft, reserve: e.target.checked })}
                            >
                                将该账户作为应急储备
                            </Checkbox>
                        )}
                    </div>
                </Modal>
            )}
        </section>
    );
}
