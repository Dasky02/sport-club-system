"use client";

import {
  DataGrid, GridEditInputCell, GridEditSingleSelectCell, GridRow, GridRowEditStopReasons, GridRowModes,
  useGridApiRef,
  type GridColDef, type GridPaginationModel, type GridRowModesModel, type GridRowProps, type GridValidRowModel,
} from "@mui/x-data-grid";
import { csCZ } from "@mui/x-data-grid/locales";
import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { mapErrorToMessage, mapFieldErrors } from "@/api/errorMapper";
import { ClubIcon } from "../ClubIcon";
import { HelpTip } from "../HelpTip";
import { ErrorNotice } from "../SaveNotice";
import { RecordDrawer } from "./RecordDrawer";
import { FormField } from "../FormField";
import { SelectField } from "./Fields";

const autoRowHeight = () => "auto" as const;
const collator = new Intl.Collator("cs", { numeric: true, sensitivity: "base" });
const searchText = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("cs");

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
  const errorId = useId();
  const canBrowse = columns.some(({ value }) => value !== undefined);
  const canSearch = canBrowse && rows.length > 0;
  const canEditRows = Boolean(edit && rows.length);
  const showActions = canSearch || toolbar != null || canEditRows || create;
  const [pagination, setPagination] = useState<GridPaginationModel>(() => ({ page: 0, pageSize: canBrowse ? 20 : 100 }));
  const [detailRow, setDetailRow] = useState<{ row: Row | null } | null>(null);
  const [query, setQuery] = useState("");
  const [modes, setModes] = useState<GridRowModesModel>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ error: unknown; fields: Record<string, string> } | null>(null);
  const createId = create?.id;
  const canCreate = Boolean(create && !create.disabled && (edit || detail));
  const hasEdit = Object.values(modes).some(({ mode }) => mode === GridRowModes.Edit);
  const isPending = useRef(false);

  const begin = useCallback(() => {
    if (hasEdit || detailRow || isPending.current) return;
    setFailure(null);
    setDetailRow({ row: null });
  }, [detailRow, hasEdit]);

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
    setDetailRow(null);
    setFailure(null);
  }

  const records = useMemo(() => rows.map((source): RecordRow<Row> => ({
      id: source.id,
      source,
      label: rowLabel?.(source),
      ...Object.fromEntries(columns.flatMap(({ id, edit: field }) => field ? [[id, field.initial(source)]] : [])),
    })), [columns, rowLabel, rows]);

  const definitions = columns.map<GridColDef<RecordRow<Row>>>(({ id, label, value, sortValue = value, cell, minWidth, weight, align, edit: field }, index) => {
    const column: GridColDef<RecordRow<Row>> = {
      field: id, headerName: label, rowHeader: index === 0, flex: weight ?? (index === 0 ? 1.65 : 1), minWidth: minWidth ?? 92,
      align, headerAlign: align,
      sortable: sortValue !== undefined, filterable: false, disableColumnMenu: true,
      getApplyQuickFilterFn: (term: string) => {
        if (!value) return null;
        const needle = searchText(term);
        return (_value, row) => searchText(value(row.source)).includes(needle);
      },
      getSortComparator: sortValue && ((direction) => (_a, _b, first, second) => {
        const left = api.current?.getRow<RecordRow<Row>>(first.id)?.source;
        const right = api.current?.getRow<RecordRow<Row>>(second.id)?.source;
        const order = collator.compare(left ? sortValue(left) : "", right ? sortValue(right) : "");
        return direction === "desc" ? -order : order;
      }),
      renderCell: ({ row, tabIndex }) => {
        const content = cell?.(row.source) ?? value?.(row.source);
        if (!detail?.canOpen?.(row.source, id)) return <div className="grid-cell-content">{content}</div>;
        return <button type="button" className="grid-record-link" tabIndex={tabIndex} disabled={detailRow !== null}
          onClick={() => setDetailRow({ row: row.source })}>{content}</button>;
      },
    };
    if (!field || !edit) return column;
    const renderEditCell: GridColDef<RecordRow<Row>>["renderEditCell"] = (params) => {
      const fieldError = failure?.fields[id];
      const descriptionId = fieldError ? `${errorId}-${id}` : undefined;
      const input = {
        "aria-label": field.label,
        "aria-invalid": fieldError ? true : undefined,
        "aria-describedby": descriptionId,
        maxLength: field.maxLength,
        max: field.max,
        inputMode: field.inputMode,
      };
      return <div className="grid-cell-editor" data-invalid={fieldError ? true : undefined}>
        {field.options ?
          <GridEditSingleSelectCell {...params} aria-label={field.label} aria-describedby={descriptionId} error={Boolean(fieldError)} /> :
          <GridEditInputCell {...params} debounceMs={0} slotProps={{ root: {
            type: field.type ?? "text",
            slotProps: { htmlInput: input },
          } }} />}
        {field.hint && <HelpTip label={`Nápověda pro pole ${field.label}`}>{field.hint}</HelpTip>}
        {fieldError && <span id={descriptionId} className="visually-hidden">{fieldError}</span>}
      </div>;
    };
    return field.options ? {
      ...column, editable: true, type: "singleSelect",
      valueOptions: ({ row }) => field.options?.(row?.source ?? null) ?? [],
      renderEditCell,
    } : { ...column, editable: true, renderEditCell };
  });
  if (actions) definitions.push({
    field: "actions", headerName: "Akce",
    ...(actionWidth === undefined ? { flex: 1.3, minWidth: 140 } : { minWidth: actionWidth, width: actionWidth }),
    sortable: false, filterable: false, disableColumnMenu: true,
    renderCell: ({ row }) => row.source && <div className="grid-row-actions">{actions(row.source, hasEdit || saving || detailRow !== null)}</div>,
  });

  async function save(next: RecordRow<Row>, previous: RecordRow<Row>) {
    if (!edit || isPending.current) return previous;
    const editedColumns = columns.filter(({ edit: field }) => field && field.when?.(next.source) !== false);
    if (next.source && editedColumns.every(({ id }) => next[id] === previous[id])) return previous;
    const values = Object.fromEntries(editedColumns.map(({ id }) => [id, String(next[id] ?? "")]));
    isPending.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await edit.save(values, next.source);
      return next;
    } finally {
      isPending.current = false;
      setSaving(false);
    }
  }

  const createFields = columns.filter(({ edit: field }) => field && field.when?.(null) !== false);
  const recordFailure = (error: unknown) => setFailure({ error, fields: error instanceof GridValidationError
    ? error.fields : mapFieldErrors(error, columns.map(({ id }) => id)) });
  const panelTitle = detail?.panelTitle?.(detailRow?.row ?? null) ?? (detailRow?.row ? "Upravit záznam" : create?.label ?? title);

  async function submitNew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!edit || isPending.current) return;
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(createFields.map(({ id }) => [id, String(data.get(id) ?? "")]));
    isPending.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await edit.save(values, null);
      closePanel();
    } catch (error) {
      recordFailure(error);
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
          setPagination((current) => ({ ...current, page: 0 }));
        }} />}
        {toolbar}
        {canEditRows && <HelpTip label="Jak upravit řádek">Klikněte na hodnotu nebo stiskněte Enter. Tab přejde na další pole. Enter uloží změny, Esc je zruší.</HelpTip>}
        {create && <button className="button button-small" type="button"
          disabled={!canCreate || hasEdit || saving || detailRow !== null} onClick={begin}><ClubIcon name="plus" />{create.label}</button>}
      </div>}
    </header>}
    <DataGrid
      aria-label={title}
      apiRef={api}
      rows={records}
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
      filterModel={{ items: [], quickFilterValues: query.trim().split(/\s+/).filter(Boolean) }}
      pageSizeOptions={canBrowse ? [20, 50, 100] : [100]}
      paginationModel={pagination}
      onPaginationModelChange={setPagination}
      getRowHeight={autoRowHeight}
      editMode="row"
      rowModesModel={modes}
      onRowModesModelChange={setModes}
      isCellEditable={({ field, row }) => detailRow === null &&
        columns.some((col) => col.id === field && col.edit && col.edit.when?.(row.source) !== false)}
      onCellClick={(params, event) => {
        if (!params.isEditable || saving || hasEdit || !api.current ||
          (event.target instanceof Element && event.target.closest("button, a, input, select"))) return;
        api.current.startRowEditMode({ id: params.id, fieldToFocus: params.field });
      }}
      onRowEditStart={(_params, event) => {
        if (hasEdit || isPending.current) event.defaultMuiPrevented = true;
        else setFailure(null);
      }}
      onRowEditStop={(params, event) => {
        if (params.reason === GridRowEditStopReasons.escapeKeyDown) {
          if ("target" in event && event.target instanceof Element && event.target.closest(".data-panel")?.querySelector(".help-tip:popover-open")) {
            event.defaultMuiPrevented = true;
            return;
          }
          setFailure(null);
        }
      }}
      processRowUpdate={save}
      onProcessRowUpdateError={recordFailure}
      slots={{ row: LabeledRow }}
      slotProps={{ baseSelect: { native: true } }}
      localeText={{ ...csCZ.components.MuiDataGrid.defaultProps.localeText, noRowsLabel: empty, noResultsOverlayLabel: "Hledání nemá žádné výsledky." }}
    />
    {failure && !detailRow && <ErrorNotice occurrence={failure} details={[...new Set(Object.values(failure.fields))]}
      message={Object.keys(failure.fields).length ? "Zkontrolujte označená pole." : mapErrorToMessage(failure.error)} />}
    {(create || detail) && <RecordDrawer title={panelTitle} open={detailRow !== null} onClose={closePanel}>
      {detailRow && (detailRow.row === null && edit && createFields.length ? (
        <form className="club-form" onSubmit={(event) => void submitNew(event)} aria-busy={saving}>
          <fieldset className="drawer-fields" disabled={saving}>
            {createFields.map(({ id, edit: field }) => {
              if (!field) return null;
              const error = failure?.fields[id];
              const options = field.options?.(null);
              const initial = field.initial(null);
              return options ? <SelectField key={id} name={id} label={field.label} defaultValue={initial} error={error} hint={field.hint}>
                {!initial && !options.some(({ value }) => value === "") && <option value="">Vyberte možnost</option>}
                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </SelectField> : <FormField key={id} name={id} label={field.label} type={field.type ?? "text"} defaultValue={field.initial(null)}
                max={field.max} maxLength={field.maxLength} inputMode={field.inputMode} error={error} hint={field.hint} autoComplete="off" />;
            })}
          </fieldset>
          {failure && <p className="message message-error" role="alert">
            {Object.keys(failure.fields).length ? "Zkontrolujte označená pole." : mapErrorToMessage(failure.error)}
          </p>}
          <div className="actions">
            <button type="submit" className="button" disabled={saving}>{saving ? "Ukládám…" : edit.addLabel ?? create?.label}</button>
            <button type="button" className="button button-secondary" disabled={saving} onClick={closePanel}>Zrušit</button>
          </div>
        </form>
      ) : detail?.render(detailRow.row, closePanel))}
    </RecordDrawer>}
  </section>;
}
