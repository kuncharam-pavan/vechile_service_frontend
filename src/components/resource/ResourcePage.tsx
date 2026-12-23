import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, type Query } from '../../lib/api';
import { useList } from '../../lib/hooks';
import { num } from '../../lib/format';
import type { Permission } from '../../lib/types';
import { useAuth } from '../../auth/AuthContext';
import { Forbidden } from '../../auth/guards';
import { Button, IconButton } from '../ui/Button';
import { DataTable, type Column } from '../ui/DataTable';
import { FilterBar, PageHeader, SearchInput } from '../ui/Misc';
import { Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useConfirm } from '../ui/Confirm';
import { useToast } from '../ui/Toast';
import { ResourceForm } from './ResourceForm';
import type { FieldDef, FieldOption, FormMode } from './formUtils';

export { ResourceForm } from './ResourceForm';
export type { ResourceFormProps } from './ResourceForm';
export {
  initialFormValues,
  isFieldVisible,
  mapServerErrors,
  parseTags,
  toDefaultPayload,
  validateForm,
  visibleFields,
} from './formUtils';
export type { FieldDef, FieldOption, FieldSource, FieldType, FormErrors, FormMode, FormValues } from './formUtils';

export interface ResourceFilter {
  key: string;
  label: string;
  options: FieldOption[];
}

export interface ResourceConfig<T> {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** List endpoint without /api, e.g. '/suppliers'. Edit = PATCH `${endpoint}/:id`, delete = DELETE `${endpoint}/:id`. */
  endpoint: string;
  readPerm: Permission;
  writePerm?: Permission;
  deletePerm?: Permission;
  columns: Column<T>[];
  searchPlaceholder?: string;
  filters?: ResourceFilter[];
  /** Omit for a read-only list. */
  fields?: FieldDef[];
  toForm?(row: T): Record<string, unknown>;
  /** Replaces the default payload conversion; receives the raw form values. */
  toPayload?(values: Record<string, unknown>, mode: FormMode): unknown;
  rowActions?(row: T, ctx: { reload(): void }): ReactNode;
  headerActions?: ReactNode;
  rowLink?(row: T): string;
  canEdit?(row: T): boolean;
  canDelete?(row: T): boolean;
  createLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Extra list query (e.g. `{ sortOrder: 'asc' }`, `{ limit: 25 }`); filters chosen by the user win. */
  defaultQuery?: Query;
}

type Editor<T> = { mode: 'create' } | { mode: 'edit'; row: T };

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "New labour charge" → "labour charge"; falls back to "record". */
export function nounFromLabel(createLabel: string | undefined): string {
  const noun = createLabel?.replace(/^(new|add|create|register)\s+/i, '').trim();
  return noun ? noun.charAt(0).toLowerCase() + noun.slice(1) : 'record';
}

function filterDefaults(filters: ResourceFilter[] | undefined, defaults: Query | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of filters ?? []) {
    const v = defaults?.[f.key];
    out[f.key] = v === undefined || v === null ? '' : String(v);
  }
  return out;
}

/**
 * Config-driven CRUD screen: header, search (debounced, seeded from `?search=`),
 * filters, paginated table, create/edit modal and delete confirmation. Actions
 * the signed-in user lacks permission for are hidden.
 */
