import { cn } from "cn";
import { ChevronLeft, ChevronRight } from "lucide-react";

const TABLE_PAGE_SIZE = 10;

function Table({ className, containerClassName, stable = false, ...props }) {
    return (<div data-slot="table-container" className={cn("fy-scroll relative w-full overflow-x-auto", stable && "sm:min-h-[609px] flex-1", containerClassName)}>
        <table data-slot="table" className={cn("w-full caption-bottom border-collapse text-sm", stable && "[&_tbody_tr:not([data-empty])]:h-14 [&_tbody_tr:not([data-empty])_td]:py-2.5", className)} {...props} />
    </div>);
}

function TableHeader({ className, ...props }) {
    return (<thead data-slot="table-header" className={cn("bg-muted/50 [&_tr]:border-b [&_tr]:border-border/80", className)} {...props} />);
}

function TableBody({ className, ...props }) {
    return (<tbody data-slot="table-body" className={cn("divide-y divide-border/60 [&_tr:last-child]:border-0", className)} {...props} />);
}

function TableFooter({ className, ...props }) {
    return (<tfoot data-slot="table-footer" className={cn("border-t border-border bg-muted/45 font-medium [&>tr]:last:border-b-0", className)} {...props} />);
}

function TableRow({ className, ...props }) {
    return (<tr data-slot="table-row" className={cn("border-b border-border/60 transition-colors hover:bg-muted/35 data-[state=selected]:bg-muted", className)} {...props} />);
}

function TableHead({ className, ...props }) {
    return (<th data-slot="table-head" className={cn("h-12 px-3.5 lg:px-5 text-left align-middle text-[12.5px] font-medium tracking-[0.01em] whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0", className)} {...props} />);
}

function TableCell({ className, ...props }) {
    return (<td data-slot="table-cell" className={cn("px-3.5 py-3.5 lg:px-5 lg:py-4 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0", className)} {...props} />);
}

function TableCaption({ className, ...props }) {
    return (<caption data-slot="table-caption" className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />);
}

function getPageNumbers(current, total) {
    if (total <= 7)
        return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [1];
    const left = Math.max(2, current - 1);
    const right = Math.min(total - 1, current + 1);
    if (left > 2)
        pages.push("left-ellipsis");
    for (let p = left; p <= right; p += 1)
        pages.push(p);
    if (right < total - 1)
        pages.push("right-ellipsis");
    pages.push(total);
    return pages;
}

/** Shared table pagination bar displaying 10-row page slices with numbered navigation. */
function TablePagination({ page, totalItems, pageSize = TABLE_PAGE_SIZE, onPageChange }) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const end = Math.min(safePage * pageSize, totalItems);
    const pages = getPageNumbers(safePage, totalPages);

    return (<div className="flex flex-col items-center justify-between gap-2.5 border-t border-border/80 bg-card px-4 py-3 text-[12.5px] text-muted-foreground sm:flex-row sm:gap-3 sm:px-6 sm:py-3.5 sm:text-[13px]">
        <span className="tabular-nums">
            {totalItems === 0
                ? "Showing 0 results"
                : `Showing ${start} to ${end} of ${totalItems} ${totalItems === 1 ? "result" : "results"}`}
        </span>
        <nav aria-label="Pagination" className="flex items-center gap-1">
            <button type="button" onClick={() => onPageChange(safePage - 1)} disabled={safePage <= 1} aria-label="Previous page" className="fy-focus grid size-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-45">
                <ChevronLeft className="size-4" strokeWidth={1.9} />
            </button>
            <span className="px-2 text-[12.5px] font-medium tabular-nums text-foreground sm:hidden">
                Page {safePage} of {totalPages}
            </span>
            {pages.map((item) => typeof item === "string" ? (<span key={item} aria-hidden="true" className="hidden size-8 place-items-center text-xs text-muted-foreground sm:grid">
                …
            </span>) : (<button key={item} type="button" onClick={() => onPageChange(item)} aria-current={item === safePage ? "page" : undefined} aria-label={`Page ${item}`} className={`fy-focus hidden h-8 min-w-8 place-items-center rounded-lg px-2 text-[13px] tabular-nums transition-colors sm:grid ${item === safePage
                ? "border border-[color-mix(in_srgb,var(--fy-600)_38%,transparent)] bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                {item}
            </button>))}
            <button type="button" onClick={() => onPageChange(safePage + 1)} disabled={safePage >= totalPages} aria-label="Next page" className="fy-focus grid size-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-45">
                <ChevronRight className="size-4" strokeWidth={1.9} />
            </button>
        </nav>
    </div>);
}

export {
    TABLE_PAGE_SIZE,
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TablePagination,
    TableRow,
};
