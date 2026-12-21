import { House } from 'lucide-react'
import { cn } from '#/lib/utils'

/** App logo tile and name. The green pip marks the service as live. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 text-sm font-semibold',
        className,
      )}
    >
      <span className="relative flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <House className="size-4" aria-hidden="true" />
        <span className="absolute -end-0.5 -top-0.5 flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500 ring-2 ring-background" />
        </span>
      </span>
      <span>Ghar Bhandaa</span>
    </span>
  )
}
