import Choice from "./Choice";
import MonthPicker from "./MonthPicker";
import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { Button, Modal, Dropdown, message as toast } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { report, type State, type Line } from "./reports";
import { money, today } from "./model";
import { download, type Grid } from "./export";
import fontUrl from "./fonts/NotoSansSC-Regular.ttf?url";
import "./reports.css";
const names = ["资产负债表", "收支结余表", "现金流量表", "结余调节表", "净资产变动表"];

function previous(period: string) {
    const year = Number(period.slice(0, 4)),
        month = Number(period.slice(5));
    return !month
        ? String(year - 1)
        : month === 1
          ? year - 1 + "-12"
          : year + "-" + String(month - 1).padStart(2, "0");
}

function percent(a: bigint, b: bigint) {
    if (!b) return "—";
    const p = ((a - b) * 1000n) / (b < 0n ? -b : b),
        u = p < 0n ? -p : p;
    return (p < 0n ? "−" : "") + u / 10n + "." + (u % 10n) + "%";
}

export default function Reports({
    data,
    paid,
    setPaid,
    initial,
}: {
    data: State;

    paid: boolean;
    setPaid: (value: boolean) => void;
    initial: string;
}) {
    const [month, period] = useState(
        initial < data.opening.date.slice(0, 7) || initial > today.slice(0, 7) ? today.slice(0, 7) : initial,
    );
    const [annual, year] = useState(false);
    const [tab, select] = useState(0);
    const [detail, show] = useState<Line>();
    const [api, notice] = toast.useMessage();
    const code = annual ? month.slice(0, 4) : month;
    const prev = previous(code);
    const comparable = prev >= data.opening.date.slice(0, prev.length);
    const current = report(data, code, paid, today);
    const old = report(data, prev, paid, today);

    function table(tab: number) {
        const basis =
            tab === 1
                ? paid
                    ? "按实际收付"
                    : "按归属月"
                : ["期末余额", "", "按实际收付", "两种口径对照", "净资产增减来源"][tab];
        const lines = [...current.tables[tab]];

        const key = (line: Line) => String(!!line.bold) + line.name;

        const prior = new Map(old.tables[tab].map((r) => [key(r), r.value]));
        if (comparable) {
            const before = old.tables[tab];
            before.forEach((r, i) => {
                if (lines.some((l) => key(l) === key(r))) return;
                const subtotal = before.slice(i + 1).find((l) => l.bold);
                const index = subtotal ? lines.findIndex((l) => key(l) === key(subtotal)) : -1;
                lines.splice(index < 0 ? lines.length : index, 0, {
                    ...r,
                    value: 0n,
                    items: [],
                });
            });
        }
        const grid: Grid = [
            [names[tab], code, basis, "单位：元"],
            ["项目", code, prev, "差额", "变动幅度"],
            ...lines.map((r) => {
                const b = prior.get(key(r)) ?? 0n;
                return [
                    r.name,
                    r.value,
                    ...(comparable ? [b, r.value - b, percent(r.value, b)] : ["—", "—", "—"]),
                ];
            }),
        ];
        return { basis, lines, grid };
    }

    const { basis, lines, grid } = table(tab);
    const [exporting, setExporting] = useState(false);
    const issues = [...new Set([...current.issues, ...(comparable ? old.issues : [])])];

    async function pdf(all: boolean) {
        setExporting(true);

        try {
            const [{ makePdf }, res] = await Promise.all([import("./pdf"), fetch(fontUrl)]);
            if (!res.ok) throw Error("无法读取本地中文字体");
            const sheets = (all ? names.map((_, i) => i) : [tab]).map((i) => {
                const t = table(i);
                return {
                    title: names[i],
                    basis: t.basis,
                    headers: t.grid[1].map(String),
                    rows: t.lines.map((r, j) => ({
                        bold: !!r.bold,
                        cells: t.grid[j + 2].map((c) => (typeof c === "bigint" ? money(c) : c)),
                    })),
                };
            });
            const bytes = await makePdf(sheets, new Uint8Array(await res.arrayBuffer()), today);
            const saved = await invoke<boolean>("export_file", {
                ext: "pdf",
                bytes: Array.from(bytes),
                label: code + "-" + (all ? "财务报表" : names[tab]),
            });
            if (saved) api.success("已导出");
        } catch (e) {
            api.error("PDF 导出失败：" + String(e));
        } finally {
            setExporting(false);
        }
    }

    async function save(ext: string) {
        setExporting(true);
        try {
            if (await download(grid, ext, code + "-" + names[tab])) api.success("已导出");
        } catch (e) {
            api.error(String(e));
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="report-page">
            {notice}
            <div className="paper" style={{ minWidth: 0 }}>
                <section>
                    <div className="tools report-controls">
                        <MonthPicker
                            label="选择期间"
                            min={data.opening.date.slice(0, 7)}
                            max={today.slice(0, 7)}
                            value={month}
                            change={period}
                        />
                        <Choice
                            aria-label="期间范围"
                            value={annual ? "year" : "month"}
                            onChange={(value) => year(value === "year")}
                            options={[
                                { value: "month", label: "按月" },
                                { value: "year", label: "按年" },
                            ]}
                        />
                        {tab === 1 && (
                            <Choice
                                aria-label="确认口径"
                                value={paid ? "1" : "0"}
                                onChange={(value) => setPaid(value === "1")}
                                options={[
                                    { value: "0", label: "按归属月" },
                                    { value: "1", label: "按实际收付" },
                                ]}
                            />
                        )}
                        <div className="report-actions">
                            <Button disabled={!!issues.length} onClick={() => window.print()}>
                                <Printer size={16} />
                                打印
                            </Button>
                            <Dropdown
                                trigger={["click"]}
                                disabled={!!issues.length || exporting}
                                menu={{
                                    items: [
                                        { key: "pdf", label: "当前报表 PDF" },
                                        { key: "all", label: "整套报表 PDF" },
                                        { key: "xlsx", label: "当前报表 Excel" },
                                        { key: "csv", label: "当前报表 CSV" },
                                    ],
                                    onClick: ({ key }) =>
                                        key === "pdf" || key === "all" ? pdf(key === "all") : save(key),
                                }}
                            >
                                <Button type="primary" disabled={!!issues.length} loading={exporting}>
                                    <Download size={16} />
                                    导出报表
                                </Button>
                            </Dropdown>
                        </div>
                    </div>
                    <div className="tools tabs">
                        {names.map((name, i) => (
                            <Button
                                key={name}
                                type={i === tab ? "primary" : "default"}
                                onClick={() => select(i)}
                            >
                                {name}
                            </Button>
                        ))}
                    </div>
                    <h2>
                        {names[tab]}{" "}
                        <small>
                            {code} · {basis}
                        </small>
                    </h2>
                    {issues.length ? (
                        <div role="alert">{issues.join("；")}</div>
                    ) : (
                        <p className="verified">四项核对通过　·　点击项目查看凭证　·　单位：元</p>
                    )}
                    <div className="scroll">
                        <table>
                            <thead>
                                <tr>
                                    {grid[1].map((x) => (
                                        <th key={String(x)}>{x}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {lines.map((r, i) => (
                                    <tr key={i} className={r.bold ? "subtotal" : ""} onClick={() => show(r)}>
                                        {grid[i + 2].map((cell, j) => (
                                            <td key={j}>{typeof cell === "bigint" ? money(cell) : cell}</td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {!comparable && <p>上期早于起账期间，无可比数据。</p>}
                </section>
            </div>
            <VoucherDetails detail={detail} close={() => show(undefined)} />
        </div>
    );
}

export function VoucherDetails({ detail, close }: { detail?: Line; close: () => void }) {
    return (
        <Modal
            width={650}
            title={detail?.name + " · " + money(detail?.value ?? 0n)}
            footer={null}
            open={!!detail}
            onCancel={close}
        >
            {!detail?.items.length && <p>无交易明细。期初数可在账户管理中核对。</p>}
            {detail?.items.map((e) => (
                <article key={e.id}>
                    <strong>
                        #{e.id}　{e.date}　{e.mode} {e.parent ? " · 原凭证 #" + e.parent : ""}　{e.note}
                    </strong>
                    {e.lines.map(([name, k, n], i) => (
                        <div key={i}>
                            {BigInt(n) > 0 ? "借" : "贷"}　{k} · {name}
                            <strong>{money(BigInt(n) > 0 ? BigInt(n) : -BigInt(n))}</strong>
                        </div>
                    ))}
                    <hr />
                </article>
            ))}
        </Modal>
    );
}
