import { expect, test } from '@playwright/test';

for (const width of [390, 1366])
  test('read-only PR Canvas at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    const methods: string[] = [];
    let sha = 'a'.repeat(40);
    await page.route('https://api.github.com/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      methods.push(route.request().method());
      const json =
        path === '/user'
          ? { login: 'demo' }
          : path.endsWith('/files')
            ? [
                {
                  filename: 'src/main.ts',
                  status: 'modified',
                  additions: 1,
                  deletions: 1,
                  patch: '@@ -1 +1 @@\n-old\n+<script>unsafe</script>',
                },
              ]
            : path.endsWith('/check-runs')
              ? {}
              : {
                  title: 'Improve login',
                  body: 'Fix the login screen',
                  state: 'open',
                  changed_files: 1,
                  additions: 1,
                  deletions: 1,
                  user: { login: 'dev' },
                  head: { ref: 'fix', sha },
                  base: { ref: 'main', sha: 'c'.repeat(40) },
                };
      return route.fulfill({ json });
    });
    await page.goto('/?autostart=1');
    await page
      .getByRole('navigation', { name: width > 800 ? 'Primary navigation' : 'Mobile navigation' })
      .getByRole('button', { name: 'Chat', exact: true })
      .click();
    const composer = page.locator('textarea').first();
    const ask = async () => {
      await composer.fill('What changed in PR #5 in team/hub?');
      await composer.press('Enter');
    };
    await ask();
    await page.getByRole('button', { name: 'Connect GitHub', exact: true }).last().click();
    await page.getByPlaceholder(/github_pat/).fill('test-fixture-only');
    await page.getByRole('button', { name: /Save & Connect GitHub/ }).click();
    await expect(page.getByPlaceholder(/github_pat/)).toHaveCount(0);
    await ask();
    await expect(page.getByText(/Improve login/)).toBeVisible();
    await page.getByRole('button', { name: 'Open in Canvas', exact: true }).last().click();
    const panel = page.getByLabel('Pull request Canvas');
    await expect(panel.getByText('+<script>unsafe</script>')).toBeVisible();
    sha = 'b'.repeat(40);
    await panel.getByText('Refresh').click();
    await expect(panel.getByText(/Updated since/)).toBeVisible();
    expect(new Set(methods)).toEqual(new Set(['GET']));
  });
