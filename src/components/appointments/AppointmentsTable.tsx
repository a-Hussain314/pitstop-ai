'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import { useLiveAppointments } from '@/hooks/useLiveAppointments';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatDistanceToNowStrict } from 'date-fns';
import { SERVICE_LABEL, STATUS_STYLE, formatDay, formatTime } from '@/lib/appointments';
import { Avatar } from '@/components/ui/Avatar';
import { inputClass } from '@/components/ui/TextField';
import { CancelButton } from './CancelButton';
import { PendingActions } from './PendingActions';
import { AppointmentDetailsDialog } from './AppointmentDetailsDialog';
import type { Appointment } from '@/trpc/types';
import type { Sort, SortColumn } from '@/lib/sort';

// Preset filters. Default "Active" = everything that is still going to happen.
const FILTERS: { label: string; statuses?: Appointment['status'][] }[] = [
  { label: 'Active', statuses: ['pending', 'confirmed'] },
  { label: 'Pending', statuses: ['pending'] }, // AI bookings waiting for staff
  { label: 'Done', statuses: ['done'] },
  { label: 'Cancelled', statuses: ['cancelled'] },
  { label: 'All' }, // no statuses → no filter
];

// ONE list of columns → header and rows are built from it, so they can never get out of sync.
// Add a column = add one entry here.
type Column = {
  label: string;
  sortBy?: SortColumn; // clickable header if set
  className?: string; // applied to <th> and <td>, e.g. "hidden lg:table-cell"
  cell: (a: Appointment) => React.ReactNode;
};

