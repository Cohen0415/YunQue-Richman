import type { LucideIcon } from "lucide-react";

export default function WorkspaceNav({
    label,
    items,
    current,
    select,
}: {
    label: string;
    items: [string, LucideIcon, number?][];
    current: string;
    select: (name: string) => void;
}) {
    return (
        <nav className="workspace-nav" aria-label={label}>
            {items.map(([name, Icon, count]) => (
                <button
                    key={name}
                    aria-current={name === current ? "page" : undefined}
                    onClick={() => select(name)}
                >
                    <Icon size={18} />
                    {name}
                    {count !== undefined && <span>{count}</span>}
                </button>
            ))}
        </nav>
    );
}
