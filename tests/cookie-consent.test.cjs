const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, join, resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

const root = resolve(__dirname, '..');
const consentKey = 'levmich_cookie_consent';
const analyticsHost = /^mc\.yandex\./;
const goals = calls => calls.filter(([, method]) => method === 'reachGoal').map(([, , name]) => name);
const settings = page => page.getByRole('switch');
const launcher = page => page.locator('.cookie-launcher');
const consent = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), consentKey);
const panel = page => page.locator('#cookie-settings');
const accept = page => panel(page).locator('[data-choice="accepted"]');
const reject = page => panel(page).locator('[data-choice="rejected"]');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp',
};
let browser;
let server;
let origin;

before(async () => {
  server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const target = resolve(root, '.' + decodeURIComponent(file));
    if (target !== root && !target.startsWith(join(root, '/'))) {
      response.writeHead(403).end();
      return;
    }
    try {
      const content = await readFile(target);
      response.writeHead(200, { 'Content-Type': mime[extname(target)] || 'application/octet-stream' });
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  browser = await chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader'] });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function fixture(t, { counter = true, width = 1280, height = 800, reducedMotion = 'reduce',
  quick = true, autoCollapse = 10000, tagDelay = 0 } = {}) {
  const context = await browser.newContext({ reducedMotion, viewport: { width, height } });
  t.after(() => context.close());
  const requests = [];
  const pageErrors = [];
  const analyticsMock = [
    'const pending = window.ym.a;',
    'window.ym = (...args) => window.top.__metricaCalls.push(args);',
    'for (const args of pending) window.ym(...args);',
    'document.cookie = "_ym_uid=fixture; Path=/";',
    'localStorage.setItem("_ym123456789_lsid", "fixture");',
    'localStorage.setItem("_ym123456789:0_reqNum", "fixture");',
    'localStorage.setItem("_ym_synced", "fixture");',
  ].join('\n');

  await context.addInitScript(() => { window.__metricaCalls = []; });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (analyticsHost.test(url.hostname)) {
      requests.push(url.href);
      if (tagDelay) await new Promise(resolve => setTimeout(resolve, tagDelay));
      return route.fulfill({ contentType: 'application/javascript', body: analyticsMock }).catch(() => {});
    }
    if (url.hostname === 'cdn.jsdelivr.net' && /^\/npm\/(?:gsap|lenis)@/.test(url.pathname)) {
      return route.continue();
    }
    if (url.origin !== origin) {
      return route.fulfill({ status: 200, body: '' });
    }
    if (url.pathname === '/Assets/scripts/cookie-consent.js') {
      let source = await readFile(join(root, url.pathname), 'utf8');
      const counterId = counter ? '123456789' : '';
      source = source.replace(/\bconst METRIKA_COUNTER_ID = '\d*';/, "const METRIKA_COUNTER_ID = '" + counterId + "';");
      if (quick) source = source.replace('const firstNoticeDelay = 750;', 'const firstNoticeDelay = 35;');
      if (autoCollapse !== 10000) source = source.replace('const autoCollapseDelay = 10000;', 'const autoCollapseDelay = ' + autoCollapse + ';');
      return route.fulfill({ contentType: mime['.js'], body: source });
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(page.url() + ': ' + error.message));
  return { page, context, requests, pageErrors };
}

async function calls(page, count) {
  await page.waitForFunction(count => window.__metricaCalls.length >= count, count);
  return page.evaluate(() => window.__metricaCalls);
}

test('first notice waits, pauses on hover, moves into the dock and can be reopened by keyboard', async t => {
  const { page, requests, pageErrors } = await fixture(t, { autoCollapse: 700, quick: false, reducedMotion: 'no-preference', width: 1440, height: 900 });
  await page.goto(origin + '/ru/main/', { waitUntil: 'domcontentloaded' });
  assert.equal(await panel(page).isVisible(), false);
  await panel(page).waitFor();
  assert.equal(await panel(page).getByRole('heading').textContent(), 'Мы используем cookie');
  assert.equal(await panel(page).locator('a').getAttribute('href'), '/ru/info/#doc-privacy');
  assert.equal(await consent(page), null);
  const dock = page.locator('#dock .dock__pill');
  const normalWidth = (await dock.boundingBox()).width;
  const notice = await panel(page).evaluate(element => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
    background: getComputedStyle(element).backgroundColor,
  }));
  assert.equal(notice.width, 390);
  assert.ok(notice.height < 215);
  assert.equal(notice.background, 'rgba(23, 23, 23, 0.66)');
  const hoverBox = await panel(page).boundingBox();
  await page.mouse.move(hoverBox.x + hoverBox.width / 2, hoverBox.y + hoverBox.height / 2);
  await page.waitForTimeout(740);
  assert.equal(await panel(page).isVisible(), true);
  await page.evaluate(() => {
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes].some(node => node.classList?.contains('cookie-art--travel')))) {
        window.__cookieTravelSeen = true;
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true });
  });
  await page.mouse.move(1, 1);
  await panel(page).waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.__cookieTravelSeen), true);
  assert.equal(await page.locator('.cookie-art--travel').count(), 0);
  assert.equal(await launcher(page).locator('img').evaluate(image => getComputedStyle(image).filter), 'none');
  assert.ok((await dock.boundingBox()).width > normalWidth);
  assert.ok(await launcher(page).evaluate(button => button.nextElementSibling.id === 'dock-lang-btn'));
  assert.equal(await consent(page), null);
  assert.deepEqual(requests, []);

  await launcher(page).focus();
  await page.keyboard.press('Space');
  await panel(page).waitFor();
  await page.waitForTimeout(800);
  assert.equal(await panel(page).isVisible(), true);
  assert.ok(await panel(page).locator('a').evaluate(link => link === document.activeElement));
  await page.keyboard.press('Tab');
  assert.ok(await reject(page).evaluate(button => button === document.activeElement));
  await page.keyboard.press('Enter');
  await panel(page).waitFor({ state: 'hidden' });
  await launcher(page).waitFor({ state: 'hidden' });
  assert.equal(Math.round((await dock.boundingBox()).width), Math.round(normalWidth));
  assert.equal((await consent(page)).choice, 'rejected');
  assert.equal((await consent(page)).version, 2);
  assert.ok(Number.isFinite(Date.parse((await consent(page)).updatedAt)));
  assert.match(await settings(page).ariaSnapshot(), /switch "Аналитические cookies"/);
  assert.equal(await settings(page).getAttribute('aria-checked'), 'false');
  await page.locator('#dock-lang-btn').click();
  await page.waitForURL('**/en/main/');
  await page.reload();
  assert.equal(await panel(page).isVisible(), false);
  assert.equal(await launcher(page).isVisible(), false);
  assert.equal((await consent(page)).choice, 'rejected');
  assert.deepEqual(requests, []);
  assert.deepEqual(pageErrors, []);
});

