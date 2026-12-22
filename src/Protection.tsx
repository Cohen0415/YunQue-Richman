import { useState, useEffect, createContext, useContext, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button, Modal } from "antd";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import bird from "../src-tauri/icons/icon.png";
import "./protection.css";
type Flags = [boolean, boolean];
const Access = createContext<{ password: ReactNode; quick: ReactNode }>({
    password: null,
    quick: null,
});

export function PasswordSettings() {
    return useContext(Access).password;
}

export function QuickLock() {
    return useContext(Access).quick;
}

export default function Protection({ children }: { children: ReactNode }) {
    const [flags, status] = useState<Flags>();
    const [panel, open] = useState(false);
    const [error, fail] = useState("");
    const [busy, lock] = useState(false);
    const [enabled, locked] = flags ?? [false, true];
    const [password, old] = useState("");
    const [next, update] = useState("");
    const [confirmation, repeat] = useState("");

    function clear() {
        old("");
        update("");
        repeat("");
        fail("");
        open(false);
    }

    async function run(action: string) {
        if (action === "set" && next !== confirmation) return fail("两次输入的新密码不一致");
        lock(true);
        fail("");
        try {
            const result = await invoke<Flags>("protection", {
                action,
                password,
                next,
            });
            clear();
            status(result);
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    useEffect(() => {
        run("status");
    }, []);
    if (!flags) return <div className="loading">{error || "正在打开云雀记账…"}</div>;
    const auth = (
        <input
            aria-label="当前密码"
            autoFocus
            autoComplete="current-password"
            type="password"
            value={password}
            placeholder={locked ? "输入启动密码" : "当前密码"}
            onChange={(e) => old(e.target.value)}
            required
        />
    );
    if (locked)
        return (
            <main className="lockscreen">
                <section>
                    <img src={bird} alt="" />
                    <h1>云雀记账</h1>
                    <p>个人账本已锁定</p>
                    <form
                        className="access"
                        onSubmit={(e) => {
                            e.preventDefault();
                            run("unlock");
                        }}
                    >
                        {auth}
                        {error && <p role="alert">{error}</p>}
                        <Button htmlType="submit" size="large" type="primary" loading={busy}>
                            解锁账本
                        </Button>
                    </form>
                </section>
            </main>
        );
    return (
        <Access.Provider
            value={{
                password: (
                    <Button onClick={() => open(true)}>
                        <ShieldCheck size={16} />
                        {enabled ? "管理密码" : "设置密码"}
                    </Button>
                ),
                quick: enabled && (
                    <Button onClick={() => run("lock")} disabled={busy}>
                        <LockKeyhole size={16} />
                        锁定
                    </Button>
                ),
            }}
        >
            {children}
            <Modal
                className="password-dialog"
                open={panel}
                title={enabled ? "管理启动密码" : "设置启动密码"}
                onCancel={() => {
                    if (!busy) clear();
                }}
                footer={null}
                maskClosable={false}
            >
                <p>密码仅在本机校验，保护应用入口，不加密数据库和备份文件。请妥善保管，没有在线找回服务。</p>
                <form
                    className="access"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run("set");
                    }}
                >
                    {enabled && auth}
                    <input
                        aria-label="新密码"
                        type="password"
                        autoComplete="new-password"
                        placeholder="新密码（8 至 128 个字符）"
                        value={next}
                        onChange={(e) => update(e.target.value)}
                        required
                    />
                    <input
                        aria-label="确认新密码"
                        type="password"
                        autoComplete="new-password"
                        placeholder="再输入一次"
                        value={confirmation}
                        onChange={(e) => repeat(e.target.value)}
                        required
                    />
                    {error && <p role="alert">{error}</p>}
                    <Button type="primary" htmlType="submit" loading={busy}>
                        {enabled ? "更新密码" : "启用启动密码"}
                    </Button>
                    {enabled && (
                        <Button disabled={busy || !password} onClick={() => run("disable")}>
                            验证当前密码并关闭保护
                        </Button>
                    )}
                </form>
            </Modal>
        </Access.Provider>
    );
}
