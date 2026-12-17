"use client";

import {
  DataGrid, GridRow,
  useGridApiRef,
  type GridColDef, type GridPaginationModel, type GridRowProps, type GridValidRowModel,
} from "@mui/x-data-grid";
import { csCZ } from "@mui/x-data-grid/locales";
import Popover from "@mui/material/Popover";
import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { mapFieldErrors } from "@/api/errorMapper";
import { ClubIcon } from "../ClubIcon";
import { RecordDrawer } from "./RecordDrawer";
import { FormField } from "../FormField";
import { FormError, SelectField } from "./Fields";

const autoRowHeight = () => "auto" as const;
const collator = new Intl.Collator("cs", { numeric: true, sensitivity: "base" });
const searchText = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLocaleLowerCase("cs").trim().replace(/\s+/g, " ");

export type GridValues = Record<string, string>;
type CellField<Row> = {
  label: string;
  initial: (row: Row | null) => string;
  when?: (row: Row | null) => boolean;
  type?: "date" | "email" | "tel" | "text";
  max?: string;
  maxLength?: number;
  inputMode?: "decimal" | "numeric";
  options?: (row: Row | null) => { value: string; label: string }[];
  hint?: string;
};

export type TableColumn<Row> = {
  id: string;
  label: string;
  value?: (row: Row) => string;
  filterSelect?: { value: (row: Row) => string; options: { value: string; label: string }[] };
  sortValue?: (row: Row) => string;
  cell?: (row: Row) => ReactNode;
  minWidth?: number;
  weight?: number;
  align?: "left" | "right" | "center";
  edit?: CellField<Row>;
};

type TableProps<Row> = {
  title: string;
  hideTitle?: boolean;
  rows: Row[];
  columns: TableColumn<Row>[];
  rowLabel?: (row: Row) => string;
  empty: string;
  actions?: (row: Row, busy: boolean) => ReactNode;
  actionWidth?: number;
  create?: { id: string; label: string; disabled?: boolean };
  edit?: { save: (values: GridValues, row: Row | null) => Promise<void>; addLabel?: string };
  detail?: {
    render: (row: Row | null, close: () => void) => ReactNode;
    canOpen?: (row: Row, field: string) => boolean;
    panelTitle?: (row: Row | null) => string;
  };
  toolbar?: ReactNode;
};

type RecordRow<Row> = GridValidRowModel & { id: string; source: Row; label?: string };

const LabeledRow = forwardRef<HTMLDivElement, GridRowProps>(function LabeledRow({ row, ...props }, ref) {
  return <GridRow {...props} row={row} ref={ref} aria-label={row.label} />;
});

function SearchToolbar({ value, change }: { value: string; change: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="data-grid-search">
    <ClubIcon name="search" />
    <input ref={input} type="search" aria-label="Hledat v tabulce" placeholder="Hledat v tabulce…"
      value={value} onChange={(event) => change(event.target.value)} />
    {value && <button type="button" aria-label="Vymazat hledání" onClick={() => { change(""); input.current?.focus(); }}>
      <ClubIcon name="close" />
    </button>}
  </div>;
}

export class GridValidationError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super("Invalid record fields");
  }
}

