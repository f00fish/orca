// Throwaway evidence for one pull request; lives only on a temporary branch. All data is invented.
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady,
  waitForStartupWorktreeRefresh
} from '../desktop/renderer-probes/store'

const BOT_ID = 'example-bot'
const DRAFT = 'Example draft text'

type Mark = { seen?: number; cleared?: number; unread?: number }
type HostStub = {
  open: number[]
  baseTime: number
  itemsSeen: number
  marks: Record<string, Mark>
  calls: Record<string, number>
}

declare global {
  var __activityEvidenceHost: HostStub | undefined
}

const titleOf = (number: number): string => `Example item ${String(number).padStart(3, '0')}`

/** Answers only one invented bot's list and question calls; every other call reaches the real host. */
async function installHostStub(
  app: ElectronApplication,
  count: number,
  baseTime: number
): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, seed) => {
      const host: HostStub = {
        open: Array.from({ length: seed.count }, (_, index) => index + 1),
        baseTime: seed.baseTime,
        itemsSeen: 0,
        marks: {},
        calls: {}
      }
      globalThis.__activityEvidenceHost = host
      type Invoke = (event: Electron.IpcMainInvokeEvent, ...args: unknown[]) => unknown
      const isRecord = (value: unknown): value is Record<string, unknown> =>
        Boolean(value && typeof value === 'object')
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Electron stores ipcMain.handle callbacks in _invokeHandlers on ipcMain.
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Invoke> })
        ._invokeHandlers
      const original = handlers.get('runtime:call')
      if (!original) {
        throw new Error('runtime:call is not registered')
      }
      // Lower numbers are newer, so the list reads 1, 2, 3 from the top.
      const eventOf = (number: number): number => 5000 - number
      const newest = (): number => Math.max(0, ...host.open.map(eventOf))
      const itemOf = (number: number): Record<string, unknown> => {
        const at = host.baseTime - number * 60_000
        const label = String(number).padStart(3, '0')
        return {
          uid: `example-uid-${label}`,
          number,
          owner: { botId: seed.botId, name: 'Example bot' },
          title: `Example item ${label}`,
          description: null,
          doneMeans: null,
          status: 'needs_you',
          chat: { id: 'example-chat', kind: 'home', title: 'Home Chat' },
          madeBy: null,
          question: {
            eventId: `e${eventOf(number)}`,
            text: `Which sample option for ${label}?`,
            gist: `Which sample option for ${label}?`
          },
          closeNote: null,
          wait: null,
          links: [],
          version: 1,
          lastEventId: `e${eventOf(number)}`,
          othersLastEventId: `e${eventOf(number)}`,
          snoozedUntil: null,
          lastActivityAt: at,
          createdAt: at,
          updatedAt: at,
          closedAt: null
        }
      }
      const bot = (): Record<string, unknown> => ({
        id: seed.botId,
        name: 'Example bot',
        folder: 'example-bot',
        folderWorkspaceId: 'example-bot-home',
        agent: 'claude',
        avatar: 'mascot:G1',
        paused: false,
        notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
        members: [],
        slack: null,
        linear: null,
        github: null,
        chatSessionId: null,
        itemsSeen: host.itemsSeen,
        itemActivityMarks: { ...host.marks },
        createdAt: 1,
        updatedAt: 1
      })
      const answer = (method: string, params: Record<string, unknown>): unknown => {
        switch (method) {
          case 'bots.items.owner.list': {
            const uids = Array.isArray(params.uids) ? params.uids : null
            const items = host.open.map(itemOf)
            return {
              items: uids ? items.filter((item) => uids.includes(item.uid)) : items,
              counts: { needs_you: host.open.length },
              seenEventId: `e${host.itemsSeen}`
            }
          }
          case 'bots.items.owner.show': {
            const number = Number(/(\d+)$/.exec(String(params.item))?.[1])
            return {
              item: host.open.includes(number)
                ? itemOf(number)
                : { ...itemOf(number), status: 'done', closedAt: Date.now() },
              events: []
            }
          }
          case 'bots.items.owner.opened': {
            const asked = Number(/(\d+)$/.exec(String(params.seenEventId ?? ''))?.[1] ?? newest())
            host.itemsSeen = Math.max(host.itemsSeen, Math.min(asked, newest()))
            return { seenEventId: `e${host.itemsSeen}` }
          }
          case 'bots.items.owner.mark': {
            for (const [uid, mark] of Object.entries(isRecord(params.marks) ? params.marks : {})) {
              if (isRecord(mark)) {
                host.marks[uid] = { ...mark }
              } else {
                delete host.marks[uid]
              }
            }
            return { marks: { ...host.marks } }
          }
          default:
            return undefined
        }
      }
      ipcMain.removeHandler('runtime:call')
      ipcMain.handle('runtime:call', async (event, request: unknown) => {
        const method = isRecord(request) ? String(request.method) : ''
        const params = isRecord(request) && isRecord(request.params) ? request.params : {}
        if (params.botId === seed.botId) {
          host.calls[method] = (host.calls[method] ?? 0) + 1
          const result = answer(method, params)
          if (result !== undefined) {
            return { id: 'example', ok: true, result }
          }
        }
        const reply = await original(event, request)
        if (method !== 'bots.list' || !isRecord(reply) || !isRecord(reply.result)) {
          return reply
        }
        host.calls[method] = (host.calls[method] ?? 0) + 1
        const listed = reply.result
        const record = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {})
        return {
          ...reply,
          result: {
            ...listed,
            bots: [...(Array.isArray(listed.bots) ? listed.bots : []), bot()],
            needsYou: { ...record(listed.needsYou), [seed.botId]: host.open.length },
            needsYouOthersLast: { ...record(listed.needsYouOthersLast), [seed.botId]: newest() },
            needsYouAt: Date.now()
          }
        }
      })
    },
    { count, baseTime, botId: BOT_ID }
  )
}

