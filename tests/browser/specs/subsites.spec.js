import {test, expect} from '@playwright/test';

test('B&W encodes the supplied file including its UTF-8 bytes', async ({page}) => {
  await page.goto('/bw/', {waitUntil: 'domcontentloaded'});
  await page.locator('button.index-row[data-tool="base64"]').click();
  const bytes = Buffer.from('海岸 McLary', 'utf8');
  await page.locator('[data-tool-stage] input[type=file]').setInputFiles({
    name: 'shore.txt', mimeType: 'text/plain', buffer: bytes,
  });
  await page.getByRole('button', {name: '开始编码'}).click();
  await expect(page.getByLabel('Base64 编码结果')).toHaveValue('data:text/plain;base64,' + bytes.toString('base64'));
});

test('Files archive opens a notebook from its About page and supports a deep refresh', async ({page}) => {
  await page.goto('/files/about/');
  const notebook = page.locator('.about-groups a').first();
  const target = await notebook.getAttribute('href');
  await notebook.click();
  await expect(page).toHaveURL(new URL(target, page.url()).href);
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  const heading = await page.getByRole('heading', {level: 1}).innerText();
  await page.reload();
  await expect(page.getByRole('heading', {level: 1})).toHaveText(heading);
});

test('Texite mounts its editor and opens its template page', async ({page}) => {
  await page.goto('/texite/', {waitUntil: 'domcontentloaded'});
  await expect(page.frameLocator('#workbench-frame').locator('#root')).not.toBeEmpty();
  await page.getByRole('navigation').getByRole('link', {name: '模板下载'}).click();
  await expect(page).toHaveURL(/\/texite\/templates\.html$/);
  await expect(page.getByRole('heading', {name: '模板下载'})).toBeVisible();
});

test('Collection points each app to its matching project repository', async ({page}) => {
  await page.goto('/collection/', {waitUntil: 'domcontentloaded'});
  for (const app of ['Texite', 'Paperead', 'Chartelis', 'Zipite']) {
    const link = page.locator('header a').filter({hasText: app}).first();
    await expect(link).toHaveAttribute('href', 'https://github.com/Mclarenlife/' + app);
  }
});
