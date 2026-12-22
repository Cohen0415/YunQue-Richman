import { DayPicker } from "./MonthPicker";
import Choice, { choices } from "./Choice";
import { AssetSettings, positionError, profileOf } from "./Assets";
import Transfer from "./Transfer";
import { decimal, pack } from "./positions";
import { ThemeProvider } from "./Theme";
import Help from "./Help";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Button, Modal } from "antd";
import { Wallet, Landmark, Plus, Trash2, ArrowRight, ArrowUp, ArrowDown, CalendarDays } from "lucide-react";
import "./style.css";
import bird from "../src-tauri/icons/icon.png";
import Protection from "./Protection";
import Dashboard, { type Page } from "./Dashboard";

import { money, parse, assets, debts, today, initial, type Book, type Row } from "./model";

const fromDb = (b: Book): Book => ({
    ...b,
    rows: b.rows.map((r) => ({
        ...r,
        position: r.position
            ? {
                  ...r.position,
                  quantity: decimal(BigInt(r.position.quantity)),
                  cost: r.position.cost === null ? "" : money(BigInt(r.position.cost)).replaceAll(",", ""),
              }
            : undefined,
        cents: money(BigInt(r.cents)).replaceAll(",", ""),
    })),
});

function App() {
    const [saved, setSaved] = useState<Book | null>(null);
    const [draft, setDraft] = useState<Book>(initial);
    const [loading, setLoading] = useState(true);
    const [page, view] = useState<Page>("日常记账");
    const [editing, edit] = useState(true);
    const [error, fail] = useState("");
    const [busy, setBusy] = useState(false);
    const [modal, context] = Modal.useModal();

    function show(b: Book) {
        const data = fromDb(b);
        setSaved(data);
        setDraft(data);
        edit(false);
    }

    useEffect(() => {
        if (!isTauri()) {
            fail("请通过云雀桌面应用打开账本（npm run desktop）。");
            return;
        }
        invoke<Book | null>("load_book")
            .then((b) => {
                if (b) show(b);
                setLoading(false);
            })
            .catch((e) => fail(String(e)));
    }, []);
    if (loading) return <div className="loading">{error || "正在打开本地账本…"}</div>;
    if (!editing && saved)
        return (
            <Dashboard
                page={page}
                view={view}
                onEdit={(opening) => {
                    const book = fromDb(opening);
                    setSaved(book);
                    setDraft(book);
                    edit(true);
                }}
            />
        );
    const { rows, date } = draft;

    const sum = (types: string[]) =>
        rows.reduce((n, r) => (types.includes(r.kind) ? n + (parse(r.cents) ?? 0n) : n), 0n);

    const total = sum(assets),
        owing = sum(debts),
        net = total - owing;

    function update(next: Row[]) {
        setDraft({ ...draft, rows: next });
        fail("");
    }

    function change(i: number, patch: Partial<Row>) {
        update(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
    }

    async function save() {
        if (!date || date > today) return fail("请选择不晚于今天的起账日");
        if (!rows.length || rows.length > 200) return fail("请登记 1 至 200 个账户");
        if (rows.some((r) => !r.name.trim()) || new Set(rows.map((r) => r.name.trim())).size !== rows.length)
            return fail("请填写账户名称，且名称不能重复");
        if (rows.some((r) => parse(r.cents) === null)) return fail("请检查金额，最多 12 位整数、2 位小数");
        for (const r of rows) {
            const issue = positionError(r);
            if (issue) return fail(r.name + "：" + issue);
        }
        setBusy(true);
        try {
            const book = {
                ...draft,
                rows: rows.map((r) => ({
                    kind: r.kind,
                    profile: r.profile ?? null,
                    name: r.name,
                    position: r.position ? pack(r.position) : null,
                    cents: String(parse(r.cents)),
                })),
            };
            show(await invoke<Book>("save_book", { book }));
            fail("");
        } catch (e) {
            fail(String(e));
        } finally {
            setBusy(false);
        }
    }

    function section(types: string[], title: string) {
        const list = rows.map((r, i) => ({ r, i })).filter(({ r }) => types.includes(r.kind));
        const asset = types === assets;

        function move(index: number, offset: number) {
            const from = list[index].i;
            const to = list[index + offset]?.i;
            if (to === undefined) return;
            const next = [...rows];
            [next[from], next[to]] = [next[to], next[from]];
            update(next);
        }

        return (
            <section className={asset ? "asset-accounts" : "debt-accounts"}>
                <h2>
                    {asset ? <Wallet /> : <Landmark />}
                    {title}
                    <small>{list.length}</small>
                    <Button
                        type="text"
                        onClick={() => update([...rows, { kind: types[0], name: "", cents: "" }])}
                    >
                        <Plus size={16} />
                        添加{asset ? "资产" : "负债"}
                    </Button>
                </h2>
                {list.length > 0 && (
                    <div className="row labels">
                        <span>账户类型</span>
                        <span>账户名称</span>
                        <span>{asset ? "账户余额" : "尚欠金额"}（元）</span>
                        <span>操作</span>
                    </div>
                )}
                {list.map(({ r, i }, index) => (
                    <div key={i} className="row">
                        <>
                            <Choice
                                aria-label="账户类型"
                                value={r.kind}
                                onChange={(value) =>
                                    change(i, {
                                        kind: value,
                                        profile:
                                            value === "投资"
                                                ? {
                                                      ...profileOf({ ...r, kind: "投资", profile: null }),
                                                      portfolio: true,
                                                  }
                                                : undefined,
                                        position: undefined,
                                        quote: undefined,
                                    })
                                }
                                options={choices(types)}
                            />
                            <input
                                aria-label="账户名称"
                                maxLength={40}
                                placeholder="输入名称"
                                value={r.name}
                                onChange={(e) => change(i, { name: e.target.value })}
                            />
                            <input
                                aria-label={r.name + "金额"}
                                aria-invalid={parse(r.cents) === null}
                                inputMode="decimal"
                                placeholder="0.00"
                                value={r.cents}
                                onChange={(e) => change(i, { cents: e.target.value, quote: undefined })}
                            />
                            <div className="row-actions">
                                <div className="account-order">
                                    <Button
                                        type="text"
                                        title="上移"
                                        aria-label={"上移 " + (r.name || r.kind)}
                                        disabled={index === 0 || busy}
                                        onClick={() => move(index, -1)}
                                    >
                                        <ArrowUp size={16} />
                                    </Button>
                                    <Button
                                        type="text"
                                        title="下移"
                                        aria-label={"下移 " + (r.name || r.kind)}
                                        disabled={index === list.length - 1 || busy}
                                        onClick={() => move(index, 1)}
                                    >
                                        <ArrowDown size={16} />
                                    </Button>
                                </div>
                                {asset && <AssetSettings row={r} apply={(next) => change(i, next)} />}
                                <Button
                                    type="text"
                                    className="remove-account"
                                    danger
                                    aria-label={"移除账户 " + (r.name || r.kind)}
                                    onClick={() =>
                                        modal.confirm({
                                            title: "从期初清单移除" + (r.name || "此账户") + "？",
                                            okText: "移除",
                                            okButtonProps: { danger: true },
                                            autoFocusButton: "cancel",
                                            cancelText: "取消",
                                            onOk: () => update(rows.filter((_, j) => j !== i)),
                                        })
                                    }
                                >
                                    <Trash2 size={16} />
                                    移除
                                </Button>
                            </div>
                        </>
                    </div>
                ))}
                {!list.length && <p>暂无{title}</p>}
            </section>
        );
    }

    return (
        <>
            {context}
            <header>
                <div>
                    <img src={bird} alt="" />
                    云雀记账
                    {!saved && (
                        <nav className="setup-tools">
                            <Transfer first disabled={busy} />
                            <Help first />
                        </nav>
                    )}
                </div>
            </header>
            <main>
                <div className="intro">
                    <div>
                        <h1>{saved ? "管理账户与期初余额" : "建立个人账本"}</h1>
                        <p>填写起账时的余额，欠款填正数。留空按零元计算。</p>
                    </div>
                    <label>
                        <CalendarDays size={17} />
                        起账日{" "}
                        <DayPicker
                            label="起账日"

                            value={date}
                            max={today}
                            change={(value) => setDraft({ ...draft, date: value })}
                        />
                    </label>
                </div>
                <div className="layout">
                    <fieldset disabled={busy}>
                        {section(assets, "资产账户")}
                        {section(debts, "负债账户")}
                    </fieldset>
                    <aside>
                        <div className="summary">
                            <div className="hero">
                                期初净资产（元）<b>{money(net)}</b>
                            </div>
                            <article>
                                <div>
                                    资产合计<strong>{money(total)}</strong>
                                </div>
                                <div>
                                    负债合计<strong>{money(owing)}</strong>
                                </div>
                                <hr />
                                <div>
                                    可用现金<strong>{money(sum(assets.slice(0, 3)))}</strong>
                                </div>
                            </article>
                        </div>
                        {error && <p role="alert">{error}</p>}
                        <div className="account-actions">
                            <Button block type="primary" size="large" loading={busy} onClick={save}>
                                {saved ? "保存更正" : "确认建账"}
                                <ArrowRight size={18} />
                            </Button>
                            {saved && (
                                <Button
                                    block
                                    size="large"
                                    disabled={busy}
                                    onClick={() => {
                                        setDraft(saved);
                                        edit(false);
                                        fail("");
                                    }}
                                >
                                    取消
                                </Button>
                            )}
                        </div>
                    </aside>
                </div>
            </main>
        </>
    );
}

createRoot(document.getElementById("root")!).render(
    <ThemeProvider>
        <Protection>
            <App />
        </Protection>
    </ThemeProvider>,
);
