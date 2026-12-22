import Choice from "./Choice";
import WorkspaceNav from "./WorkspaceNav";
import bird from "../src-tauri/icons/icon.png";
import Transfer from "./Transfer";
import { useEffect, useState } from "react";
import { Button, Modal, message as toast } from "antd";
import { invoke } from "@tauri-apps/api/core";
import type { State } from "./reports";
import { download, type Grid } from "./export";
import { PasswordSettings } from "./Protection";
import { ThemePicker } from "./Theme";
import Help from "./Help";
import { Palette, DatabaseBackup, Info, ArrowLeftRight } from "lucide-react";
import { version } from "../package.json";

export default function SettingsPage({ data }: { data: State }) {
    const [pane, select] = useState("外观与安全");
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

    return (
        <div className="workspace settings-page">
            {notice}
            {context}
            <WorkspaceNav
                label="设置分类"
                current={pane}
                select={select}
                items={[
                    ["外观与安全", Palette],
                    ["账本备份", DatabaseBackup],
                    ["导入与导出", ArrowLeftRight],
                    ["关于云雀", Info],
                ]}
            />
            <div className="workspace-content">
                {pane === "外观与安全" && (
                    <>
                        <section>
                            <h2>主题色</h2>
                            <p>选择主题色后立即生效，收支金额的颜色保持不变。</p>
                            <ThemePicker />
                        </section>
                        <section>
                            <h2>安全与隐私</h2>
                            <div className="preference">
                                <div>
                                    <strong>启动密码</strong>
                                    <p>在本机打开账本时验证密码。</p>
                                </div>
                                <PasswordSettings />
                            </div>
                        </section>
                    </>
                )}
                {pane === "关于云雀" && (
                    <section>
                        <h2>关于云雀</h2>
                        <div className="preference">
                            <div>
                                <img src={bird} alt="" />
                                <strong>云雀记账 · v{version}</strong>
                                <p>账本保存在本机，仅在检查和下载更新时联网。</p>
                            </div>
                            <div className="setting-buttons">
                                <Help />
                            </div>
                        </div>
                    </section>
                )}
                {pane === "账本备份" && (
                    <section>
                        <h2>账本备份</h2>
                        <div className="preference">
                            <div>
                                <strong>本机备份</strong>
                                <p>保存当前账本的独立副本。</p>
                            </div>
                            <Button disabled={busy} onClick={() => backups("create")}>
                                立即备份
                            </Button>
                        </div>
                        {files[1] && (
                            <>
                                <h3>恢复备份</h3>
                                <div className="preference restore-row">
                                    <Choice
                                        aria-label="选择备份"
                                        value={filename}
                                        onChange={(value) => pick(value)}
                                        options={files.slice(1).map((f) => ({
                                            value: f,
                                            label: f.replace(
                                                /^yunque-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-(\d+)\.db$/,
                                                "$1-$2-$3  $4:$5:$6",
                                            ),
                                        }))}
                                    />
                                    <Button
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
                                </div>
                            </>
                        )}
                    </section>
                )}
                {pane === "导入与导出" && (
                    <section>
                        <h2>导入与导出</h2>
                        <div className="preference">
                            <div>
                                <strong>换机迁移</strong>
                                <p>导入或导出加密的完整账本与偏好设置。</p>
                            </div>
                            <Transfer disabled={busy} />
                        </div>
                        <div className="preference">
                            <div>
                                <strong>导出 CSV</strong>
                                <p>将账户余额或全部有效流水保存为表格。</p>
                            </div>
                            <div className="setting-buttons">
                                <Button
                                    disabled={busy}
                                    onClick={() =>
                                        save(
                                            [
                                                [
                                                    "凭证号",
                                                    "日期",
                                                    "交易时间",
                                                    "记账时间",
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
                                                        e.clock ?? "",
                                                        e.recorded ?? "",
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
                                    导出流水
                                </Button>
                                <Button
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
                                    导出账户
                                </Button>
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
