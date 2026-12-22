import Choice, { choices } from "./Choice";
import { useState } from "react";
import { Button, Modal, Checkbox } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { money, parse } from "./model";
import type { State } from "./reports";
import { statement } from "./flow";

export default function Reconcile({
    data,
    initial,
    close,
    done,
}: {
    data: State;
    initial: string;
    close: () => void;
    done: (s: State) => void;
}) {
    const [account, select] = useState(initial);
    const [actual, fill] = useState("");
    const [checked, tick] = useState(new Set(data.checks?.[initial]?.checked));
    const [only, hide] = useState(false);
    const [busy, lock] = useState(false);
    const [error, fail] = useState("");
    const prior = data.checks?.[account];
    const previous = new Set(prior?.checked);
    const index = data.opening.rows.findIndex((r) => r.name === account);
    const balance = BigInt(data.balances[index]);
    const parsed = actual ? parse(actual.replace(/^-/, "")) : null;
    const value = parsed === null || actual === "-" ? null : actual.startsWith("-") ? -parsed : parsed;
    const diff = value === null ? null : balance - value;
    const records = statement(data, account);
    const rows = data.entries.filter((e) => records.has(e.id));
    const left = rows.filter((e) => !checked.has(e.id)).length;

    async function save(complete: boolean) {
        lock(true);
        try {
            done(
                await invoke<State>("reconcile", {
                    account,
                    revision: data.revision,
                    checked: Array.from(checked),
                    actual: complete ? String(value) : null,
                }),
            );
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <Modal
            open
            title="账户对账"
            width={700}
            maskClosable={false}
            onCancel={() => {
                if (!busy) close();
            }}
            footer={
                <>
                    <Button disabled={busy} onClick={close}>
                        取消
                    </Button>
                    <Button disabled={busy} onClick={() => save(false)}>
                        保存进度
                    </Button>
                    <Button
                        type="primary"
                        disabled={busy || diff !== 0n || left !== 0}
                        onClick={() => save(true)}
                    >
                        完成对账
                    </Button>
                </>
            }
        >
            <div className="check-panel">
                <div className="tools">
                    <Choice
                        aria-label="对账账户"
                        disabled={
                            busy ||
                            checked.size !== (prior?.checked.length ?? 0) ||
                            [...checked].some((id) => !previous.has(id))
                        }
                        value={account}
                        onChange={(value) => {
                            const name = value;
                            select(name);
                            tick(new Set(data.checks?.[name]?.checked));
                            fill("");
                            fail("");
                            hide(false);
                        }}
                        options={choices(data.opening.rows.map((a) => a.name))}
                    />
                    <strong>账面余额 {money(balance)}</strong>
                    <label>
                        实际余额
                        <input
                            aria-label="实际余额"
                            inputMode="decimal"
                            placeholder="0.00"
                            style={{ width: 145 }}
                            value={actual}
                            onChange={(e) => fill(e.target.value)}
                        />
                    </label>
                </div>
                <p>
                    {prior?.completed && prior.balance != null
                        ? "上次完成：" + prior.completed + " · " + money(BigInt(prior.balance))
                        : "尚未完成过对账"}
                </p>
                {actual && (
                    <p role="status">
                        {diff === null
                            ? "请填写有效金额，最多两位小数"
                            : diff === 0n
                              ? "余额一致"
                              : "账面比实际" +
                                (diff > 0 ? "多 " : "少 ") +
                                money(diff > 0 ? diff : -diff) +
                                " 元，请核对遗漏或重复的交易。"}
                    </p>
                )}
                <div className="check-tools">
                    全部月份 · {left} 笔未核对
                    <Checkbox checked={only} onChange={(e) => hide(e.target.checked)}>
                        仅未核对
                    </Checkbox>
                </div>
                <div className="check-list">
                    {rows
                        .filter((e) => !only || !checked.has(e.id))
                        .map((e) => {
                            const [{ delta, balance }] = records.get(e.id)!;
                            return (
                                <div className="check-row" key={e.id}>
                                    <Checkbox
                                        disabled={busy}
                                        checked={checked.has(e.id)}
                                        onChange={() => {
                                            const next = new Set(checked);
                                            if (!next.delete(e.id)) next.add(e.id);
                                            tick(next);
                                        }}
                                    >
                                        {e.date} {e.clock}
                                    </Checkbox>
                                    <span>{e.note || e.category || e.mode}</span>
                                    <strong>
                                        {delta > 0n ? "+" : ""}
                                        {money(delta)}
                                    </strong>
                                    <span>余额 {money(balance)}</span>
                                </div>
                            );
                        })}
                    {!left && only && <p>全部流水已核对</p>}
                </div>
                {error && <p role="alert">{error}</p>}
            </div>
        </Modal>
    );
}