/** Changes which invented questions wait, then sends the notice a real host sends. */
async function setOpenItems(app: ElectronApplication, page: Page, open: number[]): Promise<void> {
  await app.evaluate((_electron, numbers) => {
    globalThis.__activityEvidenceHost!.open = numbers
  }, open)
  await notify(page)
}

async function notify(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('orca:bots-changed', { detail: { hostId: 'local' } }))
  })
}

const readCalls = (app: ElectronApplication): Promise<Record<string, number>> =>
  app.evaluate(() => ({ ...globalThis.__activityEvidenceHost!.calls }))

const scroller = (page: Page): Locator => page.locator('[data-activity-inbox-scroll]')
const rows = (page: Page): Locator => scroller(page).locator('[data-activity-inbox-key]')
const row = (page: Page, number: number): Locator => rows(page).filter({ hasText: titleOf(number) })
const button = (target: Locator): Locator => target.locator('[data-activity-inbox-row-button]')
const reply = (page: Page, number: number): Locator =>
  page.getByRole('dialog', { name: titleOf(number), exact: true })
const unreads = (page: Page): Locator => page.getByRole('button', { name: 'Unreads', exact: true })

async function shownNumbers(page: Page): Promise<number[]> {
  const texts = await rows(page).allInnerTexts()
  return texts.map((text) => Number(/Example item (\d+)/.exec(text)?.[1] ?? Number.NaN))
}

const expectShown = (page: Page, numbers: number[]): Promise<void> =>
  expect.poll(() => shownNumbers(page)).toEqual(numbers)

async function expectSelectedAndRead(page: Page, number: number): Promise<void> {
  await expect(row(page, number)).toBeVisible()
  await expect(button(row(page, number))).toHaveAttribute('aria-current', 'true')
  await expect(row(page, number).getByText('Read', { exact: true })).toBeAttached()
  await expect(scroller(page).locator('[aria-current="true"]')).toHaveCount(1)
}

async function openInbox(
  app: ElectronApplication,
  page: Page,
  count: number,
  baseTime = Date.now()
): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 })
  await waitForSessionReady(page)
  await waitForStartupWorktreeRefresh(page)
  await waitForActiveWorktree(page)
  await installHostStub(app, count, baseTime)
  await page.evaluate(async () => {
    const state = window.__store!.getState()
    await state.updateSettings({
      experimentalActivityCenter: true,
      experimentalAppRail: true,
      botsEnabled: true
    })
    state.setSidebarOpen(true)
    state.setAgentsReadFilter('unread')
    state.setSidebarBody('agents')
  })
  await expect(async () => {
    await notify(page)
    await expect(row(page, 1)).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 30_000 })
  await expect(unreads(page)).toHaveAttribute('aria-pressed', 'true')
}

async function openAndClose(page: Page, number: number): Promise<void> {
  await button(row(page, number)).click()
  await expect(reply(page, number)).toBeVisible()
  await reply(page, number).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(reply(page, number)).toBeHidden()
}

