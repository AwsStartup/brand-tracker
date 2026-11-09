import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Badge, IconSearch, IconX, LightButton, SearchInput } from 'twenty-ui';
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

  return <div ref={containerRef} className="bt-record-native-slot" />;
}

function renderRecordCellValue(value: RecordValue): React.ReactNode {
  if (value === null || value === undefined) {
    return <span className="bt-record-null">Chưa ghi nhận</span>;
  }
  if (typeof value === 'number') {
    return <span className="bt-record-number">{String(value)}</span>;
  }
  if (typeof value === 'string') {
    return <span className="bt-record-text">{value}</span>;
  }
  if (isNativeHtmlElement(value)) {
    return <NativeCellHost element={value} />;
  }
  return <span className="bt-record-null">Chưa ghi nhận</span>;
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

export function RecordTable(props: RecordTableProps): React.ReactElement {
  const { caption, columns, rows, emptyText } = props;
  const [filterText, setFilterText] = useState<string>('');
  const tableId = useId();
  const captionId = `${tableId}-caption`;
  // Bound native cells have their own server-backed filters and editing state.
  const canLocalFilter = rows.every(row => row.cells.every(cell => !isNativeHtmlElement(cell)));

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

  return (
    <div className="bt-record-table-container" data-record-table="true">
      <div className="bt-record-table-toolbar">
        <div className="bt-record-table-heading">
          <span className="bt-record-table-title" id={captionId}>
            {caption}
          </span>
          <Badge size="sm" color="accent">
            {isFiltering
              ? `${visibleRows.length}/${rows.length} bản ghi`
              : `${rows.length} bản ghi`}
          </Badge>
        </div>

        {canLocalFilter && rows.length > 0 && (
          <div className="bt-record-table-filter">
            <SearchInput
              value={filterText}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setFilterText(event.target.value)
              }
              placeholder="Lọc các bản ghi trong trang..."
              aria-label={`Lọc dữ liệu trong bảng ${caption}`}
              className="bt-record-search-input"
              actions={
                filterText.length > 0 ? (
                  <button
                    type="button"
                    className="bt-record-search-clear"
                    onClick={() => setFilterText('')}
                    aria-label="Xóa bộ lọc bảng"
                  >
                    <IconX size={14} aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </div>
        )}
      </div>

      <div
        className="bt-record-table-scroll"
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className="bt-record-table">
          <caption className="bt-record-table-caption">{caption}</caption>
          <thead>
            <tr>
              {columns.map((columnLabel, colIndex) => (
                <th key={`${columnLabel}-${colIndex}`} scope="col">
                  {columnLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length > 0 ? (
              visibleRows.map((row) => (
                <tr key={row.id} className="bt-record-row">
                  {columns.map((columnLabel, colIndex) => {
                    const cellValue = row.cells[colIndex];
                    const isNumeric = typeof cellValue === 'number';
                    const isNative = isNativeHtmlElement(cellValue);
                    return (
                      <td
                        key={`${row.id}-col-${colIndex}`}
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
              <tr className="bt-record-empty-row">
                <td colSpan={colSpan} className="bt-record-empty-cell">
                  <div className="bt-record-empty-state" role="status">
                    {isFiltering ? (
                      <>
                        <p className="bt-record-empty-text">
                          Không có bản ghi nào khớp với bộ lọc &ldquo;
                          {filterText.trim()}&rdquo;.
                        </p>
                        <LightButton
                          size="sm"
                          onClick={() => setFilterText('')}
                        >
                          Xóa bộ lọc
                        </LightButton>
                      </>
                    ) : (
                      <p className="bt-record-empty-text">{resolvedEmptyText}</p>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
