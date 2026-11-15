import EmptyState from "./EmptyState";
import Button from "./Button";
import Skeleton from "./Skeleton";
import Icon from "./Icon";

/*
 * A table for lists of records. One set of markup: on a narrow screen each row becomes a
 * card with the column name beside each value (.data-table in index.css), so nothing needs
 * a sideways scroll. Explicit roles keep it a table for screen readers in both layouts.
 *
 * columns: [{ key, header, render?(row), sortable?, align?: "right", primary? }]
 * sort: { key, order: "asc" | "desc" }   onSort(key)
 * States: loading (skeleton rows of the same height), error (with retry), empty.
 */
export default function DataTable({
  label, columns, rows, rowKey = "id", sort, onSort, loading = false, error, onRetry,
  empty = { title: "Nothing here yet" }, skeletonRows = 6, className = "",
}) {
  if (error) {
    return (
      <EmptyState tone="error" title="Could not load this list" body={error}
                  action={onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>} />
    );
  }
  if (!loading && (!rows || rows.length === 0)) return <EmptyState title={empty.title} body={empty.body} action={empty.action} />;

  return (
    <div className={`data-table-wrap ${className}`}>
      <table role="table" aria-label={label} aria-busy={loading || undefined} className="data-table w-full border-collapse text-left text-sm">
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => {
              const active = sort?.key === column.key;
              return (
                <th key={column.key} role="columnheader" scope="col"
                    aria-sort={column.sortable ? (active ? (sort.order === "asc" ? "ascending" : "descending") : "none") : undefined}
                    className={`border-b border-line px-3 py-2 font-mono text-[11px] font-normal uppercase tracking-widest text-ink-soft ${column.align === "right" ? "text-right" : ""}`}>
                  {column.sortable && onSort ? (
                    <button type="button" onClick={() => onSort(column.key)}
                            className="-my-1 inline-flex min-h-7 items-center gap-1 rounded uppercase tracking-widest hover:text-ink">
                      {column.header}
                      <Icon name="sort" className={`h-3 w-3 ${active ? "text-ink" : "opacity-50"} ${active && sort.order === "asc" ? "rotate-180" : ""}`} />
                    </button>
                  ) : column.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {loading
            ? Array.from({ length: skeletonRows }, (_, i) => (
              <tr role="row" key={`skeleton-${i}`}>
                {columns.map((column) => (
                  <td role="cell" key={column.key} data-label={column.header} className="px-3 py-3"><Skeleton className="h-4 w-full max-w-40" /></td>
                ))}
              </tr>
            ))
            : rows.map((row) => (
              <tr role="row" key={row[rowKey]} className="transition-colors duration-150 hover:bg-paper-dim/60">
                {columns.map((column) => (
                  <td role="cell" key={column.key} data-label={column.header} data-primary={column.primary || undefined}
                      className={`px-3 py-3 align-top ${column.align === "right" ? "text-right" : ""}`}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
      {loading && <p role="status" className="sr-only">Loading</p>}
    </div>
  );
}
