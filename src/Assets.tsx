import { useState } from "react";
import { OpeningPosition } from "./Holdings";
import { micros, pack } from "./positions";
import { Button, Checkbox, Modal } from "antd";
import { ChartPie, ChevronDown, Settings2 } from "lucide-react";
import { assets, money, parse, type Row, type Profile } from "./model";
import "./assets.css";

const categories: Record<string, string[]> = {
  现金: ["人民币", "外币"],
  银行: ["活期存款", "工资卡", "其他存款"],
  电子钱包: ["微信", "支付宝", "其他钱包"],
  投资: ["定期存款", "理财产品", "股票", "基金", "债券", "贵金属", "其他投资"],
  实物资产: [
    "房地产",
    "交通工具",
    "电子设备",
    "生产工具",
    "家用电器",
    "首饰",
    "收藏品",
    "其他实物资产",
  ],
  应收款: ["借出款", "押金", "待收工资", "其他应收款"],
  预付: ["房租", "保险", "储值卡", "其他预付"],
};
const flags = {
  liquid: "可快速变现",
  earning: "产生被动收入",
  upkeep: "持续支出",
  depreciating: "折旧",
  personal: "自用",
};
const keys = Object.keys(flags) as (keyof typeof flags)[];
function profileOf(row: Row): Profile {
  return (
    row.profile ?? {
      category: "",
      liquid: ["现金", "银行", "电子钱包"].includes(row.kind),
      earning: false,
      upkeep: false,
      depreciating: false,
      personal: false,
    }
  );
}
export function positionError(row: Row) {
  if (!row.position) return "";
  const p = pack(row.position);
  if (
    !p ||
    !row.cents ||
    parse(row.cents) === null ||
    (row.quote && micros(row.quote) === null)
  )
    return "请检查数量和期初市值，成本选填且最多两位小数";
  if (BigInt(p.quantity) === 0n && (BigInt(p.cost ?? 0) || parse(row.cents)))
    return "零持仓的市值和成本须为零";
  return "";
}

export function AssetSettings({
  row,
  apply,
}: {
  row: Row;
  apply: (item: Row) => void;
}) {
  const [draft, setDraft] = useState<Row>();
  const [error, fail] = useState("");
  const p = profileOf(draft ?? row);
  function update(patch: Partial<Row>) {
    setDraft({ ...row, ...draft, ...patch });
    fail("");
  }
  const name = row.name.trim() || row.kind;
  return (
    <>
      <Button
        type="text"
        className="asset-settings"
        aria-label={"设置 " + name}
        onClick={() => {
          setDraft(row);
          fail("");
        }}
      >
        <Settings2 size={16} />
        设置
      </Button>
      {draft && (
        <Modal
          className="asset-editor"
          width={550}
          centered
          title={"资产设置 · " + name}
          open
          maskClosable={false}
          okText="应用设置"
          cancelText="取消"
          onCancel={() => setDraft(undefined)}
          onOk={() => {
            const issue = positionError(draft);
            if (issue) return fail(issue);
            apply(draft);
            setDraft(undefined);
          }}
        >
          <div className="asset-fields">
            <label>
              子分类
              <select
                value={p.category}
                aria-label={row.name + "子分类"}
                onChange={(e) =>
                  update({ profile: { ...p, category: e.target.value } })
                }
              >
                <option value="">未细分</option>
                {categories[row.kind].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div>
              资产属性 <span>可多选</span>
            </div>
            <div className="asset-options">
              {keys.map((k) => (
                <Checkbox
                  key={k}
                  checked={p[k]}
                  onChange={(e) =>
                    update({ profile: { ...p, [k]: e.target.checked } })
                  }
                >
                  {flags[k]}
                </Checkbox>
              ))}
            </div>
          </div>
          {["投资", "实物资产"].includes(row.kind) && (
            <OpeningPosition row={draft} update={update} />
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </>
  );
}
const ratio = (n: bigint, d: bigint) =>
  d > 0n ? ((Number(n) * 100) / Number(d)).toFixed(1) + "%" : "—";
type Balance = Row & { value: bigint };

export function AssetOverview({
  accounts,
  total,
  month,
  passive,
  spending,
  edit,
  busy,
}: {
  accounts: Balance[];
  total: bigint;
  month: string;
  passive: bigint;
  spending: bigint;
  edit: () => void;
  busy: boolean;
}) {
  const [expanded, toggle] = useState(false);
  const rows = accounts.filter((a) => assets.includes(a.kind));
  const groups = new Map<string, Balance[]>();
  for (const a of rows) {
    const sub = profileOf(a).category;
    const label = sub ? a.kind + " / " + sub : a.kind;
    const group = groups.get(label) ?? [];
    group.push(a);
    groups.set(label, group);
  }
  const sum = (items: Balance[]) => items.reduce((n, a) => n + a.value, 0n);
  const tagged = (key: keyof typeof flags) =>
    rows.filter((a) => profileOf(a)[key]);
  const earning = sum(tagged("earning"));
  return (
    <section className="asset-overview">
      <h2>
        <ChartPie size={19} />
        资产结构<small>当前</small>
        <Button
          type="text"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          {expanded ? "收起" : "查看明细"}
          <ChevronDown
            size={15}
            style={{ transform: expanded ? "rotate(180deg)" : undefined }}
          />
        </Button>
      </h2>
      <div className="asset-stats">
        <div>
          流动资产<strong>{money(sum(tagged("liquid")))}</strong>
        </div>
        <div>
          生息资产<strong>{money(earning)}</strong>
        </div>
        <div>
          生息资产占比<strong>{ratio(earning, total)}</strong>
        </div>
        <div>
          持续支出型资产<strong>{money(sum(tagged("upkeep")))}</strong>
        </div>
      </div>
      <div className="coverage">
        <span>
          {month || "累计"} · 被动收入覆盖率{" "}
          <strong>{ratio(passive, spending)}</strong>
        </span>
        <span>
          实收 {money(passive)} / 实支 {money(spending)}
        </span>
      </div>
      {expanded && (
        <>
          <p>
            按实际收付统计租金、利息、分红和投资收益，不含估值变动。无支出时不计算覆盖率。
          </p>
          <div className="asset-groups">
            {[...groups]
              .sort((a, b) => Number(sum(b[1]) - sum(a[1])))
              .map(([label, items]) => (
                <details key={label}>
                  <summary>
                    <span>{label}</span>
                    <span>{ratio(sum(items), total)}</span>
                    <strong>{money(sum(items))}</strong>
                  </summary>
                  {items.map((a) => (
                    <div key={a.name}>
                      <span>{a.name}</span>
                      <span>{money(a.value)}</span>
                    </div>
                  ))}
                </details>
              ))}
          </div>
          <h3>按属性查看</h3>
          {keys.map((k) => (
            <div key={k} className="attribute-line">
              <span>{flags[k]}</span>
              <span>
                {tagged(k)
                  .map((a) => a.name)
                  .join("、") || "未标记"}
              </span>
              <strong>{money(sum(tagged(k)))}</strong>
            </div>
          ))}
          <p>
            同一资产可有多个属性，各项不能相加。持续支出型资产显示资产价值，不是维护费用。折旧标签不会自动改变余额。
          </p>
          <Button disabled={busy} onClick={edit}>
            管理分类与属性
          </Button>
        </>
      )}
    </section>
  );
}
