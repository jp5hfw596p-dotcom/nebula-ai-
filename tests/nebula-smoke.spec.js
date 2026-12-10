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


test('Authenticated chat screen and hologram UI (frontend simulation)', async ({ page }, testInfo) => {
  // Simulate a valid session only in the browser test. No real account or password is used.
  await page.route('**/api/me', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ user: { email: 'browser-test@nebula.invalid' } })
  }));
  await page.route('**/api/health', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ status: 'ok', name: 'NEBULA AI', configured: true })
  }));
  await page.route('**/api/chat', async route => {
    const payload = route.request().postDataJSON();
    expect(payload.messages.at(-1).content).toBe('Ahoj NEBULA');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ reply: 'Ahoj! Som pripravená pomôcť.' })
    });
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#chatView')).toBeVisible();
  await expect(page.locator('#accountEmail')).toHaveText('browser-test@nebula.invalid');
  await page.locator('#holo3d canvas').waitFor({ state: 'attached', timeout: 25000 });

  const hologram = await page.locator('#holo3d canvas').evaluate(canvas => {
    const rect = canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height, webgl: !!(canvas.getContext('webgl2') || canvas.getContext('webgl')) };
  });
  expect(hologram.width).toBeGreaterThan(100);
  expect(hologram.height).toBeGreaterThan(100);
  expect(hologram.webgl).toBe(true);

  await page.screenshot({ path: testInfo.outputPath('nebula-authenticated-chat.png'), fullPage: true });
  await page.locator('#voiceToggle').click(); // Disable speech output in headless CI.
  await page.locator('#prompt').fill('Ahoj NEBULA');
  await page.locator('#send').click();
  await expect(page.locator('#messages')).toContainText('Ahoj! Som pripravená pomôcť.');
  await expect(page.locator('#holoCaption')).toContainText('online');

  await page.evaluate(() => window.nebula3d.setState('speaking'));
  await expect(page.locator('#holoCaption')).toContainText('rozpráva');
  await page.evaluate(() => window.nebula3d.setState('listening'));
  await expect(page.locator('#holoCaption')).toContainText('počúva');
  await page.evaluate(() => window.nebula3d.setState('idle'));
});
