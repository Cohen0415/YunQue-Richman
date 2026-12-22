import { invoke } from "@tauri-apps/api/core";
import type { State } from "./reports";

export type Term = {
    name: string;
    kind: string;
    month: string;
    scope: string;
    amount: string;
    reserve: boolean;
};
export type Plan = {
    revision: number;
    terms: Term[];
    reviews: Record<string, string>;
    targets: Record<string, string>;
    muted: boolean;
    essential: string[];
};
export const emptyPlan: Plan = {
    revision: 0,
    terms: [],
    reviews: {},
    targets: {},
    muted: false,
    essential: [],
};

export async function savePlan(data: State, set: (s: State) => void, patch: Partial<Plan>) {
    const plan = await invoke<Plan>("save_plan", {
        revision: data.revision,
        plan: { ...(data.plan ?? emptyPlan), ...patch },
    });
    set({ ...data, plan });
}
