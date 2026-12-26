import type { Page } from '@playwright/test'
import { analyticsEvents, expect, legacyBooks, mockAnalytics, origin, seedBooks, signInWithGoogle, test } from './fixtures.ts'

async function setTimerTime(page: Page, time: number) {
  // Advance the timer's wall clock while keeping browser animation timing real.
  await page.clock.setFixedTime(time)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

test('switches routes and goes back without reloading the document', async ({ page }) => {
  const documents: string[] = []
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(request.url())
  })
  await page.goto('/')
  const navigation = page.getByRole('navigation', { name: 'Main' })
  await expect(navigation.getByRole('link', { name: 'Reading Room' })).toHaveAttribute('aria-current', 'page')
  await expect(navigation.getByRole('link', { name: 'My Bookshelf' })).toHaveCSS('text-decoration-line', 'none')
  const stylesheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  expect(stylesheets.length).toBeGreaterThan(0)
  expect(stylesheets.every((href) => /assets\/.+-[\w-]+\.css$/.test(href ?? ''))).toBe(true)
  await navigation.getByRole('link', { name: 'My Bookshelf' }).click()
  await expect(page).toHaveURL(origin + '/bookshelf')
  await expect(navigation.getByRole('link', { name: 'My Bookshelf' })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('body')).toHaveClass('library-page')
  await expect(page).toHaveTitle('My Bookshelf | Cozy Reading Corner')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await navigation.getByRole('link', { name: 'Reading Room' }).click()
  await expect(page).toHaveURL(origin + '/')
  await expect(page).toHaveTitle('Reading Room | Cozy Reading Corner')
  await expect(page.locator('body')).not.toHaveClass('library-page')
  await page.goBack()
  await expect(navigation.getByRole('link', { name: 'My Bookshelf' })).toHaveAttribute('aria-current', 'page')
  expect(documents).toHaveLength(1)
})

test('sets a reading duration with the minute controls or a custom value', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Find your book, set the timer, and let the world fade away.', level: 1 }),
  ).toBeVisible()
  const minutes = page.getByRole('spinbutton', { name: 'Reading timer in minutes' })
  const shorter = page.getByRole('button', { name: 'Decrease by 5 minutes' })
  const longer = page.getByRole('button', { name: 'Increase by 5 minutes' })
  await expect(minutes).toHaveValue('25')
  await longer.click()
  await expect(minutes).toHaveValue('30')
  await minutes.fill('4')
  await shorter.click()
  await expect(minutes).toHaveValue('1')
  await expect(shorter).toBeDisabled()
  await minutes.fill('179')
  await longer.click()
  await expect(minutes).toHaveValue('180')
  await expect(longer).toBeDisabled()
  await minutes.fill('18')
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.locator('#reading-session-time-value')).toHaveText('18:00')
})