test('the first page scroll sends the notice to the dock without recording a choice', async t => {
  for (const beforeNotice of [false, true]) {
    const { page, requests, pageErrors } = await fixture(t, { quick: false, reducedMotion: 'no-preference' });
    await page.goto(origin + '/ru/main/', { waitUntil: 'domcontentloaded' });
    if (beforeNotice) assert.equal(await panel(page).isVisible(), false);
    else await panel(page).waitFor();

    await page.mouse.move(32, 200);
    await page.mouse.wheel(0, 420);
    await page.waitForFunction(() => window.scrollY > 0
      && document.querySelector('#dock .cookie-launcher')?.hasAttribute('data-expanded'));
    await launcher(page).waitFor();
    await panel(page).waitFor({ state: 'hidden' });
    assert.equal(await consent(page), null);
    assert.deepEqual(requests, []);
    assert.deepEqual(pageErrors, []);
  }
});

test('the dock can reopen settings while page scrolling continues', async t => {
  const { page, requests } = await fixture(t, { counter: false, reducedMotion: 'no-preference' });
  await page.goto(origin + '/ru/main/', { waitUntil: 'domcontentloaded' });
  await panel(page).waitFor();
  await page.evaluate(() => {
    const start = performance.now();
    const motion = setInterval(() => {
      window.scrollBy(0, 4);
      if (performance.now() - start > 2400) clearInterval(motion);
    }, 24);
  });
  await launcher(page).click();
  await reject(page).click({ timeout: 1800 });
  assert.equal((await consent(page)).choice, 'rejected');
  assert.deepEqual(requests, []);
});

