import type { State } from "./reports";
export const periods = ["月度", "季度", "半年度", "年度"] as const;
export type Period = (typeof periods)[number];

export function shift(month: string, n: number) {
    const d = new Date(month + "-01T12:00:00");
    d.setMonth(d.getMonth() + n);
    return d.toLocaleDateString("sv-SE").slice(0, 7);
}

export function range(month: string, kind: Period) {
    const width = { 月度: 1, 季度: 3, 半年度: 6, 年度: 12 }[kind];
    const first = shift(month, -((Number(month.slice(5)) - 1) % width));
    const last = shift(first, width - 1);
    return { first, last, width, key: kind + last };
}

export function pending(data: State, today: string) {
    const start = data.opening.date.slice(0, 7),
        month = today.slice(0, 7),
        prior = shift(month, -1);
    const done = data.plan?.reviews ?? {};
    const tasks: { key: string; kind: Period | "盘点"; month: string }[] = [];
    const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
    const day = Number(today.slice(-2));

    function add(m: string, kind: Period | "盘点") {
        const key = kind + m;
        if (m >= start && !done[key] && !(done["稍后" + key] >= today)) tasks.push({ key, month: m, kind });
    }

    if (day > days - 3) add(month, "盘点");
    if (day <= 10) add(prior, "盘点");
    for (const kind of periods) {
        const { last } = range(prior, kind);
        if (last === prior && day <= { 月度: 5, 季度: 10, 半年度: 15, 年度: 31 }[kind]) add(prior, kind);
    }
    // 用户在窗口最后一天点“明天再看”，次日仍可回到原来的任务。
    for (const [key, day] of Object.entries(done)) {
        if (!key.startsWith("稍后") || day >= today) continue;
        const deferred = key.slice(2),
            m = deferred.slice(-7);
        const kind = [...periods, "盘点" as const].find((k) => k + m === deferred);
        if (kind && !tasks.some((t) => t.key === deferred)) add(m, kind);
    }
    return tasks;
}