test('keeps old links and refreshable book routes working', async ({ page }) => {
  await seedBooks(page)
  await page.goto('/bookshelf.html?book=reading')
  await expect(page).toHaveURL(/\/bookshelf\?book=reading$/)
  await expect(page.getByRole('dialog', { name: 'The Lantern Room' })).toBeVisible()
  await page.reload()
  const details = page.getByRole('dialog', { name: 'The Lantern Room' })
  await expect(details.getByLabel('Current page')).toHaveValue('47')
  await details.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page).toHaveURL(/\/bookshelf$/)

  await page.goto('/')
  await page.goto('/#/bookshelf?book=reading')
  await expect(page).toHaveURL(origin + '/bookshelf?book=reading')
  await expect(details).toBeVisible()

  await page.goto('/index.html?book=later#reading-timer')
  await expect(page).toHaveURL(/\/\?book=later#reading-timer$/)
  await expect(page.getByRole('link', { name: 'Reading Winter Atlas' })).toBeVisible()
  await expect(page.getByText('Start at page 1')).toBeVisible()
  await page.getByRole('link', { name: 'Reading Winter Atlas' }).click()
  await expect(page).toHaveURL(/\/bookshelf\?book=later$/)
  const winter = page.getByRole('dialog', { name: 'Winter Atlas' })
  await winter.getByRole('link', { name: 'Start reading', exact: true }).click()
  await expect(page).toHaveURL(/\/\?book=later#reading-timer$/)
  await expect(page.getByRole('link', { name: 'Reading Winter Atlas' })).toBeVisible()
  await page.goBack()
  await expect(winter).toBeVisible()
})

test('the reading avatar holds the selected book without changing the room mood', async ({ page }) => {
  await seedBooks(page, [
    {
      id: 'reading',
      title: 'The Lantern Room',
      shelf: 'next',
      status: 'reading',
      totalPages: 80,
      page: 47,
      cover: 420,
    },
  ])
  await page.context().route('https://covers.openlibrary.org/b/id/420-S.jpg?default=false', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="teal"/></svg>',
    }),
  )
  await page.goto('/')
  await expect(page.locator('.reading-avatar')).toHaveCount(0)
  const start = page.getByRole('button', { name: 'Start reading', exact: true })
  const session = page.getByRole('dialog', { name: 'Reading timer' })
  await start.click()
  await expect(session.locator('.reading-avatar-art')).toBeVisible()
  await expect(session.locator('.reading-avatar-art')).toHaveJSProperty('naturalWidth', 700)
  await expect(session.locator('.reading-avatar-cover')).toHaveCount(0)
  await expect(session.locator('.reading-bookmark')).toHaveCount(0)
  await session.getByRole('button', { name: 'End session' }).click()
  await expect(start).toBeFocused()

  await page.locator('label[for="mood-woodland"]').click()
  await page.getByRole('combobox', { name: 'Book for this session' }).selectOption('reading')
  await expect(page.getByText('Page 47 of 80', { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Match book cover' })).toHaveCount(0)
  await start.click()
  await expect(session.getByText('The Lantern Room', { exact: true })).toBeVisible()
  await expect(session.getByText('Page 47 of 80', { exact: true })).toBeInViewport()
  expect(await session.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await expect(session.locator('#reading-session-mood')).toHaveText('✧ Woodland')
  await expect(session.locator('.reading-avatar-cover img')).toHaveAttribute('data-loaded', 'true')
})

test('Christmas carries the festive background and snow into the reading timer', async ({ page }) => {
  await page.goto('/')
  await page.locator('label[for="mood-christmas"]').click()
  await expect(page.getByRole('radio', { name: 'Christmas' })).toBeChecked()
  const scene = page.locator('.christmas-scene')
  await expect(scene).toHaveJSProperty('naturalWidth', 1536)
  await expect(scene).toHaveCSS('opacity', '1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'Start reading', exact: true }).click()
  const session = page.getByRole('dialog', { name: 'Reading timer' })
  await expect(session.locator('#reading-session-mood')).toContainText('Christmas')
  await expect(session.locator('.christmas-scene')).toHaveCSS('opacity', '1')
  await expect(session.locator('.reading-avatar-art')).toBeVisible()
  const snowflake = session.locator('.snowflake').first()
  await expect(snowflake).toHaveCSS('animation-play-state', 'running')
  await session.locator('label[for="session-pause-motion"]').click()
  await expect(snowflake).toHaveCSS('animation-play-state', 'paused')
})

test('pauses ambient motion and runs, pauses, resumes, chimes, and saves reading progress', async ({ page }) => {
  await seedBooks(page)
  await page.addInitScript(() => {
    const notes: number[] = []
    Object.defineProperty(window, 'testChimeNotes', { value: notes })
    class TestAudioContext {
      state = 'running'
      currentTime = 0
      destination = {}
      async resume() {
        this.state = 'running'
      }
      async close() {
        this.state = 'closed'
      }
      createOscillator() {
        const frequency = { value: 0 }
        return {
          frequency,
          connect() {},
          addEventListener() {},
          stop() {},
          start() {
            notes.push(frequency.value)
          },
        }
      }
      createGain() {
        return {
          connect() {},
          disconnect() {},
          gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        }
      }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: TestAudioContext })
  })
  const now = Date.now()
  await setTimerTime(page, now)
  await page.goto('/#/?book=reading#reading-timer')
  await expect(page).toHaveURL(origin + '/?book=reading#reading-timer')
  await expect(page.getByRole('link', { name: 'Reading The Lantern Room' })).toBeVisible()
  await page.locator('label[for="mood-woodland"]').click()
  await expect(page.locator('#mood-woodland')).toBeChecked()
  await page.locator('label[for="mood-rainy"]').click()
  await page.locator('label[for="pause-motion"]').click()
  await expect(page.locator('#pause-motion')).toBeChecked()
  await expect(page.locator('.rain-streak').first()).toHaveCSS('animation-play-state', 'paused')

  await page.getByRole('spinbutton', { name: 'Reading timer in minutes' }).fill('1')
  await page.getByRole('button', { name: 'Start reading', exact: true }).click()
  const session = page.getByRole('dialog', { name: 'Reading timer' })
  const clock = session.locator('#reading-session-time-value')
  await expect(session).toBeVisible()
  await expect(session.getByText('Rainy', { exact: false })).toBeVisible()
  await expect(session.getByRole('checkbox', { name: 'Pause background motion' })).toBeChecked()
  await expect(clock).toHaveText('01:00')
  await setTimerTime(page, now + 12_000)
  await expect(clock).toHaveText(/00:4[6-8]/)
  await session.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(session.getByText('Page 47 of 80', { exact: true })).toBeVisible()
  const pausedTime = await clock.textContent()
  await setTimerTime(page, now + 22_000)
  await expect(clock).toHaveText(pausedTime ?? '')
  await session.getByRole('button', { name: 'Resume' }).click()
  await setTimerTime(page, now + 82_000)
  await expect(session.getByRole('status').first()).toHaveText('Time’s up!')
  await expect(clock).toHaveText('00:00')
  await expect
    .poll(() => page.evaluate(() => (window as Window & { testChimeNotes?: number[] }).testChimeNotes))
    .toEqual([523.25, 659.25])
  await session.getByLabel('Current page').fill('56')
  await session.getByRole('button', { name: 'Save page' }).click()
  await expect(session.getByText('Saved page 56.')).toBeVisible()
  await session.getByRole('button', { name: 'Done' }).click()
  await expect(session).toBeHidden()
  await expect(page.getByRole('button', { name: 'Start reading' })).toBeFocused()
  await expect(page.getByText('Page 56 of 80', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Reading The Lantern Room' }).click()
  await expect(page).toHaveURL(/\/bookshelf\?book=reading$/)
  await expect(page.getByRole('dialog', { name: 'The Lantern Room' }).getByLabel('Current page')).toHaveValue('56')
})

test('offers the current read at timeout without a preselection and saves the last page', async ({ page }) => {
  await seedBooks(page)
  const now = Date.now()
  await setTimerTime(page, now)
  await page.goto('/')
  await expect(page.getByLabel('Book for this session')).toHaveValue('')
  await page.getByLabel('Reading timer in minutes').fill('1')
  await page.getByRole('button', { name: 'Start reading' }).click()
  await setTimerTime(page, now + 61_000)

  const dialog = page.getByRole('dialog', { name: 'Reading timer' })
  await expect(dialog.getByRole('heading', { name: 'Update progress' })).toBeVisible()
  await expect(dialog.getByText('The Lantern Room')).toBeVisible()
  await expect(dialog.getByText('Page 47 of 80')).toBeVisible()
  const currentPage = dialog.getByLabel('Current page')
  await expect(currentPage).toHaveValue('47')
  await expect(dialog.getByRole('button', { name: 'Save page' })).toBeInViewport()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await currentPage.fill('81')
  await dialog.getByRole('button', { name: 'Save page' }).click()
  expect(await currentPage.evaluate((input) => input.matches(':invalid'))).toBe(true)
  await currentPage.fill('80')
  await currentPage.press('Enter')
  await expect(dialog.getByText('Saved page 80. Moved to Read.')).toBeVisible()
  await expect(dialog.getByText('Page 80 of 80')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/bookshelf?book=reading')
  await page.reload()
  await expect(page.getByLabel('Reading status')).toHaveValue('read')
  await expect(page.getByLabel('Current page')).toHaveValue('80')
})

test('lets the reader choose between current books at timeout and end a selected book early', async ({ page }) => {
  await seedBooks(page, [legacyBooks[0], { ...legacyBooks[1], status: 'reading', page: 7 }])
  const now = Date.now()
  await setTimerTime(page, now)
  await page.goto('/')
  const select = page.getByLabel('Book for this session')
  await expect(select).toBeVisible()
  await page.getByLabel('Reading timer in minutes').fill('1')
  const start = page.getByRole('button', { name: 'Start reading' })
  await start.click()
  await setTimerTime(page, now + 61_000)
  const dialog = page.getByRole('dialog', { name: 'Reading timer' })
  await expect(dialog.getByLabel('Current page')).toHaveCount(0)
  await dialog.getByLabel('Book you read').selectOption('later')
  await expect(dialog.getByLabel('Current page')).toHaveValue('7')
  await dialog.getByLabel('Current page').fill('21')
  await dialog.getByRole('button', { name: 'Save page' }).click()
  await expect(dialog.getByText('Saved page 21.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done' }).click()

  await select.selectOption('later')
  await start.click()
  await expect(dialog.getByText('Page 21', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await select.selectOption('reading')
  await start.click()
  await dialog.getByRole('button', { name: 'Pause', exact: true }).click()
  await dialog.getByRole('button', { name: 'End session' }).click()
  await expect(dialog.getByText('Session ended')).toBeVisible()
  await expect(dialog.getByLabel('Current page')).toHaveValue('47')
  await dialog.getByLabel('Current page').fill('50')
  await dialog.getByRole('button', { name: 'Save page' }).click()
  await expect(dialog.getByText('Saved page 50.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(start).toBeFocused()
})

test('respects reduced motion and permits closing and starting another session', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.ambient-effects')).toBeHidden()
  await expect(page.locator('.route-content')).toHaveCSS('opacity', '1')
  await page.getByRole('spinbutton', { name: 'Reading timer in minutes' }).fill('65')
  await page.getByRole('button', { name: 'Start reading' }).click()
  const timer = page.getByRole('dialog', { name: 'Reading timer' })
  await expect(timer).toHaveCSS('opacity', '1')
  await expect(timer).toHaveCSS('transform', 'none')
  await expect(timer.locator('#reading-session-time-value')).toHaveText('1:05:00')
  await expect(timer.locator('.reading-digit-glyph')).toHaveCount(7)
  await timer.getByRole('button', { name: 'End session' }).click()
  await expect(timer).toBeHidden()
  await page.getByRole('spinbutton', { name: 'Reading timer in minutes' }).fill('2')
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(timer.locator('#reading-session-time-value')).toHaveText('02:00')
  await page.keyboard.press('Escape')
  await expect(timer).toBeHidden()
})

test('records timer events for signed-in and guest readers without double-counting', async ({ page }) => {
  await mockAnalytics(page)
  await signInWithGoogle(page)
  const now = Date.now()
  await setTimerTime(page, now)
  await page.getByRole('link', { name: 'Reading Room' }).click()
  await page.getByRole('spinbutton', { name: 'Reading timer in minutes' }).fill('1')
  await page.getByRole('button', { name: 'Start reading' }).click()
  await setTimerTime(page, now + 61_000)
  await expect(page.getByText('Time’s up!')).toBeVisible()
  await expect(page.getByLabel('Current page')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Done' })).toBeFocused()
  const timerEvents = async () =>
    (await analyticsEvents(page))
      .filter((event) => event.name.startsWith('reading_timer_'))
      .map((event) => [event.name, event.parameters.reader_mode])
  const signedIn = [
    ['reading_timer_started', 'account'],
    ['reading_timer_completed', 'account'],
  ]
  await expect.poll(timerEvents).toEqual(signedIn)
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible()
  await page.getByRole('button', { name: 'Start reading' }).click()
  await setTimerTime(page, now + 122_000)
  await expect(page.getByText('Time’s up!')).toBeVisible()
  await expect
    .poll(timerEvents)
    .toEqual([...signedIn, ['reading_timer_started', 'guest'], ['reading_timer_completed', 'guest']])
})
