import {test as base, expect} from '@playwright/test';
import {projects} from '../../../src/content.js';

// Capture failures from startup onward, including errors that the UI recovers from.
const test = base.extend({
  page: async ({page, baseURL}, use, info) => {
    const issues = [];
    page.on('pageerror', error => issues.push(error.message));
    page.on('response', response => {
      if (response.url().startsWith(baseURL + '/') && response.status() >= 400) {
        issues.push(response.status() + ' ' + response.url());
      }
    });
    await use(page);
    const profile = await page.locator('html').getAttribute('data-startup-profile', {timeout: 2000}).catch(() => null);
    if (profile) await info.attach('startup-profile', {body: profile, contentType: 'application/json'});
    expect(issues, 'Uncaught errors or missing first-party resources').toEqual([]);
  },
});

async function enter(page, path) {
  await page.goto(path, {waitUntil: 'domcontentloaded'});
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100', {timeout: 90_000});
  await page.getByRole('button', {name: 'ENTER WITHOUT AUDIO'}).click();
  await expect(page.getByRole('button', {name: 'ENTER WITHOUT AUDIO'})).toBeHidden();
}

test('home preloads the scene, Work filters projects and opens the Files archive in a new tab', async ({page, context}, info) => {
  await enter(page, '/');
  await expect(page.locator('#scene canvas').first()).toBeVisible();
  const startup = JSON.parse(await page.locator('html').getAttribute('data-startup-profile'));
  for (const [name, stage] of Object.entries(startup.stages)) {
    expect(stage.state, 'startup stage: ' + name).toBe('ready');
  }
  const modelRequests = startup.resources.filter(r => r.path.endsWith('.glb'));
  expect(modelRequests.length).toBeGreaterThan(0);
  expect(modelRequests.every(r => r.path.startsWith('/models/mobile/') === (info.project.name !== 'desktop'))).toBe(true);
  await page.getByRole('link', {name: /Explore my work/i}).click();
  await expect(page.getByRole('heading', {name: 'Selected work'})).toBeVisible();
  const cards = page.locator('main .project-card');
  await expect(cards.locator('h2')).toHaveText(projects.map(p => p.title));
  for (const category of ['APPs', 'Tools', 'Docs']) {
    const titles = projects.filter(p => p.category === category).map(p => p.title);
    const filter = page.getByRole('button', {name: new RegExp('^' + category)});
    if (info.project.use.hasTouch) await filter.tap();
    else await filter.click();
    await expect(cards.locator('h2')).toHaveText(titles);
    await expect(page.locator('main .work-stage')).not.toHaveAttribute('aria-busy', 'true');
  }
  const opened = context.waitForEvent('page');
  await cards.first().focus();
  await page.keyboard.press('Enter');
  const project = await opened;
  await expect(project).toHaveURL(/\/files\/$/);
  await expect(project).toHaveTitle(/FILES/i);
  await expect(page).toHaveURL(/\/work\/$/);
  await project.close();
});

test('Work enters Gallery, region filters change the photos, and the visitor can return to Index', async ({page}) => {
  await enter(page, '/work/');
  await page.getByRole('link', {name: /enter gallery/i}).click();
  await expect(page.getByRole('heading', {name: /Photo gallery/})).toBeVisible();
  await expect(page.locator('main')).not.toHaveClass(/gallery-fallback/);
  await page.getByRole('button', {name: '澳门', exact: true}).click();
  await expect(page.locator('.place-status')).toHaveText('澳门 · Macau');
  await expect(page.locator('[data-photo]:not([hidden])')).toHaveText([
    '澳门 · DSCF0127', '澳门 · DSCF0129', '澳门 · DSCF0135',
  ]);
  await page.getByRole('button', {name: '全部', exact: true}).click();
  await expect(page.locator('[data-photo]:not([hidden])')).toHaveCount(7);
  await page.getByRole('link', {name: 'McLary home'}).click();
  await expect(page.getByRole('link', {name: /Explore my work/i})).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('Contact deep link exposes the personal mail address and remembers the selected time', async ({page}) => {
  await enter(page, '/contact/');
  await expect(page.getByRole('link', {name: /Email xiangjinleee/i})).toHaveAttribute('href', 'mailto:xiangjinleee@gmail.com');
  const toggle = page.getByRole('button', {name: /^场景时间/});
  await toggle.click();
  await page.getByRole('button', {name: /晚上/}).click();
  await expect(toggle).toHaveAccessibleName('场景时间：晚上');
  await enter(page, '/contact/');
  await expect(toggle).toHaveAccessibleName('场景时间：晚上');
});

test('a filter selected during the return from Gallery takes effect after arrival', async ({page}, info) => {
  await enter(page, '/gallery/');
  if (info.project.use.hasTouch) {
    await page.getByRole('button', {name: 'Open menu'}).tap();
    await page.locator('.menu a[href="/work/"]').tap();
  } else {
    await page.locator('.nav a[href="/work/"]').click();
  }
  const stage = page.locator('main .work-stage');
  await expect(page.locator('#app:not([inert]) main .work-stage[aria-busy="true"]')).toBeAttached();
  await page.locator('main [data-filter="Docs"]').click();
  await expect(stage.locator('.project-card h2')).toHaveText(['McLary’s Files']);
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('main [data-filter="Docs"]')).toHaveAttribute('aria-pressed', 'true');
});
