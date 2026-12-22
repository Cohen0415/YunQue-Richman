import { memo } from "react";
import { type State } from "./reports";
import { money, today } from "./model";

export default memo(function Trend({ data, value }: { data: State; value: bigint }) {
    const changes = new Map<string, bigint>();
    for (const e of data.entries) {
        if (e.date > today) continue;
        const month = e.date.slice(0, 7);
        for (const [, kind, n] of e.lines)
            if (kind === "收入" || kind === "支出" || kind === "净资产")
                changes.set(month, (changes.get(month) ?? 0n) - BigInt(n));
    }
    const date = new Date(today.slice(0, 7) + "-01T12:00:00");
    const points: { month: string; balance: bigint }[] = [];
    let balance = value;
    for (let i = 0; i < 6; i++) {
        const month = date.toLocaleDateString("sv-SE").slice(0, 7);
        if (month < data.opening.date.slice(0, 7)) break;
        points.unshift({ month, balance });
        balance -= changes.get(month) ?? 0n;
        date.setMonth(date.getMonth() - 1);
    }
    if (points.length === 1) points.unshift({ month: "期初", balance });
    const min = points.reduce((n, p) => (n < p.balance ? n : p.balance), value);
    const max = points.reduce((n, p) => (n > p.balance ? n : p.balance), value);
    const xy = points.map((p, i) => ({
        x: 12 + (i * 240) / (points.length - 1),
        y: max === min ? 32 : 54 - Number(((p.balance - min) * 4400n) / (max - min)) / 100,
    }));
    const change = value - points[0].balance;
    return (
        <div className="trend">
            <div>
                <span>净资产趋势</span>
                <strong className={change < 0 ? "red" : "green"}>
                    {change > 0 ? "+" : ""}
                    {money(change)}
                </strong>
            </div>
            <svg viewBox="0 0 264 66" width="100%" role="img" aria-label="各月末净资产">
                <path
                    d={"M12 65 " + xy.map((p) => "L" + p.x + " " + p.y).join(" ") + " L252 65 Z"}
                    fill="var(--tint)"
                />
                <polyline
                    points={xy.map((p) => p.x + "," + p.y).join(" ")}
                    stroke="var(--primary)"
                    fill="none"
                    strokeWidth="2"
                />
                {xy.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="4" fill="var(--primary)">
                        <title>
                            {points[i].month} · {money(points[i].balance)}
                        </title>
                    </circle>
                ))}
            </svg>
            <div>
                <span>{points[0].month}</span>
                <span>{today.slice(0, 7)}</span>
            </div>
        </div>
    );
});
