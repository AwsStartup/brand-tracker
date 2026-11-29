import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AdminRecord, RecordTableProps, RecordValue } from './contracts';

function isNativeHtmlElement(value: RecordValue): value is HTMLElement {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) {
    return true;
  }
  return 'nodeType' in value && (value as { nodeType?: unknown }).nodeType === 1;
}

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

interface NativeCellHostProps {
  element: HTMLElement;
}

function NativeCellHost({ element }: NativeCellHostProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !element) {
      return;
    }
    if (element.parentNode !== container) {
      container.appendChild(element);
    }
    return () => {
      if (element.parentNode === container) {
        container.removeChild(element);
      }
    };
  }, [element]);

  return <div ref={containerRef} className="min-w-0" />;
}

function renderRecordCellValue(value: RecordValue): React.ReactNode {
  if (value === null || value === undefined) {
    return <span className="text-xs text-muted-foreground">Chưa ghi nhận</span>;
  }
  if (typeof value === 'number') {
    return <span className="font-semibold text-sm text-mono tabular-nums">{String(value)}</span>;
  }
  if (typeof value === 'string') {
    return <span className="text-sm text-foreground">{value}</span>;
  }
  if (isNativeHtmlElement(value)) {
    return <NativeCellHost element={value} />;
  }
  return <span className="text-xs text-muted-foreground">Chưa ghi nhận</span>;
}

function rowMatchesQuery(row: AdminRecord, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  for (const cell of row.cells) {
    if (typeof cell === 'string') {
      if (normalizeSearchText(cell).includes(normalizedQuery)) {
        return true;
      }
    } else if (typeof cell === 'number') {
      if (String(cell).toLowerCase().includes(normalizedQuery)) {
        return true;
      }
    }
  }
  return false;
}

function resolveTableIconClass(caption: string): string {
  const norm = normalizeSearchText(caption);
  if (norm.includes('khach hang')) return 'ki-users';
  if (norm.includes('don hang')) return 'ki-handcart';
  if (norm.includes('thanh toan') || norm.includes('giao dich')) return 'ki-wallet';
  if (norm.includes('nhat ky') || norm.includes('audit')) return 'ki-shield-tick';
  return 'ki-row-horizontal';
}