const COLUMNS: Column[] = [
  {
    label: 'Appointment',
    sortBy: 'startsAt',
    className: 'whitespace-nowrap',
    cell: (a) => (
      <>
        <p className="font-medium text-slate-900">{formatDay(a.startsAt)}</p>
        <p className="text-slate-500">
          {formatTime(a.startsAt)} · {SERVICE_LABEL[a.service]}
        </p>
      </>
    ),
  },
  {
    label: 'Customer',
    sortBy: 'customer',
    cell: (a) => (
      <div className="flex max-w-xs items-center gap-3">
        <Avatar name={a.customer.name} />
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-medium text-slate-900">
            <span className="truncate">{a.customer.name}</span>
            {a.notes && <NoteIcon title={a.notes} />}
            {a.source === 'ai' && (
              <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-200">
                AI
              </span>
            )}
          </p>
          <p className="truncate text-slate-500">
            {a.customer.car} · {a.customer.phone}
          </p>
        </div>
      </div>
    ),
  },
  {
    label: 'Status',
    cell: (a) => (
      <span className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ring-1 ${STATUS_STYLE[a.status]}`}>
        {a.status}
      </span>
    ),
  },
  {
    label: 'Booked',
    sortBy: 'createdAt',
    className: 'hidden whitespace-nowrap text-slate-500 lg:table-cell',
    cell: (a) => (
      <span title={a.createdAt.toLocaleString('de-AT')}>
        {formatDistanceToNowStrict(a.createdAt, { addSuffix: true })}
      </span>
    ),
  },
  {
    label: 'Actions',
    className: 'whitespace-nowrap text-right',
    cell: (a) => (
      // Clicks and keys here (incl. inside their confirm dialogs) must not open the row's details
      <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {a.status === 'pending' && <PendingActions appointment={a} />}
        {/* Date.now() only runs for real rows (in the browser), not during the server prerender */}
        {a.status === 'confirmed' && a.startsAt.getTime() > Date.now() && <CancelButton appointment={a} />}
      </div>
    ),
  },
];

export function AppointmentsTable() {
  const trpc = useTRPC();
  const [filter, setFilter] = useState(FILTERS[0]);
  const [search, setSearch] = useState('');
  const [service, setService] = useState<Appointment['service'] | ''>(''); // '' = all services
  const [sort, setSort] = useState<Sort>({ by: 'createdAt', dir: 'desc' }); // newest booking first
  const [selected, setSelected] = useState<Appointment | null>(null); // row whose details dialog is open
  const debouncedSearch = useDebouncedValue(search.trim()); // one request when typing pauses, not per key

  // Filtering, searching and sorting all happen in the database
  const {
    data: rows = [],
    isPending,
    isError,
    isFetching,
    dataUpdatedAt,
  } = useQuery(
    trpc.appointment.list.queryOptions(
      {
        statuses: filter.statuses,
        services: service ? [service] : undefined,
        search: debouncedSearch || undefined,
        sortBy: sort.by,
        sortDir: sort.dir,
      },
      { placeholderData: keepPreviousData }, // keep old rows on screen while the new ones load
    ),
  );

  // Realtime: how many changes from other tabs are not in the table yet
  const updates = useLiveAppointments(dataUpdatedAt);

  // Reload only the table (stats are already live)
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.appointment.list.pathKey() });

  // Same query as StatsRow → shared cache, no extra request
  const { data: stats } = useQuery(trpc.appointment.stats.queryOptions());

  // Search or service narrowed the list → the empty state offers to clear them
  const hasExtraFilters = service !== '' || debouncedSearch !== '';
  const clearFilters = () => {
    setSearch('');
    setService('');
  };

  // Same column → flip direction; new column → start descending
  const toggleSort = (by: SortColumn) =>
    setSort((current) => ({ by, dir: current.by === by && current.dir === 'desc' ? 'asc' : 'desc' }));

  return (
    <section aria-label="Appointments" className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      {/* Toolbar: filters, service, search (the page title sits above, with the New appointment button) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter.label === f.label} // screen readers: which filter is on
                className={`rounded-md px-3 py-1 text-sm ${
                  filter.label === f.label
                    ? 'bg-white font-medium text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
                {f.label === 'Pending' && !!stats?.pending && (
                  <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {stats.pending}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        {/* Phone: Refresh + service on one line, search below. Wider screens: all on one line. */}
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap">
          {/* Refresh, and the realtime "N updates" badge. The table never reloads on its own. */}
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm ring-1 ${
              updates > 0
                ? 'bg-amber-50 font-medium text-amber-800 ring-amber-300 hover:bg-amber-100'
                : 'text-slate-600 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            <span aria-hidden className={isFetching ? 'animate-spin' : ''}>
              ↻
            </span>
            {updates > 0 ? `${updates} ${updates === 1 ? 'update' : 'updates'}` : 'Refresh'}
          </button>
          <select
            value={service}
            onChange={(e) => setService(e.target.value as Appointment['service'] | '')}
            aria-label="Filter by service"
            className={`${inputClass} min-w-0 flex-1 sm:w-40 sm:flex-none`}
          >
            <option value="">All services</option>
            {Object.entries(SERVICE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or phone…"
            aria-label="Search customer or phone"
            className={`${inputClass} basis-full sm:w-64 sm:basis-auto`}
          />
        </div>
      </div>

      {isError && <p className="px-5 py-4 text-sm text-rose-600">Could not load appointments.</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-busy={isPending}>
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {COLUMNS.map((column) => (
                <HeaderCell key={column.label} column={column} sort={sort} onSort={toggleSort} />
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* First load: placeholder rows (never "No appointments" before we actually know) */}
            {isPending &&
              [0, 1, 2, 3, 4].map((i) => (
                <tr key={`placeholder-${i}`}>
                  <td colSpan={COLUMNS.length} className="px-4 py-3">
                    <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
                  </td>
                </tr>
              ))}
            {rows.map((a) => (
              <tr
                key={a.id}
                onClick={() => setSelected(a)}
                // Keyboard: Tab to the row, Enter/Space opens it (only when the row itself has focus)
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setSelected(a);
                  }
                }}
                aria-label={`Open appointment of ${a.customer.name}`}
                className="cursor-pointer outline-none hover:bg-slate-50/60 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400"
              >
                {COLUMNS.map((column) => (
                  <td key={column.label} className={`px-4 py-3 ${column.className ?? ''}`}>
                    {column.cell(a)}
                  </td>
                ))}
              </tr>
            ))}
            {!isPending && !isError && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="px-4 py-8 text-center text-slate-500">
                  {hasExtraFilters ? (
                    <>
                      No appointments match your search or service.{' '}
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="font-medium text-slate-900 underline underline-offset-2"
                      >
                        Clear filters
                      </button>
                    </>
                  ) : filter.statuses ? (
                    `No ${filter.label.toLowerCase()} appointments.`
                  ) : (
                    'No appointments yet.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && <AppointmentDetailsDialog appointment={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}

// Header cell: plain text, or a button with an arrow if the column is sortable
function HeaderCell({ column, sort, onSort }: { column: Column; sort: Sort; onSort: (by: SortColumn) => void }) {
  const base = `px-4 py-3 font-medium ${column.className ?? ''}`;
  const { sortBy } = column;

  if (!sortBy) {
    // The actions column has no visible title, but screen readers still get one
    return (
      <th className={base}>
        <span className={column.label === 'Actions' ? 'sr-only' : ''}>{column.label}</span>
      </th>
    );
  }

  const active = sort.by === sortBy;
  const arrow = !active ? '↕' : sort.dir === 'asc' ? '↑' : '↓';

  return (
    <th className={base} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortBy)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-900 ${active ? 'text-slate-900' : ''}`}
      >
        {column.label}
        <span className={active ? '' : 'text-slate-300'}>{arrow}</span>
      </button>
    </th>
  );
}

// Small "has notes" marker; hovering shows the note
function NoteIcon({ title }: { title: string }) {
  return (
    <span title={title} aria-label="Has notes" className="shrink-0 text-slate-400">
      <svg viewBox="0 0 20 20" fill="currentColor" className="size-3.5" aria-hidden>
        <path d="M4 3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.4a2 2 0 0 0-.6-1.4l-3.4-3.4A2 2 0 0 0 12.6 3H4Zm2 6h8v1.5H6V9Zm0 3h5v1.5H6V12Z" />
      </svg>
    </span>
  );
}
