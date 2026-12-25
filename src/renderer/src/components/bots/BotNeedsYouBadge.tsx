import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { needsYouLabel } from './needs-you-label'

/** How many wait on the owner, in the time's place of a Bots sidebar row. A number alone, so it fits
 *  every width and language; a bot's hover card and a folder's tooltip say what it counts. */
export function BotNeedsYouBadge({ count }: { count: number }): React.JSX.Element {
  const t = useTranslate()
  return (
    // Part grey, so several waiting rows stay quieter than their names.
    <span className="flex shrink-0 items-center gap-1 text-2xs leading-4 font-medium text-[color-mix(in_srgb,var(--agent-question-text)_65%,var(--muted-foreground))] tabular-nums">
      <span aria-hidden className="size-1.25 rounded-full bg-current" />
      <span aria-hidden>{count > 999 ? '999+' : count}</span>
      <span className="sr-only">{needsYouLabel(t, count)}</span>
    </span>
  )
}