test('acceptance gives one counter and one service goal, persists across languages, and revokes across tabs', async t => {
  const { page, context, requests, pageErrors } = await fixture(t);
  await page.goto(origin + '/ru/services/branding/?contact=private%40example.test#private');
  await accept(page).click();
  const first = await calls(page, 3);
  assert.equal(first[0][1], 'init');
  for (const option of ['webvisor', 'clickmap', 'trackLinks', 'trackHash', 'ecommerce']) assert.equal(first[0][2][option], false);
  assert.equal(first[0][2].disableYtm, true);
  assert.deepEqual(first[1].slice(1), ['hit', origin + '/ru/services/branding/', { referer: '' }]);
  assert.deepEqual(goals(first), ['service_view']);
  assert.equal(page.frames().length, 2);
  assert.equal(await page.frames()[1].evaluate(() => document.referrer), '');
  assert.equal(requests.length, 1);
  assert.equal(await settings(page).getAttribute('aria-checked'), 'true');
  await launcher(page).waitFor({ state: 'hidden' });

  await page.goto(origin + '/en/services/branding/');
  assert.deepEqual(goals(await calls(page, 3)), ['service_view']);
  assert.equal(requests.length, 2);
  const tab = await context.newPage();
  await tab.goto(origin + '/en/cases/front/');
  await calls(tab, 2);
  await tab.evaluate(() => {
    localStorage.setItem('levmich-language', 'en');
    sessionStorage.setItem('levmich-scroll-target', 'hero');
    document.cookie = 'unrelated=keep; Path=/';
    const original = Element.prototype.remove;
    Element.prototype.remove = function () {
      if (this.matches('iframe[src*="metrika-frame"]')) {
        window.__optedOutBeforeRemoval = this.contentWindow.disableYaCounter123456789;
      }
      return original.call(this);
    };
  });

  await settings(tab).press('Space');
  await tab.waitForFunction(() => window.__optedOutBeforeRemoval === true);
  await page.locator('iframe[src*="metrika-frame"]').waitFor({ state: 'detached' });
  assert.equal(await settings(page).getAttribute('aria-checked'), 'false');
  assert.equal(await tab.evaluate(() => localStorage.getItem('_ym123456789_lsid')), null);
  assert.equal(await tab.evaluate(() => localStorage.getItem('_ym123456789:0_reqNum')), null);
  assert.equal(await tab.evaluate(() => localStorage.getItem('_ym_synced')), null);
  assert.equal(await tab.evaluate(() => localStorage.getItem('levmich-language')), 'en');
  assert.equal(await tab.evaluate(() => sessionStorage.getItem('levmich-scroll-target')), 'hero');
  const cookies = await context.cookies();
  assert.ok(cookies.some(cookie => cookie.name === 'unrelated'));
  assert.ok(cookies.every(cookie => cookie.name !== '_ym_uid'));
  await tab.reload();
  await page.reload();
  assert.equal(requests.length, 3);
  assert.equal(await panel(tab).isVisible(), false);
  await settings(page).press('Enter');
  await calls(page, 3);
  await calls(tab, 2);
  assert.equal(await settings(tab).getAttribute('aria-checked'), 'true');
  assert.equal(requests.length, 5);
  assert.deepEqual(pageErrors, []);
});

test('a late Metrica response cannot initialize after revocation', async t => {
  const { page, requests, pageErrors } = await fixture(t, { tagDelay: 1000 });
  await page.goto(origin + '/en/services/branding/');
  const started = page.waitForRequest(url => analyticsHost.test(new URL(url.url()).hostname));
  await accept(page).click();
  await started;
  await settings(page).click();
  await page.locator('iframe[src*="metrika-frame"]').waitFor({ state: 'detached' });
  await page.waitForTimeout(1100);
  assert.equal(requests.length, 1);
  assert.deepEqual(await page.evaluate(() => window.__metricaCalls), []);
  assert.equal((await consent(page)).choice, 'rejected');
  assert.deepEqual(pageErrors, []);
});

