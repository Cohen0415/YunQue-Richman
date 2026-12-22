import Terms from "./TermSettings";
import MonthPicker from "./MonthPicker";
import WorkspaceNav from "./WorkspaceNav";
import {
    Wallet,
    Layers,
    Landmark,
    Banknote,
    CreditCard,
    ChartPie,
    Package,
    CalendarDays,
    History,
    PenLine,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Empty, Modal, message as toast } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { archivedAssets, report, type State, type Line } from "./reports";
import { today, money, debts } from "./model";

import { VoucherDetails } from "./ReportPage";

export default function BookManagement({
    data,
    set,
    initial,
    edit,
}: {
    data: State;
    set: (s: State) => void;
    initial: string;
    edit: () => void;
}) {
    const [month, period] = useState(
        initial < data.opening.date.slice(0, 7) || initial > today.slice(0, 7) ? today.slice(0, 7) : initial,
    );
    const [detail, show] = useState<Line>();
    const [logs, history] = useState<[string, string, number, string][]>([]);
    const [pane, select] = useState("账户清单");
    const [search, query] = useState("");
    const [api, notice] = toast.useMessage();
    const [modal, context] = Modal.useModal();
    const [busy, lock] = useState(false);
    useEffect(() => {
        invoke<[string, string, number, string][]>("audit")
            .then((rows) => history(rows ?? []))
            .catch((e) => api.error(String(e)));
    }, [data, api]);
    const issues = report(data, month, false, today).issues;

    async function control(through: string) {
        try {
            lock(true);
            set(
                await invoke<State>("period_control", {
                    through,
                    revision: data.revision,
                }),
            );
            api.success(through ? "已结账至 " + through : "已解除期间锁定");
        } catch (e) {
            api.error(String(e));
        } finally {
            lock(false);
        }
    }

    const plans = data.entries.filter((e) => e.mode === "预付分摊");

    const archived = archivedAssets(data);
    const rows = data.opening.rows
        .map((a, i) => ({ ...a, balance: BigInt(data.balances[i]) }))
        .filter((a) =>
            [a.name, a.kind, a.profile?.category]
                .join(" ")
                .toLowerCase()
                .includes(search.trim().toLowerCase()),
        );
    return (
        <div className="workspace book-management">
            {context}
            {notice}

            <WorkspaceNav
                label="账本分类"
                current={pane}
                select={select}
                items={[
                    ["账户清单", Wallet, data.opening.rows.length],
                    ["期限与储备", Landmark],
                    ["预付分摊", Layers, plans.length],
                    ["期间管理", CalendarDays],
                    ["操作记录", History],
                ]}
            />
            <div className="workspace-content">
                {pane === "期限与储备" && <Terms data={data} set={set} />}
                {pane === "账户清单" && (
                    <section className="account-register">
                        <div className="register-toolbar">
                            <div>
                                <h2>账户清单</h2>
                                <p>起账于 {data.opening.date}　·　人民币（元）</p>
                            </div>
                            <input
                                type="search"
                                aria-label="搜索账户"
                                placeholder="搜索账户或类型"
                                value={search}
                                onChange={(e) => query(e.target.value)}
                            />
                            <Button type="primary" onClick={edit} disabled={busy}>
                                <PenLine size={15} />
                                管理账户与期初余额
                            </Button>
                        </div>
                        <table>
                            <thead>
                                <tr>
                                    <th>账户名称</th>
                                    <th>类型</th>
                                    <th>期初余额（元）</th>
                                    <th>当前余额（元）</th>
                                </tr>
                            </thead>
                            {["资产", "负债"].map((label, index) => {
                                const group = rows.filter((a) => debts.includes(a.kind) === Boolean(index));
                                if (!group.length) return null;
                                return (
                                    <tbody key={label}>
                                        <tr className="group-total">
                                            <td colSpan={2}>
                                                {label} · {group.length} 个账户
                                            </td>
                                            <td>{money(group.reduce((n, a) => n + BigInt(a.cents), 0n))}</td>
                                            <td>{money(group.reduce((n, a) => n + a.balance, 0n))}</td>
                                        </tr>
                                        {group.map((a) => {
                                            const Icon = index
                                                ? CreditCard
                                                : a.kind === "银行"
                                                  ? Landmark
                                                  : a.kind === "现金"
                                                    ? Banknote
                                                    : a.kind === "投资"
                                                      ? ChartPie
                                                      : a.kind === "实物资产"
                                                        ? Package
                                                        : Wallet;
                                            return (
                                                <tr key={a.name}>
                                                    <td>
                                                        <div className="category">
                                                            <div
                                                                className={"symbol " + (index ? "s0" : "s1")}
                                                            >
                                                                <Icon size={17} />
                                                            </div>
                                                            {a.name}
                                                            {archived.has(a.name) && <small>已归档</small>}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        {[a.kind, a.profile?.category]
                                                            .filter(Boolean)
                                                            .join(" / ")}
                                                    </td>
                                                    <td>{money(BigInt(a.cents))}</td>
                                                    <td>
                                                        <strong>{money(a.balance)}</strong>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                );
                            })}
                        </table>
                        {!rows.length && <Empty description="没有匹配的账户" />}
                    </section>
                )}
                {pane === "预付分摊" && (
                    <section className="plans">
                        <h2>预付分摊计划</h2>
                        {!plans.length && <Empty description="暂无预付分摊计划" />}
                        {plans.map((p) => {
                            const parts = data.entries.filter((e) => e.parent === p.id);
                            const due = parts.filter((e) => e.date > today);
                            return (
                                <div className="balance" key={p.id}>
                                    <span>
                                        {p.date} · {p.category}　{parts.length - due.length}/{parts.length} 期
                                    </span>
                                    <span>待摊 {money(due.reduce((n, e) => n + BigInt(e.cents), 0n))}</span>
                                    <Button
                                        onClick={() =>
                                            show({
                                                name: p.category + "分摊计划",
                                                value: BigInt(p.cents),
                                                items: parts.reverse(),
                                            })
                                        }
                                    >
                                        查看计划
                                    </Button>
                                </div>
                            );
                        })}
                    </section>
                )}
                {pane === "期间管理" && (
                    <section className="period-control">
                        <h2>
                            期间管理
                            <small>{data.closed ? "已结账至 " + data.closed : "未结账"}</small>
                        </h2>
                        <p>结账会锁定所选月及之前的凭证和期初余额。</p>
                        <div className="period-actions">
                            <MonthPicker
                                label="选择期间"
                                min={data.opening.date.slice(0, 7)}
                                max={today.slice(0, 7)}
                                value={month}
                                change={period}
                            />
                            <Button
                                disabled={busy || !!issues.length || month <= data.closed}
                                onClick={() =>
                                    modal.confirm({
                                        title: "确认结账至 " + month + "？",
                                        okText: "结账",
                                        cancelText: "取消",
                                        onOk: () => control(month),
                                    })
                                }
                            >
                                结账至 {month}
                            </Button>
                            {data.closed && (
                                <Button
                                    disabled={busy}
                                    onClick={() =>
                                        modal.confirm({
                                            title: "解除所有已结账月份的锁定？",
                                            okText: "反结账",
                                            cancelText: "取消",
                                            onOk: () => control(""),
                                        })
                                    }
                                >
                                    反结账
                                </Button>
                            )}
                        </div>
                    </section>
                )}
                {pane === "操作记录" && (
                    <section>
                        <h2>
                            操作记录<small>最近 200 条</small>
                        </h2>
                        {logs.map(([at, action, id, detail], i) => (
                            <div className="activity-log" key={i}>
                                <strong>{action}</strong>
                                <span>#{id}</span>
                                <span>{detail}</span>
                                <time>{at}</time>
                            </div>
                        ))}
                        {!logs.length && <Empty description="暂无操作记录" />}
                    </section>
                )}
            </div>
            <VoucherDetails detail={detail} close={() => show(undefined)} />
        </div>
    );
}
