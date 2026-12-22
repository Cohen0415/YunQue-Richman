import Choice, { choices } from "./Choice";
import { Button, Switch } from "antd";
import { ChartNoAxesCombined } from "lucide-react";
import type { State } from "./reports";
import { money, parse, type Row } from "./model";
import { decimal, market, withCost, micros, pack, price, profit, type Position } from "./positions";
import "./holdings.css";

export const positionUnits = ["克", "股", "份", "枚", "件", "盎司"];

export function OpeningPosition({
    row,
    update,
    included,
    include,
}: {
    included: boolean;
    include: (value: boolean) => void;
    row: Row;
    update: (patch: Partial<Row>) => void;
}) {
    const p = row.position;
    const q = micros(p?.quantity ?? "") ?? 0n;
    const value = parse(row.cents);
    const valid = p && pack(p);

    function change(patch: Partial<Position>, quote = row.quote) {
        if (!p) return;
        const position = withCost(p, patch);
        const qty = micros(position.quantity);
        update({
            position,
            quote,
            ...(quote ? { cents: qty === null ? "" : market(qty, quote) } : {}),
        });
    }

    return (
        <div className="opening-position">
            <div>
                <Switch
                    size="small"
                    aria-label={"按数量管理" + row.name}
                    checked={!!p}
                    onChange={(on) =>
                        update({
                            position: on ? { unit: "克", quantity: "", cost: "" } : undefined,
                            quote: undefined,
                        })
                    }
                />
                按数量管理
                <Switch
                    size="small"
                    className="portfolio-toggle"
                    aria-label={"纳入投资持仓" + row.name}
                    checked={included}
                    onChange={include}
                />
                纳入投资持仓
            </div>
            {p && (
                <>
                    <div className="position-fields">
                        <label>
                            单位
                            <Choice
                                value={p.unit}
                                onChange={(value) => change({ unit: value })}
                                aria-label="计量单位"
                                options={choices(positionUnits)}
                            />
                        </label>
                        <label>
                            期初数量
                            <input
                                inputMode="decimal"
                                value={p.quantity}
                                placeholder="如 10"
                                onChange={(e) => change({ quantity: e.target.value })}
                            />
                        </label>
                        <label>
                            期初单价（元 / {p.unit}）
                            <input
                                inputMode="decimal"
                                value={row.quote ?? ""}
                                placeholder={
                                    q && value !== null && row.cents ? price(value, q) : "可按余额反算"
                                }
                                onChange={(e) => change({}, e.target.value)}
                            />
                        </label>
                        <label>
                            期初市值（元）
                            <input
                                inputMode="decimal"
                                placeholder="可按单价计算"
                                value={row.cents}
                                onChange={(e) => update({ cents: e.target.value, quote: undefined })}
                            />
                        </label>
                        <label>
                            买入单价（元 / {p.unit}）
                            <input
                                inputMode="decimal"
                                value={p.buyPrice ?? ""}
                                placeholder={
                                    q && valid && valid.cost !== null
                                        ? "折合 " + price(BigInt(valid.cost), q)
                                        : "选填，未知可留空"
                                }
                                onChange={(e) => change({ buyPrice: e.target.value })}
                            />
                        </label>
                        <label>
                            买入总成本（元）
                            <input
                                inputMode="decimal"
                                value={p.cost ?? ""}
                                placeholder="自动计算或直接填写"
                                onChange={(e) => change({ cost: e.target.value })}
                            />
                        </label>
                    </div>
                    <p>
                        {valid && value !== null && row.cents
                            ? "期初市值 " +
                              money(value) +
                              (valid.cost === null
                                  ? "　未填成本，不计算盈亏"
                                  : "　浮动盈亏 " + profit(value, BigInt(valid.cost)))
                            : "数量和单价最多 6 位小数，市值和成本自动计算到分。"}
                    </p>
                </>
            )}
        </div>
    );
}

export function portfolioRows(data: State) {
    return data.opening.rows.flatMap((a, i) => {
        const p = data.holdings?.[i];
        if (!["投资", "实物资产"].includes(a.kind) || !(a.profile?.portfolio ?? !!p)) return [];
        return [{ name: a.name, p, value: BigInt(data.balances[i]) }];
    });
}

export function Holdings({
    rows,
    estimate,
}: {
    rows: ReturnType<typeof portfolioRows>;
    estimate: (name: string) => void;
}) {
    if (!rows.length) return null;
    return (
        <section className="holdings">
            <h2>
                <ChartNoAxesCombined />
                我的持仓<small>{rows.length}</small>
            </h2>
            {rows.map(({ name, p, value }) => {
                if (!p)
                    return (
                        <div key={name} className="holding">
                            <div>
                                <strong>{name}</strong>
                                <Button size="small" type="link" onClick={() => estimate(name)}>
                                    更新市值
                                </Button>
                            </div>
                            <div>
                                当前市值<span>{money(value)}</span>
                            </div>
                        </div>
                    );
                const q = BigInt(p.quantity),
                    c = p.cost === null ? null : BigInt(p.cost);
                return (
                    <div key={name} className="holding">
                        <div>
                            <strong>{name}</strong>
                            <Button size="small" type="link" disabled={!q} onClick={() => estimate(name)}>
                                更新单价
                            </Button>
                        </div>
                        <div>
                            持有 {decimal(q)} {p.unit}
                            <span>市值 {money(value)}</span>
                        </div>
                        <div>
                            当前单价 {price(value, q) || "—"}
                            {c !== null && <span>成本均价 {price(c, q) || "—"}</span>}
                        </div>
                        {c === null ? (
                            <span>成本未登记，不计算盈亏</span>
                        ) : (
                            <>
                                {" "}
                                <div>
                                    总成本<span>{money(c)}</span>
                                </div>
                                <div>
                                    浮动盈亏
                                    <strong className={value > c ? "green" : value < c ? "red" : ""}>
                                        {profit(value, c)}
                                    </strong>
                                </div>
                            </>
                        )}
                    </div>
                );
            })}
        </section>
    );
}