test('brief keeps field data out of analytics and sends the goal only on a confirmed delivery', async t => {
  const { page, context, requests, pageErrors } = await fixture(t, { width: 390, height: 844 });
  let attempts = 0;
  await context.route('https://functions.yandexcloud.net/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type',
    } });
    attempts += 1;
    return route.fulfill({
      status: attempts === 1 ? 500 : 200,
      headers: { 'Access-Control-Allow-Origin': origin },
      json: { ok: attempts > 1 },
    });
  });
  await page.goto(origin + '/brief/?lang=en&service=website&estimate=private-estimate#private-fragment');
  assert.equal(await page.locator('#details').inputValue(), 'private-estimate');
  assert.equal(await page.locator('input[value="website"]').isChecked(), true);
  assert.equal(await settings(page).getAttribute('aria-checked'), 'false');
  await panel(page).waitFor();
  assert.equal(await panel(page).locator('a').getAttribute('href'), '/en/info/#doc-privacy');
  const submit = page.getByRole('button', { name: 'Send brief' });
  const submitBox = await submit.boundingBox();
  const noticeBox = await panel(page).boundingBox();
  assert.ok(noticeBox.y >= submitBox.y + submitBox.height);
  assert.ok(noticeBox.x >= 0 && noticeBox.x + noticeBox.width <= 390);
  await accept(page).click();
  assert.deepEqual((await calls(page, 2))[1].slice(1), ['hit', origin + '/brief/', { referer: '' }]);
  assert.deepEqual(goals(await page.evaluate(() => window.__metricaCalls)), []);
  await page.getByText('Email', { exact: true }).click();
  await page.locator('#contact').fill('contact@example.test');
  await page.locator('#details').fill('private-content');
  assert.deepEqual(goals(await calls(page, 3)), ['brief_start']);

  await submit.click();
  await page.getByRole('alert').waitFor();
  assert.equal(attempts, 1);
  assert.deepEqual(goals(await page.evaluate(() => window.__metricaCalls)), ['brief_start']);
  await submit.click();
  await page.locator('.brief__success').waitFor();
  assert.equal(attempts, 2);
  const sent = await calls(page, 4);
  assert.deepEqual(goals(sent), ['brief_start', 'brief_submit_success']);
  assert.doesNotMatch(JSON.stringify(sent), /contact@example|private-(estimate|fragment|content)/);
  assert.equal(requests.length, 1);
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await reject(page).click();
  assert.equal(await page.locator('iframe[src*="metrika-frame"]').count(), 0);
  assert.deepEqual(pageErrors, []);
});

test('an empty ID, outdated consent and blocked storage leave analytics off', async t => {
  const empty = await fixture(t, { counter: false });
  await empty.page.goto(origin + '/en/main/');
  await accept(empty.page).click();
  assert.deepEqual(empty.requests, []);
  assert.equal(await empty.page.locator('iframe[src*="metrika"]').count(), 0);

  const blocked = await fixture(t);
  await blocked.context.addInitScript(key => {
    const getItem = Storage.prototype.getItem;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) throw new DOMException('Storage blocked', 'SecurityError');
      return getItem.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Storage blocked', 'SecurityError');
      return setItem.call(this, name, value);
    };
  }, consentKey);
  await blocked.page.goto(origin + '/en/info/');
  await accept(blocked.page).click();
  await panel(blocked.page).getByRole('status').waitFor();
  assert.equal(await settings(blocked.page).getAttribute('aria-checked'), 'false');
  assert.deepEqual(blocked.requests, []);
  assert.deepEqual(blocked.pageErrors, []);

  const outdated = await fixture(t);
  await outdated.context.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ version: 1, choice: 'accepted', updatedAt: new Date().toISOString() }));
  }, consentKey);
  await outdated.page.goto(origin + '/en/info/');
  await panel(outdated.page).waitFor();
  assert.equal(await settings(outdated.page).getAttribute('aria-checked'), 'false');
  assert.deepEqual(outdated.requests, []);
});