/* Metronic v9.5.0 Demo 10 Datatable Card (network/user-table/saas-users.html & security-log.html) */
export function RecordTable(props: RecordTableProps): React.ReactElement {
  const { caption, columns, rows, emptyText } = props;
  const [filterText, setFilterText] = useState<string>('');
  const tableId = useId();
  const captionId = `${tableId}-caption`;
  const canLocalFilter = rows.every((row) =>
    row.cells.every((cell) => !isNativeHtmlElement(cell)),
  );

  const normalizedQuery = useMemo(
    () => normalizeSearchText(filterText),
    [filterText],
  );

  const visibleRows = useMemo(() => {
    if (!canLocalFilter || !normalizedQuery) {
      return rows;
    }
    return rows.filter((row) => rowMatchesQuery(row, normalizedQuery));
  }, [rows, normalizedQuery, canLocalFilter]);

  const isFiltering = canLocalFilter && normalizedQuery.length > 0;
  const colSpan = Math.max(columns.length, 1);
  const resolvedEmptyText =
    emptyText && emptyText.trim().length > 0
      ? emptyText
      : 'Chưa ghi nhận dữ liệu trong bảng này.';
  const iconCls = resolveTableIconClass(caption);

  return (
    <div className="kt-card kt-card-grid min-w-full" data-record-table="true">
      <div className="kt-card-header flex-wrap gap-2 py-3.5">
        <div className="flex items-center flex-wrap gap-2.5">
          <span
            className="inline-flex items-center justify-center size-8 rounded-lg bg-primary/10 text-primary shrink-0"
            aria-hidden="true"
          >
            <i className={`ki-filled ${iconCls} text-base`} />
          </span>
          <h3 className="font-semibold text-sm text-mono" id={captionId}>
            {caption}
          </h3>
          <span
            data-slot="badge"
            className="kt-badge kt-badge-sm kt-badge-outline kt-badge-primary"
          >
            {isFiltering
              ? `${visibleRows.length}/${rows.length} bản ghi`
              : `${rows.length} bản ghi`}
          </span>
        </div>

        {canLocalFilter && rows.length > 0 && (
          <form
            role="search"
            autoComplete="off"
            onSubmit={(e) => e.preventDefault()}
            className="flex flex-wrap gap-2 lg:gap-4"
          >
            <label className="kt-input kt-input-sm w-60">
              <Search size={14} aria-hidden="true" className="text-muted-foreground shrink-0" />
              <input
                name="bt_admin_table_filter"
                type="text"
                autoComplete="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={filterText}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setFilterText(event.target.value)
                }
                placeholder="Lọc các bản ghi trong trang..."
                aria-label={`Lọc dữ liệu trong bảng ${caption}`}
              />
              {filterText.length > 0 && (
                <button
                  type="button"
                  className="kt-btn kt-btn-xs kt-btn-icon kt-btn-ghost -me-1.5"
                  onClick={() => setFilterText('')}
                  aria-label="Xóa bộ lọc bảng"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </label>
          </form>
        )}
      </div>

      <div className="kt-card-content">
        <div
          className="kt-scrollable-x-auto"
          role="region"
          aria-label={caption}
          tabIndex={0}
        >
          <table className="kt-table table-auto kt-table-border w-full" role="table">
            <caption className="bt-sr-only">{caption}</caption>
            <thead role="rowgroup">
              <tr className="bg-accent/60" role="row">
                {columns.map((columnLabel, colIndex) => (
                  <th
                    key={`${columnLabel}-${colIndex}`}
                    role="columnheader"
                    scope="col"
                    className="text-start text-xs font-semibold text-secondary-foreground py-3 px-4"
                  >
                    <span className="kt-table-col">
                      <span className="kt-table-col-label">{columnLabel}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-foreground font-normal" role="rowgroup">
              {visibleRows.length > 0 ? (
                visibleRows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/50" role="row">
                    {columns.map((columnLabel, colIndex) => {
                      const cellValue = row.cells[colIndex];
                      const isNumeric = typeof cellValue === 'number';
                      const isNative = isNativeHtmlElement(cellValue);
                      return (
                        <td
                          key={`${row.id}-col-${colIndex}`}
                          role="cell"
                          className="py-3.5 px-4 align-middle"
                          data-column={columnLabel}
                          data-cell-type={
                            isNative
                              ? 'control'
                              : isNumeric
                                ? 'number'
                                : cellValue === null || cellValue === undefined
                                  ? 'empty'
                                  : 'text'
                          }
                        >
                          {renderRecordCellValue(cellValue)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              ) : (
                <tr role="row">
                  <td colSpan={colSpan} className="py-10 px-5 text-center" role="cell">
                    <div className="flex flex-col items-center justify-center gap-2.5" role="status">
                      <div className="relative size-[46px] shrink-0" aria-hidden="true">
                        <svg
                          className="w-full h-full stroke-border fill-muted/80"
                          fill="none"
                          height="48"
                          viewBox="0 0 44 48"
                          width="44"
                        >
                          <path
                            d="M16 2.4641C19.7128 0.320509 24.2872 0.320508 28 2.4641L37.6506 8.0359C41.3634 10.1795 43.6506 14.141 43.6506 18.4282V29.5718C43.6506 33.859 41.3634 37.8205 37.6506 39.9641L28 45.5359C24.2872 47.6795 19.7128 47.6795 16 45.5359L6.34937 39.9641C2.63655 37.8205 0.349365 33.859 0.349365 29.5718V18.4282C0.349365 14.141 2.63655 10.1795 6.34937 8.0359L16 2.4641Z"
                            fill=""
                          />
                          <path
                            d="M16.25 2.89711C19.8081 0.842838 24.1919 0.842837 27.75 2.89711L37.4006 8.46891C40.9587 10.5232 43.1506 14.3196 43.1506 18.4282V29.5718C43.1506 33.6804 40.9587 37.4768 37.4006 39.5311L27.75 45.1029C24.1919 47.1572 19.8081 47.1572 16.25 45.1029L6.59937 39.5311C3.04125 37.4768 0.849365 33.6803 0.849365 29.5718V18.4282C0.849365 14.3196 3.04125 10.5232 6.59937 8.46891L16.25 2.89711Z"
                            stroke=""
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                          <i className={`ki-filled ${iconCls} text-lg`} />
                        </div>
                      </div>
                      {isFiltering ? (
                        <>
                          <p className="text-sm text-secondary-foreground">
                            Không có bản ghi nào khớp với bộ lọc &ldquo;{filterText.trim()}&rdquo;.
                          </p>
                          <button
                            type="button"
                            className="kt-btn kt-btn-sm kt-btn-outline"
                            onClick={() => setFilterText('')}
                          >
                            Xóa bộ lọc
                          </button>
                        </>
                      ) : (
                        <p className="text-sm text-secondary-foreground">{resolvedEmptyText}</p>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
