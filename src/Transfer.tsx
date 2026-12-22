import { useRef, useState } from "react";
import { Alert, Button, Input, Modal, Segmented } from "antd";
import { ArrowLeftRight, FolderOpen } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import "./transfer.css";

type Summary = {
    token: string;
    opening: string;
    accounts: number;
    transactions: number;
    version: string;
    created: string;
    backup: string | null;
    settings: { theme: string; guide: boolean; order: number };
};

function readFile(file: File) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject("读取文件失败，请重新选择");
        reader.readAsDataURL(file);
    });
}

export default function Transfer({
    first = false,
    disabled = false,
}: {
    first?: boolean;
    disabled?: boolean;
}) {
    const [open, show] = useState(false);
    return (
        <>
            <Button disabled={disabled} onClick={() => show(true)}>
                <ArrowLeftRight size={16} />
                {first ? "导入已有账本" : "换机迁移"}
            </Button>
            {open && <TransferDialog first={first} close={() => show(false)} />}
        </>
    );
}

function TransferDialog({ first, close }: { first: boolean; close: () => void }) {
    const [importing, mode] = useState(first);
    const fileInput = useRef<HTMLInputElement>(null);
    const [file, pick] = useState<File>();
    const [password, type] = useState("");
    const [repeat, confirm] = useState("");
    const [preview, inspect] = useState<Summary>();
    const [busy, lock] = useState(false);
    const [error, fail] = useState("");
    const [result, done] = useState<{ message: string; backup?: string | null }>();

    function leave() {
        if (result && importing) location.reload();
        else close();
    }

    async function run() {
        if (busy) return;
        fail("");
        if (!importing && password !== repeat) return fail("两次迁移密码不一致");
        if (!password.trim() || Array.from(password).length < 8 || Array.from(password).length > 128)
            return fail("请输入 8 至 128 个字符的迁移密码");
        lock(true);
        try {
            const settings = {
                order: Number(localStorage.getItem("yunque.order")) || 0,
                theme: localStorage.getItem("yunque.theme") ?? "#136b57",
                guide: localStorage.getItem("yunque.guide.seen") === "1",
            };
            if (!importing) {
                const saved = await invoke<boolean>("export_transfer", {
                    settings,
                    password,
                });
                if (!saved) return;
                done({ message: "迁移文件已导出。" });
            } else {
                if (!file) return fail("请选择 .yunque 文件");
                if (file.size > 64 * 1024 * 1024) return fail("文件超过 64 MB 上限");
                const info = await invoke<Summary>("import_transfer", {
                    settings,
                    password,
                    file: await readFile(file),
                    confirmation: preview?.token ?? null,
                });
                if (!preview) {
                    inspect(info);
                    return;
                }
                done({ message: "账本已导入", backup: info.backup });
                try {
                    localStorage.setItem("yunque.order", String(info.settings.order));
                    localStorage.setItem("yunque.theme", info.settings.theme);
                    localStorage.setItem("yunque.guide.seen", info.settings.guide ? "1" : "0");
                } catch {
                    fail("账本已导入，但无法保存主题和引导设置。");
                }
            }
            type("");
            confirm("");
        } catch (e) {
            fail(String(e));
        } finally {
            lock(false);
        }
    }

    return (
        <Modal
            className="transfer-dialog"
            title="换机迁移"
            centered
            open
            footer={null}
            maskClosable={false}
            closable={!busy}
            keyboard={!busy}
            onCancel={leave}
        >
            <div className="transfer-body">
                {result ? (
                    <Alert
                        type="success"
                        showIcon
                        message={result.message}
                        description={
                            result.backup && (
                                <>
                                    原账本及设置已备份到：
                                    <div className="transfer-path">{result.backup}</div>
                                    恢复备份时，请使用本次迁移密码。
                                </>
                            )
                        }
                    />
                ) : preview ? (
                    <>
                        <div className="transfer-summary">
                            起账日 {preview.opening} · {preview.accounts} 个账户 · {preview.transactions}{" "}
                            笔流水
                            <br />
                            导出时间 {new Date(preview.created).toLocaleString()} · v{preview.version}
                        </div>
                        <Alert
                            showIcon
                            type="warning"
                            message={
                                first
                                    ? "将导入账本与偏好设置，当前未保存的内容会丢失。"
                                    : "将替换本机账本及偏好设置，不合并流水。导入前会用本次迁移密码加密备份原账本和设置。"
                            }
                        />
                    </>
                ) : (
                    <>
                        {!first && (
                            <Segmented
                                block
                                disabled={busy}
                                value={importing ? "导入" : "导出"}
                                options={["导出", "导入"]}
                                onChange={(v) => {
                                    mode(v === "导入");
                                    type("");
                                    confirm("");
                                    pick(undefined);
                                    fail("");
                                }}
                            />
                        )}
                        <div>
                            包含已保存的账户、持仓、流水、预算、结账记录、操作日志、复盘进度、财务目标、主题和引导设置。启动密码由每台电脑单独管理。
                        </div>
                        {importing && (
                            <div className="transfer-file">
                                <Button
                                    disabled={busy}
                                    icon={<FolderOpen size={17} />}
                                    onClick={() => fileInput.current?.click()}
                                >
                                    {file ? "重新选择" : "选择文件"}
                                </Button>
                                <span aria-live="polite" title={file?.name}>
                                    {file?.name ?? "请选择 .yunque 迁移文件"}
                                </span>
                                <input
                                    hidden
                                    ref={fileInput}
                                    type="file"
                                    accept=".yunque"
                                    aria-label="选择迁移文件"
                                    disabled={busy}
                                    onChange={(e) => {
                                        const selected = e.target.files?.[0];
                                        if (selected) {
                                            pick(selected);
                                            fail("");
                                        }
                                        e.target.value = "";
                                    }}
                                />
                            </div>
                        )}
                        <Input.Password
                            autoComplete="off"
                            disabled={busy}
                            aria-label="迁移密码"
                            placeholder={
                                importing ? "输入导出时设置的迁移密码" : "设置迁移密码（8 至 128 个字符）"
                            }
                            value={password}
                            onChange={(e) => type(e.target.value)}
                        />
                        {!importing && (
                            <>
                                <Input.Password
                                    autoComplete="off"
                                    disabled={busy}
                                    aria-label="确认迁移密码"
                                    placeholder="再次输入迁移密码"
                                    value={repeat}
                                    onChange={(e) => confirm(e.target.value)}
                                />
                                <div>请记住密码，忘记后无法恢复文件。</div>
                            </>
                        )}
                    </>
                )}
                {error && <Alert type="error" message={error} showIcon />}
                <div className="transfer-actions">
                    {!result && (
                        <Button disabled={busy} onClick={close}>
                            取消
                        </Button>
                    )}
                    <Button
                        type="primary"
                        danger={!!preview && !first && !result}
                        loading={busy}
                        onClick={result ? leave : run}
                    >
                        {result
                            ? importing
                                ? "打开账本"
                                : "完成"
                            : preview
                              ? first
                                  ? "确认导入"
                                  : "备份并替换"
                              : importing
                                ? "预览账本"
                                : "导出迁移文件"}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