test('all pages with a site footer show consent and settings on desktop and mobile', async t => {
  const files = execFileSync('git', ['ls-files', '-z', '*.html'], { cwd: root, encoding: 'utf8' }).split('\0');
  const paths = [];
  for (const file of files.filter(Boolean)) {
    const html = await readFile(join(root, file), 'utf8');
    if (!html.includes('class="footer footer--studio"')) continue;
    assert.equal(html.match(/<script[^>]+\/Assets\/scripts\/cookie-consent\.js\?v=\d+" defer>/g)?.length, 1, file);
    assert.match(html, /\/Assets\/styles\/site-footer\.css\?v=9"/, file);
    assert.doesNotMatch(html, /mc\.yandex\.ru|googletagmanager\.com/, file);
    paths.push('/' + file.replace(/(^|\/)index\.html$/, '$1'));
  }
  assert.ok(paths.length > 0);
  await Promise.all([390, 1440].map(async width => {
    const { page, context, requests, pageErrors } = await fixture(t, { counter: false, width });
    await context.route('**/*', route => {
      if (['font', 'image', 'media'].includes(route.request().resourceType())) return route.abort();
      return route.fallback();
    });
    const secondPage = await context.newPage();
    secondPage.on('pageerror', error => pageErrors.push(secondPage.url() + ': ' + error.message));
    const batches = [paths.filter((_, index) => index % 2 === 0), paths.filter((_, index) => index % 2 === 1)];
    await Promise.all([page, secondPage].map(async (tab, index) => {
      for (const path of batches[index]) {
        await tab.goto(origin + path, { waitUntil: 'domcontentloaded' });
        await panel(tab).waitFor();
        await settings(tab).waitFor();
        const box = await panel(tab).boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width, path);
      }
    }));
    assert.deepEqual(requests, []);
    assert.deepEqual(pageErrors, []);
  }));
});

test('no-dock pages and small viewports expose functional settings in reduced motion without WebGL', async t => {
  for (const width of [320, 430, 768, 1280, 1920]) {
    const { page, context, requests } = await fixture(t, { width, height: 780, autoCollapse: 160 });
    await context.addInitScript(() => {
      const current = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
        return /webgl/i.test(type) ? null : current.call(this, type, ...rest);
      };
    });
    await page.goto(origin + (width === 320 ? '/ru/cases/front/' : '/en/services/branding/'));
    await launcher(page).waitFor();
    assert.equal(await panel(page).isVisible(), false);
    const art = launcher(page).locator('img');
    await art.evaluate(img => img.decode());
    const rect = await art.boundingBox();
    if (width === 320) {
      const pill = await page.locator('.dock__pill').boundingBox();
      const language = await page.locator('#dock-lang-btn').boundingBox();
      assert.ok(pill.x >= 0 && language.x + language.width <= width);
    }
    assert.ok(rect.x < width && rect.x + rect.width > 0);
    await launcher(page).click();
    await panel(page).waitFor();
    assert.equal(await panel(page).locator('.cookie-art__canvas').count(), 0);
    assert.deepEqual(requests, []);
  }
  const { page, requests } = await fixture(t);
  await page.goto(origin + '/404.html');
  await reject(page).click();
  await page.getByRole('button', { name: 'Настройки cookie' }).click();
  await panel(page).waitFor();
  assert.deepEqual(requests, []);
});

test('mobile form focus suppresses the floating control and revocation preserves the draft', async t => {
  const { page, context, requests } = await fixture(t, { width: 390, height: 844, autoCollapse: 160 });
  await page.goto(origin + '/brief/?lang=en&service=website');
  await launcher(page).waitFor();
  await page.locator('#contact').fill('+79991234567');
  await page.setViewportSize({ width: 390, height: 500 });
  await launcher(page).waitFor({ state: 'hidden' });
  await settings(page).click();
  await calls(page, 2);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.25 });
  await settings(page).click();
  assert.equal(await page.locator('#contact').inputValue(), '+79991234567');
  assert.equal(await page.locator('input[value="website"]').isChecked(), true);
  assert.equal((await consent(page)).choice, 'rejected');
  assert.equal(requests.length, 1);
});

test('mobile document progress stays below the cookie choices', async t => {
  const { page, requests } = await fixture(t, { width: 390, height: 844 });
  await page.goto(origin + '/ru/info/');
  await panel(page).waitFor();
  const notice = await panel(page).boundingBox();
  const status = await page.locator('#info-mobile-status').boundingBox();
  assert.ok(notice.y + notice.height <= status.y);
  await reject(page).click({ timeout: 2000 });
  assert.equal((await consent(page)).choice, 'rejected');
  assert.deepEqual(requests, []);
});

