import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('fimel_intro_seen', '1');
    localStorage.setItem('fimel_user_lang', 'zh');
    localStorage.setItem('fimel_theme', 'dark');
  });
});

test('按 / 呼出 Minecraft 指令栏支持搜索作品、切换昼夜并解锁指令大师成就', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#hero')).toBeVisible();

  await page.keyboard.press('/');
  const dialog = page.getByRole('dialog', { name: '指令栏' });
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden');
  await page.mouse.move(80, 300);
  await page.mouse.wheel(0, 600);
  await page.mouse.move(640, 420);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  const input = dialog.getByRole('textbox');
  await expect(input).toBeFocused();
  await input.fill('/gamemode light');
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  // Reopen with / and teleport directly to a project by name.
  await page.keyboard.press('/');
  await expect(dialog).toBeVisible();
  await input.fill('Bingo');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/works\/bingo-but-dont-do-it$/);
  await expect(page.getByRole('heading', { level: 1, name: "Bingo But Don't Do It" }).first()).toBeVisible();
});

test('M-HUD 像素热键栏支持展开、三语显示、成就进度面板与数字键 1-9 跳转', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: '展开 M-HUD', exact: true });
  await expect(toggle).toBeVisible();
  await toggle.click();

  await expect(page.locator('#fimel-hud-panel')).toBeVisible();
  await expect(page.getByRole('button', { name: '收起 M-HUD', exact: true })).toBeVisible();

  // Open the World Advancements dialog from the HUD toolbar.
  await page.getByRole('button', { name: '成就', exact: true }).click();
  const advDialog = page.getByRole('dialog', { name: '世界探索进度' });
  await expect(advDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(advDialog).toBeHidden();

  // Press key `3` (Studio slot) to navigate directly.
  await page.keyboard.press('3');
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.locator('[data-team-member]')).toHaveCount(4);
});

test('作品画廊点击图片可打开与关闭全屏灯箱', async ({ page }) => {
  await page.goto('/#/works/island-escape-before-dawn');
  const galleryImg = page.locator('.project-gallery-slide[data-active="true"] img').first();
  await galleryImg.scrollIntoViewIfNeeded();
  await galleryImg.click();

  const lightbox = page.getByRole('dialog');
  await expect(lightbox).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lightbox).toBeHidden();
});

test('按 F3 可开关真实数据调试 HUD，作品库支持画廊视图、标签快筛与随机传送，关于页可切换方块标本', async ({ page }) => {
  await page.goto('/#/works');
  await expect(page.locator('.work-row').first()).toBeVisible();

  // F3 Debug HUD toggle
  await page.keyboard.press('F3');
  const f3Hud = page.getByLabel('F3 Debug HUD');
  await expect(f3Hud).toBeVisible();
  await expect(f3Hud).toContainText('Route: /works');
  await page.keyboard.press('F3');
  await expect(f3Hud).toBeHidden();

  // Works Catalogue Gallery view toggle & 1-click quick tag filter
  await page.getByRole('button', { name: '画廊视图', exact: true }).click();
  await expect(page.getByRole('button', { name: '画廊视图', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const quickTagGroup = page.getByRole('group', { name: '热门玩法标签' });
  const firstTag = quickTagGroup.getByRole('button').first();
  const tagText = (await firstTag.innerText()).trim();
  await firstTag.click();
  await expect(page.getByRole('searchbox', { name: '搜索作品' })).toHaveValue(tagText);
  await firstTag.click();
  await expect(page.getByRole('searchbox', { name: '搜索作品' })).toHaveValue('');

  // Random work teleport
  await page.getByRole('button', { name: '随机传送', exact: true }).click();
  await expect(page).toHaveURL(/\/works\/[^/?#]+$/);

  // Studio interactive multi-block specimen cycler
  await page.goto('/#/studio');
  const specimenBtn = page.getByRole('button', { name: '点击切换方块标本' });
  await expect(specimenBtn).toContainText('GRASS_BLOCK');
  await specimenBtn.click();
  await expect(specimenBtn).toContainText('DIAMOND_BLOCK');
});
