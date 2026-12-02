import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const base = 'http://localhost:5173'
const output = process.env.BOOKING_E2E_ARTIFACTS
const password = process.env.BOOKING_E2E_PASSWORD
if (!output || !password) throw new Error('Disposable browser fixtures required')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BOOKING_CHROMIUM_PATH ? { executablePath: process.env.BOOKING_CHROMIUM_PATH } : {}),
})
const errors = []
const name = 'RDU September follow-up'
const older = 'CW 2154654-RDU-2609'
const newer = 'CW 2154655-RDU-2609'
const undeclared = 'CW 2154657-RDU-2609'

async function openSummary(username) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await expect(async () => {
    await page.goto(`${base}/login`)
    await expect(page.getByLabel('Username', { exact: true })).toBeVisible()
  }).toPass({ timeout: 15000 })
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('link', { name: 'Summary', exact: true }).click()
  await expect(page.getByRole('button', { name: 'All bookings', exact: true })).toBeVisible()
  return { context, page }
}

function bookingRows(page) {
  return page.getByRole('table', { name: 'All bookings', exact: true })
    .locator('tbody')
    .getByRole('button', { name: /^CW / })
}

async function searchParams(page, expected) {
  await expect.poll(() => {
    const params = new URL(page.url()).searchParams
    return Object.fromEntries(Object.keys(expected).map(key => [key, params.get(key)]))
  }).toEqual(expected)
}

function savedViews(page) {
  return page.getByRole('region', { name: 'Saved views', exact: true })
}

const scopedFilters = {
  station_code: 'RDU',
  period: '2026-09',
  is_done: 'false',
  sort: 'updated_at_asc',
  page: null,
  q: null,
}

try {
  const first = await openSummary('agent')
  const { page } = first
  const allBookings = page.getByRole('button', { name: 'All bookings', exact: true })
  await expect(page.getByRole('button', { name: 'Needs update', exact: true })).toHaveCount(0)
  await page.goto(`${base}/summary?stale=true&sort=updated_at_asc`)
  await expect(bookingRows(page).first()).toHaveText(older)
  await expect(bookingRows(page).nth(1)).toHaveText(newer)
  await expect(bookingRows(page).filter({ hasText: undeclared })).toBeVisible()
  await page.getByLabel('Sort by last update', { exact: true }).selectOption({ label: 'Newest first' })
  await expect(bookingRows(page).last()).toHaveText(older)

  await page.getByRole('button', { name: 'Open · last updated by me', exact: true }).click()
  await searchParams(page, { agent_id: '3', is_done: 'false', stale: null })
  await expect(bookingRows(page)).toHaveText([older])

  await page.getByRole('button', { name: 'Done · invoice undeclared', exact: true }).click()
  await searchParams(page, { is_done: 'true', invoice_state: 'unknown', agent_id: null })
  await expect(bookingRows(page)).toHaveText([undeclared])
  await allBookings.click()
  await expect(allBookings).toHaveAttribute('aria-pressed', 'true')

  const search = page.getByRole('textbox', { name: 'Search bookings', exact: true })
  await search.fill('CW 2154')
  await searchParams(page, { q: 'CW 2154' })
  await expect(search).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type('654')
  await searchParams(page, { q: 'CW 2154654' })
  await expect(search).toBeFocused()
  await expect(bookingRows(page)).toHaveText([older])

  const station = page.getByLabel('Station', { exact: true })
  if (!(await station.isVisible())) await page.locator('.filter-details > summary').click()
  await station.fill('RDU')
  await searchParams(page, { station_code: 'RDU' })
  await page.getByLabel('Period', { exact: true }).fill('2026-09')
  await searchParams(page, { period: '2026-09' })
  await allBookings.click()
  await page.getByLabel('Completion', { exact: true }).selectOption('false')
  await searchParams(page, { is_done: 'false' })
  await page.getByLabel('Sort by last update', { exact: true }).selectOption('updated_at_asc')
  await searchParams(page, scopedFilters)
  await expect(bookingRows(page)).toHaveText([older, newer])

  const firstViews = savedViews(page)
  await firstViews.getByRole('button', { name: 'Save current filters', exact: true }).click()
  const label = firstViews.getByLabel('View name', { exact: true })
  await expect(label).toBeFocused()
  await label.fill(name)
  await firstViews.getByRole('button', { name: 'Save view', exact: true }).click()
  await expect(firstViews.getByRole('option', { name, exact: true })).toHaveCount(1)
  await first.context.close()

  const other = await openSummary('other')
  const otherViews = savedViews(other.page)
  await expect(otherViews.getByRole('button', { name: 'Save current filters', exact: true })).toBeEnabled()
  await expect(otherViews.getByRole('option', { name, exact: true })).toHaveCount(0)
  await other.context.close()

  const fresh = await openSummary('agent')
  const freshViews = savedViews(fresh.page)
  const picker = freshViews.getByRole('combobox', { name: 'Saved views', exact: true })
  await picker.selectOption({ label: name })
  await freshViews.getByRole('button', { name: 'Apply view', exact: true }).click()
  await searchParams(fresh.page, scopedFilters)
  await expect(bookingRows(fresh.page)).toHaveText([older, newer])
  await fresh.page.screenshot({ path: path.join(output, 'summary-saved-queue.png'), fullPage: true })

  await freshViews.getByRole('button', { name: 'Delete view', exact: true }).click()
  await expect(freshViews.getByText(`Delete the view “${name}”?`, { exact: true })).toBeVisible()
  await freshViews.getByRole('button', { name: 'Confirm delete', exact: true }).click()
  await expect(picker).toBeDisabled()
  await fresh.page.reload()
  await expect(freshViews.getByRole('button', { name: 'Save current filters', exact: true })).toBeEnabled()
  await expect(freshViews.getByRole('option', { name, exact: true })).toHaveCount(0)
  await fresh.context.close()

  expect(errors).toEqual([])
  process.stdout.write(JSON.stringify({ result: 'passed' }) + '\n')
} finally {
  await browser.close()
}