test('the 3D cookie and three crumbs respond separately and release the scene after a choice', async t => {
  const { page, context, requests, pageErrors } = await fixture(t, { counter: false, reducedMotion: 'no-preference' });
  await context.addInitScript(() => {
    const uniform = WebGL2RenderingContext.prototype.uniform3f;
    window.__cookieOffsets = [];
    window.__cookieDraws = 0;
    WebGL2RenderingContext.prototype.uniform3f = function (location, x, y, z) {
      if (this.canvas.classList.contains('cookie-art__canvas')) {
        window.__cookieDraws += 1;
        window.__cookieOffsets.push([x, y, z]);
        if (window.__cookieOffsets.length > 4) window.__cookieOffsets.shift();
      }
      uniform.call(this, location, x, y, z);
    };
  });
  await page.goto(origin + '/ru/main/');
  const canvas = panel(page).locator('.cookie-art__canvas[data-ready]');
  await canvas.waitFor();
  const art = await panel(page).boundingBox();
  await page.mouse.move(art.x + 12, art.y + 35);
  await page.waitForTimeout(300);
  const left = await page.evaluate(() => window.__cookieOffsets);
  await page.mouse.move(art.x + art.width - 12, art.y + 35);
  await page.waitForTimeout(250);
  const right = await page.evaluate(() => window.__cookieOffsets);
  assert.equal(left.length, 4);
  assert.equal(right.length, 4);
  const horizontalTravel = right.map(([x], index) => Math.round((x - left[index][0]) * 1000));
  assert.ok(horizontalTravel.every(delta => delta !== 0));
  assert.ok(new Set(horizontalTravel).size >= 3);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await canvas.waitFor({ state: 'detached' });
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await canvas.waitFor();
  await reject(page).click();
  await canvas.waitFor({ state: 'detached' });
  const drawCount = await page.evaluate(() => window.__cookieDraws);
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => window.__cookieDraws), drawCount);
  assert.deepEqual(requests, []);
  assert.deepEqual(pageErrors, []);

  const fallback = await fixture(t, { counter: false, reducedMotion: 'no-preference' });
  await fallback.context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  const models = [];
  fallback.page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('.glb')) models.push(request);
  });
  await fallback.page.goto(origin + '/ru/main/');
  await panel(fallback.page).locator('img').waitFor();
  await fallback.page.waitForTimeout(500);
  assert.equal(await panel(fallback.page).locator('canvas').count(), 0);
  assert.deepEqual(models, []);
});

test('legal links, calculator and case likes still work with analytics declined', async t => {
  const { page, context, requests, pageErrors } = await fixture(t, { width: 768, height: 1024 });
  let liked = false;
  await context.route('https://93-123-84-71.sslip.io/case-likes*', async route => {
    const method = route.request().method();
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': 'content-type',
    };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (method === 'POST') liked = route.request().postDataJSON().liked;
    return route.fulfill({ headers, json: { count: Number(liked), counts: { front: Number(liked) } } });
  });

  await page.goto(origin + '/ru/cases/front/');
  await panel(page).locator('a').click();
  await page.waitForURL('**/ru/info/#doc-privacy');
  await page.locator('#doc-privacy').waitFor();
  await page.locator('.footer__info-card-list [data-legal-document="terms"]').click();
  await page.waitForURL('**/ru/info/#doc-terms');
  await page.goto(origin + '/en/cases/front/');
  await reject(page).click();
  const like = page.locator('[data-case-like-current]');
  await like.click();
  await page.waitForFunction(() => document.querySelector('[data-case-like-current]').getAttribute('aria-pressed') === 'true');
  await page.waitForFunction(() => document.querySelector('[data-case-like-current] .case-like__count').textContent === '1');
  assert.ok(liked);
  await page.goto(origin + '/en/services/web-design/');
  const quantity = page.locator('[data-estimate-fields] input[inputmode="numeric"]:visible').first();
  const order = page.locator('[data-estimate-order]');
  const initial = await order.getAttribute('href');
  await quantity.fill('11');
  const updated = await order.getAttribute('href');
  assert.notEqual(updated, initial);
  await order.click();
  await page.waitForURL('**/brief/?*');
  assert.equal(await page.locator('#details').inputValue(), new URL(updated).searchParams.get('estimate'));
  await panel(page).waitFor({ state: 'hidden' });
  assert.deepEqual(requests, []);
  assert.deepEqual(pageErrors, []);
});
