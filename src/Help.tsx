import { isMac } from "./platform";
import Transfer from "./Transfer";
import { useState } from "react";
import { Button, Modal, Progress, Alert } from "antd";
import { CircleHelp, Wallet, Receipt, ChartColumn } from "lucide-react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { version } from "../package.json";
import "./help.css";

const key = "yunque.guide.seen";
const guide = [
    {
        icon: Wallet,
        title: "先算算，你有多少净资产？",
        text: "选好起账日，填入当天的账户余额和未还欠款。两项都填正数，云雀会自动相减。",
        items: [
            ["银行卡余额", "10,000"],
            ["信用卡欠款", "2,000"],
            ["期初净资产", "8,000"],
        ],
    },
    {
        icon: Receipt,
        title: "从一顿午餐开始记账",
        text: "点击「记一笔」，选择支出、餐饮和付款账户。自己的银行卡转到微信时，选择「转账」，避免重复计算支出。",
        items: [
            ["付款账户", "银行卡"],
            ["午餐支出", "36.50"],
            ["卡内余额", "9,963.50"],
        ],
    },
    {
        icon: ChartColumn,
        title: "看看这笔钱去了哪里",
        text: "打开「财务报表」，从收支结余表看钱花在哪，从资产负债表看还剩多少。账本保存在本机，记得定期备份。",
        items: [
            ["资产", "9,963.50"],
            ["负债", "2,000"],
            ["现在的净资产", "7,963.50"],
        ],
    },
];
type Release = [string, string];

export default function Help({ first = false }: { first?: boolean }) {
    const [panel, setPanel] = useState<"guide" | "help" | null>(() => {
        if (first) {
            try {
                if (localStorage.getItem(key) !== "1") return "guide";
            } catch {
                return "guide";
            }
        }
        return null;
    });
    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState<"check" | "install" | null>(null);
    const [release, setRelease] = useState<Release | null>();
    const [error, setError] = useState("");
    const [percent, setPercent] = useState(0);
    const { icon: Icon, title, text, items } = guide[step];

    function close() {
        if (busy) return;
        if (panel === "guide" && first) {
            try {
                localStorage.setItem(key, "1");
            } catch {
                /* 本机禁用存储时仍可建账 */
            }
        }
        setPanel(null);
    }

    async function check() {
        setBusy("check");
        setError("");
        setRelease(undefined);
        try {
            setRelease(await invoke<Release | null>("check_update"));
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(null);
        }
    }

    async function install() {
        if (!release) return;
        setBusy("install");
        setError("");
        setPercent(0);
        try {
            const progress = new Channel<number>();
            progress.onmessage = setPercent;
            await invoke("install_update", { version: release[0], progress });
        } catch (e) {
            setError(String(e));
            setRelease(undefined);
        } finally {
            setBusy(null);
        }
    }

    return (
        <>
            <Button
                onClick={() => {
                    setStep(0);
                    setPanel("guide");
                }}
            >
                <CircleHelp size={16} />
                新手引导
            </Button>
            {!first && (
                <Button
                    onClick={() => {
                        setPanel("help");
                        check();
                    }}
                >
                    检查更新
                </Button>
            )}
            {panel && (
                <Modal
                    open
                    centered
                    width={510}
                    className="help-dialog"
                    maskClosable={false}
                    closable={!busy}
                    keyboard={!busy}
                    onCancel={close}
                    footer={null}
                    title={panel === "guide" ? "云雀记账 · 新手引导" : "版本更新"}
                >
                    {panel === "guide" ? (
                        <>
                            <div className="guide-card">
                                <div>
                                    <Icon size={23} />第 {step + 1} 步 / 共 3 步
                                </div>
                                <h3>{title}</h3>
                                <div className="guide-example">
                                    {items.map(([label, value]) => (
                                        <div key={label}>
                                            {label}
                                            <strong>{value}</strong>
                                        </div>
                                    ))}
                                </div>
                                <small>示例金额（元），不会写入账本</small>
                            </div>
                            <p>{text}</p>
                            <div className="help-actions">
                                <Button type="text" onClick={close}>
                                    跳过引导
                                </Button>
                                {first && step === 0 && <Transfer first />}
                                {step > 0 && <Button onClick={() => setStep(step - 1)}>上一步</Button>}
                                <Button
                                    type="primary"
                                    onClick={() => (step === 2 ? close() : setStep(step + 1))}
                                >
                                    {step === 2 ? (first ? "开始建账" : "完成") : "下一步"}
                                </Button>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="help-actions">
                                <strong>云雀记账 · v{version}</strong>
                                <Button
                                    type="primary"
                                    disabled={busy === "install"}
                                    loading={busy === "check"}
                                    onClick={check}
                                >
                                    检查更新
                                </Button>
                            </div>
                            <p>仅在检查和下载更新时连接 GitHub，不上传账本。</p>

                            {error && <Alert type="error" showIcon message={error} />}
                            {release === null && <Alert type="success" showIcon message="已是最新版本" />}
                            {release && (
                                <>
                                    <Alert
                                        type="info"
                                        message={"发现新版本 v" + release[0]}
                                        description={<div className="update-notes">{release[1]}</div>}
                                    />
                                    <p>
                                        {isMac
                                            ? "请先保存修改。验证签名并备份已有账本后，云雀将更新并重新启动。"
                                            : "验证签名并备份已有账本后，云雀将退出并运行安装程序。请先保存修改。免安装版也会转为安装使用。"}
                                    </p>
                                    {busy === "install" ? (
                                        <div role="status">
                                            {percent === 100
                                                ? "正在备份并启动安装…"
                                                : "正在下载并验证安装包…"}
                                            <Progress percent={percent} />
                                        </div>
                                    ) : (
                                        <div className="help-actions">
                                            <Button onClick={close}>稍后再说</Button>
                                            <Button type="primary" onClick={install}>
                                                下载并安装
                                            </Button>
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </Modal>
            )}
        </>
    );
}
