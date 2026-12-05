'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@/trpc/client';
import type { RouterOutputs } from '@/trpc/types';
import { errorMessage } from '@/lib/errors';
import { Modal, buttonPrimary, buttonSecondary } from '@/components/ui/Modal';
import { TextField } from '@/components/ui/TextField';

type Customer = RouterOutputs['customer']['create'];

type Props = {
  initial: { name: string; phone: string }; // prefilled from what staff typed in the search
  onCreated: (customer: Customer) => void;
  onClose: () => void;
};

// Rendered only while open (the parent mounts / unmounts it)
export function NewCustomerDialog({ initial, onCreated, onClose }: Props) {
  const trpc = useTRPC();
  const titleId = useId();
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [car, setCar] = useState('');

  const create = useMutation(
    trpc.customer.create.mutationOptions({
      onSuccess: (customer) => {
        toast.success(`Customer added: ${customer.name}`);
        onCreated(customer);
      },
      onError: (error) => toast.error(errorMessage(error)), // e.g. "A customer with this phone number already exists"
    }),
  );

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <form
        onSubmit={(e) => {
          e.preventDefault(); // no page reload; Enter in any field submits
          create.mutate({ name, phone, car });
        }}
      >
        <h3 id={titleId} className="text-lg font-semibold">
          New customer
        </h3>
        <p className="mt-2 text-sm text-slate-500">They will be selected for this booking right away.</p>

        {/* First field gets the focus when the dialog opens */}
        <div className="mt-5 space-y-4">
          <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Max Huber" />
          <TextField
            label="Phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0660 1234567"
          />
          <TextField label="Car" value={car} onChange={(e) => setCar(e.target.value)} placeholder="VW Golf 2019" />
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className={buttonSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={create.isPending} className={buttonPrimary}>
            {create.isPending ? 'Saving…' : 'Save customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
