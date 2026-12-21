/**
 * @file Cancelled Ledger Entries.
 * @description Charges and payments are never edited or deleted. Cancelling one adds a second
 * entry with the opposite amount, whose id is derived from the original.
 */

const PREFIX = 'cancel:'

/** Id of the entry that cancels `id`. Deriving it means an entry can only be cancelled once. */
export const cancellationId = (id: string) => `${PREFIX}${id}`

/** Hides the offsetting entries and marks the entries they cancel. */
export function markCancelled<T extends { id: string }>(
  entries: T[],
): (T & { cancelled: boolean })[] {
  const ids = new Set(entries.map((entry) => entry.id))
  return entries
    .filter((entry) => !entry.id.startsWith(PREFIX))
    .map((entry) => ({
      ...entry,
      cancelled: ids.has(cancellationId(entry.id)),
    }))
}
