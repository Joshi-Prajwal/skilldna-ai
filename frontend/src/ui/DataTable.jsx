import EmptyState from "./EmptyState";
import Button from "./Button";
import Skeleton from "./Skeleton";
import Icon from "./Icon";
import { useNarrow } from "../lib/useNarrow";

/*
 * A table for lists of records. One set of markup: on a narrow screen each row becomes a
 * card with the column name beside each value (.data-table in index.css), so nothing needs
 * a sideways scroll. Explicit roles keep it a table for screen readers in both layouts.
 *
 * columns: [{ key, header, render?(row), sortable?, sortLabels?: { asc, desc }, align?: "right", primary? }]
 * sort: { key, order: "asc" | "desc" }   onSort(key) from a heading, onSort(key, order) from the list
 * The cards have no headings to press, so on a narrow screen sorting is a list of choices.
 * States: loading (skeleton rows of the same height), error (with retry), empty.
 */
export default function DataTable({
  label, columns, rows, rowKey = "id", sort, onSort, loading = false, error, onRetry,
  empty = { title: "Nothing here yet" }, skeletonRows = 6, className = "",
}) {
  // the headings are hidden on a narrow screen, so they must not be buttons there
  const narrow = useNarrow();
  if (error) {
    return (
      <EmptyState tone="error" title="Could not load this list" body={error}
                  action={onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>} />
    );
  }
  if (!loading && (!rows || rows.length === 0)) return <EmptyState title={empty.title} body={empty.body} action={empty.action} />;

  const sortable = onSort ? columns.filter((column) => column.sortable) : [];

  return (
    <div className={`data-table-wrap ${className}`}>
      {sortable.length > 0 && (
        <label className="mb-3 flex items-center gap-2 text-sm text-ink-soft lg:hidden">
          <span>Sort by</span>
          <select aria-label={`Sort ${label.toLowerCase()}`} value={sort ? `${sort.key}:${sort.order}` : ""}
                  onChange={(e) => onSort(...e.target.value.split(":"))}
                  className="min-w-0 flex-1 rounded-pill border border-line bg-surface px-4 py-2 text-sm text-ink">
            {sortable.flatMap((column) => ["asc", "desc"].map((order) => (
              <option key={`${column.key}:${order}`} value={`${column.key}:${order}`}>
                {column.sortLabels?.[order] || `${column.header}, ${order === "asc" ? "ascending" : "descending"}`}
              </option>
            )))}
          </select>
        </label>
      )}
      <table role="table" aria-label={label} aria-busy={loading || undefined} className="data-table w-full border-collapse text-left text-sm">
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => {
              const active = sort?.key === column.key;
              return (
                <th key={column.key} role="columnheader" scope="col"
                    aria-sort={column.sortable ? (active ? (sort.order === "asc" ? "ascending" : "descending") : "none") : undefined}
                    className={`border-b border-line px-2 py-2 font-mono text-[11px] font-normal uppercase tracking-wide text-ink-soft lg:px-3 lg:tracking-widest ${column.align === "right" ? "text-right" : ""}`}>
                  {column.sortable && onSort && !narrow ? (
                    <button type="button" onClick={() => onSort(column.key)}
                            className="-my-1 inline-flex min-h-7 items-center gap-1 rounded uppercase [letter-spacing:inherit] hover:text-ink">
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
                      className={`px-2 py-3 align-top lg:px-3 ${column.align === "right" ? "text-right" : ""}`}>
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
