import { useState, useMemo, useEffect } from "react";
import { Button, Checkbox, Progress, Switch, message, Modal } from "antd";
import { ClipboardCheck, ChartPie, Target, CalendarDays, Download } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { money, parse } from "./model";
import { report, isArchived, type State } from "./reports";
import { pending, periods, type Period } from "./recap";
import { review } from "./reviewMetrics";
import { emptyPlan, savePlan, type Plan } from "./plan";
import WorkspaceNav from "./WorkspaceNav";
import MonthPicker from "./MonthPicker";
import Choice, { choices } from "./Choice";
import fontUrl from "./fonts/NotoSansSC-Regular.ttf?url";
import "./review.css";

function useLocalDay() {
    const localDay = () => new Date().toLocaleDateString("sv-SE");

    const [day, setDay] = useState(localDay);
    useEffect(() => {
        const refresh = () => setDay(localDay());

        const timer = setInterval(refresh, 60000);
        window.addEventListener("focus", refresh);
        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", refresh);
        };
    }, []);
    return day;
}

type Props = { data: State; set: (s: State) => void };

export function Reminder({ data, set, go }: Props & { go: () => void }) {
    const today = useLocalDay();
    const tasks = useMemo(() => pending(data, today), [data, today]);
    const [api, context] = message.useMessage();
    const [busy, lock] = useState(false);
    if (!tasks.length || data.plan?.muted) return null;

    async function later(skip: boolean) {
        const reviews = { ...data.plan?.reviews };
        for (const t of tasks) reviews[(skip ? "" : "稍后") + t.key] = skip ? "跳过" : today;
        try {
            lock(true);
            await savePlan(data, set, { reviews });
        } catch (e) {
            api.error(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <div className="review-alert">
            {context}
            <CalendarDays size={18} />
            <strong>
                {[...new Set(tasks.map((t) => t.month))]
                    .map(
                        (m) =>
                            m +
                            " · " +
                            tasks
                                .filter((t) => t.month === m)
                                .map((t) => (t.kind === "盘点" ? "资产盘点" : t.kind + "总结"))
                                .join("、"),
                    )
                    .join("；")}
            </strong>
            <Button disabled={busy} onClick={() => later(false)}>
                明天再看
            </Button>
            <Button disabled={busy} onClick={() => later(true)}>
                跳过本期
            </Button>
            <Button disabled={busy} type="primary" onClick={go}>
                去复盘
            </Button>
        </div>
    );
}

export default function Review({
    data,
    set,
    estimate,
    check,
    categories,
}: Props & {
    estimate: (name: string, date: string) => void;
    check: (name: string) => void;
    categories: string[];
}) {
    const today = useLocalDay();
    const plan = data.plan ?? emptyPlan;
    const tasks = pending(data, today);
    const task = tasks[0];
    const [pane, select] = useState(task?.kind === "盘点" ? "资产盘点" : "周期总结");
    const [month, period] = useState(task?.month ?? today.slice(0, 7));
    const [kind, cycle] = useState<Period>(task && task.kind !== "盘点" ? task.kind : "月度");
    const [busy, lock] = useState(false);
    const [api, context] = message.useMessage();
    const [draft, edit] = useState<Record<string, string>>();
    const [essential, pick] = useState<string[]>();
    const info = useMemo(() => review(data, month, kind, today), [data, month, kind, today]);
    const { result: r, metrics, notes, targets, months, begin, end } = info;
    const year = month.slice(0, 4);
    const inventory = pane === "资产盘点";
    const key = inventory ? "盘点" + month : info.key;
    const completion = plan.reviews[key];
    const historic = month < today.slice(0, 7);
    const asOf = historic
        ? new Date(Number(year), Number(month.slice(5)), 0).toLocaleDateString("sv-SE")
        : today;
    const balances = useMemo(() => report(data, month, false, today).balances, [data, month, today]);
    const accounts = data.opening.rows
        .filter(
            (a) =>
                a.kind !== "实物资产" ||
                !isArchived(balances.get(a.name)!.value, balances.get(a.name)!.items),
        )
        .map((a) => {
            const value = balances.get(a.name)!.value;
            const asset = ["投资", "实物资产"].includes(a.kind);
            const id = JSON.stringify([month, a.kind, a.name]);
            const confirmed = plan.reviews[id] === String(value);
            const valued =
                asset &&
                data.entries.some(
                    (e) => e.mode === "资产估值" && e.account === a.name && e.date.startsWith(month),
                );
            return { ...a, value, asset, id, confirmed, valued };
        });
    const stale = inventory && completion && completion !== "跳过" && accounts.some((a) => !a.confirmed);
    const completed = stale ? undefined : completion;

    async function persist(patch: Partial<Plan>) {
        try {
            lock(true);
            await savePlan(data, set, patch);
            edit(undefined);
            pick(undefined);
        } catch (e) {
            api.error(String(e));
        } finally {
            lock(false);
        }
    }

    function mark() {
        const reviews = { ...plan.reviews };
        if (completed) delete reviews[key];
        else reviews[key] = today;
        persist({ reviews });
    }

    const series = useMemo(
        () =>
            months.map((m) => {
                const { incoming, out, net, endNet } = report(data, m, false, today);
                return { m, incoming, out, net, endNet };
            }),
        [data, begin, end, today],
    );

    async function download() {
        try {
            lock(true);
            const [{ makePdf }, font] = await Promise.all([import("./pdf"), fetch(fontUrl)]);
            const name = year + "年度财务总结";
            const headers = ["月份", "收入", "支出", "结余", "期末净资产"];
            const rows = [
                ...series.map((s) => ({
                    cells: [s.m, ...[s.incoming, s.out, s.net, s.endNet].map(money)],
                    bold: false,
                })),
                {
                    cells: ["年度合计", ...[r.incoming, r.out, r.net, r.endNet].map(money)],
                    bold: true,
                },
            ];
            const bytes = await makePdf(
                [
                    { title: name, basis: begin + " 至 " + end, headers, rows },
                    {
                        title: "财富与现金变动",
                        basis: "权责结余与实际现金",
                        headers: ["项目", year, "", "", ""],
                        rows: [
                            ...r.tables[4],
                            ...r.groups,
                            ...targets.flatMap(([label, value]) => {
                                const goal = plan.targets[year + label];
                                return goal
                                    ? [
                                          {
                                              name: label + " · 目标",
                                              value: BigInt(goal),
                                              bold: true,
                                          },
                                          { name: label + " · 实际", value, bold: false },
                                      ]
                                    : [];
                            }),
                            ...metrics.map(([name, value]) => ({ name, value, bold: false })),
                        ].map((l) => ({
                            cells: [
                                l.name,
                                typeof l.value === "bigint" ? money(l.value) : l.value,
                                "",
                                "",
                                "",
                            ],
                            bold: !!l.bold,
                        })),
                    },
                ],
                new Uint8Array(await font.arrayBuffer()),
                today,
                year,
            );
            if (
                await invoke("export_file", {
                    label: name,
                    ext: "pdf",
                    bytes: Array.from(bytes),
                })
            )
                api.success("已导出");
        } catch (e) {
            api.error(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <div className="workspace review">
            {context}
            <WorkspaceNav
                label="复盘栏目"
                current={pane}
                select={(next) => {
                    select(next);
                    if (next === "财务目标") cycle("年度");
                }}
                items={[
                    ["资产盘点", ClipboardCheck],
                    ["周期总结", CalendarDays],
                    ["财务指标", ChartPie],
                    ["财务目标", Target],
                ]}
            />
            <div className="workspace-content">
                <div className="review-bar">
                    <h2>{pane}</h2>
                    <MonthPicker
                        label="复盘月份"
                        min={data.opening.date.slice(0, 7)}
                        max={today.slice(0, 7)}
                        value={month}
                        change={period}
                    />
                    {!inventory && pane !== "财务目标" && (
                        <Choice
                            aria-label="复盘周期"
                            value={kind}
                            options={choices(periods)}
                            onChange={(v) => cycle(v as Period)}
                        />
                    )}
                    <span>
                        周期提醒{" "}
                        <Switch
                            disabled={busy}
                            checked={!plan.muted}
                            onChange={(v) => persist({ muted: !v })}
                        />
                    </span>
                </div>
                {tasks.length > 0 && !plan.muted && (
                    <div className="review-tasks">
                        <span>待办</span>
                        {tasks.map((t) => (
                            <Button
                                size="small"
                                key={t.key}
                                disabled={busy}
                                onClick={() => {
                                    period(t.month);
                                    if (t.kind === "盘点") select("资产盘点");
                                    else {
                                        cycle(t.kind);
                                        select("周期总结");
                                    }
                                }}
                            >
                                {t.month} · {t.kind}
                            </Button>
                        ))}
                    </div>
                )}
                {inventory ? (
                    <>
                        <p>
                            截至 {asOf} · 按实际余额逐项核对，投资与实物资产按当日价值确认。盘点不锁定账本。
                        </p>
                        <Progress
                            percent={
                                !accounts.length
                                    ? 100
                                    : Math.round(
                                          (100 * accounts.filter((a) => a.confirmed).length) /
                                              accounts.length,
                                      )
                            }
                            strokeColor="var(--primary)"
                        />
                        {accounts.map((a) => (
                            <div className="review-row" key={a.name}>
                                <Checkbox
                                    disabled={busy}
                                    checked={a.confirmed}
                                    onChange={(e) => {
                                        const reviews = { ...plan.reviews };
                                        delete reviews[key];
                                        if (e.target.checked) reviews[a.id] = String(a.value);
                                        else delete reviews[a.id];
                                        persist({ reviews });
                                    }}
                                >
                                    {a.name}
                                </Checkbox>
                                <span>{a.valued ? "本月已估值" : a.kind}</span>
                                <strong>{money(a.value)}</strong>
                                {a.asset ? (
                                    <Button
                                        disabled={month <= data.closed || busy}
                                        onClick={() => estimate(a.name, asOf)}
                                    >
                                        更新估值
                                    </Button>
                                ) : !historic ? (
                                    <Button disabled={busy} onClick={() => check(a.name)}>
                                        账户对账
                                    </Button>
                                ) : (
                                    <span>核对历史余额</span>
                                )}
                            </div>
                        ))}
                    </>
                ) : (
                    <>
                        <p>
                            {begin} 至 {end} · 按归属月统计，未结束的期间仅统计至今天。
                        </p>
                        {r.issues.length > 0 && <p role="alert">{r.issues.join("；")}</p>}
                        {pane === "周期总结" && (
                            <>
                                <div className="asset-stats">
                                    {[
                                        ["收入", r.incoming],
                                        ["支出", r.out],
                                        ["结余", r.net],
                                        ["期末净资产", r.endNet],
                                    ].map(([name, n]) => (
                                        <div key={String(name)}>
                                            {name}
                                            <strong>{money(n as bigint)}</strong>
                                        </div>
                                    ))}
                                </div>
                                <div className="review-notes">
                                    {notes.map((s) => (
                                        <p key={s}>{s}</p>
                                    ))}
                                </div>
                                <h3>现金去了哪里</h3>
                                {[...r.groups, { name: "现金净增加额", value: r.delta }].map((l) => (
                                    <div className="review-row" key={l.name}>
                                        <span>{l.name}</span>
                                        <strong>{money(l.value)}</strong>
                                    </div>
                                ))}
                                {kind !== "月度" && (
                                    <>
                                        <h3>逐月变化</h3>
                                        <table>
                                            <thead>
                                                <tr>
                                                    {["月份", "收入", "支出", "结余", "期末净资产"].map(
                                                        (x) => (
                                                            <th key={x}>{x}</th>
                                                        ),
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {series.map((s) => (
                                                    <tr key={s.m}>
                                                        <td>{s.m}</td>
                                                        {[s.incoming, s.out, s.net, s.endNet].map((v, i) => (
                                                            <td key={i}>{money(v)}</td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </>
                                )}
                            </>
                        )}
                        {pane === "财务指标" && (
                            <>
                                <Button onClick={() => pick(plan.essential)}>设置必要支出</Button>
                                <p>
                                    分母非正时显示「—」。应急账户与负债期限在「账本管理 → 期限与储备」维护。
                                </p>
                                {metrics.map(([label, value, hint]) => (
                                    <div className="review-row" key={label}>
                                        <b>{label}</b>
                                        <span>{hint}</span>
                                        <strong>{value}</strong>
                                    </div>
                                ))}
                            </>
                        )}
                        {pane === "财务目标" && (
                            <>
                                <Button
                                    onClick={() =>
                                        edit(
                                            Object.fromEntries(
                                                targets.map(([name]) => [
                                                    name,
                                                    plan.targets[year + name]
                                                        ? money(BigInt(plan.targets[year + name])).replaceAll(
                                                              ",",
                                                              "",
                                                          )
                                                        : "",
                                                ]),
                                            ),
                                        )
                                    }
                                >
                                    设置 {year} 年目标
                                </Button>
                                {targets.map(([name, value]) => {
                                    const goal = BigInt(plan.targets[year + name] ?? 0);
                                    return (
                                        <div key={name}>
                                            <h3>{name}</h3>
                                            <div className="review-row">
                                                <strong>{money(value)} 元</strong>
                                                <span>{goal ? "目标 " + money(goal) + " 元" : "未设置"}</span>
                                            </div>
                                            {goal > 0n && (
                                                <Progress
                                                    percent={Math.max(
                                                        0,
                                                        Math.min(
                                                            100,
                                                            Math.floor((Number(value) * 100) / Number(goal)),
                                                        ),
                                                    )}
                                                    strokeColor="var(--primary)"
                                                />
                                            )}
                                        </div>
                                    );
                                })}
                            </>
                        )}
                    </>
                )}
                {(inventory || pane === "周期总结") && (
                    <div className="review-footer">
                        <span>
                            {completed
                                ? completed === "跳过"
                                    ? "本期已跳过"
                                    : "已完成 · " + completed
                                : inventory
                                  ? stale
                                      ? "余额已变动，请重新核对"
                                      : "核对无误后完成盘点"
                                  : "复盘不会自动结账"}
                        </span>
                        {!inventory && kind === "年度" && (
                            <Button disabled={busy || !!r.issues.length} onClick={download}>
                                <Download size={16} />
                                年度总结 PDF
                            </Button>
                        )}
                        <Button
                            disabled={busy || (!completed && inventory && accounts.some((a) => !a.confirmed))}
                            type="primary"
                            onClick={mark}
                        >
                            {completed ? "重新打开" : inventory ? "完成盘点" : "完成复盘"}
                        </Button>
                    </div>
                )}
                <Modal
                    className="review-dialog"
                    title={year + " 年财务目标"}
                    open={!!draft}
                    onCancel={() => edit(undefined)}
                    confirmLoading={busy}
                    onOk={() => {
                        const next = { ...plan.targets };
                        for (const [name, s] of Object.entries(draft ?? {})) {
                            if (!s) {
                                delete next[year + name];
                                continue;
                            }
                            const n = parse(s);
                            if (!n) return api.error("请填写正数金额，留空可移除目标");
                            next[year + name] = String(n);
                        }
                        persist({ targets: next });
                    }}
                >
                    <div className="transfer-body">
                        {Object.entries(draft ?? {}).map(([name, s]) => (
                            <label className="review-row" key={name}>
                                {name}（元）
                                <input
                                    inputMode="decimal"
                                    value={s}
                                    onChange={(e) => edit({ ...draft, [name]: e.target.value })}
                                />
                            </label>
                        ))}
                    </div>
                </Modal>
                <Modal
                    className="review-dialog"
                    title="必要支出分类"
                    open={!!essential}
                    onCancel={() => pick(undefined)}
                    confirmLoading={busy}
                    onOk={() => persist({ essential })}
                >
                    <Checkbox.Group
                        options={[...categories, "贷款利息"]}
                        value={essential}
                        onChange={(v) => pick(v.map(String))}
                    />
                </Modal>
            </div>
        </div>
    );
}
