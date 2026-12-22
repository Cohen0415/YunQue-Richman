import { TimePicker } from "antd";
import dayjs from "dayjs";

export default function TransactionTime({
    value,
    change,
}: {
    value: string;
    change: (value: string) => void;
}) {
    return (
        <TimePicker
            aria-label="交易时间"
            className="transaction-time"
            classNames={{ popup: { root: "transaction-time-popup" } }}
            format="HH:mm"
            placeholder="时:分"
            showNow={false}
            needConfirm={false}
            changeOnScroll={false}
            value={value ? dayjs("2000-01-01T" + value) : null}
            onChange={(v) => change(v?.format("HH:mm") ?? "")}
        />
    );
}
