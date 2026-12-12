"use client";

import Collapse from "@mui/material/Collapse";
import {
  DataGrid, GridEditInputCell, GridEditSingleSelectCell, GridRow, GridRowEditStopReasons, GridRowModes,
  QuickFilter, QuickFilterClear, QuickFilterControl, gridVisibleRowsSelector, useGridApiRef,
  type GridColDef, type GridPaginationModel, type GridRowModesModel, type GridRowProps, type GridValidRowModel,
} from "@mui/x-data-grid";
import { csCZ } from "@mui/x-data-grid/locales";
import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { mapErrorToMessage, mapFieldErrors } from "@/api/errorMapper";
import { ClubIcon } from "../ClubIcon";
import { HelpTip } from "../HelpTip";
import { ErrorNotice } from "../SaveNotice";
import { RecordDrawer } from "./RecordDrawer";

const newRowId = "__new_record__";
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
  edit?: CellField<Row>;
};

type TableProps<Row> = {
  title: string;
  rows: Row[];
  columns: TableColumn<Row>[];
  rowLabel?: (row: Row) => string;
  empty: string;
  actions?: (row: Row, busy: boolean) => ReactNode;
  create?: { id: string; label: string; disabled?: boolean };
  edit?: { save: (values: GridValues, row: Row | null) => Promise<void>; addLabel?: string };
  detail?: {
    render: (row: Row | null, close: () => void) => ReactNode;
    canOpen?: (row: Row, field: string) => boolean;
    panelTitle?: (row: Row | null) => string;
  };
  toolbar?: ReactNode;
};

type RecordRow<Row> = GridValidRowModel & { id: string; source: Row | null; label?: string };

const LabeledRow = forwardRef<HTMLDivElement, GridRowProps>(function LabeledRow({ row, ...props }, ref) {
  return <GridRow {...props} row={row} ref={ref} aria-label={row.label} />;
});

function SearchToolbar() {
  const label = "Hledat v tabulce";
  return <div className="data-grid-toolbar">
    <QuickFilter expanded className="data-grid-search">
      <QuickFilterControl label={label} size="small" slotProps={{ htmlInput: { role: "searchbox", "aria-label": label } }} />
      <QuickFilterClear aria-label="Vymazat hledání" size="small" className={(state) => state.value ? "" : "data-grid-search-empty"}>
        <ClubIcon name="close" />
      </QuickFilterClear>
    </QuickFilter>
  </div>;
}

export class GridValidationError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super("Invalid record fields");
  }
}

