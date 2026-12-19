import { DatePicker } from "antd";
import zhCN from "antd/es/date-picker/locale/zh_CN";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import { isMac } from "./platform";

type Props = {
  label: string;
  value: string;
  min?: string;
  max?: string;
  allowAll?: boolean;
  change: (month: string) => void;
};

export default function MonthPicker({
  label,
  value,
  min,
  max,
  allowAll,
  change,
}: Props) {
  // macOS WebKit may render input[type=month] as an unrestricted text field.
  if (isMac)
    return (
      <DatePicker
        picker="month"
        locale={zhCN}
        aria-label={label}
        format="YYYY 年 MM 月"
        inputReadOnly
        allowClear={!!allowAll}
        placeholder="全部月份"
        value={value ? dayjs(value + "-01").locale("zh-cn") : null}
        minDate={min ? dayjs(min + "-01") : undefined}
        maxDate={max ? dayjs(max + "-01") : undefined}
        onChange={(date) => {
          if (date || allowAll) change(date?.format("YYYY-MM") ?? "");
        }}
      />
    );
  return (
    <input
      aria-label={label}
      type="month"
      min={min}
      max={max}
      value={value}
      onChange={(e) => {
        if (e.target.validity.valid && (allowAll || e.target.value))
          change(e.target.value);
      }}
    />
  );
}
