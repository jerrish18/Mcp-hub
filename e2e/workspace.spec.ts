import { expect, test } from '@playwright/test';

for (const width of [390, 1366]) {
  test(`offline navigation at ${width}px`, async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height: 860 });
    await page.goto('/?autostart=1');
    const nav = page.getByRole('navigation', { name: width > 800 ? 'Primary navigation' : 'Mobile navigation' });
    await expect(nav).toBeVisible();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await context.setOffline(true);
    await page.reload();
    await nav.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await page.getByRole('button',{name:'Connections',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Connections'})).toBeVisible();
    await nav.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(page.getByRole('button',{name:'Review a PR'})).toBeVisible();
    await expect(page.locator('textarea').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('restores a transcript and excludes its contents from diagnostics', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto('/?autostart=1');
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Chat backup and recovery/ }).click();
  await page.getByLabel('Restore transcripts').setInputFiles({
    name: 'chats.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'mcphub-transcripts-1', chats: [
      { title: 'Private title', messages: [{ role: 'user', content: 'Private content', createdAt: 1 }] },
    ] })),
  });
  await expect(page.getByText('Restored 1 chats.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download diagnostics' }).click();
  const stream = await (await download).createReadStream();
  let data = '';
  for await (const part of stream) data += part;
  expect(JSON.parse(data).conversations).toBeGreaterThan(1);
  expect(data).not.toContain('Private');
  await page.getByLabel(/Keep up to 20/).selectOption('7');
  await expect(page.getByText('Retention updated.')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  await nav.getByRole('button', { name: 'Chat', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete Private title' }).click();
  await expect(page.getByRole('button', { name: 'Delete Private title' })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Chat backup and recovery/ }).click();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Chat restored.')).toBeVisible();
});
