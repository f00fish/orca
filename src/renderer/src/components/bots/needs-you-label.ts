import type { Translate } from '@/i18n/use-translate'

/** How many wait, capped as the Activity count is, so a busy bot keeps room for its name. */
export const needsYouCountText = (count: number): string => (count > 99 ? '99+' : String(count))

/** What a needs-you mark says, seen or spoken: one fixed phrase, then how many past the first. */
export function needsYouLabel(t: Translate, count: number): string {
  const label = t('sidebar.cardSlot.needsYou', 'Needs you')
  return count > 1 ? `${label} ${needsYouCountText(count)}` : label
}
