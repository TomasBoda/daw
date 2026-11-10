import type { LibraryCategory } from "@/lib/daw/library/library";
import { cn } from "@/lib/utils";

interface LibraryCategoryListProps {
    categories: LibraryCategory[];
    selectedId: string;
    onSelect: (categoryId: string) => void;
}

/** The library's left column: one row per category. */
export const LibraryCategoryList = ({
    categories,
    selectedId,
    onSelect,
}: LibraryCategoryListProps) => (
    <ul className="flex flex-col gap-0.5 p-1.5">
        {categories.map(({ id, name, icon: Icon, sounds }) => (
            <li key={id}>
                <button
                    type="button"
                    aria-pressed={id === selectedId}
                    className={cn(
                        "flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs transition-colors",
                        id === selectedId
                            ? "bg-primary/16 text-primary"
                            : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    )}
                    onClick={() => onSelect(id)}
                >
                    <Icon className="size-3.5 shrink-0" />

                    <span className="min-w-0 flex-1 truncate font-medium">
                        {name}
                    </span>

                    <span className="font-mono text-[10px] opacity-70">
                        {sounds.length}
                    </span>
                </button>
            </li>
        ))}
    </ul>
);
