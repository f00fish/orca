import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { needsYouLabel } from './needs-you-label'

/** Longer labels than this leave a bot's name no room until the list is wider. */
const SHORT_LABEL_LENGTH = 14

/** What waits on the owner, at a Bots sidebar row's end. A narrow list keeps a dot and the number, at
 *  one width for every row, set by how long the language's label is. */
export function BotNeedsYouBadge({
  count,
  labelRef
}: {
  count: number
  /** The words, which a narrow list hides. */
  labelRef?: React.Ref<HTMLSpanElement>
}): React.JSX.Element {
  const t = useTranslate()
  const short = needsYouLabel(t, 99).length <= SHORT_LABEL_LENGTH
  return (
    <span className="flex min-w-0 items-center text-2xs leading-4 font-medium text-agent-question-text tabular-nums">
      <span
        ref={labelRef}
        className={cn(
          'truncate',
          short ? '@max-[14rem]/bot-list:sr-only' : '@max-[17rem]/bot-list:sr-only'
        )}
      >
        {needsYouLabel(t, count)}
      </span>
      <span
        aria-hidden
        className={cn(
          'hidden items-center gap-1',
          short ? '@max-[14rem]/bot-list:flex' : '@max-[17rem]/bot-list:flex'
        )}
      >
        <span className="size-1.5 rounded-full bg-agent-question" />
        {count}
      </span>
    </span>
  )
}
