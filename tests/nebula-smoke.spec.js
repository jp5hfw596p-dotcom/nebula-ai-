const { test, expect } = require('@playwright/test');

test('NEBULA public page, protected API and 3D module smoke test', async ({ page, request }, testInfo) => {
  const pageErrors = [];
  const consoleErrors = [];
  const failedJsRequests = [];

  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('status of 401')) consoleErrors.push(message.text());
  });
  page.on('requestfailed', request => {
    if (request.resourceType() === 'script') {
      failedJsRequests.push({ url: request.url(), error: request.failure()?.errorText });
    }
  });

  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(response, 'The home page should return an HTTP response').not.toBeNull();
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle('NEBULA AI');
  await expect(page.locator('#authView')).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeVisible();
  await expect(page.getByLabel('Heslo')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('nebula-login.png'), fullPage: true });

  const healthResponse = await request.get('/api/health');
  expect(healthResponse.status()).toBe(200);
  const health = await healthResponse.json();
  expect(health.status).toBe('ok');
  testInfo.annotations.push({
    type: 'AI configuration',
    description: health.configured ? 'OPENAI_API_KEY is configured' : 'OPENAI_API_KEY is missing; chat replies will return 503'
  });

  const registrationResponse = await request.get('/api/registration-status');
  expect(registrationResponse.status()).toBe(200);
  const registration = await registrationResponse.json();
  expect(registration.enabled).toBe(false);

  const protectedChat = await request.post('/api/chat', {
    data: { messages: [{ role: 'user', content: 'smoke test' }] }
  });
  expect(protectedChat.status()).toBe(401);

  // The Three.js module initializes even while the chat panel is hidden.
  // A canvas and this API indicate that the browser loaded and initialized the 3D scene.
  await page.locator('#holo3d canvas').waitFor({ state: 'attached', timeout: 25000 });
  const sceneState = await page.evaluate(() => ({
    initialized: typeof window.nebula3d?.setState === 'function',
    stageHas3d: document.querySelector('.holo-stage')?.classList.contains('has-3d') === true,
    canvasCount: document.querySelectorAll('#holo3d canvas').length,
    webgl: (() => {
      const canvas = document.querySelector('#holo3d canvas');
      if (!canvas) return false;
      return !!(canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
    })()
  }));
  expect(sceneState.initialized).toBe(true);
  expect(sceneState.stageHas3d).toBe(true);
  expect(sceneState.canvasCount).toBe(1);
  expect(sceneState.webgl).toBe(true);

  expect(failedJsRequests, 'JavaScript assets should load without request failures').toEqual([]);
  expect(pageErrors, 'The page should not throw JavaScript exceptions').toEqual([]);
  expect(consoleErrors, 'The page should not emit browser console errors').toEqual([]);
});
