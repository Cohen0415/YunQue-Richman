import { DatePicker } from "antd";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";

type Props = {
    label: string;
    value: string;
    min?: string;
    max?: string;
    allowAll?: boolean;
    change: (value: string) => void;
};

export default function MonthPicker({ label, value, min, max, allowAll, change }: Props) {
    return (
        <DatePicker
            picker="month"
            aria-label={label}
            format="YYYY 年 MM 月"
            inputReadOnly
            allowClear={!!allowAll}
            placeholder="全部月份"
            value={value ? dayjs(value + "-01") : null}
            minDate={min ? dayjs(min + "-01") : undefined}
            maxDate={max ? dayjs(max + "-01") : undefined}
            onChange={(date) => {
                if (date || allowAll) change(date?.format("YYYY-MM") ?? "");
            }}
        />
    );
}

export function DayPicker({ label, value, min, max, change }: Omit<Props, "allowAll">) {
    return (
        <DatePicker
            aria-label={label}
            allowClear={false}
            inputReadOnly
            value={value ? dayjs(value) : null}
            minDate={min ? dayjs(min) : undefined}
            maxDate={max ? dayjs(max) : undefined}
            onChange={(date) => {
                if (date) change(date.format("YYYY-MM-DD"));
            }}
        />
    );
}
