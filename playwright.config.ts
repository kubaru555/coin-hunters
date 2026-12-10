import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser', timeout: 60000, workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', channel: 'msedge', launchOptions: { args: process.env.SOFTWARE_RENDERER === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-unsafe-swiftshader'] }, screenshot: 'only-on-failure' },
  webServer: { command: 'npx concurrently -k "node server.cjs" "vite --host 127.0.0.1 --mode test"', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI, timeout: 60000 },
  projects: [
    { name: 'desktop', use: { viewport: { width:1280,height:900 } } },
    { name: 'touch', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium', viewport: {width:915,height:412}, isMobile:true } },
  ],
});
