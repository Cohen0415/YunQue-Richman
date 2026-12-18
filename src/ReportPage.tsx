import Transfer from "./Transfer";
import { useState, useEffect } from "react";
import { Button, Modal } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { report, type State, type Line } from "./reports";
import { money, today } from "./model";
import { download, type Grid } from "./export";
import fontUrl from "./fonts/NotoSansSC-Regular.ttf?url";
import "./reports.css";
const names = ["资产负债表", "收支结余表", "现金流量表", "结余调节表"];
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
  set,
  paid,
  setPaid,
  initial,
}: {
  data: State;
  set: (state: State) => void;
  paid: boolean;
  setPaid: (value: boolean) => void;
  initial: string;
}) {
  const [month, period] = useState(
    initial < data.opening.date.slice(0, 7) || initial > today.slice(0, 7)
      ? today.slice(0, 7)
      : initial,
  );
  const [annual, year] = useState(false);
  const [tab, select] = useState(0);
  const [detail, show] = useState<Line>();
  const [logs, history] = useState<[string, string, number, string][]>();
  const [files, list] = useState<string[]>([]);
  const [filename, pick] = useState("");
  const [notice, message] = useState("");
  const [modal, context] = Modal.useModal();
  const [busy, lock] = useState(false);
  async function backups(restore: string) {
    try {
      lock(true);
      const paths = await invoke<string[]>("backups", { restore });
      if (restore && restore !== "create") {
        location.reload();
        return;
      }
      list(paths);
      pick(paths[1] ?? "");
      if (restore) message("已备份：" + paths[1]);
    } catch (e) {
      message(String(e));
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    backups("");
  }, []);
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
        : ["期末余额", "", "按实际收付", "两种口径对照"][tab];
    const lines = [...current.tables[tab]];
    const key = (line: Line) => String(!!line.bold) + line.name;
    const prior = new Map(old.tables[tab].map((r) => [key(r), r.value]));
    if (comparable) {
      const before = old.tables[tab];
      before.forEach((r, i) => {
        if (lines.some((l) => key(l) === key(r))) return;
        const subtotal = before.slice(i + 1).find((l) => l.bold);
        const index = subtotal
          ? lines.findIndex((l) => key(l) === key(subtotal))
          : -1;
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
          ...(comparable
            ? [b, r.value - b, percent(r.value, b)]
            : ["—", "—", "—"]),
        ];
      }),
    ];
    return { basis, lines, grid };
  }
  const { basis, lines, grid } = table(tab);
  const [exporting, setExporting] = useState(false);
  const issues = [
    ...new Set([...current.issues, ...(comparable ? old.issues : [])]),
  ];
  async function pdf(all: boolean) {
    setExporting(true);
    message("正在生成 PDF…");
    try {
      const [{ makePdf }, res] = await Promise.all([
        import("./pdf"),
        fetch(fontUrl),
      ]);
      if (!res.ok) throw Error("无法读取本地中文字体");
      const sheets = (all ? [0, 1, 2, 3] : [tab]).map((i) => {
        const t = table(i);
        return {
          title: names[i],
          basis: t.basis,
          headers: t.grid[1].map(String),
          rows: t.lines.map((r, j) => ({
            bold: !!r.bold,
            cells: t.grid[j + 2].map((c) =>
              typeof c === "bigint" ? money(c) : c,
            ),
          })),
        };
      });
      const bytes = await makePdf(
        sheets,
        new Uint8Array(await res.arrayBuffer()),
        today,
      );
      const path = await invoke<string>("export_file", {
        ext: "pdf",
        bytes: Array.from(bytes),
        label: code + "-" + (all ? "财务报表" : names[tab]),
      });
      message("已导出：" + path);
    } catch (e) {
      message("PDF 导出失败：" + String(e));
    } finally {
      setExporting(false);
    }
  }
  function save(rows: Grid, ext: string) {
    download(rows, ext)
      .then((path) => message("已导出：" + path))
      .catch((e) => message(String(e)));
  }
  async function control(through: string) {
    try {
      lock(true);
      set(
        await invoke<State>("period_control", {
          through,
          revision: data.revision,
        }),
      );
      message(through ? "已结账至 " + through : "已解除期间锁定");
    } catch (e) {
      message(String(e));
    } finally {
      lock(false);
    }
  }
  const plans = data.entries.filter((e) => e.mode === "预付分摊");
  return (
    <div className="report-page">
      {context}
      <div className="paper" style={{ minWidth: 0 }}>
        <section>
          <div className="tools">
            <input
              aria-label="选择期间"
              type="month"
              min={data.opening.date.slice(0, 7)}
              max={today.slice(0, 7)}
              value={month}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value)
                  period(e.target.value);
              }}
            />
            <select
              aria-label="期间范围"
              value={annual ? "year" : "month"}
              onChange={(e) => year(e.target.value === "year")}
            >
              <option value="month">按月</option>
              <option value="year">按年</option>
            </select>
            {tab === 1 && (
              <select
                aria-label="确认口径"
                value={paid ? "1" : "0"}
                onChange={(e) => setPaid(e.target.value === "1")}
              >
                <option value="0">按归属月</option>
                <option value="1">按实际收付</option>
              </select>
            )}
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
            <p className="verified">
              四项核对通过　·　点击项目查看凭证　·　单位：元
            </p>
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
                  <tr
                    key={i}
                    className={r.bold ? "subtotal" : ""}
                    onClick={() => show(r)}
                  >
                    {grid[i + 2].map((cell, j) => (
                      <td key={j}>
                        {typeof cell === "bigint" ? money(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!comparable && <p>上期早于起账期间，无可比数据。</p>}
          <div className="tools actions">
            <Button
              type="primary"
              loading={exporting}
              disabled={!!issues.length}
              onClick={() => pdf(false)}
            >
              导出 PDF
            </Button>
            <Button
              disabled={!!issues.length || exporting}
              onClick={() => pdf(true)}
            >
              整套 PDF
            </Button>
            <Button
              disabled={!!issues.length}
              onClick={() => save(grid, "csv")}
            >
              导出 CSV
            </Button>
            <Button
              disabled={!!issues.length}
              onClick={() => save(grid, "xlsx")}
            >
              导出 Excel
            </Button>
            <Button disabled={!!issues.length} onClick={() => window.print()}>
              打印
            </Button>
          </div>
        </section>
        {plans.length > 0 && (
          <section className="plans">
            <h2>预付分摊计划</h2>
            {plans.map((p) => {
              const parts = data.entries.filter((e) => e.parent === p.id);
              const due = parts.filter((e) => e.date > today);
              return (
                <div className="balance" key={p.id}>
                  <span>
                    {p.date} · {p.category}　{parts.length - due.length}/
                    {parts.length} 期
                  </span>
                  <span>
                    待摊 {money(due.reduce((n, e) => n + BigInt(e.cents), 0n))}
                  </span>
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
      </div>
      <aside>
        {notice && <section role="status">{notice}</section>}
        <section>
          <h2>期间管理</h2>
          <p>{data.closed ? "已结账至 " + data.closed : "所有期间均可记账"}</p>
          <p>结账会锁定所选月及之前的凭证和期初余额。</p>
          <Button
            block
            disabled={busy || !!issues.length || month <= data.closed || annual}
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
              block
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
        </section>
        <section>
          <h2>
            账本备份
            <Transfer disabled={busy} />
          </h2>
          <p>{files[0]}</p>
          <Button
            block
            type="primary"
            disabled={busy}
            onClick={() => backups("create")}
          >
            立即备份
          </Button>
          {!!files[1] && (
            <>
              <select
                aria-label="选择备份"
                value={filename}
                onChange={(e) => pick(e.target.value)}
              >
                {files.slice(1).map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <Button
                block
                disabled={busy}
                onClick={() =>
                  modal.confirm({
                    title: "从此备份恢复？",
                    content:
                      filename + " 将替换当前账本。恢复前会自动备份当前数据。",
                    okText: "确认恢复",
                    cancelText: "取消",
                    onOk: () => backups(filename),
                  })
                }
              >
                恢复所选备份
              </Button>
            </>
          )}
          <Button
            block
            onClick={() =>
              save(
                [
                  [
                    "凭证号",
                    "日期",
                    "类型",
                    "科目",
                    "账户",
                    "借正贷负（元）",
                    "备注",
                  ],
                  ...data.entries.flatMap((e) =>
                    e.lines.map(([a, k, n]) => [
                      String(e.id),
                      e.date,
                      e.mode,
                      k,
                      a,
                      BigInt(n),
                      e.note,
                    ]),
                  ),
                ],
                "csv",
              )
            }
          >
            导出全部有效流水 CSV
          </Button>
          <Button
            block
            onClick={() =>
              save(
                [
                  ["账户", "类型", "期初余额", "当前余额"],
                  ...data.opening.rows.map((r, i) => [
                    r.name,
                    r.kind,
                    BigInt(r.cents),
                    BigInt(data.balances[i]),
                  ]),
                ],
                "csv",
              )
            }
          >
            导出账户 CSV
          </Button>
          <Button
            block
            onClick={() =>
              invoke<[string, string, number, string][]>("audit")
                .then(history)
                .catch((e) => message(String(e)))
            }
          >
            查看操作记录
          </Button>
        </section>
      </aside>
      <Modal
        title="最近 200 条操作记录"
        open={!!logs}
        footer={null}
        onCancel={() => history(undefined)}
      >
        {logs?.map(([at, action, id, detail], i) => (
          <div style={{ overflowWrap: "anywhere" }} key={i}>
            {at}　{action}　#{id}
            {detail && <p>{detail}</p>}
            <hr />
          </div>
        ))}
      </Modal>
      <Modal
        width={650}
        title={detail?.name + " · " + money(detail?.value ?? 0n)}
        footer={null}
        open={!!detail}
        onCancel={() => show(undefined)}
      >
        {!detail?.items.length && <p>无交易明细。期初数可在账户管理中核对。</p>}
        {detail?.items.map((e) => (
          <article key={e.id}>
            <strong>
              #{e.id}　{e.date}　{e.mode}{" "}
              {e.parent ? " · 原凭证 #" + e.parent : ""}　{e.note}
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
    </div>
  );
}
