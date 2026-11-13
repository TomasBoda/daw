import { ReactNode } from "react";
import {
    LibraryCategoryList,
    type CategoryListItem,
} from "./LibraryCategoryList";

interface LibraryBrowserProps {
    categories: CategoryListItem[];
    selectedId: string;
    onSelect: (categoryId: string) => void;
    /** Shown when the chosen category holds nothing. */
    emptyText: string;
    /** The chosen category's rows. */
    children: ReactNode[];
    footer: ReactNode;
}

/**
 * One tab of the library: categories on the left, the chosen category's
 * rows on the right, and a footer saying where an add goes.
 */
export const LibraryBrowser = ({
    categories,
    selectedId,
    onSelect,
    emptyText,
    children,
    footer,
}: LibraryBrowserProps) => {
    const category = categories.find(({ id }) => id === selectedId);

    return (
        <>
            <div className="flex min-h-0 flex-1">
                <nav className="w-36 shrink-0 overflow-y-auto border-r">
                    <LibraryCategoryList
                        categories={categories}
                        selectedId={selectedId}
                        onSelect={onSelect}
                    />
                </nav>

                <section className="flex min-w-0 flex-1 flex-col">
                    <div className="flex h-8 shrink-0 items-center gap-2 border-b px-3">
                        <span className="label-caps text-muted-foreground">
                            {category?.name}
                        </span>

                        <span className="font-mono text-[10px] text-faint-foreground">
                            {children.length}
                        </span>
                    </div>

                    {/* The timeline canvas's shade, as the rows go onto it. */}
                    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
                        {children.length > 0 ? (
                            <ul className="flex flex-col gap-0.5 p-1.5">
                                {children}
                            </ul>
                        ) : (
                            <p className="p-4 text-xs text-faint-foreground">
                                {emptyText}
                            </p>
                        )}
                    </div>
                </section>
            </div>

            <div className="flex h-8 shrink-0 items-center gap-2 border-t px-3 text-[11px] text-muted-foreground">
                {footer}
            </div>
        </>
    );
};
