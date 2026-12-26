(() => {
  'use strict';

  // Set this to the production counter ID from Yandex Metrica.
  const METRIKA_COUNTER_ID = '115872080';
  const consentKey = 'levmich_cookie_consent';
  const consentVersion = 2;
  const firstNoticeDelay = 750;
  const autoCollapseDelay = 10000;
  const scrollIdleDelay = 150;
  const posterUrl = '/public/figma-assets/cookie-chocolate.webp';
  const cookieModelUrl = '/public/figma-assets/cookie-chocolate.glb';
  const frameUrl = '/Assets/metrika-frame.html';
  const tagUrl = 'https://mc.yandex.ru/metrika/tag.js';
  const footer = document.querySelector('.footer--studio');
  if (document.getElementById('cookie-settings')) return;

  const id = Number(METRIKA_COUNTER_ID);
  const hasCounter = /^[1-9]\d*$/.test(METRIKA_COUNTER_ID) && Number.isSafeInteger(id);
  const disableKey = 'disableYaCounter' + id;
  const texts = {
    ru: {
      title: 'Мы используем cookie',
      notice: 'С вашего согласия мы используем файлы cookie и Яндекс Метрику, чтобы анализировать посещаемость и улучшать работу сайта. Подробнее — в ',
      settings: 'Настройки cookie', privacy: 'политике конфиденциальности',
      analytics: 'Аналитические cookies', accept: 'Принять', reject: 'Отклонить',
      unavailable: 'Браузер не сохранил выбор. Аналитика отключена.',
    },
    en: {
      title: 'We use cookies',
      notice: 'With your consent, we use cookies and Yandex Metrica to understand site traffic and improve the website. Learn more in our ',
      settings: 'Cookie settings', privacy: 'privacy policy',
      analytics: 'Analytics cookies', accept: 'Accept', reject: 'Decline',
      unavailable: 'Your browser couldn’t save your choice. Analytics is off.',
    },
  };

  function readConsent() {
    try {
      const record = JSON.parse(localStorage.getItem(consentKey));
      if (record?.version === consentVersion && typeof record.updatedAt === 'string'
        && Number.isFinite(Date.parse(record.updatedAt))
        && (record.choice === 'accepted' || record.choice === 'rejected')) return record.choice;
    } catch { /* Storage can be blocked by browser settings. */ }
    return 'unset';
  }

  let consent = readConsent();
  let frame;
  const queuedGoals = new Set();
  const sentGoals = new Set();

  function clearMetricaStorage() {
    // Limit removal to documented, unambiguous Metrica keys on this origin.
    const cookies = ['_ym_metrika_enabled', '_ym_isad', '_ym_uid', '_ym_fa', '_ym_d',
      '_ym_ucs', '_ym_hostIndex', '_ym_debug', '_ym_sup_debug', '_ym_visorc_' + id];
    try {
      const present = new Set(document.cookie.split(/;\s*/).map(cookie => cookie.split('=')[0]));
      for (const name of cookies) {
        if (!present.has(name)) continue;
        document.cookie = name + '=; Max-Age=0; Path=/';
        if (location.hostname.includes('.')) {
          document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
        }
      }
    } catch { /* Cookies may be unavailable. */ }
    try {
      for (const suffix of ['lastHit', 'lsid', 'reqNum', '0_reqNum']) localStorage.removeItem('_ym' + id + (suffix === '0_reqNum' ? ':' : '_') + suffix);
      for (const key of ['_ym_uid', '_ym_retryReqs', '_ym_hide_phones', '_ym_synced']) localStorage.removeItem(key);
    } catch { /* Local storage may be unavailable. */ }
    try {
      for (const key of ['_ym_debugger_state', '_ym_turbo_uid']) sessionStorage.removeItem(key);
    } catch { /* Session storage may be unavailable. */ }
  }

  function stopCounter() {
    if (frame) {
      // Set the official opt-out flag before discarding the tag's document.
      if (frame.contentWindow) frame.contentWindow[disableKey] = true;
      frame.remove();
      frame = undefined;
    }
    queuedGoals.clear();
    if (hasCounter) clearMetricaStorage();
  }

  function goal(name) {
    if (!frame || consent !== 'accepted' || readConsent() !== 'accepted' || sentGoals.has(name)) return;
    if (!frame.contentWindow?.ym) {
      queuedGoals.add(name);
      return;
    }
    sentGoals.add(name);
    try { frame.contentWindow.ym(id, 'reachGoal', name); } catch { /* Analytics is optional. */ }
  }

  function startCounter() {
    if (!hasCounter || frame || consent !== 'accepted') return;

    // Run the vendor tag in a clean document without the brief's form, URL or referrer.
    const counter = document.createElement('iframe');
    counter.hidden = true;
    counter.title = 'Analytics';
    counter.referrerPolicy = 'no-referrer';
    counter.src = frameUrl;
    frame = counter;
    counter.addEventListener('load', () => {
      if (frame !== counter || readConsent() !== 'accepted') return;
      const counterWindow = counter.contentWindow;
      const counterDocument = counter.contentDocument;
      if (!counterDocument?.documentElement.hasAttribute('data-metrika-frame')) return;

      // The tag's own settings request can also use its document URL.
      // Expose the public path in the frame, leaving the form URL untouched.
      const path = document.body.classList.contains('error-page') ? '/404.html' : location.pathname;
      const pageUrl = location.origin + path;
      counterWindow.history.replaceState(null, '', pageUrl);
      counterWindow[disableKey] = false;
      const ym = function () { ym.a.push(arguments); };
      ym.a = [];
      ym.l = Date.now();
      counterWindow.ym = ym;

      ym(id, 'init', {
        defer: true,
        webvisor: false,
        clickmap: false,
        trackLinks: false,
        trackHash: false,
        accurateTrackBounce: false,
        ecommerce: false,
        disableYtm: true,
        sendTitle: false,
      });
      // Path only. In particular, the calculator passes its estimate in the brief query.
      ym(id, 'hit', pageUrl, { referer: '' });
      if (/^\/(ru|en)\/services\/(web-design|vibe-site|app-design|branding|bot)(?:\/|$)/.test(location.pathname)) {
        goal('service_view');
      }
      for (const name of queuedGoals) goal(name);
      queuedGoals.clear();

      const script = counterDocument.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = tagUrl;
      script.addEventListener('error', () => {
        if (frame !== counter) return;
        ym.a.length = 0;
        counterWindow.ym = () => {};
      }, { once: true });
      counterDocument.head.append(script);
    }, { once: true });
    document.body.append(counter);
  }

  document.addEventListener('levmich:brief-start', () => goal('brief_start'));
  document.addEventListener('levmich:brief-success', () => goal('brief_submit_success'));

  function cookieArt() {
    const art = document.createElement('span');
    art.className = 'cookie-art';
    art.setAttribute('aria-hidden', 'true');
    const poster = new Image();
    poster.alt = '';
    poster.decoding = 'async';
    poster.src = posterUrl;
    art.append(poster);
    return art;
  }

  const panel = document.createElement('aside');
  panel.className = 'cookie-notice';
  panel.id = 'cookie-settings';
  panel.setAttribute('aria-labelledby', 'cookie-notice-title');
  panel.hidden = true;
  panel.innerHTML = [
    '<div class="cookie-notice__body"><div class="cookie-notice__text">',
    '<h2 id="cookie-notice-title"></h2>',
    '<p class="cookie-notice__copy"><span></span><a></a>.</p>',
    '</div></div>',
    '<p class="cookie-notice__error" role="status" hidden></p>',
    '<div class="cookie-notice__actions">',
    '<button class="cookie-notice__choice" type="button" data-choice="rejected"></button>',
    '<button class="cookie-notice__choice" type="button" data-choice="accepted"></button>',
    '</div>',
  ].join('');

  const noticeArt = cookieArt();
  const heading = panel.querySelector('h2');
  const copy = panel.querySelector('.cookie-notice__copy span');
  const policy = panel.querySelector('.cookie-notice__copy a');
  const error = panel.querySelector('.cookie-notice__error');
  const accept = panel.querySelector('[data-choice="accepted"]');
  const reject = panel.querySelector('[data-choice="rejected"]');
  panel.firstElementChild.prepend(noticeArt);

  const dock = document.querySelector('.dock');
  const dockLanguage = dock?.querySelector('.dock__pill > .dock__lang-btn');
  const brief = document.body.classList.contains('brief-page');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = document.createElement('button');
  compact.type = 'button';
  compact.className = dockLanguage ? 'cookie-launcher cookie-launcher--dock' : 'cookie-launcher cookie-launcher--floating';
  compact.setAttribute('aria-controls', panel.id);
  compact.hidden = true;
  const compactArt = cookieArt();
  compact.append(compactArt);
  if (dockLanguage) {
    dockLanguage.before(compact);
    panel.classList.add('cookie-notice--dock');
  } else {
    document.body.append(compact);
  }
  if (footer) footer.before(panel);
  else document.body.append(panel);

  let toggle;
  let toggleLabel;
  let toggleError;
  let legalLinks = [];
  const fallbackButtons = [];
  const infoLink = footer?.querySelector('a.footer__info-card');

  if (infoLink) {
    // The existing title/arrow link, document links and switch are siblings.
    const card = document.createElement('div');
    card.className = infoLink.className + ' footer__info-card--cookies';
    const list = infoLink.querySelector('.footer__info-card-list');
    const head = infoLink.querySelector('.footer__info-card-head');
    const serviceLabel = infoLink.querySelector('.footer__info-card-service-label');
    infoLink.replaceWith(card);
    infoLink.className = head.className;
    infoLink.replaceChildren(...head.childNodes);
    const docs = ['oferta', 'privacy', 'terms'];
    legalLinks = [...list.children].map((label, index) => {
      const link = document.createElement('a');
      link.dataset.legalDocument = docs[index];
      label.replaceWith(link);
      link.append(label);
      return link;
    });

    const controls = document.createElement('div');
    controls.className = 'footer-cookie';
    toggleLabel = document.createElement('span');
    toggleLabel.id = 'footer-cookie-label';
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'footer-cookie__switch';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-labelledby', toggleLabel.id);
    toggle.append(cookieArt());
    toggleError = document.createElement('p');
    toggleError.className = 'footer-cookie__error';
    toggleError.setAttribute('role', 'status');
    toggleError.hidden = true;
    controls.append(toggleLabel, toggle, toggleError);
    card.append(infoLink, list, controls);
    if (serviceLabel) card.append(serviceLabel);
  }

  function addSettingsButton(host) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cookie-settings-button';
    button.setAttribute('aria-controls', panel.id);
    host.append(button);
    fallbackButtons.push(button);
  }

  if (!infoLink || brief) {
    const preferences = document.createElement('div');
    preferences.className = brief ? 'cookie-fallback cookie-fallback--brief' : 'cookie-fallback';
    panel.after(preferences);
    addSettingsButton(preferences);
  }

  let view = 'waiting';
  let opener;
  let animations = [];
  let generation = 0;
  let firstTimer;
  let collapseTimer;
  let remaining = autoCollapseDelay;
  let collapseAt;
  let manuallyOpened = false;
  let pointerInside = false;
  let lastPageScroll = -Infinity;
  const motionTiming = { duration: 420, easing: 'cubic-bezier(.22,.61,.36,1)' };

  function updateSwitch() {
    toggle?.setAttribute('aria-checked', String(consent === 'accepted'));
  }

  function localize() {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
    const labels = texts[lang];
    heading.textContent = labels.title;
    copy.textContent = labels.notice;
    policy.textContent = labels.privacy;
    policy.href = '/' + lang + '/info/#doc-privacy';
    error.textContent = labels.unavailable;
    accept.textContent = labels.accept;
    reject.textContent = labels.reject;
    compact.setAttribute('aria-label', labels.settings);
    for (const button of fallbackButtons) button.textContent = labels.settings;
    for (const link of legalLinks) link.href = '/' + lang + '/info/#doc-' + link.dataset.legalDocument;
    if (toggleLabel) {
      toggleLabel.textContent = labels.analytics;
      toggleError.textContent = labels.unavailable;
    }
  }

  function pauseCollapse() {
    if (!collapseTimer) return;
    clearTimeout(collapseTimer);
    collapseTimer = undefined;
    remaining = Math.max(0, collapseAt - performance.now());
  }

  function resumeCollapse() {
    if (collapseTimer || view !== 'notice' || manuallyOpened || consent !== 'unset' || document.hidden
      || pointerInside || panel.contains(document.activeElement)) return;
    collapseAt = performance.now() + remaining;
    collapseTimer = window.setTimeout(() => {
      collapseTimer = undefined;
      remaining = 0;
      if (!pointerInside && !panel.contains(document.activeElement)) show('compact');
    }, remaining);
  }

  function animate(element, keyframes, timing) {
    const effect = element.animate(keyframes, timing);
    animations.push(effect);
    return effect;
  }

  function positionNotice() {
    if (!dockLanguage) return;
    const rect = dock.getBoundingClientRect();
    const readingStatus = dock.querySelector('#info-mobile-status');
    const statusRect = readingStatus?.getBoundingClientRect();
    const statusTop = statusRect?.height && getComputedStyle(readingStatus).visibility !== 'hidden'
      ? statusRect.top : rect.top;
    const height = document.documentElement.clientHeight;
    panel.style.setProperty('--cookie-dock-offset', Math.max(16, height - Math.min(rect.top, statusTop) + 10) + 'px');
  }

  function animateTravel(from, to, timing) {
    if (!from?.width || !to?.width || !from.height || !to.height) return;
    const traveling = cookieArt();
    traveling.classList.add('cookie-art--travel');
    Object.assign(traveling.style, {
      left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px',
    });
    document.body.append(traveling);
    const destination = 'translate(' + (to.left - from.left) + 'px,' + (to.top - from.top) + 'px) scale('
      + (to.width / from.width) + ',' + (to.height / from.height) + ')';
    const flight = animate(traveling, [{ transform: 'none' }, { transform: destination }], timing);
    flight.finished.then(() => traveling.remove(), () => traveling.remove());
  }

  function show(next, timing = motionTiming) {
    if (next === view) return;
    const previous = view;
    const open = next === 'notice';
    const small = next === 'compact';
    const involvesCompact = small || previous === 'compact';
    const move = !reduceMotion.matches && typeof panel.animate === 'function' && !document.hidden;
    const changing = ++generation;
    for (const effect of animations) effect.cancel();
    animations = [];
    pauseCollapse();
    view = next;

    const oldArt = previous === 'notice' ? noticeArt : previous === 'compact' ? compactArt : null;
    const from = oldArt?.getBoundingClientRect();
    const focused = document.activeElement;
    panel.hidden = !open && previous !== 'notice';
    panel.inert = !open;
    panel.removeAttribute('data-transitioning');
    compact.removeAttribute('data-transitioning');
    if (open) {
      error.hidden = true;
      positionNotice();
      pointerInside = panel.matches(':hover');
    } else {
      pointerInside = false;
    }

    if (involvesCompact) {
      compact.hidden = false;
      const gap = dockLanguage ? getComputedStyle(compact.parentElement).columnGap : '0px';
      compact.style.setProperty('--cookie-dock-gap', gap === 'normal' ? '0px' : gap);
      compact.toggleAttribute('data-expanded', small);
    }

    const destination = open ? noticeArt : small ? compactArt : null;
    const to = destination?.getBoundingClientRect();
    const flying = move && from?.width && to?.width && ((previous === 'notice' && small) || (previous === 'compact' && open));

    if (move) {
      if (open || previous === 'notice') {
        const closed = { opacity: 0, transform: 'translateY(12px) scale(.93)' };
        const shown = { opacity: 1, transform: 'none' };
        animate(panel, open ? [closed, shown] : [shown, closed], timing);
      }
      if (involvesCompact && dockLanguage) {
        const collapsed = { width: '0px', marginInlineStart: 'calc(-1 * var(--cookie-dock-gap))' };
        const expanded = { width: getComputedStyle(compact).getPropertyValue('--cookie-launcher-size').trim(), marginInlineStart: '0px' };
        animate(compact, small ? [collapsed, expanded] : [expanded, collapsed], timing);
      }
      if (flying) animateTravel(from, to, timing);
    }

    if (flying) {
      panel.setAttribute('data-transitioning', '');
      compact.setAttribute('data-transitioning', '');
    }
    compact.disabled = !small || Boolean(flying);
    compact.setAttribute('aria-expanded', 'false');
    for (const button of fallbackButtons) button.setAttribute('aria-expanded', String(open && opener === button));

    if (!open && panel.contains(focused)) {
      if (opener?.isConnected && opener !== compact) opener.focus({ preventScroll: true });
      else if (!small) dock?.querySelector('.dock__menu-btn')?.focus({ preventScroll: true });
    }

    function finish() {
      if (changing !== generation) return;
      panel.hidden = !open;
      compact.hidden = !small;
      compact.disabled = !small;
      panel.removeAttribute('data-transitioning');
      compact.removeAttribute('data-transitioning');
      if (small && panel.contains(focused)) compact.focus({ preventScroll: true });
      if (!open) opener = undefined;
      updateProtectedArea();
    }

    if (animations.length) Promise.allSettled(animations.map(effect => effect.finished)).then(finish);
    else finish();
    if (open) resumeCollapse();
    updateProtectedArea();
    updateModel();
  }

  function openSettings(button) {
    opener = button;
    manuallyOpened = true;
    show('notice');
    policy.focus({ preventScroll: !brief });
  }

  function scheduleFirstNotice() {
    clearTimeout(firstTimer);
    firstTimer = window.setTimeout(() => {
      if (consent === 'unset' && view === 'waiting') show('notice');
    }, firstNoticeDelay);
  }

  function choose(choice, throughToggle = false) {
    if (toggleError) toggleError.hidden = true;
    try {
      localStorage.setItem(consentKey, JSON.stringify({
        version: consentVersion, choice, updatedAt: new Date().toISOString(),
      }));
      if (readConsent() !== choice) throw new Error('Consent storage unavailable');
    } catch {
      try { localStorage.removeItem(consentKey); } catch { /* Storage is blocked. */ }
      consent = 'unset';
      stopCounter();
      updateSwitch();
      pauseCollapse();
      manuallyOpened = true;
      if (throughToggle) toggleError.hidden = false;
      else error.hidden = false;
      return;
    }

    consent = choice;
    updateSwitch();
    if (choice === 'accepted') startCounter();
    else stopCounter();
    show('closed');
  }

  function syncConsent() {
    const next = readConsent();
    if (next === consent) return;
    consent = next;
    if (toggleError) toggleError.hidden = true;
    updateSwitch();
    if (next === 'accepted') startCounter();
    else stopCounter();
    if (next === 'unset') {
      manuallyOpened = false;
      remaining = autoCollapseDelay;
      if (view === 'notice') resumeCollapse();
      else {
        show('waiting');
        scheduleFirstNotice();
      }
    } else {
      show('closed');
    }
  }

  const protectedControls = [...document.querySelectorAll(
    'main :is(.not-found__return, .not-found__menu-link, .studio-button, button, input, select, textarea)'
  )];
  let protectedAreaFrame;
  function updateProtectedArea() {
    if (dockLanguage) return;
    const visual = window.visualViewport;
    const keyboardOpen = visual && window.innerHeight - visual.height > 100 && visual.scale < 1.15;
    const editing = document.activeElement?.matches('input:not([type="radio"]):not([type="checkbox"]), textarea, select');
    const control = view === 'notice' && !brief ? panel : view === 'compact' ? compact : null;
    if (!control) return;
    const suppress = Boolean(keyboardOpen || editing);
    if (control.hasAttribute('data-suppressed') !== suppress) {
      control.toggleAttribute('data-suppressed', suppress);
      if (control === panel) updateModel();
    }
    control.style.removeProperty('--cookie-protected-offset');
    if (suppress) return;

    const box = control.getBoundingClientRect();
    let height = 0;
    const candidates = protectedControls.map(element => element.getBoundingClientRect())
      .filter(rect => rect.height && rect.right > box.left && rect.left < box.right);
    for (const rect of candidates.sort((a, b) => b.bottom - a.bottom)) {
      if (rect.top < box.bottom - height && rect.bottom > box.top - height) {
        height = box.bottom - rect.top + 8;
      }
    }
    if (height && box.top - height >= 8) control.style.setProperty('--cookie-protected-offset', height + 'px');
    else if (height && view === 'compact') control.setAttribute('data-suppressed', '');
  }

  function scheduleProtectedArea() {
    if (dockLanguage || protectedAreaFrame || (view !== 'notice' && view !== 'compact')) return;
    protectedAreaFrame = requestAnimationFrame(() => {
      protectedAreaFrame = undefined;
      updateProtectedArea();
    });
  }

  // Keep the WebGL scene alive only while the large art is visible.
  let modelVisible = false;
  let modelController;
  let modelUnavailable = false;
  function updateModel() {
    const eligible = view === 'notice' && modelVisible && !panel.hasAttribute('data-suppressed')
      && !document.hidden && !reduceMotion.matches;
    if (!eligible) {
      modelController?.abort();
      modelController = undefined;
      return;
    }
    if (modelController || modelUnavailable || navigator.connection?.saveData) return;
    const controller = new AbortController();
    modelController = controller;
    import('./cookie-model.js?v=2')
      .then(module => {
        if (controller.signal.aborted) return;
        return module.mountCookieModel(noticeArt, cookieModelUrl, panel, controller.signal);
      })
      .then(model => {
        if (!controller.signal.aborted && !model) modelUnavailable = true;
      })
      .catch(() => {
        if (!controller.signal.aborted) modelUnavailable = true;
      });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      modelVisible = entry.isIntersecting;
      updateModel();
    }).observe(noticeArt);
    reduceMotion.addEventListener('change', updateModel);
  }

  panel.addEventListener('pointerenter', () => {
    pointerInside = true;
    pauseCollapse();
  });
  panel.addEventListener('pointerleave', () => {
    pointerInside = false;
    resumeCollapse();
  });
  panel.addEventListener('focusin', pauseCollapse);
  panel.addEventListener('focusout', () => queueMicrotask(resumeCollapse));
  panel.addEventListener('pointerdown', () => {
    manuallyOpened = true;
    pauseCollapse();
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') show(consent === 'unset' ? 'compact' : 'closed');
  });
  accept.addEventListener('click', () => choose('accepted'));
  reject.addEventListener('click', () => choose('rejected'));
  toggle?.addEventListener('click', () => choose(consent === 'accepted' ? 'rejected' : 'accepted', true));
  compact.addEventListener('click', () => openSettings(compact));
  for (const button of fallbackButtons) button.addEventListener('click', () => openSettings(button));

  window.addEventListener('resize', positionNotice, { passive: true });
  window.addEventListener('resize', scheduleProtectedArea, { passive: true });
  window.addEventListener('scroll', () => {
    const now = performance.now();
    const starting = now - lastPageScroll > scrollIdleDelay;
    lastPageScroll = now;
    // Reopening settings during smooth scrolling should survive the rest of that scroll.
    if (starting && dockLanguage && consent === 'unset' && (view === 'waiting' || view === 'notice')) {
      show('compact', { ...motionTiming, duration: 240 });
    }
    scheduleProtectedArea();
  }, { passive: true });
  window.visualViewport?.addEventListener('resize', updateProtectedArea, { passive: true });
  document.addEventListener('focusin', updateProtectedArea);
  document.addEventListener('focusout', () => queueMicrotask(updateProtectedArea));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseCollapse();
    else resumeCollapse();
    updateModel();
  });
  if (dockLanguage && 'ResizeObserver' in window) new ResizeObserver(positionNotice).observe(dock);
  new MutationObserver(localize).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  localize();
  updateSwitch();
  if (consent === 'unset') {
    const navigation = performance.getEntriesByType('navigation')[0];
    if (document.readyState === 'complete' || navigation?.domContentLoadedEventStart) scheduleFirstNotice();
    else document.addEventListener('DOMContentLoaded', scheduleFirstNotice, { once: true });
  } else {
    show('closed');
    if (consent === 'accepted') startCounter();
    else stopCounter();
  }

  window.addEventListener('storage', event => {
    if (event.key === consentKey || event.key === null) syncConsent();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) syncConsent(); });
})();
