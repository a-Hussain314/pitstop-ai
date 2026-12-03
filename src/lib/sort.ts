// Shared by the backend (Zod input of appointment.list) and the frontend (table state).
// No imports on purpose → safe to use on both sides.

// Columns the appointments table can be sorted by
export const SORT_COLUMNS = ['startsAt', 'customer', 'createdAt'] as const;
export type SortColumn = (typeof SORT_COLUMNS)[number]; // 'startsAt' | 'customer' | 'createdAt'

export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number]; // 'asc' | 'desc'

export type Sort = { by: SortColumn; dir: SortDirection };
