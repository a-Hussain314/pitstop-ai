'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';
import { looksLikePhone } from '@/lib/phone';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { TextField } from '@/components/ui/TextField';
import { NewCustomerFields } from './NewCustomerFields';

export type Customer = RouterOutputs['customer']['search'][number];

type Props = {
  value: Customer | null;
  onChange: (customer: Customer | null) => void;
};

// Find an existing customer by name or phone, or create a new one right here (no second modal)
export function CustomerPicker({ value, onChange }: Props) {
  const trpc = useTRPC();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false); // search ↔ new-customer fields

  // Ask the server only when typing pauses; the procedure requires at least 2 characters
  const query = useDebouncedValue(search.trim());
  const { data: results } = useQuery(trpc.customer.search.queryOptions({ query }, { enabled: query.length >= 2 }));

  const select = (customer: Customer) => {
    onChange(customer);
    setSearch(''); // so "Change" starts with an empty search
    setCreating(false);
  };

  // A customer is picked → show it instead of the search
  if (value) {
    return (
      <div>
        <span className="mb-1 block text-sm text-slate-500">Customer</span>
        <div className="flex items-center justify-between rounded-lg px-3 py-2 ring-1 ring-slate-200">
          <span className="truncate text-sm">
            {value.name} · {value.car}
          </span>
          <button type="button" onClick={() => onChange(null)} className="text-xs text-slate-500 hover:text-slate-900">
            Change
          </button>
        </div>
      </div>
    );
  }

  // "+ New customer" was clicked → the fields replace the search
  if (creating) {
    return (
      <NewCustomerFields
        // What staff typed goes into the right field
        initial={looksLikePhone(search) ? { name: '', phone: search } : { name: search, phone: '' }}
        onCreated={select}
        onCancel={() => setCreating(false)}
      />
    );
  }

  return (
    <div className="relative">
      <TextField
        label="Customer"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Name or phone…"
      />

      {query.length >= 2 && search.trim().length >= 2 && results && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No customer found</li>}
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => select(c)}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                {c.name} <span className="text-slate-500">· {c.phone}</span>
              </button>
            </li>
          ))}
          <li className="border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="block w-full px-3 py-2 text-left text-sm font-medium text-slate-900 hover:bg-slate-50"
            >
              + New customer
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