export function ResourcePage<T extends { id: string }>({ config }: { config: ResourceConfig<T> }) {
  const { can } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const urlSearch = params.get('search') ?? '';

  const [search, setSearch] = useState(urlSearch);
  const [filters, setFilters] = useState<Record<string, string>>(() => filterDefaults(config.filters, config.defaultQuery));
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor<T> | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Links such as /customers?search=TS09 (quick search) update the list.
  useEffect(() => {
    setSearch(urlSearch);
    setPage(1);
  }, [urlSearch]);

  const canRead = can(config.readPerm);
  const canWrite = Boolean(config.fields && config.fields.length > 0) && (config.writePerm ? can(config.writePerm) : true);
  const canRemove = config.deletePerm ? can(config.deletePerm) : false;
  const noun = nounFromLabel(config.createLabel);

  const filterKeys = (config.filters ?? []).map((f) => f.key);
  const query: Query = {
    limit: 10,
    ...(config.defaultQuery ?? {}),
    ...Object.fromEntries(filterKeys.map((k) => [k, filters[k] || undefined])),
    search: search.trim() || undefined,
    page,
  };
  const { rows, meta, loading, error, reload } = useList<T>(canRead ? config.endpoint : null, query);

  // Deleting the last row of the last page: step back a page.
  useEffect(() => {
    if (meta && meta.totalPages > 0 && page > meta.totalPages) setPage(meta.totalPages);
  }, [meta, page]);

  // "New …" links such as /customers?new=1 (dashboard quick actions) open the create form once.
  const wantsNew = params.get('new') === '1';
  useEffect(() => {
    if (!wantsNew) return;
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
    if (canWrite) setEditor({ mode: 'create' });
  }, [wantsNew, canWrite, params, setParams]);

  const updateSearch = (value: string) => {
    setSearch(value);
    setPage(1);
    // Keep a ?search= link in step with the box so a repeated quick search still applies.
    if (params.has('search')) {
      const next = new URLSearchParams(params);
      if (value) next.set('search', value);
      else next.delete('search');
      setParams(next, { replace: true });
    }
  };

  const updateFilter = (key: string, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const activeFilters = filterKeys.filter((k) => filters[k]).length + (search.trim() ? 1 : 0);
  const clearAll = () => {
    setFilters(Object.fromEntries(filterKeys.map((k) => [k, ''])));
    updateSearch('');
  };

  const remove = async (row: T) => {
    const ok = await confirm({
      title: `Delete this ${noun}?`,
      message: 'This permanently removes the record. It cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingId(row.id);
    try {
      await api.del(`${config.endpoint}/${row.id}`);
      toast.success(`${capitalise(noun)} deleted`);
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the record');
    } finally {
      setDeletingId(null);
    }
  };

  const save = async (values: Record<string, unknown>) => {
    if (!editor) return;
    const payload = config.toPayload ? config.toPayload(values, editor.mode) : values;
    if (editor.mode === 'create') {
      await api.post(config.endpoint, payload);
      toast.success(`${capitalise(noun)} created`);
    } else {
      await api.patch(`${config.endpoint}/${editor.row.id}`, payload);
      toast.success('Changes saved');
    }
    setEditor(null);
    reload();
  };

  const editable = (row: T) => canWrite && (config.canEdit ? config.canEdit(row) : true);
  const deletable = (row: T) => canRemove && (config.canDelete ? config.canDelete(row) : true);
  const hasActions = Boolean(config.rowActions) || canWrite || canRemove;
  const columns: Column<T>[] = hasActions
    ? [
        ...config.columns,
        {
          key: '__actions',
          header: 'Actions',
          align: 'right',
          className: 'w-px',
          render: (row: T) => (
            // Buttons inside a clickable row must not trigger the row link.
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {config.rowActions?.(row, { reload })}
              {editable(row) && (
                <IconButton icon={Pencil} label={`Edit ${noun}`} size="sm" onClick={() => setEditor({ mode: 'edit', row })} />
              )}
              {deletable(row) && (
                <IconButton
                  icon={Trash2}
                  label={`Delete ${noun}`}
                  size="sm"
                  disabled={deletingId === row.id}
                  className="hover:bg-rose-50 hover:text-rose-600"
                  onClick={() => void remove(row)}
                />
              )}
            </div>
          ),
        },
      ]
    : config.columns;

  if (!canRead) return <Forbidden />;

  const rowLink = config.rowLink;

  const createButton = canWrite ? (
    <Button icon={Plus} onClick={() => setEditor({ mode: 'create' })}>
      {config.createLabel ?? `New ${noun}`}
    </Button>
  ) : null;

  const filtersShown = (config.filters ?? []).filter((f) => f.options.length > 0 || filters[f.key]);
  const fields = config.fields ?? [];

  return (
    <div className="animate-fade-in p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        icon={config.icon}
        actions={
          config.headerActions || createButton ? (
            <>
              {config.headerActions}
              {createButton}
            </>
          ) : undefined
        }
      />

      <FilterBar className="mb-4">
        <SearchInput value={search} onChange={updateSearch} placeholder={config.searchPlaceholder ?? 'Search…'} />
        {filtersShown.map((f) => (
          <Select
            key={f.key}
            aria-label={f.label}
            value={filters[f.key] ?? ''}
            onChange={(e) => updateFilter(f.key, e.target.value)}
            options={f.options}
            placeholder={`Any ${f.label.toLowerCase()}`}
            className="sm:w-48"
          />
        ))}
        {activeFilters > 0 && (
          <Button variant="ghost" size="sm" icon={X} onClick={clearAll}>
            Clear
          </Button>
        )}
        {meta && !loading && (
          <p className="text-sm text-slate-500 sm:ml-auto" aria-live="polite">
            {num(meta.total)} {meta.total === 1 ? 'result' : 'results'}
          </p>
        )}
      </FilterBar>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={reload}
        rowKey={(r) => r.id}
        onRowClick={rowLink ? (r) => navigate(rowLink(r)) : undefined}
        meta={meta}
        onPageChange={setPage}
        empty={
          activeFilters > 0
            ? {
                title: 'No matching records',
                description: 'Try a different search term or clear the filters.',
                action: (
                  <Button variant="outline" icon={X} onClick={clearAll}>
                    Clear filters
                  </Button>
                ),
              }
            : {
                title: config.emptyTitle ?? 'Nothing here yet',
                description: config.emptyDescription,
                action: createButton ?? undefined,
              }
        }
      />

      {fields.length > 0 && (
        <Modal
          open={editor !== null}
          onClose={() => setEditor(null)}
          title={editor?.mode === 'edit' ? `Edit ${noun}` : (config.createLabel ?? `New ${noun}`)}
          size={fields.length > 6 ? 'lg' : 'md'}
        >
          {editor && (
            <ResourceForm
              key={editor.mode === 'edit' ? editor.row.id : 'create'}
              fields={fields}
              mode={editor.mode}
              initial={
                editor.mode === 'edit'
                  ? config.toForm
                    ? config.toForm(editor.row)
                    : (editor.row as unknown as Record<string, unknown>)
                  : undefined
              }
              rawValues={Boolean(config.toPayload)}
              submitLabel={editor.mode === 'create' ? `Create ${noun}` : 'Save changes'}
              onCancel={() => setEditor(null)}
              onSubmit={save}
            />
          )}
        </Modal>
      )}
    </div>
  );
}
