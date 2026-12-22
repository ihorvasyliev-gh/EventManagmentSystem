import { test, expect, type Page } from '@playwright/test';
import { mockSupabase, signIn, eventRow, daysFromNow, expectAccessible } from './support';

const id = (n: number) => `10000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const details = (page: Page) => page.getByRole('dialog', { name: 'Event Details' });

test.describe('the browser’s Back closes the window that is open', () => {
  test('one window, then two on top of each other, and closing by hand leaves nothing to step back over', async ({ page }) => {
    await mockSupabase(page, { events: [eventRow({ id: id(1), title: 'Coffee morning', date: daysFromNow(0) })] });
    await page.goto('/subscribe');
    await signIn(page);
    const chip = page.getByText('Coffee morning').first();
    await chip.click();
    await expect(details(page)).toBeVisible();
    await page.goBack();
    await expect(details(page)).toHaveCount(0);
    await expect(chip).toBeVisible();

    // The delete question is on top of the event: Back closes only it
    await chip.click();
    await details(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(details(page)).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Closed with Escape: the next Back leaves the calendar at once, as it did before
    await chip.click();
    await expect(details(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(details(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (history.state as { openWindows?: number } | null)?.openWindows ?? 0)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/subscribe$/);
  });

  test('from the event to its form and back lands on the calendar, and one window giving way to another stays open', async ({ page }) => {
    await mockSupabase(page, { role: 'staff', events: [eventRow({ id: id(1), title: 'Coffee morning', date: daysFromNow(1) })] });
    await signIn(page);
    await page.getByRole('button', { name: 'My events' }).click();
    await page.getByRole('dialog', { name: 'My events' }).getByRole('button', { name: /Coffee morning/ }).click();
    await expect(details(page)).toBeVisible();
    // Long enough for a stray step back to have closed it
    await page.waitForTimeout(300);
    await expect(details(page)).toBeVisible();

    await details(page).getByRole('button', { name: /Edit event/ }).click();
    await expect(page.getByLabel('Event name')).toHaveValue('Coffee morning');
    await page.goBack();
    await expect(page.getByLabel('Event name')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#calendar')).toBeVisible();
  });
});

test('filters are listed with a button each, kept in the address over closing the panel and a reload', async ({ page }) => {
  await mockSupabase(page, {
    events: [
      // Began before today, still on: it is in "Today" and shows there
      eventRow({ id: id(1), title: 'Winter exhibition', date: daysFromNow(-2), end_date: daysFromNow(2, 17), location: 'Mayfield Library' }),
      eventRow({ id: id(2), title: 'Coffee morning', date: daysFromNow(0), end_date: daysFromNow(0, 12) }),
      eventRow({ id: id(3), title: 'Yoga', date: daysFromNow(20) })
    ]
  });
  await signIn(page);
  await page.getByRole('button', { name: 'Filter events' }).click();
  const panel = page.getByRole('dialog', { name: 'Filters' });
  await panel.getByRole('button', { name: 'Today', exact: true }).click();
  await panel.getByLabel('Place').selectOption('Mayfield Library');
  await panel.getByRole('button', { name: /^Show/ }).click();

  const chips = page.getByRole('list', { name: 'Filters that are on' });
  await expect(chips.getByRole('listitem')).toHaveText(['Today', 'Mayfield Library']);
  await expect(page.getByText('Winter exhibition').first()).toBeVisible();
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
  await expectAccessible(page);

  await page.reload();
  await expect(chips.getByRole('listitem')).toHaveText(['Today', 'Mayfield Library']);
  await chips.getByRole('button', { name: 'Remove filter: Mayfield Library' }).click();
  await expect(chips.getByRole('listitem')).toHaveText(['Today']);
  await expect(page.getByText('Showing 2 of 3 events')).toBeVisible();
  await chips.getByRole('button', { name: 'Remove filter: Today' }).click();
  await expect(chips).toHaveCount(0);
  await expect(page).not.toHaveURL(/from=|location=/);
});

test('the search takes words in any order and a plain apostrophe, and marks each', async ({ page }) => {
  await mockSupabase(page, {
    events: [
      eventRow({ id: id(1), title: 'Women’s Shed coffee', date: daysFromNow(1), location: 'Mayfield Library' }),
      eventRow({ id: id(2), title: 'Coffee morning', date: daysFromNow(2) })
    ]
  });
  await signIn(page);
  await page.getByRole('searchbox', { name: 'Search events' }).fill("mayfield women's");
  await expect(page.getByText('Showing 1 of 2 events')).toBeVisible();
  await expect(page.locator('#calendar mark')).toHaveText(['Women’s', 'Mayfield']);
});

test('the event window links addresses in the description, keeps an online event off the map, and opens the other dates', async ({ page }) => {
  await mockSupabase(page, {
    events: [eventRow({
      id: id(1), title: 'Coding club', date: daysFromNow(0), location: 'Online (Zoom)', recurrence_type: 'weekly', recurrence_interval: 1,
      description: 'Book at https://www.eventbrite.ie/e/123. Questions: sam@partnershipcork.ie'
    })]
  });
  await signIn(page);
  await page.getByText('Coding club').first().click();
  await expect(details(page).getByRole('link', { name: 'https://www.eventbrite.ie/e/123' })).toHaveAttribute('href', 'https://www.eventbrite.ie/e/123');
  await expect(details(page).getByRole('link', { name: 'sam@partnershipcork.ie' }).first()).toHaveAttribute('href', /^mailto:sam@partnershipcork\.ie/);
  await expect(details(page).getByRole('link', { name: /Online/ })).toHaveCount(0);
  await expectAccessible(page);

  const next = new Date(daysFromNow(7)).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', timeZone: 'Europe/Dublin' });
  await details(page).getByTitle('Show this date').first().click();
  await expect(details(page).getByText(new RegExp(next)).first()).toBeVisible();
});

test('staff duplicate their own event but not someone else’s, and see the new one on the calendar at its date', async ({ page }) => {
  const backend = await mockSupabase(page, {
    role: 'staff',
    events: [
      eventRow({ id: id(1), title: 'Coffee morning', date: daysFromNow(1) }),
      eventRow({ id: id(2), title: 'Job fair', date: daysFromNow(2), creator_id: 'someone-else' })
    ]
  });
  await page.route('**/api/submit', async (route) => {
    const sent = JSON.parse(/name="event"\r\n\r\n(.*?)\r\n--/s.exec(route.request().postDataBuffer()!.toString('utf8'))![1]);
    backend.events = [...backend.events, eventRow({ id: id(3), title: sent.title, date: sent.date, status: 'draft' })];
    await route.fulfill({ status: 201, json: { id: id(3), status: 'draft' } });
  });
  await signIn(page);
  await page.getByText('Job fair').first().click();
  await expect(details(page)).toBeVisible();
  await expect(details(page).getByRole('button', { name: 'Duplicate' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByText('Coffee morning').first().click();
  await details(page).getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByLabel('Event name')).toHaveValue('Coffee morning');
  await page.getByLabel('Event name').fill('Spring coffee morning');
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next month' }).click();
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth() + 2, 15);
  await page.getByRole('button', { name: day.toDateString() }).click();
  await page.getByRole('button', { name: 'Check & submit' }).last().click();
  await page.getByRole('button', { name: 'Send for review' }).last().click();
  await page.getByRole('button', { name: 'See it on the calendar' }).click();
  await expect(page.locator('#calendar h2')).toContainText(day.toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }));
  await expect(page.locator('#calendar').getByText('Spring coffee morning')).toBeVisible();
});

test('M, W and A change the view; the agenda says what is on now and what is tomorrow', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T10:30:00Z') });
  await mockSupabase(page, {
    events: [
      eventRow({ id: id(1), title: 'Coffee morning', date: '2026-03-10T10:00:00Z', end_date: '2026-03-10T11:00:00Z' }),
      eventRow({ id: id(2), title: 'Yoga', date: '2026-03-11T10:00:00Z', end_date: '2026-03-11T11:00:00Z' })
    ]
  });
  await signIn(page);
  const view = (name: string) => page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name });
  await expect(view('Month')).toHaveAttribute('aria-pressed', 'true');
  // The calendar listens for keys a moment after it is drawn
  await expect(async () => {
    await page.keyboard.press('w');
    await expect(view('Week')).toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
  }).toPass();
  await page.keyboard.press('a');
  await expect(view('Agenda')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#calendar').getByText('On now')).toHaveCount(1);
  await expect(page.locator('#calendar').getByText('Tomorrow')).toHaveCount(1);
  await page.clock.runFor('31:00');
  await expect(page.locator('#calendar').getByText('On now')).toHaveCount(0);
  await expectAccessible(page);
  await page.keyboard.press('m');
  await expect(view('Month')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test('nothing sticks out of the category buttons or the categories window', async ({ page }) => {
    await mockSupabase(page);
    await signIn(page);
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.locator('#app-menu').getByRole('button', { name: /Categories/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Event categories' });
    const add = await dialog.getByRole('button', { name: 'Add category', exact: true }).last().boundingBox();
    expect(add!.x + add!.width).toBeLessThanOrEqual(320);
    await page.goBack();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: 'New event' }).click();
    const overflowing = await page.locator('#field-category label').evaluateAll((labels) =>
      labels.filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent));
    expect(overflowing).toEqual([]);
    // Each word stays whole: a word broken in two takes more than one line box
    const broken = await page.locator('#field-category label > span').evaluateAll((names) => names.flatMap((name) =>
      [...name.childNodes].flatMap((node) => [...(node.textContent ?? '').matchAll(/[^\s/]+/g)].filter((word) => {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        return range.getClientRects().length > 1;
      }).map((word) => word[0]))));
    expect(broken).toEqual([]);
  });
});
