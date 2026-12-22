import { Select, type SelectProps } from "antd";
import { ChevronDown } from "lucide-react";

export const choices = (items: readonly string[]) => items.map((value) => ({ value, label: value }));

export default function Choice<T extends string | number>(props: SelectProps<T>) {
    return (
        <Select<T>
            className="choice"
            classNames={{ popup: { root: "choice-menu" } }}
            suffixIcon={<ChevronDown size={16} />}
            virtual={false}
            popupMatchSelectWidth={false}
            {...props}
        />
    );
}
