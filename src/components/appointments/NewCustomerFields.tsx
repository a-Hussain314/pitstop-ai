'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';
import { errorMessage } from '@/lib/errors';
import { buttonPrimary, buttonSecondary } from '@/components/ui/Modal';
import { TextField } from '@/components/ui/TextField';

type Customer = RouterOutputs['customer']['create'];

type Props = {
  initial: { name: string; phone: string }; // prefilled from what staff typed in the search
  onCreated: (customer: Customer) => void;
  onCancel: () => void; // back to the search
};

// Shown in place of the customer search, INSIDE the booking dialog → no modal on top of a modal.
// A <div>, not a <form>: it already sits inside the booking <form>, and forms can't be nested.
export function NewCustomerFields({ initial, onCreated, onCancel }: Props) {
  const trpc = useTRPC();
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [car, setCar] = useState('');

  const create = useMutation(
    trpc.customer.create.mutationOptions({
      onSuccess: (customer) => {
        toast.success(`Customer added: ${customer.name}`);
        onCreated(customer); // selected for this booking right away
      },
      onError: (error) => toast.error(errorMessage(error)), // e.g. "A customer with this phone number already exists"
    }),
  );

  const save = () => create.mutate({ name, phone, car });

  return (
    <fieldset
      className="space-y-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
      // Enter in a text field saves the customer (and does NOT submit the outer booking form).
      // Enter on a button keeps its normal meaning (e.g. "Back" goes back).
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          save();
        }
      }}
    >
      <legend className="sr-only">New customer</legend>
      <p className="text-sm font-medium text-slate-900">New customer</p>
      <TextField
        autoFocus
        label="Full name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Max Huber"
      />
      <TextField
        label="Phone"
        type="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="0660 1234567"
      />
      <TextField label="Car" value={car} onChange={(e) => setCar(e.target.value)} placeholder="VW Golf 2019" />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={buttonSecondary}>
          Back
        </button>
        <button type="button" onClick={save} disabled={create.isPending} className={buttonPrimary}>
          {create.isPending ? 'Saving…' : 'Save customer'}
        </button>
      </div>
    </fieldset>
  );
}
