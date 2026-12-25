import { useRef, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { needsYouLabel } from './needs-you-label'
import { BotNeedsYouBadge } from './BotNeedsYouBadge'

/** How many decisions wait on the owner; pressing it opens the next one. */
export function BotFolderNeedsYou({
  name,
  count,
  onPress
}: {
  /** The folder, or Pinned, for the button's spoken name. */
  name: string
  count: number
  onPress: () => void
}) {
  const t = useTranslate()
  const labelRef = useRef<HTMLSpanElement>(null)
  const [tipOpen, setTipOpen] = useState(false)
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
          className="-mx-1.5 -my-0.5 flex h-6 min-w-0 shrink-0 cursor-pointer items-center rounded-md px-1.5 hover:bg-agent-question/12 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onPress()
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
