import {defineConfig, devices} from '@playwright/test';

const baseURL = 'http://127.0.0.1:4297';
const chromium = {args: process.platform === 'win32'
  ? ['--use-angle=d3d11']
  : ['--enable-unsafe-swiftshader']};
export default defineConfig({
  testDir: './specs',
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 150_000,
  expect: {timeout: 25_000},
  reporter: [['list'], ['html', {open: 'never'}]],
  use: {baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure'},
  webServer: {
    command: 'node node_modules/sirv-cli/bin.js ../../build --host 127.0.0.1 --port 4297 --quiet',
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    {name: 'desktop', use: {browserName: 'chromium', viewport: {width: 980, height: 700}, launchOptions: chromium}},
    {name: 'android', testMatch: ['**/portfolio.spec.js', '**/work-registration.spec.js'], use: {...devices['Pixel 7'], browserName: 'chromium', launchOptions: chromium}},
    {name: 'iphone', testMatch: ['**/portfolio.spec.js', '**/work-registration.spec.js'], use: {...devices['iPhone 13'], browserName: 'webkit', colorScheme: 'dark'}},
  ],
});
