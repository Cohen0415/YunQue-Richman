import { Wallet, CalendarDays, History, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Modal, message as toast } from "antd";
import { invoke } from "@tauri-apps/api/core";
import { report, type State, type Line } from "./reports";
import { today, money } from "./model";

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
    initial < data.opening.date.slice(0, 7) || initial > today.slice(0, 7)
      ? today.slice(0, 7)
      : initial,
  );
  const [detail, show] = useState<Line>();
  const [logs, history] = useState<[string, string, number, string][]>([]);
  const [expanded, expand] = useState(false);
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

  return (
    <div className="book-management">
      {context}
      {notice}

      <div>
        <section className="account-register">
          <h2>
            <Wallet size={19} />
            账户清单<small>{data.opening.rows.length}</small>
            <Button onClick={edit} disabled={busy}>
              <PenLine size={15} />
              管理账户与期初余额
            </Button>
          </h2>
          <table>
            <thead>
              <tr>
                <th>账户名称</th>
                <th>类型</th>
                <th>期初余额（元）</th>
                <th>当前余额（元）</th>
              </tr>
            </thead>
            <tbody>
              {data.opening.rows.map((a, i) => (
                <tr key={a.name}>
                  <td>{a.name}</td>
                  <td>
                    {[a.kind, a.profile?.category].filter(Boolean).join(" / ")}
                  </td>
                  <td>{money(BigInt(a.cents))}</td>
                  <td>
                    <strong>{money(BigInt(data.balances[i]))}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
      <div>
        <section className="period-control">
          <h2>
            <CalendarDays size={19} />
            期间管理
            <small>{data.closed ? "已结账至 " + data.closed : "未结账"}</small>
          </h2>
          <p>结账会锁定所选月及之前的凭证和期初余额。</p>
          <div className="period-actions">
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
        <section>
          <h2>
            <History size={19} />
            最近操作
            {logs.length > 0 && (
              <Button type="text" onClick={() => expand(true)}>
                查看全部
              </Button>
            )}
          </h2>
          {logs.slice(0, 5).map(([at, action, id], i) => (
            <div className="activity-log" key={i}>
              <strong>{action}</strong>
              <span>#{id}</span>
              <time>{at}</time>
            </div>
          ))}
          {!logs.length && <p>暂无操作记录</p>}
        </section>
      </div>
      <Modal
        title="最近 200 条操作记录"
        open={expanded}
        footer={null}
        onCancel={() => expand(false)}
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
