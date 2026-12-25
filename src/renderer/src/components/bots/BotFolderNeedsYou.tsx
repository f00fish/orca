import { useRef, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { needsYouLabel } from './needs-you-label'
import { BotNeedsYouBadge } from './BotNeedsYouBadge'
import { useFolderAttention, type BotAskCounts, type FolderReview } from './bot-folder-attention'
import type { BotSidebarSelectionEntry as Entry } from './use-bot-sidebar-selection'

/** How many decisions wait on the owner; pressing it opens the next one. A narrow header keeps only the number. */
export function BotFolderNeedsYou({
  name,
  members,
  permissions,
  onReview,
  pinned = false
}: {
  /** The folder, or Pinned, for the button's spoken name. */
  name: string
  /** Those whose decisions no separate pinned row shows. */
  members: Entry[]
  permissions: BotAskCounts
  onReview: (review: FolderReview, pinned?: boolean) => void
  pinned?: boolean
}) {
  const t = useTranslate()
  const labelRef = useRef<HTMLSpanElement>(null)
  const [tipOpen, setTipOpen] = useState(false)
  const { count, waiting } = useFolderAttention(members, permissions, pinned)
  if (!count) {
    return null
  }
  const label = needsYouLabel(t, count)
  return (
    // Only names the control where its label is hidden.
    <Tooltip
      open={tipOpen}
      onOpenChange={(open) => setTipOpen(open && (labelRef.current?.offsetWidth ?? 0) <= 1)}
    >
      {/* Its name already says it. */}
      <TooltipTrigger asChild aria-describedby={undefined}>
        <button
          type="button"
          aria-label={`${name} · ${label}`}
          className="-mx-1.5 flex h-6 min-w-0 shrink-0 cursor-pointer items-center rounded-md px-1.5 hover:bg-agent-question/12 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onReview(waiting(), pinned)
          }}
        >
          <BotNeedsYouBadge count={count} labelRef={labelRef} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
