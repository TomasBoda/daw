import { Bass } from "./categories/bass";
import { Drums } from "./categories/drums";
import type { LibraryCategory } from "./library";

/** The library's categories, in the order its category list shows them. */
export const LIBRARY_CATEGORIES: LibraryCategory[] = [Drums, Bass];
