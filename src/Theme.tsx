import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { Button, ConfigProvider, Popover } from "antd";
import { Check, Palette } from "lucide-react";
import "./theme.css";

const colors = [
  ["松柏绿", "#136b57"],
  ["湖水蓝", "#2363ad"],
  ["鸢尾紫", "#7050ad"],
  ["玫瑰粉", "#ad426f"],
  ["琥珀橙", "#aa5316"],
  ["石墨灰", "#485769"],
];
const key = "yunque.theme";
const Theme = createContext({ color: colors[0][1], choose: (_: string) => {} });

function savedColor() {
  try {
    const value = localStorage.getItem(key);
    if (colors.some(([, hex]) => hex === value) && value) return value;
  } catch {
    /* 存储不可用时使用默认主题 */
  }
  return colors[0][1];
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [color, choose] = useState(savedColor);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--primary", color);
    try {
      localStorage.setItem(key, color);
    } catch {
      /* 仅本次生效 */
    }
  }, [color]);
  return (
    <Theme.Provider value={{ color, choose }}>
      <ConfigProvider
        theme={{
          token: {
            colorPrimary: color,
            borderRadius: 9,
            fontFamily: "inherit",
          },
        }}
      >
        {children}
      </ConfigProvider>
    </Theme.Provider>
  );
}

export function ThemePicker() {
  const { color, choose } = useContext(Theme);
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      title="主题色"
      content={
        <div className="theme-options" role="group" aria-label="主题色">
          {colors.map(([name, hex]) => (
            <button
              type="button"
              key={hex}
              aria-pressed={color === hex}
              onClick={() => choose(hex)}
            >
              <span style={{ backgroundColor: hex }}>
                {color === hex && <Check size={16} strokeWidth={3} />}
              </span>
              {name}
            </button>
          ))}
        </div>
      }
    >
      <Button type="text" aria-label="切换主题色" title="切换主题色">
        <Palette color={color} size={18} />
        主题色
      </Button>
    </Popover>
  );
}
