'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';
import { looksLikePhone } from '@/lib/phone';
import { TextField } from '@/components/ui/TextField';
import { NewCustomerDialog } from './NewCustomerDialog';

export type Customer = RouterOutputs['customer']['search'][number];

type Props = {
  value: Customer | null;
  onChange: (customer: Customer | null) => void;
};

// Find an existing customer by name or phone, or create a new one, without leaving the form
export function CustomerPicker({ value, onChange }: Props) {
  const trpc = useTRPC();
  const [search, setSearch] = useState('');
  const [showDialog, setShowDialog] = useState(false);

  // The procedure requires at least 2 characters
  const { data: results } = useQuery(
    trpc.customer.search.queryOptions({ query: search }, { enabled: search.length >= 2 }),
  );

  const select = (customer: Customer) => {
    onChange(customer);
    setSearch(''); // so "Change" starts with an empty search
    setShowDialog(false);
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

  return (
    <div className="relative">
      <TextField
        label="Customer"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Name or phone…"
      />

      {search.length >= 2 && results && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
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
              onClick={() => setShowDialog(true)}
              className="block w-full px-3 py-2 text-left text-sm font-medium text-slate-900 hover:bg-slate-50"
            >
              + New customer
            </button>
          </li>
        </ul>
      )}

      {showDialog && (
        <NewCustomerDialog
          // What staff typed goes into the right field
          initial={looksLikePhone(search) ? { name: '', phone: search } : { name: search, phone: '' }}
          onCreated={select} // the new customer is picked right away
          onClose={() => setShowDialog(false)}
        />
      )}
    </div>
  );
}