/** Scrolls by steps until the row is mounted, then to the middle of the list. */
async function scrollTo(page: Page, target: Locator): Promise<void> {
  await scroller(page).evaluate((element) => {
    element.scrollTop = 0
  })
  await expect(async () => {
    if ((await target.count()) === 0) {
      await scroller(page).evaluate((element) => {
        element.scrollTop += element.clientHeight / 2
      })
    }
    await expect(target).toHaveCount(1, { timeout: 200 })
  }).toPass({ timeout: 30_000, intervals: [50] })
  await target.evaluate((element) => element.scrollIntoView({ block: 'center' }))
}

/** How far the row reaches outside the visible list, in pixels: 0 when it is fully shown. */
const clippedBy = (target: Locator): Promise<number> =>
  target.evaluate((element) => {
    const list = element.closest('[data-activity-inbox-scroll]')!.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    return Math.round(Math.max(0, list.top - box.top, box.bottom - list.bottom))
  })

test.describe('Activity keeps the selected row under Unreads', () => {
  test('click: the opened row stays after its reply closes and leaves when the next one opens', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await expectShown(page, [1, 2, 3, 4, 5])

    await button(row(page, 2)).click()
    await expect(reply(page, 2)).toBeVisible()
    await expectSelectedAndRead(page, 2)
    await reply(page, 2).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(reply(page, 2)).toBeHidden()
    await expectSelectedAndRead(page, 2)
    await expect(button(row(page, 2))).toBeFocused()
    await expectShown(page, [1, 2, 3, 4, 5])

    await button(row(page, 3)).click()
    await expect(reply(page, 3)).toBeVisible()
    await expectShown(page, [1, 3, 4, 5])
    await page.keyboard.press('Escape')
    await expect(reply(page, 3)).toBeHidden()
    await expectSelectedAndRead(page, 3)
    await expect(button(row(page, 3))).toBeFocused()

    for (const [number, left] of [
      [4, [1, 4, 5]],
      [5, [1, 5]],
      [1, [1]]
    ] as const) {
      await openAndClose(page, number)
      await expectShown(page, [...left])
    }
    await expectSelectedAndRead(page, 1)

    await page.waitForTimeout(1_500)
    const before = await readCalls(app)
    await page.waitForTimeout(3_000)
    expect(await readCalls(app), 'a kept row must not poll its host').toEqual(before)
    await expectSelectedAndRead(page, 1)
    console.log(`[evidence] host calls for the click journey: ${JSON.stringify(before)}`)
  })

  test('keyboard: arrows, Enter, Escape and U follow the same rule', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await button(row(page, 1)).focus()
    await page.keyboard.press('Enter')
    await expect(reply(page, 1)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(reply(page, 1)).toBeHidden()
    await expect(button(row(page, 1))).toBeFocused()
    await expectSelectedAndRead(page, 1)

    await page.keyboard.press('ArrowDown')
    await expect(button(row(page, 2))).toBeFocused()
    await expectShown(page, [1, 2, 3, 4, 5])
    await page.keyboard.press('Enter')
    await expect(reply(page, 2)).toBeVisible()
    await expectShown(page, [2, 3, 4, 5])
    await page.keyboard.press('Escape')
    await expect(button(row(page, 2))).toBeFocused()

    await page.keyboard.press('u')
    await expect(row(page, 2).getByText('Unread', { exact: true })).toBeAttached()
    await page.keyboard.press('u')
    await expectSelectedAndRead(page, 2)
    await expect(button(row(page, 2))).toBeFocused()

    await page.keyboard.press('j')
    await expect(button(row(page, 3))).toBeFocused()
    await page.keyboard.press('u')
    await expectShown(page, [2, 4, 5])
    await expect(button(row(page, 4))).toBeFocused()
    await expectSelectedAndRead(page, 2)
  })

  test('double click: the second press never opens the row that moves under the pointer', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await openAndClose(page, 1)
    await expectShown(page, [1, 2, 3, 4, 5])

    await button(row(page, 3)).dblclick()
    await expect(reply(page, 3)).toBeVisible()
    await expectShown(page, [2, 3, 4, 5])
    await expectSelectedAndRead(page, 3)
    await expect(row(page, 4).getByText('Unread', { exact: true })).toBeAttached()

    // Again with the reply still open.
    await button(row(page, 4)).dblclick()
    await expect(reply(page, 4)).toBeVisible()
    await expectShown(page, [2, 4, 5])
    await expectSelectedAndRead(page, 4)
    await expect(row(page, 5).getByText('Unread', { exact: true })).toBeAttached()
  })

  test('filters: status, search and Unreads hide or show the kept row without losing it', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await openAndClose(page, 2)

    await page.getByRole('button', { name: 'Filter by status', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Done', exact: true }).click()
    await expect(rows(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Filter: Done', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Needs you', exact: true }).click()
    await expectShown(page, [1, 2, 3, 4, 5])
    await expectSelectedAndRead(page, 2)
    await page.getByRole('button', { name: 'Filter: Needs you', exact: true }).click()
    await page.getByRole('menuitem', { name: 'All statuses', exact: true }).click()

    await unreads(page).click()
    await expect(unreads(page)).toHaveAttribute('aria-pressed', 'false')
    await expectShown(page, [1, 2, 3, 4, 5])
    await expectSelectedAndRead(page, 2)
    await openAndClose(page, 4)
    await expectShown(page, [1, 2, 3, 4, 5])
    await unreads(page).click()
    await expect(unreads(page)).toHaveAttribute('aria-pressed', 'true')
    await expectShown(page, [1, 3, 4, 5])
    await expectSelectedAndRead(page, 4)
  })

  test('host changes: answered elsewhere and new activity leave the kept row in place', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await openAndClose(page, 2)
    await setOpenItems(app, page, [1, 3, 4, 5])
    await expect(row(page, 2).getByText('No longer needs you')).toBeVisible()
    await expectShown(page, [1, 2, 3, 4, 5])
    await expectSelectedAndRead(page, 2)
    await setOpenItems(app, page, [1, 3, 4, 5, 6])
    await expectShown(page, [1, 2, 3, 4, 5, 6])
    await openAndClose(page, 3)
    await expectShown(page, [1, 3, 4, 5, 6])
  })

  test('draft: typed text survives close, reopen, and other rows changing', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 5)
    await button(row(page, 2)).click()
    const comment = reply(page, 2).getByRole('textbox', { name: 'Comment' })
    await comment.click()
    await page.keyboard.type(DRAFT)
    await expect(comment).toContainText(DRAFT)

    await setOpenItems(app, page, [1, 2, 3, 4, 5, 6])
    await expectShown(page, [1, 2, 3, 4, 5, 6])
    await expect(comment).toContainText(DRAFT)

    await reply(page, 2).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(reply(page, 2)).toBeHidden()
    await expectSelectedAndRead(page, 2)
    await button(row(page, 2)).click()
    await expect(reply(page, 2).getByRole('textbox', { name: 'Comment' })).toContainText(DRAFT)

    await button(row(page, 3)).click()
    await expect(reply(page, 3)).toBeVisible()
    await expect(reply(page, 3).getByRole('textbox', { name: 'Comment' })).not.toContainText(DRAFT)
    await expectShown(page, [1, 3, 4, 5, 6])
  })

  test('long list: the kept row holds its place when 60 rows are windowed', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 60)
    await expect(scroller(page).locator('[data-testid="virtualized-list"]')).toBeVisible()
    expect(await rows(page).count(), 'only part of the list is mounted').toBeLessThan(60)

    await scrollTo(page, row(page, 30))
    await openAndClose(page, 30)
    await expectSelectedAndRead(page, 30)
    await expect.poll(() => clippedBy(row(page, 30))).toBe(0)

    await scrollTo(page, row(page, 55))
    await scrollTo(page, row(page, 30))
    await expectSelectedAndRead(page, 30)

    await button(row(page, 31)).click()
    await expect(reply(page, 31)).toBeVisible()
    await expect(row(page, 30)).toHaveCount(0)
    await expectSelectedAndRead(page, 31)
    await expect.poll(() => clippedBy(row(page, 31))).toBe(0)

    // Scrolled away with its reply open, closing returns to the row.
    await scroller(page).evaluate((element) => {
      element.scrollTop = 0
    })
    await expect(row(page, 1)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(reply(page, 31)).toBeHidden()
    await expect(button(row(page, 31))).toBeFocused()
    await expect.poll(() => clippedBy(row(page, 31))).toBe(0)
    await expectSelectedAndRead(page, 31)
  })
})

