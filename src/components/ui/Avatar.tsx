export function Avatar({ name }: { name: string }) {
  // "Anna Huber" → "AH"
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('');

  return (
    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
      {initials}
    </div>
  );
}
