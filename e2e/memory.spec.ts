import { expect, test } from '@playwright/test';

test('explicitly pin, carry and forget project context', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto('/?autostart=1');
  await page.getByTestId('chat-header-overflow-btn').click();
  await page.getByTestId('project-picker-btn').click();
  const modal = page.getByTestId('projects-modal');
  await modal.getByTestId('project-name-input').fill('Sample project');
  await modal.getByLabel('Repository (owner/repo)', { exact: true }).fill('team/hub');
  const next = modal.getByLabel('Next step', { exact: true });
  await next.fill('token=example');
  await expect(modal.getByTestId('project-save-btn')).toBeDisabled();
  await next.fill('Check login flow');
  await modal.getByTestId('project-save-btn').click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start new chat' }).first().click();
  const hero = page.getByTestId('new-chat-hero');
  await expect(hero).toContainText('Check login flow');
  await hero.getByRole('button', { name: /Pinned/ }).click();
  await modal.getByRole('button', { name: 'Edit', exact: true }).click();
  await modal.getByRole('button', { name: 'Forget Next step' }).click();
  await modal.getByTestId('project-save-btn').click();
  await page.keyboard.press('Escape');
  await expect(hero).not.toContainText('Check login flow');
  await expect(hero).toContainText('team/hub');
});