const activePaneKey = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const tabId = window.__store!.getState().activeTabId
    const manager = tabId ? window.__paneManagers?.get(tabId) : undefined
    const pane = manager?.getActivePane()
    return tabId && manager && pane ? `${tabId}:${manager.getLeafId(pane.id)}` : null
  })

/** Two finished example agents. Both finish only once a third, empty tab shows, so neither is read by being on screen. */
async function seedAgents(page: Page): Promise<void> {
  await ensureTerminalVisible(page)
  const paneKeys: string[] = []
  for (let index = 0; index < 3; index += 1) {
    await expect
      .poll(
        async () => {
          const key = await activePaneKey(page)
          return key !== null && !paneKeys.includes(key)
        },
        { timeout: 30_000 }
      )
      .toBe(true)
    paneKeys.push((await activePaneKey(page))!)
    if (index < 2) {
      await page.evaluate(() => {
        const state = window.__store!.getState()
        state.setActiveTab(state.createTab(state.activeWorktreeId!).id)
      })
    }
  }
  await page.waitForTimeout(1_000)
  await page.evaluate(
    (agents) => {
      const state = window.__store!.getState()
      for (const [paneKey, prompt] of agents) {
        state.setAgentStatus(
          paneKey,
          { state: 'done', prompt, agentType: 'codex' },
          'Codex',
          undefined,
          { worktreeId: state.activeWorktreeId! }
        )
      }
    },
    [
      [paneKeys[0]!, 'Example agent A'],
      [paneKeys[1]!, 'Example agent B']
    ] as const
  )
}