export function DataTable<Row extends { id: string }>({
  title, rows, columns, rowLabel, empty, actions, create, edit, detail, toolbar,
}: TableProps<Row>) {
  const api = useGridApiRef();
  const errorId = useId();
  const canBrowse = columns.some(({ value }) => value !== undefined);
  const [pagination, setPagination] = useState<GridPaginationModel>(() => ({ page: 0, pageSize: canBrowse ? 20 : 100 }));
  const [detailRow, setDetailRow] = useState<{ row: Row | null } | null>(null);
  const [newRow, setNewRow] = useState(false);
  const [modes, setModes] = useState<GridRowModesModel>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ error: unknown; fields: Record<string, string> } | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const restoreGridFocus = useRef(false);
  const details = useRef<HTMLDivElement>(null);
  const createId = create?.id;
  const canCreate = Boolean(create && !create.disabled && (edit || detail));
  const hasEdit = Object.values(modes).some(({ mode }) => mode === GridRowModes.Edit);
  const isPending = useRef(false);

  const begin = useCallback(() => {
    if (hasEdit || detailRow || isPending.current) return;
    setFailure(null);
    const field = columns.find((col) => col.edit && col.edit.when?.(null) !== false)?.id;
    if (edit && field) {
      setPagination((current) => current.page === 0 ? current : { ...current, page: 0 });
      setNewRow(true);
      setModes((current) => ({ ...current, [newRowId]: { mode: GridRowModes.Edit, fieldToFocus: field } }));
    } else if (detail) setDetailRow({ row: null });
  }, [columns, detail, detailRow, edit, hasEdit]);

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

  useEffect(() => {
    if (detailRow && !detail?.panelTitle) details.current?.focus();
  }, [detailRow, detail?.panelTitle]);

  useEffect(() => {
    if (newRow || hasEdit || !restoreGridFocus.current) return;
    restoreGridFocus.current = false;
    const first = api.current && gridVisibleRowsSelector(api).rows.find(({ id }) => id !== newRowId);
    const field = columns[0]?.id;
    if (first && field) api.current?.setCellFocus(first.id, field);
    else createButton.current?.focus();
  }, [api, columns, hasEdit, newRow]);

  function cancelDraft() {
    restoreGridFocus.current = true;
    if (api.current?.getRowMode(newRowId) === GridRowModes.Edit) {
      api.current.stopRowEditMode({ id: newRowId, ignoreModifications: true });
    }
    setNewRow(false);
    setFailure(null);
  }

  const records = useMemo(() => {
    const make = (source: Row | null): RecordRow<Row> => ({
      id: source?.id ?? newRowId,
      source,
      label: source ? rowLabel?.(source) : "Nový záznam",
      ...Object.fromEntries(columns.flatMap(({ id, edit: field }) => field ? [[id, field.initial(source)]] : [])),
    });
    return newRow ? [make(null), ...rows.map(make)] : rows.map(make);
  }, [columns, newRow, rowLabel, rows]);

  const definitions = columns.map<GridColDef<RecordRow<Row>>>(({ id, label, value, sortValue = value, cell, minWidth, edit: field }, index) => {
    const column: GridColDef<RecordRow<Row>> = {
      field: id, headerName: label, rowHeader: index === 0, flex: 1, minWidth: minWidth ?? 92,
      sortable: sortValue !== undefined, filterable: false, disableColumnMenu: true,
      getApplyQuickFilterFn: (term: string) => {
        if (!value) return null;
        const needle = searchText(term);
        return (_value, row) => !row.source || searchText(value(row.source)).includes(needle);
      },
      getSortComparator: sortValue && ((direction) => (_a, _b, first, second) => {
        if (first.id === second.id) return 0;
        if (first.id === newRowId) return -1;
        if (second.id === newRowId) return 1;
        const left = api.current?.getRow<RecordRow<Row>>(first.id)?.source;
        const right = api.current?.getRow<RecordRow<Row>>(second.id)?.source;
        const order = collator.compare(left ? sortValue(left) : "", right ? sortValue(right) : "");
        return direction === "desc" ? -order : order;
      }),
      renderCell: ({ row, tabIndex }) => {
        if (!row.source) return "—";
        const content = cell?.(row.source) ?? value?.(row.source);
        if (!detail?.canOpen?.(row.source, id)) return content;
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
    field: "actions", headerName: "Akce", flex: 1.3, minWidth: 140,
    sortable: false, filterable: false, disableColumnMenu: true,
    renderCell: ({ row }) => row.source && actions(row.source, hasEdit || saving || detailRow !== null),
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
      if (next.source === null) {
        setNewRow(false);
        return { ...next, _action: "delete" as const };
      }
      return next;
    } finally {
      isPending.current = false;
      setSaving(false);
    }
  }

  return <section className="data-panel" aria-label={title} id={createId} aria-busy={saving || undefined}>
    <header className="data-toolbar">
      <h2>{title}</h2>
      <div className="data-actions">
        {toolbar}
        {edit && <HelpTip label="Jak upravovat buňky">Klikněte na hodnotu nebo stiskněte Enter. Tab přesune kurzor dál. Enter změnu uloží a Esc ji zruší.</HelpTip>}
        {create && !newRow && <button className="button button-small" type="button" ref={createButton}
          disabled={!canCreate || hasEdit || saving || detailRow !== null} onClick={begin}><ClubIcon name="plus" />{create.label}</button>}
        {newRow && <>
          <button type="button" className="button button-small" disabled={saving}
            onClick={() => api.current?.stopRowEditMode({ id: newRowId })}>{edit?.addLabel ?? "Přidat záznam"}</button>
          <button type="button" className="button button-secondary button-small" disabled={saving} onClick={cancelDraft}>Zrušit</button>
        </>}
      </div>
    </header>
    <DataGrid
      aria-label={title}
      apiRef={api}
      rows={records}
      columns={definitions}
      autoHeight
      density="compact"
      disableRowSelectionOnClick
      disableColumnMenu
      disableColumnFilter
      disableColumnSelector
      disableDensitySelector
      disableVirtualization
      hideFooter={!canBrowse && records.length <= 100}
      hideFooterSelectedRowCount
      showToolbar={canBrowse}
      pageSizeOptions={canBrowse ? [20, 50, 100] : [100]}
      paginationModel={pagination}
      onPaginationModelChange={setPagination}
      getRowHeight={autoRowHeight}
      editMode="row"
      rowModesModel={modes}
      onRowModesModelChange={setModes}
      getRowClassName={({ id }) => id === newRowId ? "grid-draft" : ""}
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
        if (params.id === newRowId && params.reason === GridRowEditStopReasons.rowFocusOut) {
          event.defaultMuiPrevented = true;
        }
        if (params.reason === GridRowEditStopReasons.escapeKeyDown) {
          if ("target" in event && event.target instanceof Element && event.target.closest(".data-panel")?.querySelector(".help-tip:popover-open")) {
            event.defaultMuiPrevented = true;
            return;
          }
          setFailure(null);
          if (params.id === newRowId) {
            event.defaultMuiPrevented = true;
            cancelDraft();
          }
        }
      }}
      processRowUpdate={save}
      onProcessRowUpdateError={(error: unknown) => setFailure({ error, fields: error instanceof GridValidationError
        ? error.fields : mapFieldErrors(error, columns.map(({ id }) => id)) })}
      slots={{ row: LabeledRow, toolbar: SearchToolbar }}
      slotProps={{ baseSelect: { native: true } }}
      localeText={{ ...csCZ.components.MuiDataGrid.defaultProps.localeText, noRowsLabel: empty }}
    />
    {failure && <ErrorNotice occurrence={failure} details={[...new Set(Object.values(failure.fields))]}
      message={Object.keys(failure.fields).length ? "Zkontrolujte označená pole." : mapErrorToMessage(failure.error)} />}
    {detail?.panelTitle ? <RecordDrawer title={detail.panelTitle(detailRow?.row ?? null)} open={detailRow !== null} onClose={() => setDetailRow(null)}>
      {detailRow && detail.render(detailRow.row, () => setDetailRow(null))}
    </RecordDrawer> : <Collapse in={detailRow !== null} timeout={0} unmountOnExit>
      <div className="data-detail" ref={details} tabIndex={-1}>
        {detailRow && detail?.render(detailRow.row, () => setDetailRow(null))}
      </div>
    </Collapse>}
  </section>;
}