export function DataTable<Row extends { id: string }>({
  title, hideTitle, rows, columns, rowLabel, empty, actions, actionWidth, create, edit, detail, toolbar,
}: TableProps<Row>) {
  const api = useGridApiRef();
  const filterId = useId();
  const searchColumns = useMemo(() => columns.flatMap(({ id, label, value, filterSelect }) =>
    value ? [{ id, label, value, filterSelect }] : []), [columns]);
  const canBrowse = searchColumns.length > 0;
  const canSearch = canBrowse && rows.length > 0;
  const showActions = canSearch || toolbar != null || create;
  const [pagination, setPagination] = useState<GridPaginationModel>(() => ({ page: 0, pageSize: canBrowse ? 20 : 100 }));
  const [panel, setPanel] = useState<{ kind: "create"; row: null } | { kind: "edit" | "detail"; row: Row } | null>(null);
  const [query, setQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<GridValues>({});
  const [filterTarget, setFilterTarget] = useState<{ field: string; anchor: HTMLButtonElement } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ error: unknown; fields: Record<string, string> } | null>(null);
  const createId = create?.id;
  const canCreate = Boolean(create && !create.disabled && (edit || detail));
  const isPending = useRef(false);

  const begin = useCallback(() => {
    if (panel || isPending.current) return;
    setFailure(null);
    setPanel({ kind: "create", row: null });
  }, [panel]);

  useEffect(() => {
    if (!createId || !canCreate) return;
    const openFromHash = () => {
      if (window.location.hash === "#" + createId) {
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
        begin();
      }
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [begin, canCreate, createId]);

  function closePanel() {
    setPanel(null);
    setFailure(null);
  }

  const records = useMemo(() => rows.map((source): RecordRow<Row> => ({
      id: source.id,
      source,
      label: rowLabel?.(source),
    })), [rowLabel, rows]);

  const searchTerms = useMemo(() => searchText(query).split(" ").filter(Boolean), [query]);
  const activeFilters = useMemo(() => searchColumns.flatMap((column) => {
    const filter = columnFilters[column.id] ?? "";
    const text = column.filterSelect ? filter : searchText(filter);
    return text ? [{ ...column, text }] : [];
  }), [columnFilters, searchColumns]);
  const openFilter = searchColumns.find(({ id }) => id === filterTarget?.field);
  const visibleRecords = useMemo(() => {
    if (!activeFilters.length && !searchTerms.length) return records;
    return records.filter(({ source }) => {
      if (!activeFilters.every(({ filterSelect, value, text }) => filterSelect
        ? filterSelect.value(source) === text
        : searchText(value(source)).includes(text))) return false;
      if (!searchTerms.length) return true;
      const cells = searchColumns.map(({ value }) => searchText(value(source)));
      return searchTerms.every((term) => cells.some((cell) => cell.includes(term)));
    });
  }, [records, activeFilters, searchTerms, searchColumns]);

  function resetPage() {
    setPagination((current) => current.page === 0 ? current : { ...current, page: 0 });
  }

  function changeColumnFilter(field: string, value: string) {
    setColumnFilters((current) => ({ ...current, [field]: value }));
    resetPage();
  }

  const definitions = columns.map<GridColDef<RecordRow<Row>>>(({ id, label, value, sortValue = value, cell, minWidth, weight, align }, index) => {
    const column: GridColDef<RecordRow<Row>> = {
      field: id, headerName: label, rowHeader: index === 0, flex: weight ?? (index === 0 ? 1.65 : 1), minWidth: minWidth ?? 92,
      align, headerAlign: align,
      sortable: sortValue !== undefined, filterable: false, disableColumnMenu: true,
      renderHeader: value ? () => {
        const active = Boolean(searchText(columnFilters[id] ?? ""));
        const open = id === openFilter?.id;
        return <span className="table-column-heading">
          <span className="MuiDataGrid-columnHeaderTitle" title={label}>{label}</span>
          <button type="button" className="table-column-filter-trigger" data-active={active || undefined}
            aria-label={`Filtrovat sloupec ${label}${active ? " (aktivní filtr)" : ""}`}
            aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? filterId : undefined}
            onClick={(event) => {
              event.stopPropagation();
              setFilterTarget({ field: id, anchor: event.currentTarget });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") event.stopPropagation();
            }}>
            <ClubIcon name="chevronDown" />
          </button>
        </span>;
      } : undefined,
      getSortComparator: sortValue && ((direction) => (_a, _b, first, second) => {
        const left = api.current?.getRow<RecordRow<Row>>(first.id)?.source;
        const right = api.current?.getRow<RecordRow<Row>>(second.id)?.source;
        const order = collator.compare(left ? sortValue(left) : "", right ? sortValue(right) : "");
        return direction === "desc" ? -order : order;
      }),
      renderCell: ({ row, tabIndex }) => {
        const content = cell?.(row.source) ?? value?.(row.source);
        if (!detail?.canOpen?.(row.source, id)) return <div className="grid-cell-content">{content}</div>;
        return <button type="button" className="grid-record-link" tabIndex={tabIndex} disabled={panel !== null}
          onClick={() => setPanel({ kind: "detail", row: row.source })}>{content}</button>;
      },
    };
    return column;
  });
  const editableFields = (row: Row | null) => columns.filter(({ edit: field }) => field && field.when?.(row) !== false);
  const hasRowEditor = edit && rows.some((row) => editableFields(row).length);
  if (actions || hasRowEditor) definitions.push({
    field: "actions", headerName: "Akce",
    ...(actions && actionWidth === undefined
      ? { flex: 1.3, minWidth: hasRowEditor ? 237 : 140 }
      : { width: (actions ? actionWidth ?? 140 : 0) + (hasRowEditor ? 110 : 0) }),
    sortable: false, filterable: false, disableColumnMenu: true,
    renderCell: ({ row, tabIndex }) => <div className="grid-row-actions">
      {hasRowEditor && editableFields(row.source).length > 0 && <button className="grid-edit-button" type="button"
        tabIndex={tabIndex} disabled={panel !== null}
        onClick={() => setPanel({ kind: "edit", row: row.source })}><ClubIcon name="pencil" /> Upravit</button>}
      {actions?.(row.source, saving || panel !== null)}
    </div>,
  });

  const row = panel?.row ?? null;
  const formFields = editableFields(row);
  const showForm = edit && panel && (panel.kind === "edit" || (panel.kind === "create" && formFields.length > 0));
  const editLabel = row && (rowLabel?.(row) || columns[0]?.value?.(row));
  const panelTitle = panel?.kind === "edit"
    ? (editLabel ? `Upravit · ${editLabel}` : "Upravit záznam")
    : detail?.panelTitle?.(row) ?? create?.label ?? title;

  async function submitRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!edit || isPending.current) return;
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(formFields.map(({ id }) => [id, String(data.get(id) ?? "")]));
    if (row && formFields.every(({ id, edit: field }) => values[id] === field?.initial(row))) {
      closePanel();
      return;
    }
    isPending.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await edit.save(values, row);
      closePanel();
    } catch (error) {
      setFailure({ error, fields: error instanceof GridValidationError
        ? error.fields : mapFieldErrors(error, columns.map(({ id }) => id)) });
    } finally {
      isPending.current = false;
      setSaving(false);
    }
  }

  return <section className="data-panel" aria-label={title} id={createId} aria-busy={saving || undefined}>
    {(!hideTitle || showActions) && <header className="data-toolbar">
      {!hideTitle && <h2>{title}</h2>}
      {showActions && <div className="table-toolbar-controls">
        {canSearch && <SearchToolbar value={query} change={(value) => {
          setQuery(value);
          resetPage();
        }} />}
        {toolbar}
        {create && <button className="button button-small" type="button"
          disabled={!canCreate || saving || panel !== null} onClick={begin}><ClubIcon name="plus" />{create.label}</button>}
      </div>}
    </header>}
    <DataGrid
      aria-label={title}
      apiRef={api}
      rows={visibleRecords}
      columns={definitions}
      autoHeight
      rowHeight={48}
      columnHeaderHeight={43}
      disableRowSelectionOnClick
      disableColumnMenu
      disableColumnFilter
      disableColumnSelector
      disableDensitySelector
      disableVirtualization
      hideFooter={records.length <= (canBrowse ? 20 : 100)}
      hideFooterSelectedRowCount
      pageSizeOptions={canBrowse ? [20, 50, 100] : [100]}
      paginationModel={pagination}
      onPaginationModelChange={setPagination}
      getRowHeight={autoRowHeight}
      slots={{ row: LabeledRow }}
      localeText={{ ...csCZ.components.MuiDataGrid.defaultProps.localeText,
        noRowsLabel: records.length ? "Žádné záznamy neodpovídají hledání a filtrům." : empty }}
    />
    <Popover open={Boolean(openFilter)} anchorEl={filterTarget?.anchor} onClose={() => setFilterTarget(null)}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }} disableScrollLock
      slotProps={{ paper: { id: filterId, className: "table-column-filter", role: "dialog",
        "aria-label": openFilter ? `Filtr sloupce ${openFilter.label}` : undefined } }}>
      {openFilter && <label>
        <span>{openFilter.label}</span>
        {openFilter.filterSelect
          ? <select autoFocus value={columnFilters[openFilter.id] ?? ""}
              onChange={(event) => changeColumnFilter(openFilter.id, event.target.value)}>
              <option value="">Všechny hodnoty</option>
              {openFilter.filterSelect.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          : <input type="search" autoFocus placeholder="Obsahuje…" value={columnFilters[openFilter.id] ?? ""}
              onChange={(event) => changeColumnFilter(openFilter.id, event.target.value)} />}
      </label>}
    </Popover>
    {(create || detail || hasRowEditor) && <RecordDrawer title={panelTitle} open={panel !== null} onClose={closePanel}>
      {panel && (showForm ? (
        <form className="club-form" onSubmit={(event) => void submitRecord(event)} aria-busy={saving}>
          <fieldset className="drawer-fields" disabled={saving}>
            {formFields.map(({ id, edit: field }) => {
              if (!field) return null;
              const error = failure?.fields[id];
              const options = field.options?.(row);
              const initial = field.initial(row);
              return options ? <SelectField key={id} name={id} label={field.label} defaultValue={initial} error={error} hint={field.hint}>
                {!initial && !options.some(({ value }) => value === "") && <option value="">Vyberte možnost</option>}
                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </SelectField> : <FormField key={id} name={id} label={field.label} type={field.type ?? "text"} defaultValue={initial}
                max={field.max} maxLength={field.maxLength} inputMode={field.inputMode} error={error} hint={field.hint} autoComplete="off" />;
            })}
          </fieldset>
          <FormError error={failure?.error} fieldErrors={failure?.fields} />
          <div className="actions">
            <button type="submit" className="button" disabled={saving}>{saving ? "Ukládám…" : panel.kind === "edit" ? "Uložit změny" : edit.addLabel ?? create?.label}</button>
            <button type="button" className="button button-secondary" disabled={saving} onClick={closePanel}>Zrušit</button>
          </div>
        </form>
      ) : detail?.render(row, closePanel))}
    </RecordDrawer>}
  </section>;
}