/** Clicks `target` as the top visible row while the kept row 10 is scrolled out above, and reports where it lands. */
async function openAtTopOfLongList(page: Page, target: Locator, label: string): Promise<number> {
  await scrollTo(page, row(page, 10))
  await openAndClose(page, 10)
  await scrollTo(page, target)
  await target.evaluate((element) => element.scrollIntoView({ block: 'start' }))
  await expect.poll(() => clippedBy(target)).toBeLessThanOrEqual(1)
  const read = (): Promise<{ scrollTop: number; top: number; height: number }> =>
    target.evaluate((element) => {
      const list = element.closest('[data-activity-inbox-scroll]')!
      const box = element.getBoundingClientRect()
      return {
        scrollTop: Math.round(list.scrollTop),
        top: Math.round(box.top - list.getBoundingClientRect().top),
        height: Math.round(box.height)
      }
    })
  const before = await read()
  await button(target).click()
  await expect(button(target)).toHaveAttribute('aria-current', 'true')
  await page.waitForTimeout(1_000)
  const after = await read()
  const clipped = await clippedBy(target)
  console.log(
    `[evidence] ${label} at the top of a long list: ${JSON.stringify({ before, after, clipped })}`
  )
  return clipped
}

test.describe('Activity agent rows under Unreads', () => {
  test('agents: a finished agent stays selected until another row opens', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 3)
    await seedAgents(page)
    const agentA = rows(page).filter({ hasText: 'Example agent A' })
    const agentB = rows(page).filter({ hasText: 'Example agent B' })
    await expect(agentA).toBeVisible()
    await expect(agentB).toBeVisible()
    await button(agentA).click()
    await expect(agentA.getByText('Read', { exact: true })).toBeAttached()
    await expect(button(agentA)).toHaveAttribute('aria-current', 'true')
    await page.waitForTimeout(1_000)
    await expect(agentA).toBeVisible()
    await button(agentB).click()
    await expect(agentA).toHaveCount(0)
    await expect(button(agentB)).toHaveAttribute('aria-current', 'true')
    await openAndClose(page, 1)
    await expect(agentB).toHaveCount(0)
    await expectShown(page, [1, 2, 3])
  })

  test('agents in a long list: the clicked top row stays in view as the earlier row leaves', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    // Questions 1 to 30 are dated ahead, so the finished agents sort into the middle of 60 rows.
    await openInbox(app, page, 60, Date.now() + 30.5 * 60_000)
    await seedAgents(page)
    const agent = rows(page).filter({ hasText: 'Example agent B' })
    const clipped = await openAtTopOfLongList(page, agent, 'agent row')
    expect(clipped, 'the clicked agent row must stay in view').toBeLessThanOrEqual(1)
  })

  test('questions in a long list: the clicked top row stays in view as the earlier row leaves', async ({
    orcaPage: page,
    electronApp: app
  }) => {
    await openInbox(app, page, 60)
    const clipped = await openAtTopOfLongList(page, row(page, 40), 'question row')
    expect(clipped, 'the clicked question row must stay in view').toBeLessThanOrEqual(1)
  })
})
