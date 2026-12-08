type Props = {
  tabLabel: string | null; // e.g. "Pending"; null for the "All" tab
  isNarrowed: boolean; // a search or a service filter is active
  onClearFilters: () => void;
};

// Explains WHY the table is empty and offers the next step (instead of a bare "No appointments")
export function EmptyTableMessage({ tabLabel, isNarrowed, onClearFilters }: Props) {
  if (isNarrowed) {
    return (
      <>
        No appointments match your search or service.{' '}
        <button
          type="button"
          onClick={onClearFilters}
          className="font-medium text-slate-900 underline underline-offset-2"
        >
          Clear filters
        </button>
      </>
    );
  }
  return <>{tabLabel ? `No ${tabLabel.toLowerCase()} appointments.` : 'No appointments yet.'}</>;
}
