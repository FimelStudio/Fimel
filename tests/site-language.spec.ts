import { expect, test } from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => sessionStorage.setItem('fimel_intro_seen', '1'));
});

for (const [locale, expected] of [
  ['zh-CN', 'zh'], ['zh-Hant-TW', 'zh'], ['zh-HK', 'zh'], ['ja-JP', 'ja'], ['ko-KR', 'en'], ['en-US', 'en'],
]) {
  test.describe(locale, () => {
    test.use({locale});
    test('首次访问显示对应语言', async ({ page }) => {
      await page.goto('/studio');
      await expect(page.locator('html')).toHaveAttribute('lang', expected);
      await expect(page.locator('[aria-controls="language-options"]')).toHaveText(expected);
    });
  });
}

test('只看首选语言，手动选择持久有效，链接指定语言优先且不覆盖偏好', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', {value:['fr-FR','zh-CN']}));
  await page.goto('/');
  const menu = page.locator('[aria-controls="language-options"]');
  await expect(menu).toHaveText('en');
  await menu.click();
  await page.locator('#language-options [lang="ja"]').click();
  await page.reload();
  await expect(menu).toHaveText('ja');
  await page.goto('/#/studio?lang=zh&ref=test');
  await expect(menu).toHaveText('zh');
  expect(await page.evaluate(() => localStorage.getItem('fimel_user_lang'))).toBe('ja');
  await menu.click();
  await page.locator('#language-options [lang="en"]').click();
  await expect(page).toHaveURL(/lang=en&ref=test/);
  await page.reload();
  await expect(menu).toHaveText('en');
});
