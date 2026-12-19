import Transfer from "./Transfer";
import { useEffect, useState } from "react";
import { Button, Modal, message as toast } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { report, type State, type Line } from "./reports";
import { today, money } from "./model";
import { download, type Grid } from "./export";
import { VoucherDetails } from "./ReportPage";
export default function BookManagement({
  data,
  set,
  initial,
}: {
  data: State;
  set: (s: State) => void;
  initial: string;
}) {
  const [month, period] = useState(
    initial < data.opening.date.slice(0, 7) || initial > today.slice(0, 7)
      ? today.slice(0, 7)
      : initial,
  );
  const [detail, show] = useState<Line>();
  const [logs, history] = useState<[string, string, number, string][]>();
  const [files, list] = useState<string[]>([]);
  const [filename, pick] = useState("");
  const [api, notice] = toast.useMessage();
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
      if (restore) api.success("已备份");
    } catch (e) {
      api.error(String(e));
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    backups("");
  }, []);

  const issues = report(data, month, false, today).issues;
  async function save(rows: Grid, label: string) {
    lock(true);
    try {
      if (await download(rows, "csv", label)) api.success("已导出");
    } catch (e) {
      api.error(String(e));
    } finally {
      lock(false);
    }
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
      api.success(through ? "已结账至 " + through : "已解除期间锁定");
    } catch (e) {
      api.error(String(e));
    } finally {
      lock(false);
    }
  }
  const plans = data.entries.filter((e) => e.mode === "预付分摊");

  return (
    <div className="book-management">
      {context}
      {notice}
      <div>
        <section>
          <h2>期间管理</h2>{" "}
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
          <p>{data.closed ? "已结账至 " + data.closed : "所有期间均可记账"}</p>
          <p>结账会锁定所选月及之前的凭证和期初余额。</p>
          <Button
            block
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
        </section>
      </div>
      <div>
        <section>
          <h2>账本数据</h2>
          <Button
            block
            disabled={busy}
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
                "全部有效流水",
              )
            }
          >
            导出全部有效流水 CSV
          </Button>
          <Button
            block
            disabled={busy}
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
                "账户",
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
                .catch((e) => api.error(String(e)))
            }
          >
            查看操作记录
          </Button>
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
      <VoucherDetails detail={detail} close={() => show(undefined)} />
    </div>
  );
}
