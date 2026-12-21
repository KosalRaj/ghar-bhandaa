/**
 * @file Shared building blocks for the landlord portal's list pages.
 * @description Page heading, status badge, and a searchable, paginated table frame
 * composed from the coss CardFrame and InputGroup particles.
 */

import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  CardFrame,
  CardFrameDescription,
  CardFrameFooter,
  CardFrameHeader,
  CardFrameTitle,
} from '#/components/ui/card'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#/components/ui/input-group'
import { cn } from '#/lib/utils'

const PAGE_SIZE = 10

/** Page title, supporting text, and primary action. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

const STATUS_DOT: Record<string, string> = {
  paid: 'bg-success',
  active: 'bg-success',
  confirmed: 'bg-success',
  partial: 'bg-warning',
  pending_verification: 'bg-warning',
  overdue: 'bg-destructive',
  rejected: 'bg-destructive',
  failed: 'bg-destructive',
}

/** Outline badge with a colored dot. Unknown statuses get a neutral dot. */
export function StatusBadge({
  status,
  size,
}: {
  status: string
  size?: 'default' | 'lg'
}) {
  return (
    <Badge variant="outline" size={size} className="gap-1.5 px-1.5 capitalize">
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full',
          STATUS_DOT[status] ?? 'bg-muted-foreground/64',
        )}
      />
      {status.replaceAll('_', ' ')}
    </Badge>
  )
}

/** Client-side search and pagination over an already loaded list. */
export function useRegistry<T>(items: T[], toText: (item: T) => string) {
  const [query, setQueryState] = useState('')
  const [requestedPage, setPage] = useState(0)

  const needle = query.trim().toLowerCase()
  const matches = needle
    ? items.filter((item) => toText(item).toLowerCase().includes(needle))
    : items
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  // Clamp, because filtering can shrink the list below the requested page.
  const page = Math.min(requestedPage, pageCount - 1)
  const start = page * PAGE_SIZE

  return {
    query,
    setQuery: (value: string) => {
      setQueryState(value)
      setPage(0)
    },
    page,
    setPage,
    pageCount,
    start,
    total: matches.length,
    rows: matches.slice(start, start + PAGE_SIZE),
  }
}

/** Framed list with a title, search box, optional filters, and a pager. */
export function RegistryFrame({
  title,
  description,
  searchPlaceholder,
  registry,
  filters,
  empty,
  children,
}: {
  title: string
  description: string
  searchPlaceholder: string
  registry: Omit<ReturnType<typeof useRegistry>, 'rows'>
  filters?: ReactNode
  /** Shown instead of the table when nothing matches and no search is active. */
  empty: ReactNode
  children: ReactNode
}) {
  const { query, setQuery, page, setPage, pageCount, start, total } = registry
  const searching = query.trim() !== ''

  return (
    <CardFrame className="w-full">
      <CardFrameHeader>
        <CardFrameTitle render={<h2>{title}</h2>} />
        <CardFrameDescription>{description}</CardFrameDescription>
      </CardFrameHeader>

      <div className="relative flex flex-col gap-3 px-6 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <InputGroup className="w-full bg-background lg:max-w-xs">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
        {filters && <div className="max-w-full overflow-x-auto">{filters}</div>}
      </div>

      {total > 0 ? (
        children
      ) : (
        <div className="relative rounded-b-2xl border-t bg-card">
          {searching ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              No results for “{query.trim()}”.
            </p>
          ) : (
            empty
          )}
        </div>
      )}

      {total > 0 && (
        <CardFrameFooter className="relative flex items-center justify-between gap-4 py-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, total)} of {total}
          </p>
          {pageCount > 1 && (
            <nav aria-label="Pagination" className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pageCount - 1}
                onClick={() => setPage(page + 1)}
              >
                Next
                <ChevronRight aria-hidden="true" />
              </Button>
            </nav>
          )}
        </CardFrameFooter>
      )}
    </CardFrame>
  )
}
