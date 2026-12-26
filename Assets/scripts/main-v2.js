/* ============================================================
   Levmich Studio — клиентская логика.
   Подключения через CDN: GSAP, ScrollTrigger, Lenis.
   ============================================================ */

(() => {
  'use strict';

  // ------- Гварды и помощники --------------------------------
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const portraitLayout = window.matchMedia('(orientation: portrait)');
  const isPortrait = () => portraitLayout.matches;
  const langCodes = new Set(['ru', 'en']);
  const navigate = href => {
    if (window.levmichPageTransition) window.levmichPageTransition.navigate(href);
    else window.location.assign(href);
  };

  const pathSegments = (path = window.location.pathname) => path.split('/').filter(Boolean);
  const routeLangFromPath = (path = window.location.pathname) => {
    const first = pathSegments(path)[0];
    return langCodes.has(first) ? first : '';
  };
  const stripLangFromPath = (path = window.location.pathname) => {
    const parts = pathSegments(path);
    if (langCodes.has(parts[0])) parts.shift();
    return `/${parts.join('/')}`.replace(/\/$/, '') || '/';
  };
  const currentRouteLang = () => {
    const bodyLang = document.body?.dataset?.lang;
    return bodyLang === 'en' || bodyLang === 'ru' ? bodyLang : (routeLangFromPath() || 'ru');
  };
  const langRoute = (route, lang = currentRouteLang()) => {
    const cleanRoute = String(route || '').replace(/^\/+|\/+$/g, '') || 'main';
    return `/${lang}/${cleanRoute}/`;
  };
  const searchWithoutLang = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('lang');
    const value = params.toString();
    return value ? `?${value}` : '';
  };

  initCaseVideos();
  initLanguageSwitch();
  initTypographyPolish();
  initServicesNotice();
  initCaseLikes();
  initEdgeReflection();

  function initCaseVideos() {
    const videos = $$('video[data-case-video]');
    if (!videos.length) return;

    const playVideo = (video) => {
      if (!video || !document.body.contains(video)) return;
      video.muted = true;
      video.defaultMuted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');

      const promise = video.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    };

    // Разметка держит адрес ролика в data-src, а не в src: пока наблюдатель
    // не «взведёт» видео, браузер не качает ни байта. Здесь только флаги
    // воспроизведения — preload остаётся 'none' до armVideo().
    const prepareVideo = (video) => {
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true });
    };

    const armVideo = (video) => {
      if (video.dataset.caseVideoReady === 'true') return;
      const sources = $$('source[data-src]', video);
      if (!sources.length) return;
      video.dataset.caseVideoReady = 'true';
      sources.forEach(source => {
        source.src = source.dataset.src;
      });
      video.preload = 'auto';
      video.setAttribute('preload', 'auto');
      video.load();

      const play = () => playVideo(video);
      video.addEventListener('loadedmetadata', play, { once: true });
      video.addEventListener('canplay', play, { once: true });
      window.setTimeout(play, 120);
      window.setTimeout(play, 700);
      window.setTimeout(play, 1600);
    };

    videos.forEach(prepareVideo);

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          armVideo(entry.target);
          observer.unobserve(entry.target);
        });
      }, { rootMargin: '900px 0px', threshold: 0.01 });
      videos.forEach(video => observer.observe(video));
    } else {
      videos.forEach(armVideo);
    }

    const retryAll = () => videos.forEach(video => {
      if (video.dataset.caseVideoReady === 'true' && video.paused) playVideo(video);
    });
    window.addEventListener('load', retryAll, { once: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) retryAll();
    });
    ['touchstart', 'pointerdown', 'click'].forEach(eventName => {
      document.addEventListener(eventName, retryAll, { passive: true });
    });
  }

  function initEdgeReflection() {
    if (reduceMotion || window.matchMedia('(pointer: coarse)').matches) return;

    const selector = [
      '.dock__pill',
      '.dock__menu',
      '.info-side__list',
      '.info-complete',
    ].join(',');

    $$(selector).forEach(el => {
      let raf = 0;
      let px = 50;
      let py = 50;

      const setPoint = () => {
        raf = 0;
        el.style.setProperty('--edge-x', `${px.toFixed(2)}%`);
        el.style.setProperty('--edge-y', `${py.toFixed(2)}%`);
      };

      el.addEventListener('pointerenter', event => {
        el.classList.add('is-edge-hot');
        const rect = el.getBoundingClientRect();
        px = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
        py = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
        setPoint();
      }, { passive: true });

      el.addEventListener('pointermove', event => {
        const rect = el.getBoundingClientRect();
        px += (((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100 - px) * 0.42;
        py += (((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100 - py) * 0.42;
        if (!raf) raf = requestAnimationFrame(setPoint);
      }, { passive: true });

      el.addEventListener('pointerleave', () => {
        el.classList.remove('is-edge-hot');
      }, { passive: true });
    });
  }

  function initCaseLikes() {
    const config = {
      endpoint: 'https://93-123-84-71.sslip.io/case-likes',
      slugs: ['limo', 'chess', 'three', 'wedding', 'front', 'lyutik', 'azim'],
      visitorKey: 'levmich-case-like-visitor:v1',
      likedKey: 'levmich-case-liked:v2',
      countsCacheKey: 'levmich-case-like-counts:v1',
    };
    const labels = {
      ru: {
        like: 'Поставить лайк кейсу',
        liked: 'Убрать лайк с кейса',
        count: 'лайков',
        unavailable: 'Лайки временно недоступны',
      },
      en: {
        like: 'Like this case',
        liked: 'Remove like from this case',
        count: 'likes',
        unavailable: 'Likes are temporarily unavailable',
      },
    };
    const pageSlugs = {
      caseLimo: 'limo',
      caseChess: 'chess',
      caseThree: 'three',
      caseWedding: 'wedding',
      caseFront: 'front',
      caseLyutik: 'lyutik',
      caseAzim: 'azim',
    };
    const controlsBySlug = new Map();
    const countsBySlug = new Map(config.slugs.map(slug => [slug, 0]));
    const likeQueuesBySlug = new Map();
    const latestActionBySlug = new Map(config.slugs.map(slug => [slug, 0]));

    const currentLabels = () => labels[document.body.dataset.lang === 'en' ? 'en' : 'ru'];

    function readLiked() {
      try {
        const value = JSON.parse(localStorage.getItem(config.likedKey) || '[]');
        return Array.isArray(value) ? new Set(value) : new Set();
      } catch (_) {
        return new Set();
      }
    }

    function writeLiked(set) {
      try {
        localStorage.setItem(config.likedKey, JSON.stringify(Array.from(set)));
      } catch (_) {}
    }

    function readCachedCounts() {
      try {
        const value = JSON.parse(localStorage.getItem(config.countsCacheKey) || '{}');
        return value && typeof value === 'object' ? value : {};
      } catch (_) {
        return {};
      }
    }

    function writeCachedCounts() {
      try {
        localStorage.setItem(config.countsCacheKey, JSON.stringify(Object.fromEntries(countsBySlug)));
      } catch (_) {}
    }

    let sessionVisitorId;
    function visitorId() {
      if (sessionVisitorId) return sessionVisitorId;
      try {
        const existing = localStorage.getItem(config.visitorKey);
        if (existing) return existing;
        const next = window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(config.visitorKey, next);
        return next;
      } catch (_) {
        sessionVisitorId = `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        return sessionVisitorId;
      }
    }

    function pageCaseSlug() {
      const fromDataset = pageSlugs[document.body.dataset.caseId];
      if (fromDataset) return fromDataset;
      if (document.body.classList.contains('case--limo')) return 'limo';
      if (document.body.classList.contains('case--chess')) return 'chess';
      if (document.body.classList.contains('case--three')) return 'three';
      if (document.body.classList.contains('case--wedding')) return 'wedding';
      if (document.body.classList.contains('case--front')) return 'front';
      return '';
    }

    function controlParts(control) {
      return {
        count: control.querySelector('.case-like__count'),
        heart: control.querySelector('.case-like__heart'),
      };
    }

    function updateControl(control, slug) {
      const l = currentLabels();
      const interactive = control.dataset.caseLikeReadonly !== 'true';
      const liked = interactive && readLiked().has(slug);
      const count = countsBySlug.get(slug) || 0;
      const parts = controlParts(control);
      control.classList.toggle('is-liked', liked);
      if (interactive) {
        control.setAttribute('aria-pressed', liked ? 'true' : 'false');
        control.setAttribute('aria-label', liked ? `${l.liked}: ${count}` : `${l.like}: ${count}`);
      } else {
        control.removeAttribute('aria-pressed');
        control.setAttribute('aria-label', `${count} ${l.count}`);
      }
      if (parts.count) parts.count.textContent = String(count);
    }

    function updateSlug(slug) {
      (controlsBySlug.get(slug) || []).forEach(control => updateControl(control, slug));
    }

    function bounceControl(control) {
      control.classList.add('is-liked-bounce');
      window.setTimeout(() => control.classList.remove('is-liked-bounce'), 460);
    }

    async function fetchJsonWithTimeout(url, options = {}, timeout = 4500) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeout);
      try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        const responseText = await response.text();
        const result = responseText ? JSON.parse(responseText) : null;
        if (!response.ok) throw new Error(`Request failed: ${response.status} ${responseText}`);
        return result;
      } finally {
        window.clearTimeout(timer);
      }
    }

    async function setCaseLike(slug, visitorHash, liked) {
      return fetchJsonWithTimeout(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ case_slug: slug, visitor_hash: visitorHash, liked }),
      }, 8000);
    }

    function applyLikedState(slug, liked, count) {
      countsBySlug.set(slug, Math.max(0, count));
      writeLiked(liked);
      writeCachedCounts();
      updateSlug(slug);
    }

    function setSlugLoading(slug, isLoading) {
      (controlsBySlug.get(slug) || []).forEach(control => {
        if (control.dataset.caseLikeReadonly !== 'true') {
          control.classList.toggle('is-loading', isLoading);
        }
      });
    }

    function likeQueue(slug) {
      if (!likeQueuesBySlug.has(slug)) {
        likeQueuesBySlug.set(slug, { actions: [], syncing: false });
      }
      return likeQueuesBySlug.get(slug);
    }

    function reconcileLikeAction(action, row) {
      if (action.id !== latestActionBySlug.get(action.slug)) return;

      const liked = readLiked();
      const serverCount = Number(row?.likes_count);
      const nextCount = Number.isFinite(serverCount)
        ? serverCount
        : countsBySlug.get(action.slug) || 0;

      if (row?.did_like === true) {
        liked.add(action.slug);
      } else if (row?.did_like === false) {
        liked.delete(action.slug);
      } else if (action.nextLiked) {
        liked.add(action.slug);
      } else {
        liked.delete(action.slug);
      }

      applyLikedState(action.slug, liked, nextCount);
    }

    function showLikeError(action, error) {
      console.warn(error);
      if (action.id !== latestActionBySlug.get(action.slug)) return;

      const l = currentLabels();
      applyLikedState(action.slug, action.previousLiked, action.previousCount);
      (controlsBySlug.get(action.slug) || []).forEach(control => {
        if (control.dataset.caseLikeReadonly === 'true') return;
        control.classList.add('is-error');
        control.setAttribute('aria-label', l.unavailable);
        window.setTimeout(() => control.classList.remove('is-error'), 1600);
      });
    }

    async function drainLikeQueue(slug) {
      const queue = likeQueue(slug);
      if (queue.syncing) return;

      queue.syncing = true;
      setSlugLoading(slug, true);
      try {
        while (queue.actions.length) {
          const action = queue.actions.shift();
          try {
            const row = await setCaseLike(slug, action.visitorHash, action.nextLiked);
            reconcileLikeAction(action, row);
          } catch (error) {
            queue.actions.length = 0;
            showLikeError(action, error);
          }
        }
      } finally {
        queue.syncing = false;
        if (!queue.actions.length) setSlugLoading(slug, false);
        else drainLikeQueue(slug);
      }
    }

    function enqueueLikeAction(action) {
      const queue = likeQueue(action.slug);
      queue.actions.push(action);
      drainLikeQueue(action.slug);
    }

    function registerControl(control, slug, options = {}) {
      if (!control || !config.slugs.includes(slug)) return;
      control.dataset.caseLike = slug;
      if (options.readonly) control.dataset.caseLikeReadonly = 'true';
      if (!controlsBySlug.has(slug)) controlsBySlug.set(slug, []);
      controlsBySlug.get(slug).push(control);
      updateControl(control, slug);
      if (options.readonly) return;

      control.addEventListener('click', async event => {
        event.preventDefault();
        event.stopPropagation();

        const liked = readLiked();
        const wasLiked = liked.has(slug);
        const nextLiked = !wasLiked;
        const previousLiked = new Set(liked);
        const previousCount = countsBySlug.get(slug) || 0;
        const optimisticCount = Math.max(0, previousCount + (nextLiked ? 1 : -1));
        const visitorHash = visitorId();
        const actionId = (latestActionBySlug.get(slug) || 0) + 1;
        latestActionBySlug.set(slug, actionId);

        if (nextLiked) {
          liked.add(slug);
        } else {
          liked.delete(slug);
        }
        applyLikedState(slug, liked, optimisticCount);
        bounceControl(control);
        enqueueLikeAction({
          id: actionId,
          slug,
          wasLiked,
          nextLiked,
          visitorHash,
          previousLiked,
          previousCount,
        });
      });
    }

    function createPortfolioButtons() {
      $$('.portfolio-case[data-case]').forEach(card => {
        const slug = card.dataset.case;
        const copy = $('.portfolio-case__copy', card);
        const tags = $('.portfolio-case__tags', card);
        if (!copy || copy.querySelector('.case-like')) return;
        const counter = document.createElement('span');
        counter.className = 'case-like case-like--portfolio';
        counter.setAttribute('role', 'status');
        counter.innerHTML = [
          '<span class="case-like__count">0</span>',
          '<span class="case-like__heart" aria-hidden="true"></span>',
        ].join('');
        (tags || copy).append(counter);
        registerControl(counter, slug, { readonly: true });
      });
    }

    function connectCasePageButton() {
      const slug = pageCaseSlug();
      if (!slug) return;
      const button = $('.dock__behance-button.case-like--dock, .dock__behance-button[data-case-like-current]');
      if (!button) return;
      registerControl(button, slug);
    }

    let refreshing = false;
    async function loadCounts() {
      if (!controlsBySlug.size || refreshing) return;
      refreshing = true;
      // Ignore a stale read when the visitor clicks while it is in flight.
      const actionsAtStart = new Map(latestActionBySlug);
      try {
        const rows = await fetchJsonWithTimeout(
          `${config.endpoint}?visitor_hash=${encodeURIComponent(visitorId())}`,
          { cache: 'no-store' }, 8000,
        );
        if (!Array.isArray(rows)) throw new Error('Invalid case reactions response');
        const liked = readLiked();
        rows.forEach(row => {
          const slug = row.case_slug;
          if (!config.slugs.includes(slug) || likeQueue(slug).syncing ||
              actionsAtStart.get(slug) !== latestActionBySlug.get(slug)) return;
          const count = Number(row.likes_count);
          if (!Number.isFinite(count) || count < 0) return;
          countsBySlug.set(slug, count);
          if (row.did_like === true) liked.add(slug);
          if (row.did_like === false) liked.delete(slug);
        });
        writeLiked(liked);
        writeCachedCounts();
        config.slugs.forEach(updateSlug);
      } catch (error) {
        console.warn('Case reactions could not be refreshed', error);
      } finally {
        refreshing = false;
      }
    }

    const cachedCounts = readCachedCounts();
    config.slugs.forEach(slug => {
      const count = Number(cachedCounts[slug]);
      if (Number.isFinite(count)) countsBySlug.set(slug, Math.max(0, count));
    });
    createPortfolioButtons();
    connectCasePageButton();
    loadCounts();
    window.addEventListener('focus', loadCounts);
    window.addEventListener('online', loadCounts);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) loadCounts();
    });
    window.setInterval(() => {
      if (!document.hidden) loadCounts();
    }, 20000);
  }

  function initTypographyPolish() {
    const gluedWords = [
      'а', 'в', 'во', 'и', 'к', 'ко', 'о', 'об', 'обо', 'от', 'по',
      'с', 'со', 'у', 'за', 'из', 'изо', 'на', 'не', 'но', 'до',
      'для', 'без', 'над', 'под', 'при', 'про'
    ].join('|');
    const shortWord = new RegExp(`(^|[^А-Яа-яЁё])(${gluedWords})\\s+`, 'giu');
    const numberGlue = /(\d+)\s+(?=[А-Яа-яЁёA-Za-z₽%])/g;
    const skipSelector = 'script, style, svg, noscript, code, pre, textarea';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];

    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(node => {
      const parent = node.parentElement;
      if (!parent || parent.closest(skipSelector)) return;
      if (!/[А-Яа-яЁё0-9]/.test(node.nodeValue)) return;

      let text = node.nodeValue;
      for (let i = 0; i < 4; i += 1) {
        shortWord.lastIndex = 0;
        text = text.replace(shortWord, `$1$2\u00A0`);
      }
      text = text.replace(numberGlue, '$1\u00A0');
      node.nodeValue = text;
    });
  }

  function initServicesNotice() {
    // The redesigned Services section keeps its notification permanently
    // visible — no hover expansion, no class-driven animation. The old
    // open/close logic stays disabled so nothing toggles `is-notice-*`
    // and the panel never gets in the way of the static layout.
    const section = $('#services');
    if (section) {
      section.classList.remove('is-notice-active', 'is-notice-closing');
    }
  }

  function initLanguageSwitch() {
    const storageKey = 'levmich-lang';
    const url = new URL(window.location.href);
    const pathLang = routeLangFromPath();
    const queryLang = url.searchParams.get('lang');
    let savedLang = null;
    try {
      savedLang = localStorage.getItem(storageKey);
    } catch (_) {
      savedLang = null;
    }
    let lang = pathLang === 'en' || pathLang === 'ru'
      ? pathLang
      : queryLang === 'en' || queryLang === 'ru'
      ? queryLang
      : (savedLang === 'en' || savedLang === 'ru' ? savedLang : 'ru');
    if (!pathLang && lang === 'en' && document.body.dataset.pageVersion === 'v3') {
      window.location.replace(`${langRoute('/main', lang)}${searchWithoutLang()}${url.hash}`);
      return;
    }
    try {
      localStorage.setItem(storageKey, lang);
    } catch (_) {}

    const routeMap = new Map([
      ['/main', '/main'],
      ['/info', '/info'],
      ['/cases/limo', '/cases/limo'],
      ['/cases/chess', '/cases/chess'],
      ['/cases/front', '/cases/front'],
      ['/cases/three', '/cases/three'],
      ['/cases/wedding', '/cases/wedding'],
      ['/cases/lyutik', '/cases/lyutik'],
      ['/cases/azim', '/cases/azim'],
    ]);

    const pageRoute = () => {
      if (document.body.dataset.pageVersion === 'v3') return '/main';
      if (document.body.classList.contains('info-page')) return '/info';
      const caseId = document.body.dataset.caseId;
      if (caseId === 'caseLimo') return '/cases/limo';
      if (caseId === 'caseChess') return '/cases/chess';
      if (caseId === 'caseFront') return '/cases/front';
      if (caseId === 'caseThree') return '/cases/three';
      if (caseId === 'caseWedding') return '/cases/wedding';
      if (caseId === 'caseLyutik') return '/cases/lyutik';
      if (caseId === 'caseAzim') return '/cases/azim';
      const current = stripLangFromPath();
      return routeMap.get(current) || current || '/main';
    };

    const localizeRouteValue = (value, nextLang = lang) => {
      if (!value || /^(?:https?:|mailto:|tel:|#)/i.test(value)) return value;
      let parsed;
      try {
        parsed = new URL(value, window.location.origin);
      } catch (_) {
        return value;
      }
      if (parsed.origin !== window.location.origin) return value;
      const route = routeMap.get(stripLangFromPath(parsed.pathname));
      if (!route) return value;
      parsed.pathname = langRoute(route, nextLang);
      parsed.searchParams.delete('lang');
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    };

    const localizeInternalRoutes = (nextLang = lang) => {
      $$('a[href]').forEach(link => {
        const localized = localizeRouteValue(link.getAttribute('href'), nextLang);
        if (localized) link.setAttribute('href', localized);
      });
      $$('[data-href]').forEach(el => {
        const localized = localizeRouteValue(el.getAttribute('data-href'), nextLang);
        if (localized) el.setAttribute('data-href', localized);
      });
    };

    const copy = {
      ru: {
        meta: {
          title: 'Дизайн сайтов и брендинг в Екатеринбурге — Levmich Studio',
          description: 'Михаил Левыкин — дизайнер из Екатеринбурга. Дизайн сайтов от 23 000 ₽, брендинг от 25 000 ₽, интерфейсы и боты. Посмотрите кейсы и оставьте заявку.',
        },
        hero: {
          slogan: 'Делаем красиво<br/>Некрасиво&nbsp;— не&nbsp;делаем',
          titles: ['Лимо', 'Chess Sphere', 'Front', 'Три семёрки', 'Оксана и Костя', 'Лютик', 'Азим Чарыев'],
          descs: [
            'Сайт и визуальная система для спешелти-кофейни в Екатеринбурге',
            'Наша студия задизайнила логотип и сайт для крупного патентного бюро Front',
            'Бренд для регионального грузоперевозчика, который запомнят на дороге',
            'Сайт-приглашение, который взял на себя всю логистику свадьбы',
          ],
        },
        about: {
          title: 'Your <br/>GOAT',
          lede: 'Человек, который считается непревзойдённым в своей сфере.',
          name: 'Михаил',
          roles: ['Дизайнер', 'Фаундер'],
          body: [
            'Я делаю классные современные сайты, удобные интерфейсы и запоминающийся брендинг, объединяя стильный минимализм с продуманной структурой и ярким образом, чтобы дизайн вызывал доверие и эмоции.',
          ],
        },
        services: {
          title: 'Услуги',
          infoLabel: 'Инфо',
          notice: 'Нажимая кнопку «Начать бриф», вы даёте согласие с пользовательским соглашением и политикой конфиденциальности.',
          includedTitle: 'В услугу входят:',
          names: ['Дизайн сайта', 'Брендинг', 'Дизайн приложений', 'Вайб-сайт', 'Бот'],
          descs: [
            'Сайт, который не просто красиво выглядит, а приводит клиентов. Продумываю структуру, поведение пользователя — чтобы посетитель за 30 секунд понял, чем вы можете быть ему полезны, и оставил контакт.',
            'Не только логотип. Целостная визуальная система: знак, шрифт, цвета, паттерны — и применение во всех точках контакта. Чтобы бренд узнавался без подписи.',
            'Интерфейс, в котором пользователь не теряется. Проектирую путь от первого экрана до целевого действия так, чтобы каждый шаг был очевиден. Ваше приложение получает не просто красивые экраны, а продуманную логику взаимодействия.',
            'С помощью нейросетей быстро соберу сайт под вашу задачу. Подойдёт для запуска услуги, продукта или идеи. Стартовая цена — за одну страницу с формой заявки.',
            'Разработаю бота на коде для Telegram, ВКонтакте или другой платформы с поддержкой ботов. Он сможет отвечать на частые вопросы, собирать заявки и уведомлять вас о новых обращениях.',
          ],
          prices: ['от 23.000 ₽', 'от 25.000 ₽', 'от 41.000 ₽', 'от 5 000 ₽', 'от 10 000 ₽'],
          details: [
            ['Прототип', 'Адаптивы', 'Ui-Kit', 'Дизайн'],
            ['Логотип', 'Фирменный стиль', 'Гайдлайн'],
            ['Пользовательский сценарий', 'Дизайн', 'Прототип', 'Ui-Kit'],
            ['Одна страница', 'Адаптивный сайт', 'Форма заявки', 'Публикация'],
            ['Сценарий бота', 'Команды и кнопки', 'Сбор заявок', 'Уведомления', 'Запуск бота'],
          ],
          cta: 'Начать бриф',
        },
        portfolio: {
          title: 'Кейсы',
          names: ['Лимо', 'Chess Sphere', 'Три Семёрки', 'Свадебный сайт', 'Front', 'Лютик', 'Азим Чарыев'],
          tags: ['Брендинг', 'Сайт', 'Брендинг', 'Приложение', 'Брендинг', 'Сайт', 'Брендинг', 'Сайт', 'Брендинг', 'Сайт'],
          cursor: 'Подробнее',
        },
        nav: {
          title: 'Меню',
          items: ['Обо мне', 'Услуги', 'Кейсы'],
          media: 'Медиа',
          navigation: 'Навигация',
          slogan: 'Делаем красиво Некрасиво — не делаем',
          magnet: 'К услугам',
          behancePrompt: 'Понравилась работа? поставь лайк кейсу',
          behanceLabel: 'Поставить лайк кейсу',
        },
        footer: {
          title: 'Не нашли ответ?',
          text: 'Оставьте заявку — ответим в течение одного рабочего дня.',
          button: 'Оставить заявку',
          process: 'Процесс работы',
          infoTitle: 'Инфо',
          docs: ['Договор оферты', 'Политика конфиденциальности', 'Пользовательское соглашение'],
        },
        language: {
          label: 'Переключить язык на английский',
          current: 'Ru',
          target: 'En',
        },
        caseAzim: {
          title: 'Азим Чарыев',
          pageTitle: 'Азим Чарыев — сайт режиссёра | Levmich Studio',
          sections: [
            ['Описание', 'Азим Чарыев — режиссёр и креативный продюсер, который создаёт видео, фотографии и контент для брендов. Нужно было объединить его авторский образ, портфолио и пять направлений услуг на одном сайте — передать характер работ и быстро подвести посетителя к обсуждению съёмки.'],
            ['Решение', 'Сайт построен как живое режиссёрское портфолио: имя и позиционирование окружены вертикальными роликами и фотографиями, поэтому стиль Азима считывается с первого экрана. Тёмная кинематографичная среда, бирюзовое свечение и крупные скруглённые кадры объединяют контент. Интерактивные тарифы помогают сравнить услуги и стоимость, а кнопки выбора сразу открывают Telegram с подготовленным сообщением.'],
            ['Результат', 'Сайт работает как шоурил, портфолио и точка входа в сотрудничество. Клиент знакомится с подходом Азима, выбирает услугу и переходит к обсуждению проекта с уже сформированным запросом. Новые работы и тарифы можно добавлять без перестройки страницы.'],
          ],
        },
        caseLimo: {
          title: 'Лимо',
          pageTitle: 'LIMO — сайт кофейни | Levmich Studio',
          sections: [
            ['Описание', 'LIMO — спешелти-кофейня в Екатеринбурге с четырьмя точками в районах, где раньше не было ни одного места, куда хотелось бы зайти за кофе. У бренда уже был сформированный характер — сухой, самоироничный, не похожий на корпоративный язык сетевых кофеен. Не хватало сайта, который бы продолжал этот характер, и визуальной системы для фотоконтента, которая собирала бы четыре точки в одну узнаваемую историю.'],
            ['Решение', 'Сайт построен вокруг одной сквозной идеи — «кофе и лимонады в районе, где раньше пить было нечего». Эта фраза проходит от hero-блока до карточек точек и закрывает главный вопрос посетителя за первые три секунды: что это и для кого. Цветовая система собрана из трёх констант — насыщенный жёлтый #FBB603, тёплый off-white #FFFDF2 и чёрный, — и работает одинаково на сайте, в меню и в фотоконтенте. Для съёмок описан фирменный визуальный приём: прямая вспышка, плёночная эстетика 35мм, цветокор в духе Kodak Portra и вертикальный кадр 3:4. Этот приём становится визуальным маркером бренда — снимки LIMO считываются с одного скролла, до того как зритель прочитает подпись.'],
            ['Результат', 'LIMO получил сайт, который читается как продолжение заведения, а не как отдельный маркетинговый слой. Визуальная система устойчива к масштабированию: при открытии новой точки или добавлении позиции в меню не нужно собирать новую съёмку — все элементы работают по описанным правилам. Бренд узнаётся в ленте по одному кадру.'],
          ],
        },
        caseChess: {
          title: 'Chess Sphere',
          pageTitle: 'Chess Sphere — брендинг и приложение | Levmich Studio',
          sections: [
            ['Описание', 'Chess Sphere — онлайн-школа, которая учит играть в шахматы с нуля. Категория традиционно ассоциируется с чем-то серьёзным, академичным и недружелюбным к новичкам — особенно к детям и подросткам. Нужно было сделать продукт, в который хочется возвращаться: не урок, а привычка.\n\nЗадача — собрать единую систему: визуальную идентичность, маскота и мобильное приложение, в котором обучение, практика и игра живут в одном флоу.'],
            ['Решение', 'В основу айдентики лёг маскот — стилизованный конь с дружелюбным характером. Он снимает с шахмат образ закрытого клуба и задаёт тон всему продукту: умно, но без снобизма.\n\nПалитра построена на насыщенном сиреневом — нетипичный для категории цвет, который сразу отстраивает Chess Sphere от классических чёрно-белых конкурентов. Плотный гротеск в логотипе и интерфейсе добавляет уверенности и современности.'],
            ['Результат', 'Цельная система — от логотипа до последнего экрана приложения. Продукт, который выглядит как современный edu-tech, а не как очередной учебник по шахматам. Айдентика и интерфейс работают как одно целое и масштабируются на любые форматы — от пуш-уведомлений до промо-материалов.'],
          ],
          appScreens: [
            ['Главный экран', 'Стартовая точка пользователя внутри приложения. Экран решает три задачи одновременно: мотивирует, ориентирует и ведёт к действию.'],
            ['Учебник', 'Структурированный путь от новичка к игроку. Экран показывает прогресс по главам, не перегружая — пользователь видит что пройдено, что в процессе и что ещё закрыто.'],
            ['Играть', 'Выбор соперника, тайминг, старт — и сразу в партию. Два экрана, ноль лишних шагов: настройка и игровое поле живут в одном флоу.'],
          ],
        },
        caseThree: {
          title: 'Три семёрки',
          pageTitle: 'Три семёрки — брендинг грузоперевозок | Levmich Studio',
          sections: [
            ['Описание', 'Компания «Три семёрки» — региональный перевозчик, предоставляющий услуги доставки товаров, вывоза мусора и аренды строительной техники. На старте у клиента не было ни фирменного стиля, ни единой визуальной коммуникации. Требовалось создать запоминаемый бренд, который работал бы и в диджитал, и в офлайн-среде — на бортах транспорта, билбордах и рекламных материалах.'],
            ['Решение', 'Логотип основан на трёх стилизованных семёрках — отсылке к названию компании. Динамичные диагональные срезы символизируют скорость и движение. Оранжевый цвет придаёт энергии и надёжности, хорошо смотрится на любом фоне. Для наружной рекламы создан дружелюбный курьер-персонаж, который сближает бренд с клиентом. Дизайн борта грузовика использует контраст чёрного и оранжевого для максимальной заметности на дороге.'],
            ['Результат', 'Бренд получил единый визуальный язык: от логотипа до фирменной упаковки и борта транспорта. За первый месяц после ребрендинга узнаваемость компании в регионе выросла, а ремонтные грузовики и курьерская доставка стали восприниматься как единая профессиональная служба.'],
          ],
          components: {
            title: 'Было разработано',
            items: [
              ['Логотип', 'Знак, фирменные цвета и правила их правильного использования'],
              ['Персонаж', 'Привлекательный герой, которого можно использовать в соцсетях'],
              ['Носители', 'Предметы, отражающие его ценности и которые передают уникальность и дух компании'],
            ],
          },
        },
        caseFront: {
          title: 'Front',
          pageTitle: 'Front — брендинг и сайт | Levmich Studio',
          sections: [
            ['Описание', 'Front — патентное бюро, которое помогает стартапам и молодым компаниям зарегистрировать торговую марку до выхода на рынок. Слоган уже был — «Protect your brand before launch», — но не было визуальной идентичности, которая бы внушала доверие. Нужен был бренд, который выглядит уверенно, современно и при этом не отпугивает молодых основателей строгостью классического юридического стиля.'],
            ['Решение', 'Логотип построен на символе — круг с внутренней каплей-щитом. Это двойная метафора: защита (shield) и торговая марка (trademark™). Фирменный малиново-розовый цвет выделяет бренд среди традиционно строгих юридических компаний и апеллирует к молодым основателям бизнеса. Минималистичный шрифт работает в любой среде — от презентаций до наружной рекламы.'],
            ['Результат', 'Front получил законченный визуальный язык, на основе которого можно масштабировать коммуникацию. Сайт стал основной точкой входа: посетитель за 30 секунд понимает, что бюро решает конкретную задачу — защитить бренд до запуска, — и оставляет заявку, не уходя в долгие переговоры.'],
          ],
          components: {
            title: 'Было разработано',
            items: [
              ['Логотип', 'Знак, шрифты и цвета и правила их правильного использования'],
              ['Дизайн сайта', 'Привлекательный лендинг с ценами, успешными кейсами и удобной формой заявки'],
              ['Носители', 'Предметы, отражающие его ценности и которые передают уникальность и дух компании'],
            ],
          },
        },
        caseWedding: {
          title: 'Оксана и Костя',
          pageTitle: 'Оксана и Костя — свадебный сайт | Levmich Studio',
          sections: [
            ['Описание', 'Паре нужен был сайт вместо бумажного приглашения, который расскажет их историю, сообщит дату и место, объяснит дресс-код и соберёт подтверждения. При этом сайт должен был отражать их спокойную и искреннюю эстетику без лишнего декора.'],
            ['Решение', 'В основе — строгая редакционная типографика и чёрно-белые фотографии пары. Никаких украшений и флористики в интерфейсе: весь «воздух» создаётся крупными шрифтами, ритмом блоков и самими снимками. Цветная фотография на обложке — единственный яркий акцент. Сайт решает все практические задачи гостя за один визит: узнать дату и место, построить маршрут, добавить событие в календарь, посмотреть дресс-код с референсами на Pinterest — и подтвердить присутствие прямо на странице.'],
            ['Результат', 'Сайт заменил бумажные открытки, отдельный чат для гостей и переписку «расскажи ещё раз, как доехать». Все приглашённые получили один короткий адрес и нашли там ответы на все вопросы — а пара освободила недели работы перед свадьбой.'],
          ],
        },
        caseLyutik: {
          title: 'Лютик',
          pageTitle: 'Лютик — брендинг юной футболистки | Levmich Studio',
          sections: [
            ['Описание', '«Лютик» — бренд юной футболистки Лиды Лютиковой. За детским прозвищем скрывалась большая амбиция: не просто мерч на маркетплейсе, а знак, с которого начнётся история — от первой школьной тетради до собственной футбольной школы.'],
            ['Решение', 'За основу взят принцип Vans — знак, который не устаревает за счёт простоты формы. Красный угловатый вордмарк, синий «след мяча», работающий и как паттерн. Палитра: красный #D8352A, синий #1C7ED6, кремовый #FEEFDB. Четыре версии знака по двум осям — фон и композиция. Юмор вынесен в отдельный слой плоских 2D-иллюстраций, чтобы логотип отвечал только за узнаваемость.\nШрифты — Oswald Bold и Onest.'],
            ['Результат', 'Масштабируемая система: один знак работает от обложки тетради до футбольной формы без пересборки. Паттерн и иллюстрации дают разнообразие, знак остаётся константой. Всё собрано в брендбук — от первой партии тетрадей до вывески будущей школы.'],
          ],
        },
      },
      en: {
        meta: {
          title: 'Website Design and Branding in Yekaterinburg | Levmich Studio',
          description: 'Website design, branding, app interfaces and bots by Mikhail Levykin, a designer based in Yekaterinburg. Explore selected work and discuss your project.',
        },
        hero: {
          slogan: 'We make it beautiful<br/>Ugly&nbsp;— not&nbsp;our&nbsp;thing',
          titles: ['LIMO', 'Chess Sphere', 'Front', 'Three Sevens', 'Oksana and Kostya', 'Lyutik', 'Azim Charyev'],
          descs: [
            'A website and visual system for a specialty coffee shop in Yekaterinburg',
            'We designed the logo and website for Front, a major patent bureau',
            'A brand for a regional freight company that people remember on the road',
            'A wedding website that took care of the whole event logistics',
          ],
        },
        about: {
          title: 'Your <br/>GOAT',
          lede: 'The person considered unmatched in their field.',
          name: 'Mikhail',
          roles: ['Designer', 'Founder'],
          body: [
            'I create cool modern websites, intuitive interfaces and memorable branding, combining stylish minimalism with a well-thought-out structure and a bold image, so the design evokes trust and emotion.',
          ],
        },
        services: {
          title: 'Services',
          infoLabel: 'Info',
          notice: 'By clicking the "Start brief" button you agree with the User Agreement and the Privacy Policy.',
          includedTitle: 'Included:',
          names: ['Website design', 'Branding', 'App design', 'Vibe Website', 'Bot'],
          descs: [
            'A website that does more than look good: it brings in clients. I think through structure, copy, navigation cues and user behavior so visitors understand your value in 30 seconds and leave a contact.',
            'Not just a logo. A complete visual system: mark, type, colors, patterns and their use across every touchpoint. So the brand is recognized without a caption.',
            'An interface where the user never gets lost. I design the path from the first screen to the target action so every step feels obvious. Your app gets not just beautiful screens, but thoughtful interaction logic.',
            'I use AI tools to quickly build a website tailored to your service, product or idea. The starting price covers one page with a contact form.',
            'I develop custom-coded bots for Telegram, VK or any other platform that supports bots. Your bot can answer common questions, collect inquiries and notify you when a new request comes in.',
          ],
          prices: ['from $287.50', 'from $312.50', 'from $512.50', 'from 5,000 ₽', 'from 10,000 ₽'],
          details: [
            ['Prototype', 'Responsive layouts', 'Ui-Kit', 'Design'],
            ['Logo', 'Visual identity', 'Guideline'],
            ['User flow', 'Design', 'Prototype', 'Ui-Kit'],
            ['One page', 'Responsive site', 'Contact form', 'Publishing'],
            ['Bot flow', 'Commands and buttons', 'Lead collection', 'Notifications', 'Bot launch'],
          ],
          cta: 'Start brief',
        },
        portfolio: {
          title: 'Cases',
          names: ['LIMO', 'Chess Sphere', 'Three Sevens', 'Wedding website', 'Front', 'Lyutik', 'Azim Charyev'],
          tags: ['Branding', 'Website', 'Branding', 'App', 'Branding', 'Website', 'Branding', 'Website', 'Branding', 'Website'],
          cursor: 'Details',
        },
        nav: {
          title: 'Menu',
          items: ['About me', 'Services', 'Cases'],
          media: 'Media',
          navigation: 'Navigation',
          slogan: 'We make it beautiful<br/>Ugly — not our thing',
          magnet: 'To services',
          behancePrompt: 'Liked the work? leave a like for this case',
          behanceLabel: 'Like this case',
        },
        footer: {
          title: 'Did not find the answer?',
          text: 'Leave a request — we will reply within one business day.',
          button: 'Leave a request',
          process: 'How I work',
          infoTitle: 'Info',
          docs: ['Offer agreement', 'Privacy Policy', 'User Agreement'],
        },
        language: {
          label: 'Switch language to Russian',
          current: 'En',
          target: 'Ru',
        },
        caseAzim: {
          title: 'Azim Charyev',
          pageTitle: 'Azim Charyev — director portfolio website | Levmich Studio',
          sections: [
            ['Brief', 'Azim Charyev is a director and creative producer creating video, photography and branded content. The goal was to bring his identity, portfolio and five service lines into one website that communicates his style and quickly leads visitors towards discussing a shoot.'],
            ['Solution', "The website works as a living director's portfolio: vertical videos and photography frame Azim's name and positioning, making his style clear from the first screen. A dark cinematic background, teal glow and rounded frames unite the content. Interactive pricing cards help visitors compare services and prices, while each action opens Telegram with a prepared message."],
            ['Result', "The website now works as a showreel, portfolio and entry point for collaboration. Clients can understand Azim's approach, choose a service and start a conversation with a clear request. New work and packages can be added without rebuilding the page."],
          ],
        },
        caseLimo: {
          title: 'LIMO',
          pageTitle: 'LIMO — coffee shop website | Levmich Studio',
          sections: [
            ['Brief', 'LIMO is a specialty coffee shop in Yekaterinburg with four locations in neighborhoods that previously had no place you actually wanted to stop for coffee. The brand already had a defined character — dry, self-ironic and unlike the corporate language of coffee chains. It needed a website that continued that voice, plus a visual system for photo content that would bring all four locations into one recognizable story.'],
            ['Solution', 'The website is built around one through-line: “coffee and lemonades in a neighborhood where there used to be nothing to drink.” It runs from the hero block to the location cards and answers the visitor’s main question in the first three seconds: what this is and who it is for. The color system is built from three constants — rich yellow #FBB603, warm off-white #FFFDF2 and black — and works across the website, menu and photo content. For shoots, we defined a signature visual method: direct flash, 35mm film aesthetics, Kodak Portra-like color and vertical 3:4 framing. This becomes the brand’s visual marker: LIMO shots are recognizable in one scroll before the caption is read.'],
            ['Result', 'LIMO got a website that reads as a continuation of the place, not as a separate marketing layer. The visual system scales well: when a new location opens or a menu item is added, there is no need to reinvent the shoot — all elements work by the defined rules. The brand is recognized in the feed from a single frame.'],
          ],
        },
        caseChess: {
          title: 'Chess Sphere',
          pageTitle: 'Chess Sphere — branding and app | Levmich Studio',
          sections: [
            ['Brief', 'Chess Sphere is an online school that teaches chess from scratch. The category is usually associated with something serious, academic and unfriendly to beginners — especially children and teenagers. The goal was to create a product people want to return to: not a lesson, but a habit.\n\nThe task was to build one complete system: visual identity, mascot and mobile app, where learning, practice and play live inside one flow.'],
            ['Solution', 'The identity is built around a mascot — a stylized knight with a friendly character. It removes the closed-club feeling from chess and sets the tone for the whole product: smart, but without snobbery.\n\nThe palette uses saturated violet, an unusual color for the category that immediately separates Chess Sphere from classic black-and-white competitors. A dense grotesque typeface in the logo and interface adds confidence and a modern feel.'],
            ['Result', 'A complete system — from the logo to the last app screen. The product looks like a modern ed-tech experience, not another chess textbook. The identity and interface work as one system and scale to any format, from push notifications to promo materials.'],
          ],
          appScreens: [
            ['Home screen', 'The user’s starting point inside the app. The screen solves three tasks at once: motivates, orients and leads to action.'],
            ['Learning path', 'A structured path from beginner to player. The screen shows chapter progress without overload: what is done, what is in progress and what is still locked.'],
            ['Play', 'Choose an opponent, set the timing, start — and jump straight into a game. Two screens, no extra steps: setup and board live inside one flow.'],
          ],
        },
        caseThree: {
          title: 'Three Sevens',
          pageTitle: 'Three Sevens — freight branding | Levmich Studio',
          sections: [
            ['Brief', 'Three Sevens is a regional carrier offering goods delivery, waste removal and construction equipment rental. At the start, the client had no visual identity and no consistent communication. We needed to build a memorable brand that worked both in digital and offline environments — on truck sides, billboards and ad campaigns.'],
            ['Solution', 'The logo is based on three stylized sevens — a reference to the company name. Dynamic diagonal cuts symbolize speed and motion. Orange adds energy and reliability and reads well on any background. For outdoor campaigns we created a friendly courier character that brings the brand closer to the customer. The truck wrap uses black-and-orange contrast for maximum visibility on the road.'],
            ['Result', 'The brand got a unified visual language — from logo to corporate packaging and vehicle livery. Within the first month after rebranding, regional recognition went up and repair trucks and courier delivery started being perceived as one professional service.'],
          ],
          components: {
            title: 'What was made',
            items: [
              ['Logo', 'Mark, brand colors and rules for correct use'],
              ['Character', 'A friendly hero for social posts and campaigns'],
              ['Media', 'Touchpoints that express the brand values and character'],
            ],
          },
        },
        caseFront: {
          title: 'Front',
          pageTitle: 'Front — branding and website | Levmich Studio',
          sections: [
            ['Brief', 'Front is a patent bureau that helps startups and young companies register a trademark before going to market. The slogan was there — “Protect your brand before launch” — but there was no visual identity that felt trustworthy. We needed a brand that looks confident and modern, without scaring young founders away with classic legal-firm strictness.'],
            ['Solution', 'The logo is built on a symbol — a circle with an inner droplet-shield. It is a double metaphor: protection (shield) and trademark (™). The magenta-pink stands the brand out among traditionally strict legal companies and appeals to young business founders. The minimal typeface works in any environment — from decks to outdoor.'],
            ['Result', 'Front got a finished visual language that scales communication. The website became the main entry point: a visitor understands in 30 seconds that the bureau solves a specific problem — protect the brand before launch — and submits a request without long discussions.'],
          ],
          components: {
            title: 'What was made',
            items: [
              ['Logo', 'Mark, type and colors with usage rules'],
              ['Website design', 'A landing page with pricing, strong cases and a simple lead form'],
              ['Media', 'Touchpoints that express the brand values and character'],
            ],
          },
        },
        caseWedding: {
          title: 'Oksana and Kostya',
          pageTitle: 'Oksana and Kostya — wedding website | Levmich Studio',
          sections: [
            ['Brief', 'The couple needed a website instead of a paper invitation that would tell their story, share the date and venue, explain the dress code and collect RSVPs. The site had to reflect their calm and honest aesthetic without unnecessary decor.'],
            ['Solution', 'The foundation is strict editorial typography and black-and-white photos of the couple. No ornaments or floral patterns in the interface — all the “air” is created by large type, block rhythm and the photos themselves. The single color photo on the cover is the only bright accent. The site solves all practical tasks of a guest in one visit: find the date and venue, build a route, add the event to the calendar, see the dress code with Pinterest references — and confirm attendance right on the page.'],
            ['Result', 'The site replaced paper cards, a separate guest chat and endless “remind me again how to get there” messages. All invited guests received one short address and found answers to every question — and the couple freed up weeks of work before the wedding.'],
          ],
        },
        caseLyutik: {
          title: 'Lyutik',
          pageTitle: 'Lyutik — young footballer brand identity | Levmich Studio',
          sections: [
            ['Brief', 'Lyutik is the personal brand of young footballer Lida Lyutikova. Behind the childhood nickname was a bigger ambition: not simply marketplace merchandise, but a mark that could begin a story — from a first school notebook to her own football academy.'],
            ['Solution', 'The system follows the same principle as Vans: a simple mark designed not to age. An angular red wordmark is paired with a blue “ball trail” that also works as a pattern. The palette combines red #D8352A, blue #1C7ED6 and cream #FEEFDB. Four logo versions cover two axes — background and composition. Humor lives in a separate layer of flat 2D illustrations, leaving the logo focused on recognition. The typefaces are Oswald Bold and Onest.'],
            ['Result', 'A scalable system in which one mark works everywhere, from a notebook cover to a football kit, without being rebuilt. Patterns and illustrations provide variety while the mark stays constant. Everything is documented in a brand book — from the first notebook run to the sign of a future football academy.'],
          ],
        },
      },
    };

    const setText = (selector, value) => {
      const el = $(selector);
      if (el && value !== undefined) el.textContent = value;
    };
    const setHtml = (selector, value) => {
      const el = $(selector);
      if (el && value !== undefined) el.innerHTML = value;
    };
    const setTexts = (selector, values) => {
      $$(selector).forEach((el, i) => {
        if (values[i] !== undefined) el.textContent = values[i];
      });
    };
    const setHtmls = (selector, values) => {
      $$(selector).forEach((el, i) => {
        if (values[i] !== undefined) el.innerHTML = values[i];
      });
    };
    const setLeadingTexts = (selector, values) => {
      $$(selector).forEach((el, i) => {
        if (values[i] === undefined) return;
        const node = Array.from(el.childNodes).find(child => child.nodeType === Node.TEXT_NODE && child.nodeValue.trim());
        if (node) node.nodeValue = `${values[i]} `;
        else el.insertBefore(document.createTextNode(`${values[i]} `), el.firstChild);
      });
    };

    const infoPageEn = {
      completeTitle: 'Thank you for reading the information!',
      completeText: 'Now you can return to services and choose exactly what you need.',
      completeButton: 'To services',
      docs: [
        {
          id: 'oferta',
          title: "Offer Agreement",
          subtitle: "Terms for Levmich Studio design and development projects<br/>Version 2.0. Effective from publication on the website.",
          sections: [
            ["1. Contractor and scope", [
              "This document is a public offer under Article 437 of the Civil Code of the Russian Federation. Mikhail Alekseevich Levykin, a self-employed professional registered for professional income tax in Yekaterinburg, provides services under the name Levmich Studio. Clients may be individuals, sole proprietors or organizations.",
              "The Contractor designs websites and app interfaces, develops brand identities, and builds vibe websites and bots. Website and app design cover the agreed designs. Coding, implementation and launch are included where the estimate specifies them.",
              "For a vibe website, the parties agree on pages, sections, the inquiry form and the launch method. For a bot, they agree on the platform, flows, commands, integrations, launch method and deliverables.",
            ]],
            ["2. How to order", [
              "The Client submits the website brief or contacts the Contractor through an agreed channel. The Contractor clarifies the scope and sends an individual estimate. Service page prices and calculator results are indicative. Submitting the brief requests a discussion about the project.",
              "Before payment, the parties agree in writing on the scope and stages, deliverables and formats, price in rubles, deadlines, payment schedule, included revisions and third-party expenses. These terms may be recorded in the estimate, correspondence or an agreement.",
              "The Client accepts this offer by making the first payment under the agreed estimate. If the parties sign a separate agreement, its terms apply. The version of this offer in effect when the Client accepts it governs that order.",
            ]],
            ["3. Payment and third-party costs", [
              "The standard payment schedule is 50% before work begins and 50% after approval of the result and before handover of source files or the agreed launch. The parties record any other schedule in writing before payment. The Contractor supplies payment details and issues a receipt through the My Tax service within the statutory period.",
              "Domains, hosting, licenses, paid fonts, subscriptions and integration services are billed separately where the estimate expressly specifies a separate charge. The parties agree in advance who purchases and renews those services.",
              "Changes to the price or scope require written agreement. The Contractor confirms the price and timeframe for additional work before starting it.",
            ]],
            ["4. Deadlines, feedback and revisions", [
              "The estimate sets deadlines and review milestones. Work begins after the first payment and receipt of the agreed materials and access. The Client supplies the materials and sends feedback through the agreed channel.",
              "If the Contractor needs materials, access or a response to proceed, the Contractor explains the pause and proposes a revised schedule. A stage is accepted once the Client approves the result in writing. The parties may agree on a separate acceptance process.",
              "The estimate specifies the number and scope of revision rounds. A new concept, additional pages, screens or flows, and changes to the agreed brief are quoted separately. The Contractor corrects departures from the agreed brief as part of the order.",
            ]],
            ["5. Handover and intellectual property", [
              "After full payment, the Contractor hands over the agreed deliverables. Depending on the order, they may include Figma files or links, brand assets, a website, code or access credentials. The estimate lists the source files, exports and access to be delivered.",
              "Exclusive rights to the original final materials listed in the agreed estimate pass to the Client after handover and full payment. The fee for the transfer is included in the project price and specified in the estimate or agreement. Third-party fonts, stock assets and other components remain subject to their licenses.",
              "The Client confirms they have the right to use the materials supplied for the project. The Contractor may publish the result in a portfolio and disclose project details only with the Client’s separate written permission.",
            ]],
            ["6. Support after handover", [
              "For seven calendar days after handover, the Contractor answers questions about the delivered materials and the agreed launch, unless the estimate specifies a different period. Ongoing maintenance, new features and update work are quoted separately. Quality obligations are governed by the agreement and the law.",
            ]],
            ["7. Cancellation, refunds and disputes", [
              "Send a cancellation or refund request to levmichstudio@gmail.com. The Contractor will explain what work has been completed and provide a refund calculation. Statutory rules apply to consumer cancellations, including how actual expenses incurred for the order are taken into account. Other orders are governed by the agreed contract and applicable law.",
              "Claims concerning defective work or missed deadlines are considered under the agreement and Russian law. Claims may be sent to the same email address. Jurisdiction is determined by law, including the consumer’s right to choose a court where provided by law.",
            ]],
            ["8. Contact", [
              "Contractor: Mikhail Alekseevich Levykin, Yekaterinburg. Email: levmichstudio@gmail.com. Telegram: @levmich_work. Website: levmich.studio. Payment details are provided before payment.",
            ]],
          ],
        },
        {
          id: 'privacy',
          title: "Privacy Policy",
          subtitle: "Personal data processing on levmich.studio and during projects<br/>Version 2.2. Effective from publication on the website.",
          sections: [
            ["1. Controller and scope", [
              "Personal data is processed by Mikhail Alekseevich Levykin, a self-employed designer in Yekaterinburg operating as Levmich Studio. This policy covers visits to the website, brief submissions and correspondence about inquiries and orders.",
            ]],
            ["2. Data processed", [
              "The brief includes the selected service, your contact for a reply (phone number, email, VK profile or Telegram handle), and the project description if provided. The description may include options and a preliminary estimate from the calculator.",
              "To agree and deliver a project, the Contractor may process the Client’s name or business name, correspondence, supplied materials, payment information, and details needed for agreements and receipts. The brief asks for contact and project details. Do not enter card details or passwords in the brief.",
              "Visiting the website or contacting its server may involve processing technical request data, including an IP address and browser details. To prevent duplicate Telegram notifications, the notification server records the Yandex Forms answer number and delivery time.",
            ]],
            ["3. Purposes and legal bases", [
              "Brief data is used to reply, discuss the project and prepare an estimate at the user’s request. After an order is placed, data is used to perform the contract, communicate about the project, handle payments, issue receipts and respond to inquiries. The legal bases are steps to enter into a contract at the user’s request, performing the contract and meeting legal obligations.",
              "Technical information is used to operate the website, protect the form from misuse and handle likes. When a separate purpose requires consent, the Contractor requests it separately and specifies the purpose.",
            ]],
            ["4. Brief delivery and external services", [
              "The brief is sent over HTTPS to a Yandex Cloud handler and saved in Yandex Forms. The selected service, contact details and project description are processed and stored in Yandex infrastructure in Russia. The Contractor receives a Telegram notification containing the answer number and a link to the Yandex Forms dashboard. Contact details and the project description are excluded from this notification. Further correspondence takes place through the chosen or agreed channel.",
              "The site is hosted on GitHub Pages and loads fonts through Google Fonts and some scripts through jsDelivr. Requests for these resources disclose technical request information, including the IP address and browser details, to the respective services. These requests load the website and operate independently of the Metrica choice. Agreed project services, such as Figma, hosting or a bot platform, may receive data necessary to perform the order. Banks and the Federal Tax Service may process information needed for payments, receipts and legal obligations.",
              "External services apply their own terms and data policies. Questions about transfers to a particular service, including transfers outside Russia, may be sent to the controller at the email address below.",
            ]],
            ["5. Retention and protection", [
              "Inquiries that do not result in an order are kept for 14 days from receipt and then deleted by the controller. Order data is kept while the parties perform their obligations, and afterwards to the extent needed for legal requirements, accounting and claims. Once the applicable purposes have been fulfilled, the controller stops processing, deletes or anonymizes the data as required.",
              "The controller limits access to inquiries and project materials to those who need it to process the inquiry, provide the service or perform a legal obligation.",
            ]],
            ["6. Browser storage, case likes and analytics", [
              "The website uses browser local and session storage for language preferences, navigation and case reactions. When a page with like counters opens, the site creates or reads a technical browser identifier and sends it to the like service on a server in Germany to load the counts and your reactions. Clicking a heart sends that identifier, the selected case and the reaction state to the service. This function operates independently of analytics consent. You can clear browser data in your browser settings.",
              { id: 'analytics-cookies', html: "Yandex Metrica and analytics cookies. The site uses Yandex Metrica counter 115872080. It loads only with your consent. Levmich Studio uses visit and interaction statistics to understand how visitors use the site and improve it. Metrica receives technical information about a visit, including the IP address, browser, device and screen characteristics, the path of the page viewed, and events for opening a service page, starting the brief and successfully submitting it. These events contain no contact details, brief answers or payment data. Metrica may use analytics cookies and identifiers stored in your browser to count visits. See the <a href=\"https://yandex.ru/legal/confidential/ru/\">Yandex Privacy Policy</a> and <a href=\"https://yandex.ru/support/metrica/en/general/cookie-usage\">Metrica’s cookie documentation</a> for details." },
              "The site stores your analytics choice, the consent version and the date of the change in your browser. You can consent by selecting “Accept” or turning on “Analytics cookies” in the footer’s Info card. Turn that switch off to stop further collection. On pages without the Info card and after submitting the brief, use the “Cookie settings” button. When you withdraw consent, the site clears Metrica data it can access in your browser. Withdrawal does not delete information already sent to Yandex.",
              "Webvisor, form field recording, click maps, automatic goals, ecommerce and Tag Manager are disabled in Metrica. Page views exclude query parameters and URL fragments. Testing this configuration found _ym_uid and _ym_d cookies lasting up to one year and _ym_isad lasting up to 20 hours. Cookies may vary with the browser and service settings. The site sets no automatic expiry for the levmich_cookie_consent record, which remains until the choice is changed or browser data is cleared. Cookie expiry and Yandex's retention of collected statistics are separate periods.",
            ]],
            ["7. Your rights and contact", [
              "You may request information about processing, ask for correction, restriction or deletion where the law provides for it, and withdraw consent where processing relies on it. Send requests to levmichstudio@gmail.com. The controller responds within statutory time limits.",
              "You may lodge a complaint with Roskomnadzor or a court. The current policy is published on the Info page.",
            ]],
          ],
        },
        {
          id: 'terms',
          title: "User Agreement",
          subtitle: "Rules for using levmich.studio<br/>Version 2.0. Effective from publication on the website.",
          sections: [
            ["1. Website and agreement", [
              "The website levmich.studio belongs to Mikhail Alekseevich Levykin, a self-employed designer based in Yekaterinburg operating as Levmich Studio. Visitors can browse case studies, review services, estimate a budget and submit a brief.",
              "By clicking “Send brief”, the user accepts this agreement on use of the website. The Privacy Policy describes data processing. Paid project terms are agreed separately under the Offer Agreement and the agreed estimate or contract.",
            ]],
            ["2. Calculator and inquiry", [
              "The calculator displays a preliminary price range for the selected options. These options may be carried over into the brief’s project description. The Contractor provides the final estimate and schedule after the discussion.",
              "Provide contact details where you can receive a reply and submit materials you have the right to share. Users agree to refrain from spam, submitting malicious material or disrupting website operation or inquiry delivery.",
            ]],
            ["3. Website materials and external links", [
              "Texts, designs, images and case study materials are protected by the rights of their authors and rights holders. They may be used as permitted by law or with the relevant rights holder’s permission. Rights in commissioned work are governed by the project terms.",
              "Links to messengers, social networks and portfolios may open external services. The relevant service’s rules apply when you follow the link.",
            ]],
            ["4. Website availability and inquiries", [
              "The form and website functions may be temporarily unavailable due to maintenance or outages. For questions about the website or an inquiry, email levmichstudio@gmail.com or contact @levmich_work on Telegram.",
              "The current agreement is published on the Info page. Disputes are governed by Russian law, including users’ statutory rights.",
            ]],
          ],
        },
      ],
    };

    const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[char]));

    function renderInfoPageEn() {
      if (!document.body.classList.contains('info-page')) return;

      const content = $('.info-content');
      if (content) {
        content.innerHTML = infoPageEn.docs.map(doc => `
          <section class="info-doc" id="doc-${doc.id}" data-doc-id="${doc.id}">
            <header class="info-doc__head">
              <${doc.id === 'oferta' ? 'h1' : 'h2'} class="info-doc__title">${escapeHtml(doc.title)}</${doc.id === 'oferta' ? 'h1' : 'h2'}>
              <p class="info-doc__subtitle">${doc.subtitle}</p>
            </header>
            ${doc.sections.map(([title, items], sectionIndex) => `
              <section class="info-subsection">
                <${doc.id === 'oferta' ? 'h2' : 'h3'} class="info-subsection__title">${escapeHtml(title)}</${doc.id === 'oferta' ? 'h2' : 'h3'}>
                <div class="info-subsection__body">
                  ${items.map((item, index) => {
                    const paragraph = typeof item === 'string' ? { html: escapeHtml(item) } : item;
                    return `
                      <p class="info-p"${paragraph.id ? ` id="${escapeHtml(paragraph.id)}"` : ''}>
                        <span class="info-p__num">${sectionIndex + 1}.${index + 1}.</span>
                        ${paragraph.html}
                      </p>
                    `;
                  }).join('')}
                </div>
              </section>
            `).join('')}
          </section>
        `).join('');
      }

      infoPageEn.docs.forEach(doc => {
        const sideItem = $(`.info-side__item[data-doc="${doc.id}"]`);
        sideItem?.setAttribute('href', `#doc-${doc.id}`);
        const label = sideItem?.querySelector('.info-side__label');
        if (label) label.textContent = doc.title;
      });

      setText('.info-mobile-status__label', infoPageEn.docs[0]?.title);
      setText('.info-complete__title', infoPageEn.completeTitle);
      setText('.info-complete__text', infoPageEn.completeText);
      setText('.info-complete__button', infoPageEn.completeButton);
    }

    function applyA11yLabels(d) {
      const labels = lang === 'ru'
        ? {
            roles: 'Роли',
            consent: 'Информация о согласии',
            openCase: 'Открыть кейс',
            footerNav: 'Навигация по сайту',
            home: 'На главную',
            info: 'Открыть информационную страницу',
            menu: 'Меню',
            language: 'Язык',
            documents: 'Документы',
            infoSections: 'Разделы информации',
            switchDoc: 'Переключить документ',
          }
        : {
            roles: 'Roles',
            consent: 'Consent information',
            openCase: 'Open case',
            footerNav: 'Site navigation',
            home: 'To homepage',
            info: 'Open information page',
            menu: 'Menu',
            language: 'Language',
            documents: 'Documents',
            infoSections: 'Information sections',
            switchDoc: 'Switch document',
          };

      const setLabel = (selector, value) => {
        $$(selector).forEach(el => el.setAttribute('aria-label', value));
      };

      setLabel('.about__roles', labels.roles);
      setLabel('.services__info', labels.consent);
      setLabel('.footer__nav', labels.footerNav);
      setLabel('.footer__logo-link, .dock__back', labels.home);
      setLabel('a.footer__info-card, a.footer__info-card-head', labels.info);
      setLabel('#dock, .dock__menu-btn', labels.menu);
      setLabel('.dock__lang-btn', labels.language);
      setLabel('.info-side', labels.documents);
      setLabel('.info-side__list', labels.infoSections);
      setLabel('.info-mobile-status, .dock__info-progress', labels.switchDoc);

      $$('.portfolio-case__media').forEach((el, i) => {
        const name = d.portfolio.names[i] || '';
        el.setAttribute('aria-label', name ? `${labels.openCase} ${name}` : labels.openCase);
      });
      $$('.portfolio-case__arrow').forEach(el => el.setAttribute('aria-label', labels.openCase));
    }

    function applyLanguage(nextLang) {
      lang = nextLang;
      const d = copy[lang];
      try {
        localStorage.setItem(storageKey, lang);
      } catch (_) {}

      document.documentElement.lang = lang;
      document.body.dataset.lang = lang;
      localizeInternalRoutes(lang);
      if (document.body.dataset.pageVersion === 'v3') {
        document.title = d.meta.title;
        $('meta[name="description"]')?.setAttribute('content', d.meta.description);
      }

      setHtml('.hero__slogan', d.hero.slogan);
      // Hero card plaques were removed — only the mobile hint pill remains.
      setText('#hero-pill .hero__pill-text', d.portfolio.cursor);
      $$('.hero__card-img').forEach((img, i) => {
        if (d.hero.titles[i]) img.setAttribute('alt', d.hero.titles[i].replace(/<[^>]*>/g, ' '));
      });

      setHtml('.about__title', d.about.title);
      setText('.about__lede', d.about.lede);
      setText('.about__name', d.about.name);
      setTexts('.about__roles .chip', d.about.roles);
      $$('.about__photos img').forEach(img => img.setAttribute('alt', lang === 'ru' ? 'Михаил Левыкин' : 'Mikhail Levykin'));
      const aboutBody = document.body.dataset.pageVersion === 'v3'
        ? {
            ru: ['Я делаю современные сайты, удобные интерфейсы и запоминающийся брендинг, объединяя стильный минимализм с продуманной структурой и ярким образом, чтобы дизайн вызывал доверие и эмоции.'],
            en: ['I create modern websites, intuitive interfaces and memorable branding, combining stylish minimalism with a well-thought-out structure and a bold image, so the design evokes trust and emotion.'],
          }[lang]
        : d.about.body;
      setHtmls('.about__bio > p', aboutBody);

      setText('.services__title', d.services.title);
      setText('.services__notice-label', d.services.infoLabel);
      $$('.services__notice-badge').forEach(el => el.setAttribute('aria-label', d.services.infoLabel));
      setText('.services__notice-text', d.services.notice);
      setTexts('.service__name', d.services.names);
      setTexts('.service__desc', d.services.descs);
      setTexts('.service__price', d.services.prices);
      $$('.service__note').forEach(el => { el.textContent = d.services.notice; });
      $$('.service__cta').forEach(el => { el.textContent = d.services.cta; });
      $$('.service__detail-title--included').forEach(el => { el.textContent = d.services.includedTitle; });
      $$('.services--redesigned .service').forEach((service, i) => {
        const included = d.services.details[i];
        if (!included) return;
        service.querySelectorAll('.service__pills--included').forEach(pills => {
          pills.querySelectorAll('.service-pill').forEach((pill, j) => {
            if (included[j] !== undefined) pill.textContent = included[j];
          });
        });
      });

      setText('.portfolio__title', d.portfolio.title);
      setTexts('.portfolio-case__title', d.portfolio.names);
      setLeadingTexts('.portfolio-tag', d.portfolio.tags);
      setTexts('.portfolio-case__button', d.portfolio.names.map(() => d.portfolio.cursor));
      setText('#case-cursor span', d.portfolio.cursor);
      $$('.portfolio-case__img').forEach((img, i) => {
        if (d.portfolio.names[i]) img.setAttribute('alt', d.portfolio.names[i]);
      });

      setText('.dock__menu-title', d.nav.title);
      setLeadingTexts('.dock__menu-list a', d.nav.items);
      setHtml('.dock__menu-slogan', d.nav.slogan);
      setText('.dock__magnet span', d.nav.magnet);
      setText('.dock__behance-text', d.nav.behancePrompt);
      $('.dock__behance-button')?.setAttribute('aria-label', d.nav.behanceLabel);
      setText('#dock-lang-btn .dock__lang-current', d.language.current);
      setText('#dock-lang-btn .dock__lang-target', d.language.target);
      $('#dock-lang-btn')?.setAttribute('aria-label', d.language.label);
      applyA11yLabels(d);

      setText('#footer-consult-title', d.footer.title);
      setText('.footer__text', d.footer.text);
      setText('.footer__button', d.footer.button);
      $$('a[href^="/brief/"]').forEach(link => {
        const brief = new URL(link.href);
        if (lang === 'en') brief.searchParams.set('lang', 'en');
        else brief.searchParams.delete('lang');
        link.href = brief.pathname + brief.search;
      });
      setText('.footer__nav .footer__heading', d.nav.navigation);
      setLeadingTexts('.footer__nav-item[data-scroll-target]', d.nav.items);
      setLeadingTexts('.footer__nav-item--process', [d.footer.process]);
      setText('#footer-media-title', d.nav.media);
      setTexts('.footer__docs a', d.footer.docs);
      setText('.footer__info-card-title', d.footer.infoTitle);
      setTexts('.footer__info-card-list span', d.footer.docs);
      $$('.footer__meta-disclaimer').forEach(el => {
        el.innerHTML = lang === 'ru'
          ? '*Компания Meta — признана в&nbsp;России террористической организацией'
          : '';
      });

      if (lang === 'en') renderInfoPageEn();

      // --- Перевод кейс-страниц ---
      // На body есть data-case-id="caseThree" / "caseFront" / "caseWedding".
      // По нему берём блок переводов из словаря и раскладываем в DOM.
      const caseId = document.body.dataset.caseId;
      const caseData = caseId && d[caseId];
      if (caseData) {
        setText('.case-layout__title', caseData.title);
        $$('.case-section').forEach((sec, i) => {
          const pair = caseData.sections && caseData.sections[i];
          if (!pair) return;
          const titleEl = sec.querySelector('.case-section__title');
          const textEl  = sec.querySelector('.case-section__text');
          if (titleEl && pair[0] !== undefined) titleEl.textContent = pair[0];
          if (textEl  && pair[1] !== undefined) {
            textEl.innerHTML = escapeHtml(pair[1]).replace(/\n/g, '<br>');
          }
        });
        if (caseData.components) {
          setText('.case-components__title', caseData.components.title);
          $$('.case-component').forEach((comp, i) => {
            const pair = caseData.components.items[i];
            if (!pair) return;
            const nameEl = comp.querySelector('.case-component__name');
            const descEl = comp.querySelector('.case-component__desc');
            if (nameEl && pair[0] !== undefined) nameEl.textContent = pair[0];
            if (descEl && pair[1] !== undefined) descEl.textContent = pair[1];
          });
        }
        if (caseData.appScreens) {
          $$('.case-app-screen').forEach((screen, i) => {
            const pair = caseData.appScreens[i];
            if (!pair) return;
            const titleEl = screen.querySelector('.case-app-screen__title');
            const textEl = screen.querySelector('.case-app-screen__text');
            if (titleEl && pair[0] !== undefined) titleEl.textContent = pair[0];
            if (textEl && pair[1] !== undefined) textEl.textContent = pair[1];
          });
        }
        // Title тэга страницы под кейс
        if (!pathLang && lang === 'en') document.title = caseData.pageTitle || `${caseData.title} | Levmich Studio`;
      }
    }

    applyLanguage(lang);

    $('#dock-lang-btn')?.addEventListener('click', () => {
      const nextLang = lang === 'ru' ? 'en' : 'ru';
      try {
        localStorage.setItem(storageKey, nextLang);
      } catch (_) {}
      navigate(`${langRoute(pageRoute(), nextLang)}${searchWithoutLang()}${window.location.hash || ''}`);
    });
  }

  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  // ============================================================
  // 0. SMART ORIENTATION LAYOUT
  //    Не привязываемся к "планшет/ноутбук": только геометрия.
  //    Горизонталь получает десктопную композицию с единым scale,
  //    вертикаль — мобильную композицию с расширяемой рабочей шириной.
  // ============================================================
  function updateSmartLayoutVars() {
    const root = document.documentElement;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = isPortrait();

    if (portrait) {
      const content = Math.min(vw - 20, vw >= 700 ? 620 : 382);
      const portraitScale = Math.min(1.62, Math.max(1, content / Math.min(382, Math.max(300, vw - 20))));
      root.style.setProperty('--mobile-content', `${Math.max(300, content).toFixed(2)}px`);
      root.style.setProperty('--portrait-scale', portraitScale.toFixed(4));
      root.style.setProperty('--smart-scale', '1');
      root.style.setProperty('--smart-title-scale', '1');
      root.style.setProperty('--portfolio-scale', '1');
      return;
    }

    const safeW = Math.max(320, vw - 40);
    const safeH = Math.max(320, vh - 80);
    const smartScale = Math.min(1, Math.max(0.64, Math.min(safeW / 1400, safeH / 760)));
    const portfolioScale = Math.min(1, Math.max(0.68, Math.min(safeW / 1160, safeH / 720)));

    root.style.setProperty('--smart-scale', smartScale.toFixed(4));
    root.style.setProperty('--smart-title-scale', Math.min(1, Math.max(0.64, smartScale)).toFixed(4));
    root.style.setProperty('--portfolio-scale', portfolioScale.toFixed(4));
    root.style.setProperty('--portrait-scale', '1');
  }

  updateSmartLayoutVars();
  let smartResizeRaf = null;
  let smartLastWidth = window.innerWidth;
  let smartLastPortrait = isPortrait();
  window.addEventListener('resize', () => {
    const nextWidth = window.innerWidth;
    const nextPortrait = isPortrait();
    const widthChanged = Math.abs(nextWidth - smartLastWidth) > 2;
    const orientationChanged = nextPortrait !== smartLastPortrait;
    if (nextPortrait && !widthChanged && !orientationChanged) return;

    smartLastWidth = nextWidth;
    smartLastPortrait = nextPortrait;
    updateSmartLayoutVars();
    if (smartResizeRaf) cancelAnimationFrame(smartResizeRaf);
    smartResizeRaf = requestAnimationFrame(() => {
      smartResizeRaf = null;
      ScrollTrigger.refresh();
    });
  }, { passive: true });

  // ============================================================
  // 1. SMOOTH SCROLL (Lenis)
  //    Тягучий скролл — даёт ощущение "дороже". Связываем
  //    с GSAP ticker, чтобы ScrollTrigger получал корректные
  //    значения скролла.
  // ============================================================
  let lenis = null;
  const canUseSmoothScroll = window.matchMedia('(pointer: fine)').matches;
  if (window.Lenis && !reduceMotion && canUseSmoothScroll) {
    lenis = new Lenis({
      duration: 0.9,
      easing: t => 1 - Math.pow(1 - t, 3), // ease-out cubic
      smoothWheel: true,
      smoothTouch: false,
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(time => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // iOS Safari mis-measures ScrollTrigger start/end positions before web
  // fonts + images settle and as the address bar collapses. Refresh once the
  // page and fonts are ready so every scroll-linked scene lines up there too.
  if (window.ScrollTrigger) {
    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => {});
    }
  }

  initCleanRouting();

  function initCleanRouting() {
    const sectionKey = 'levmich-scroll-target';
    const cleanPaths = {
      main: '/main',
      info: '/info',
      caseLimo: '/cases/limo',
      caseChess: '/cases/chess',
      caseFront: '/cases/front',
      caseThree: '/cases/three',
      caseWedding: '/cases/wedding',
      caseLyutik: '/cases/lyutik',
      caseAzim: '/cases/azim',
    };

    const pageCleanPath = () => {
      if (document.body.dataset.pageVersion === 'v3') return langRoute(cleanPaths.main);
      if (document.body.classList.contains('info-page')) return langRoute(cleanPaths.info);
      const caseId = document.body.dataset.caseId;
      return cleanPaths[caseId] ? langRoute(cleanPaths[caseId]) : '';
    };

    const withCurrentSearch = (path) => `${path}${searchWithoutLang()}`;
    const isMainPage = () => document.body.dataset.pageVersion === 'v3';

    const cleanCurrentUrl = () => {
      const cleanPath = pageCleanPath();
      if (!cleanPath && !window.location.search.includes('lang=')) return;
      const rawPath = window.location.pathname;
      if (
        cleanPath &&
        rawPath === cleanPath &&
        routeLangFromPath() === currentRouteLang() &&
        !window.location.search.includes('lang=')
      ) return;
      window.history.replaceState(null, '', `${withCurrentSearch(cleanPath || rawPath)}${window.location.hash}`);
    };

    const scrollToHomeSection = (section, instant = false) => {
      if (!isMainPage()) return false;
      const id = section === 'hero' || !section ? 'hero' : section;
      const target = document.getElementById(id);
      if (!target) return false;
      cleanCurrentUrl();

      if (id === 'hero') {
        if (lenis && !instant) lenis.scrollTo(0, { duration: 1.1 });
        else window.scrollTo({ top: 0, behavior: instant || reduceMotion ? 'auto' : 'smooth' });
        return true;
      }

      if (lenis && !instant) lenis.scrollTo(target, { offset: -20, duration: 1.2 });
      else target.scrollIntoView({ behavior: instant || reduceMotion ? 'auto' : 'smooth', block: 'start' });
      return true;
    };

    const consumePendingSection = () => {
      if (!isMainPage()) {
        cleanCurrentUrl();
        return;
      }

      let section = '';
      try {
        section = sessionStorage.getItem(sectionKey) || '';
        sessionStorage.removeItem(sectionKey);
      } catch (_) {
        section = '';
      }
      if (!section && window.location.hash) section = window.location.hash.slice(1);
      cleanCurrentUrl();
      if (!section || section === 'hero') return;
      window.setTimeout(() => scrollToHomeSection(section), reduceMotion ? 0 : 120);
    };

    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-scroll-target]');
      if (!link) return;
      const section = link.dataset.scrollTarget || 'hero';

      if (isMainPage()) {
        event.preventDefault();
        scrollToHomeSection(section);
        return;
      }

      try {
        sessionStorage.setItem(sectionKey, section);
      } catch (_) {}
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', consumePendingSection, { once: true });
    } else {
      consumePendingSection();
    }
    window.addEventListener('load', consumePendingSection, { once: true });
  }

  // ============================================================
  // 2. REVEAL ON SCROLL
  //    Лёгкое появление без blur и без class-toggle в момент старта:
  //    так элементы не "подвисают" на слабых кадрах.
  // ============================================================
  const isV3Homepage = document.body.dataset.pageVersion === 'v3';
  const stackManagedRevealSelector = '.portfolio__title, .portfolio__grid .portfolio-case';
  const stackManagedRevealEls = isV3Homepage ? $$(stackManagedRevealSelector).filter(el => el.classList.contains('reveal')) : [];
  stackManagedRevealEls.forEach(el => {
    el.classList.add('is-in');
    el.style.opacity = '';
    el.style.visibility = '';
    el.style.transform = '';
    el.style.willChange = '';
  });

  const revealEls = $$('.reveal').filter(el => !(isV3Homepage && el.matches(stackManagedRevealSelector)));
  if (!window.gsap) {
    revealEls.forEach(el => el.classList.add('is-in'));
  } else {
    gsap.set(revealEls, {
      autoAlpha: 0,
      y: 22,
      force3D: true,
      willChange: 'transform, opacity',
    });

    const revealOne = (el) => {
      if (el.classList.contains('is-in')) return;
      let delay = 0;
      if (el.classList.contains('service')) {
        const siblings = [...el.parentElement.querySelectorAll('.service.reveal')];
        delay = Math.max(0, siblings.indexOf(el)) * 0.05;
      } else if (el.classList.contains('portfolio-case')) {
        const siblings = [...el.parentElement.querySelectorAll('.portfolio-case.reveal')];
        delay = Math.max(0, siblings.indexOf(el)) * 0.06;
      }
      gsap.to(el, {
        autoAlpha: 1,
        y: 0,
        duration: 0.72,
        delay,
        ease: 'power2.out',
        overwrite: 'auto',
        onComplete: () => {
          el.classList.add('is-in');
          el.style.willChange = 'auto';
        },
      });
    };

    // Reveal via IntersectionObserver rather than ScrollTrigger. IO is rock
    // solid on iOS Safari — where ScrollTrigger combined with the dynamic
    // address-bar resize can mis-measure start positions — and it is no
    // longer hidden behind prefers-reduced-motion. iPhones commonly ship
    // with "Reduce Motion" enabled (often via Low Power Mode / accessibility),
    // which previously froze every reveal on the page; the studio wants the
    // signature reveal to play on every device.
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            revealOne(entry.target);
            obs.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
      revealEls.forEach(el => io.observe(el));
    } else {
      revealEls.forEach(revealOne);
    }
  }

  // ============================================================
  // 3. CURSOR PARALLAX (5px по умолчанию)
  //    Любой элемент с data-parallax двигается за курсором.
  //    Сила в пикселях задаётся атрибутом, дефолт — 5.
  //    Используем requestAnimationFrame + GSAP quickTo для
  //    максимальной плавности и нулевой нагрузки.
  // ============================================================
  if (!reduceMotion) {
    const parallaxItems = $$('[data-parallax], .parallax').map(el => {
      const power = parseFloat(el.dataset.parallax) || 5;
      return {
        el,
        power,
        toX: gsap.quickTo(el, 'x', { duration: 0.9, ease: 'power3.out' }),
        toY: gsap.quickTo(el, 'y', { duration: 0.9, ease: 'power3.out' }),
      };
    });

    if (parallaxItems.length) {
      window.addEventListener('mousemove', (e) => {
        // Нормализуем -1..1 относительно центра экрана
        const mx = (e.clientX / window.innerWidth)  * 2 - 1;
        const my = (e.clientY / window.innerHeight) * 2 - 1;
        parallaxItems.forEach(({ toX, toY, power }) => {
          toX(mx * power);
          toY(my * power);
        });
      }, { passive: true });
    }
  }

  // ============================================================
  // 3b. ABOUT PHOTOS CURSOR PARALLAX
  // ============================================================
  if (!reduceMotion && !window.matchMedia('(pointer: coarse)').matches) {
    const aboutPhotos = $('[data-about-parallax]');
    if (aboutPhotos) {
      const small = aboutPhotos.querySelector('.about__photo-small');
      const large = aboutPhotos.querySelector('.about__photo-large');
      if (small && large) {
        const aboutLandscape = window.matchMedia('(orientation: landscape)');
        const isV3 = document.body?.dataset.pageVersion === 'v3';
        const aboutHoverArea = isV3
          ? aboutPhotos.closest('.about') || aboutPhotos.closest('.about__inner') || aboutPhotos
          : aboutPhotos;
        let aboutInView = false;

        gsap.set([small, large], {
          transformPerspective: 900,
          transformOrigin: '50% 50%',
          force3D: true,
        });

        const sX = gsap.quickTo(small, 'x', { duration: 1.15, ease: 'power3.out' });
        const sY = gsap.quickTo(small, 'y', { duration: 1.15, ease: 'power3.out' });
        const sR = gsap.quickTo(small, 'rotation', { duration: 1.35, ease: 'power3.out' });
        const sRX = gsap.quickTo(small, 'rotationX', { duration: 1.35, ease: 'power3.out' });
        const sRY = gsap.quickTo(small, 'rotationY', { duration: 1.35, ease: 'power3.out' });
        const lX = gsap.quickTo(large, 'x', { duration: 1.05, ease: 'power3.out' });
        const lY = gsap.quickTo(large, 'y', { duration: 1.05, ease: 'power3.out' });
        const lR = gsap.quickTo(large, 'rotation', { duration: 1.25, ease: 'power3.out' });
        const lRX = gsap.quickTo(large, 'rotationX', { duration: 1.25, ease: 'power3.out' });
        const lRY = gsap.quickTo(large, 'rotationY', { duration: 1.25, ease: 'power3.out' });

        let amx = 0, amy = 0;
        const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
        const resetAboutPhotos = () => {
          amx = 0; amy = 0;
          sX(0); sY(0); sR(0); sRX(0); sRY(0);
          lX(0); lY(0); lR(0); lRX(0); lRY(0);
        };

        ScrollTrigger.create({
          trigger: aboutHoverArea,
          start: 'top bottom',
          end: 'bottom top',
          onEnter: () => aboutInView = true,
          onLeave: () => { aboutInView = false; resetAboutPhotos(); },
          onEnterBack: () => aboutInView = true,
          onLeaveBack: () => { aboutInView = false; resetAboutPhotos(); },
        });

        aboutHoverArea.addEventListener('pointermove', (e) => {
          if (!aboutLandscape.matches) return;
          const rect = aboutHoverArea.getBoundingClientRect();
          const expandX = isV3 ? Math.max(140, rect.width * 0.18) : 0;
          const expandY = isV3 ? Math.max(110, rect.height * 0.18) : 0;
          const left = rect.left - expandX;
          const top = rect.top - expandY;
          const width = rect.width + expandX * 2;
          const height = rect.height + expandY * 2;
          amx = clamp(((e.clientX - left) / width) * 2 - 1, -1, 1);
          amy = clamp(((e.clientY - top) / height) * 2 - 1, -1, 1);
        }, { passive: true });

        aboutHoverArea.addEventListener('pointerleave', () => {
          resetAboutPhotos();
        }, { passive: true });
        if (aboutLandscape.addEventListener) aboutLandscape.addEventListener('change', resetAboutPhotos);

        gsap.ticker.add(() => {
          if (!aboutInView || !aboutLandscape.matches) return;
          sX(amx * 10);
          sY(amy * 7);
          sR(amx * -2.2);
          sRX(amy * -2);
          sRY(amx * 3);
          lX(amx * 16);
          lY(amy * 10);
          lR(amx * 2.8);
          lRX(amy * 2.4);
          lRY(amx * -3.4);
        });
      }
    }
  }

  // ============================================================
  // 4. CASE CURSOR
  //    Homepage-only "Подробнее" plaque for hero and portfolio cards.
  // ============================================================
  initCaseCursor();
  initPortfolioCaseNav();

  // Portfolio case cards are real <a href> links, but inside the v3 stacked
  // scroll (transformed + pinned layers) iOS Safari often refuses to navigate
  // on tap — especially on the small arrow/button. Mirror the hero cards'
  // proven approach: a JS click handler that forces navigation. The whole
  // card becomes tappable, which also fixes the "arrow doesn't open the case
  // on iPhone" report.
  function initPortfolioCaseNav() {
    $$('.portfolio-case').forEach(card => {
      const link = card.querySelector('a[href]');
      const href = link && link.href;
      if (!href) return;
      card.style.cursor = 'pointer';
      card.addEventListener('click', (e) => {
        // Respect modifier / middle clicks (open in new tab, etc.).
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      });
    });
  }

  function initCaseCursor() {
    const cursor = $('#case-cursor');
    if (!cursor || reduceMotion || !window.gsap || window.matchMedia('(pointer: coarse)').matches) return;
    const landscape = window.matchMedia('(orientation: landscape)');

    const targets = $$('.hero__card, .portfolio-case');
    if (!targets.length) return;

    cursor.hidden = false;
    const xTo = gsap.quickTo(cursor, 'x', { duration: 0.32, ease: 'power3.out' });
    const yTo = gsap.quickTo(cursor, 'y', { duration: 0.32, ease: 'power3.out' });

    gsap.set(cursor, { x: -999, y: -999, autoAlpha: 0, scale: 0.96 });

    const move = (e) => {
      if (!landscape.matches) return;
      xTo(e.clientX + 12);
      yTo(e.clientY - 46);
    };

    const show = (e) => {
      if (!landscape.matches) return;
      move(e);
      gsap.to(cursor, { autoAlpha: 1, scale: 1, duration: 0.2, ease: 'power2.out', overwrite: 'auto' });
    };

    const hide = () => {
      gsap.to(cursor, { autoAlpha: 0, scale: 0.96, duration: 0.16, ease: 'power2.out', overwrite: 'auto' });
    };

    targets.forEach(target => {
      target.addEventListener('mouseenter', show);
      target.addEventListener('mousemove', move, { passive: true });
      target.addEventListener('mouseleave', hide);
    });

    window.addEventListener('blur', hide);
    if (landscape.addEventListener) landscape.addEventListener('change', hide);
  }

  // ============================================================
  // 5. HERO ROTATION (V2 — slide-then-grow + follower gap fix)
  //    SmallTop проезжает влево с малым размером (фаза A),
  //    затем вырастает до Big (фаза B).
  //    SmallBot СЛЕДУЕТ за правым краем SmallTop + 20px через
  //    gsap.ticker → зазор ровно 20px в любой момент анимации.
  //    Слоты вычисляются динамически от Figma-пропорций Hero.
  // ============================================================
  initHeroRotation();

  function initHeroRotation() {
    const heroEl = document.querySelector('.hero');
    const track  = $('#hero-track');
    if (!track || !heroEl) return;

    const cards = $$('.hero__card', track);
    if (cards.length < 3) return;

    // Scale the landscape composition as one unit, including its outer margins and gaps.
    function computeSlots() {
      const vw = heroEl.clientWidth;
      const vh = window.innerHeight;
      const isMobile = isPortrait();

      if (isMobile) {
        const gap = 10;
        const bigY = 257;
        const maxBigByWidth = vw >= 700 ? 620 : 340;
        // Mobile browser chrome changes viewport height while scrolling.
        // Keep Hero card geometry width-driven so cards start at the final
        // expanded size and do not jump when the address bar collapses.
        const bigW = Math.min(maxBigByWidth, Math.max(290, vw - 62), vw - 20);
        const bigH = Math.round(bigW * (500 / 340));
        const smallW = Math.round(bigW * (180 / 340));
        const smallH = Math.round(smallW * (250 / 180));
        const centerX = (vw - bigW) / 2;
        const smallY = bigY + bigH - smallH;
        const leftX = centerX - smallW - gap;
        const rightX = centerX + bigW + gap;

        return {
          slots: [
            { x: centerX, y: bigY, w: bigW, h: bigH },
            { x: rightX, y: smallY, w: smallW, h: smallH },
            { x: leftX,  y: smallY, w: smallW, h: smallH },
          ],
          heroH: Math.round(bigY + bigH + 40),
          mobile: true,
          gap,
          scale: 1,
        };
      }

      const figmaBigW = 585;
      const figmaBigH = 781;
      const figmaSmallW = 386;
      const figmaSmallH = 515;
      const peekRatio = 0.42;
      const figmaPeekW = figmaSmallW * peekRatio;
      const figmaGap = 20;
      const figmaMarginX = 20;
      const figmaMarginY = 40;
      const figmaVisibleW = figmaBigW + 2*figmaSmallW + 2*figmaPeekW + 4*figmaGap;
      const scale = Math.min(1, vw / (figmaVisibleW + 2*figmaMarginX), vh / (figmaBigH + 2*figmaMarginY));
      const gap = figmaGap * scale;
      const bigW = figmaBigW * scale;
      const bigH = figmaBigH * scale;
      const smallW = figmaSmallW * scale;
      const smallH = figmaSmallH * scale;
      const peekW = figmaPeekW * scale;
      const frameW = bigW + 2*smallW + 2*peekW + 4*gap;

      const startX = (vw - frameW) / 2;
      const leftPeekX = startX - (smallW - peekW);
      const bigX = leftPeekX + smallW + gap;
      const bigY = figmaMarginY * scale;
      const smallY = bigY + bigH - smallH;     // выровнены по нижнему краю big

      const stX = bigX + bigW + gap;
      const sbX = stX + smallW + gap;
      const rightPeekX = sbX + smallW + gap;

      return {
        slots: [
          { x: bigX,       y: bigY,   w: bigW,   h: bigH   },
          { x: stX,        y: smallY, w: smallW, h: smallH },
          { x: sbX,        y: smallY, w: smallW, h: smallH },
          { x: rightPeekX, y: smallY, w: smallW, h: smallH },
          { x: leftPeekX,  y: smallY, w: smallW, h: smallH },
        ],
        // When width is the limiting axis (narrow window, browser zoom or a
        // tall monitor), the cards become shorter than the viewport. Keeping
        // Hero at 100vh then creates a large empty area before About. Let the
        // section follow its actual content height; height-limited layouts
        // still resolve to exactly the viewport height.
        heroH: Math.min(vh, Math.ceil(2*bigY + bigH)),
        mobile: false,
        gap,
        scale,
      };
    }

    let { slots: SLOTS, heroH, mobile: IS_MOBILE, gap: SLOT_GAP, scale: HERO_SCALE } = computeSlots();

    // Mobile-only hint pill (single element, lives in the track). Pinned to
    // the centre-top of the big slot — it never travels with the cards.
    const heroPill = document.getElementById('hero-pill');

    // Применяем высоту hero и позицию brand
    const brand = heroEl.querySelector('.hero__brand');
    function applyLayout() {
      heroEl.style.height = heroH + 'px';
      heroEl.style.setProperty('--hero-scale', HERO_SCALE);
      track.style.touchAction = IS_MOBILE ? 'pan-y' : '';
      if (brand) {
        // Brand span = от левого края slot-1 до правого края slot-2
        if (IS_MOBILE) {
          const brandW = Math.min(284, heroEl.clientWidth - 20);
          brand.style.left  = (heroEl.clientWidth - brandW) / 2 + 'px';
          brand.style.top   = '40px';
          brand.style.width = brandW + 'px';
        } else {
          const brandW = SLOTS[2].x + SLOTS[2].w - SLOTS[1].x;
          brand.style.left  = SLOTS[1].x + 'px';
          brand.style.top   = SLOTS[0].y + 'px';
          brand.style.width = brandW + 'px';
        }
      }
      positionPill();
    }
    applyLayout();

    // ---- Вспомогательные функции --------------------------------
    // Fisher–Yates: на каждое открытие/перезагрузку — карточки
    // встают в случайном порядке (большая = слот 0).
    const shuffle = (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    let order = shuffle(cards.map((_, index) => index));
    let timer = null;
    let isPaused = false;
    let isAnimating = false;
    let heroActive = true;
    let heroScrollPaused = false;
    let heroScrollPauseTimer = null;
    let activeHeroTimeline = null;
    let restartAfterManualRotate = false;
    let suppressHeroClickUntil = 0;
    const INTERVAL = 4400;

    const setSlot = (card, slotIdx) => {
      const s = SLOTS[slotIdx];
      gsap.set(card, { left: s.x, top: s.y, width: s.w, height: s.h, x: 0, opacity: 1 });
      card.classList.toggle('is-big', slotIdx === 0);
    };
    const visibleSlotCount = () => (IS_MOBILE ? 3 : Math.min(5, SLOTS.length));
    const rightBufferSlot = () => SLOTS[IS_MOBILE ? 1 : Math.min(3, SLOTS.length - 1)] || SLOTS[SLOTS.length - 1];
    const setHiddenSlot = (card) => {
      const s = rightBufferSlot();
      gsap.set(card, {
        left: s.x + s.w + SLOT_GAP,
        top: s.y,
        width: s.w,
        height: s.h,
        x: 0,
        opacity: 0,
      });
      card.classList.remove('is-big');
    };

    // ---- Mobile hint pill --------------------------------------
    // Single "Подробнее" pill pinned to the centre-top of the big slot. It
    // does NOT travel with the cards — it fades/slides in from above after the
    // big card has grown and dissolves before the next card shrinks. Desktop
    // keeps the hover cursor-follower, so the pill is display:none there and
    // these helpers are effectively no-ops.
    function positionPill() {
      if (!heroPill) return;
      if (!IS_MOBILE) { heroPill.style.display = 'none'; return; }
      heroPill.style.display = '';
      const big = SLOTS[0];
      heroPill.style.left = Math.round(big.x + big.w / 2) + 'px';
      heroPill.style.top  = Math.round(big.y + 16) + 'px';
    }

    // Enters from above (y:-14 → 0) so it visually drops in from the top.
    const showPill = (delay = 0.05) => {
      if (!heroPill || !IS_MOBILE || !window.gsap) return;
      positionPill();
      gsap.killTweensOf(heroPill);
      gsap.fromTo(heroPill,
        { xPercent: -50, y: -14, autoAlpha: 0, scale: 0.98 },
        { xPercent: -50, y: 0, autoAlpha: 1, scale: 1, duration: 0.5, delay, ease: 'back.out(1.6)' }
      );
    };

    // Quick dissolve back up — finishes well before the card has shrunk.
    const hidePill = (dur = 0.26) => {
      if (!heroPill || !window.gsap) return;
      gsap.killTweensOf(heroPill);
      gsap.to(heroPill, { xPercent: -50, y: -14, autoAlpha: 0, scale: 0.98, duration: dur, ease: 'power2.in' });
    };

    // Back-compat wrappers for the rotation call sites — the card argument is
    // ignored since the pill is a single shared element.
    const showInfo = (card, delay = 0.05) => showPill(delay);
    const hideInfo = (card, dur = 0.45) => hidePill(Math.min(dur, 0.3));

    // ---- Стартовое состояние ------------------------------------
    // Карточки расставлены в соответствии с РАНДОМНЫМ order: слот 0 = big.
    order.forEach((cardIdx, slotIdx) => {
      if (slotIdx < visibleSlotCount()) setSlot(cards[cardIdx], slotIdx);
      else setHiddenSlot(cards[cardIdx]);
    });
    // Pill starts hidden just above its slot; it's shown once the first big
    // card has landed (intro onComplete below).
    if (heroPill && window.gsap) {
      positionPill();
      gsap.set(heroPill, { xPercent: -50, y: -14, autoAlpha: 0, scale: 0.98 });
    }

    // === Intro-анимация: при загрузке все элементы Hero поднимаются
    //     из темноты (fade-in + slide-up). Логотип/слоган + 3 карточки. ===
    const brandEl = heroEl.querySelector('.hero__brand');
    // Intro plays regardless of prefers-reduced-motion — many iPhones report
    // reduce-motion and would otherwise get no hero entrance at all.
    if (window.gsap) {
      if (brandEl) {
        gsap.from(brandEl, {
          opacity: 0,
          y: 40,
          duration: 1.2,
          delay: 0.05,
          ease: 'power3.out',
        });
      }
      // The cards share a baseline. Keep the entrance inside the Hero clip.
      const cardBottom = SLOTS[0].y + SLOTS[0].h;
      const entranceOffset = Math.min(60, Math.max(0, Math.floor(heroEl.clientHeight - cardBottom)));
      gsap.from(cards, {
        opacity: 0,
        y: entranceOffset,
        duration: 1.3,
        delay: 0.15,
        stagger: 0.12,
        ease: 'power3.out',
        onComplete: () => showInfo(cards[order[0]], 0),
      });
    } else {
      // Reduced motion / no GSAP — просто покажем info сразу
      showInfo(cards[order[0]]);
    }

    // ---- Resize: пересчитываем слоты и позиции ------------------
    let lastHeroWidth = window.innerWidth;
    let lastHeroMobile = IS_MOBILE;
    window.addEventListener('resize', () => {
      const nextWidth = window.innerWidth;
      const nextMobile = isPortrait();
      const widthChanged = Math.abs(nextWidth - lastHeroWidth) > 2;
      const modeChanged = nextMobile !== lastHeroMobile;
      if (nextMobile && !widthChanged && !modeChanged) return;

      // Settle the current rotation against its original slots before changing their count.
      activeHeroTimeline?.progress(1);
      lastHeroWidth = nextWidth;
      lastHeroMobile = nextMobile;
      const computed = computeSlots();
      SLOTS = computed.slots;
      heroH = computed.heroH;
      IS_MOBILE = computed.mobile;
      SLOT_GAP = computed.gap;
      HERO_SCALE = computed.scale;
      applyLayout();
      if (!isAnimating) {
        order.forEach((cardIdx, slotIdx) => {
          if (slotIdx < visibleSlotCount()) setSlot(cards[cardIdx], slotIdx);
          else setHiddenSlot(cards[cardIdx]);
        });
      }
    }, { passive: true });

    // ---- Один цикл смены ----------------------------------------
    const rotateMobile = (direction = 1, manual = false) => {
      if (isPaused || isAnimating) return false;
      if (manual) {
        stop();
        restartAfterManualRotate = true;
      }
      isAnimating = true;
      track.classList.add('is-animating');

      const S = SLOTS;
      const centerCard = cards[order[0]];
      const rightCard  = cards[order[1]];
      const leftCard   = cards[order[2]];
      const hiddenQueue = order.slice(3);
      const backward = direction < 0;
      const enteringIdx = hiddenQueue.length
        ? hiddenQueue[backward ? hiddenQueue.length - 1 : 0]
        : order[backward ? 1 : 2];
      const enteringCard = cards[enteringIdx];
      const activeCard = backward ? leftCard : rightCard;

      // Dissolve the hint pill first (quick, up & out) so it is gone before
      // the big card visibly shrinks — exactly the requested order.
      hidePill(0.22);
      activeCard.classList.add('is-big');
      centerCard.classList.remove('is-big');
      (backward ? rightCard : leftCard).classList.remove('is-big');

      const tl = gsap.timeline({
        onComplete() {
          activeHeroTimeline = null;
          order.forEach((cardIdx, slotIdx) => {
            if (slotIdx < visibleSlotCount()) setSlot(cards[cardIdx], slotIdx);
            else setHiddenSlot(cards[cardIdx]);
          });
          showInfo(cards[order[0]], 0.05);
          track.classList.remove('is-animating');
          isAnimating = false;
          if (restartAfterManualRotate) {
            restartAfterManualRotate = false;
            resumeHeroMotion();
          }
        }
      });
      activeHeroTimeline = tl;

      if (backward) {
        tl.to(rightCard, {
          left: S[1].x + S[1].w + SLOT_GAP,
          opacity: 0,
          duration: 0.42,
          ease: 'power2.in'
        }, 0);

        tl.to(centerCard, {
          left: S[1].x,
          top: S[1].y,
          width: S[1].w,
          height: S[1].h,
          duration: 0.72,
          ease: 'power3.inOut'
        }, 0.16);

        tl.to(leftCard, {
          left: S[0].x,
          top: S[0].y,
          width: S[0].w,
          height: S[0].h,
          duration: 0.78,
          ease: 'power3.inOut'
        }, 0.18);

        tl.set(enteringCard, {
          left: S[2].x - S[2].w - SLOT_GAP,
          top: S[2].y,
          width: S[2].w,
          height: S[2].h,
          opacity: 0,
        }, 0.42);

        tl.to(enteringCard, {
          left: S[2].x,
          opacity: 1,
          duration: 0.5,
          ease: 'power3.out'
        }, 0.48);

        const nextHidden = hiddenQueue.length
          ? [order[1]].concat(hiddenQueue.slice(0, -1))
          : [];
        order = [order[2], order[0], enteringIdx].concat(nextHidden);
      } else {
        tl.to(leftCard, {
          left: S[2].x - S[2].w - SLOT_GAP,
          opacity: 0,
          duration: 0.42,
          ease: 'power2.in'
        }, 0);

        tl.to(centerCard, {
          left: S[2].x,
          top: S[2].y,
          width: S[2].w,
          height: S[2].h,
          duration: 0.72,
          ease: 'power3.inOut'
        }, 0.16);

        tl.to(rightCard, {
          left: S[0].x,
          top: S[0].y,
          width: S[0].w,
          height: S[0].h,
          duration: 0.78,
          ease: 'power3.inOut'
        }, 0.18);

        tl.set(enteringCard, {
          left: S[1].x + S[1].w + SLOT_GAP,
          top: S[1].y,
          width: S[1].w,
          height: S[1].h,
          opacity: 0,
        }, 0.42);

        tl.to(enteringCard, {
          left: S[1].x,
          opacity: 1,
          duration: 0.5,
          ease: 'power3.out'
        }, 0.48);

        const nextHidden = hiddenQueue.length
          ? hiddenQueue.slice(1).concat(order[2])
          : [];
        order = [order[1], enteringIdx, order[0]].concat(nextHidden);
      }
      return true;
    };

    const rotate = () => {
      if (IS_MOBILE) {
        rotateMobile();
        return;
      }

      if (isPaused || isAnimating) return;
      isAnimating = true;
      track.classList.add('is-animating');

      const S = SLOTS; // snapshot текущих слотов
      const bigCard = cards[order[0]];
      const smallOne = cards[order[1]];
      const smallTwo = cards[order[2]];
      const rightPeek = cards[order[3]];
      const leftPeek = cards[order[4]];
      const hiddenQueue = order.slice(5);
      const enteringIdx = hiddenQueue.length ? hiddenQueue[0] : order[4];
      const enteringCard = cards[enteringIdx];

      // Desktop-лента движется справа налево: текущая big сдувается в левый
      // partial-слот, две малые идут следом, а справа появляется следующий кейс.
      hideInfo(bigCard, 0.28);

      const slotStep = S[2].x - S[1].x;
      const offRightX = S[3].x + slotStep;

      smallOne.classList.add('is-big');
      bigCard.classList.remove('is-big');
      smallTwo.classList.remove('is-big');
      rightPeek.classList.remove('is-big');
      leftPeek.classList.remove('is-big');
      enteringCard.classList.remove('is-big');

      let exitPeek = leftPeek;
      if (enteringCard === leftPeek) {
        exitPeek = leftPeek.cloneNode(true);
        exitPeek.classList.add('hero__card--ghost');
        track.appendChild(exitPeek);
        gsap.set(exitPeek, {
          x: 0,
          left: S[4].x,
          top: S[4].y,
          width: S[4].w,
          height: S[4].h,
          opacity: 1,
          zIndex: 2,
        });
      }
      exitPeek.classList.add('hero__card--dissolve');

      gsap.set(enteringCard, {
        x: 0,
        left: offRightX,
        top: S[3].y,
        width: S[3].w,
        height: S[3].h,
        opacity: 1,
      });

      const tl = gsap.timeline({
        onComplete() {
          activeHeroTimeline = null;
          track.classList.remove('is-animating');
          if (exitPeek !== leftPeek) exitPeek.remove();
          if (exitPeek === leftPeek && enteringCard !== leftPeek) {
            exitPeek.classList.remove('hero__card--dissolve');
            setHiddenSlot(leftPeek);
          }
          [bigCard, smallOne, smallTwo, rightPeek, enteringCard].forEach(card => {
            if (card) gsap.set(card, { zIndex: '' });
          });
          setSlot(smallOne, 0);
          setSlot(smallTwo, 1);
          setSlot(rightPeek, 2);
          setSlot(enteringCard, 3);
          setSlot(bigCard, 4);
          showInfo(smallOne, 0.05);
          isAnimating = false;
        }
      });
      activeHeroTimeline = tl;

      tl.set(smallOne, { zIndex: 5 }, 0);
      tl.set(bigCard, { zIndex: 4 }, 0);
      tl.set([smallTwo, rightPeek, enteringCard], { zIndex: 3 }, 0);

      const lineX = S[1].x;
      const smallW = S[1].w;
      const smallH = S[1].h;
      const smallY = S[1].y;
      const bigW = S[0].w;
      const bigH = S[0].h;
      const bigY = S[0].y;
      const growDeltaW = bigW - smallW;
      const growDeltaH = bigH - smallH;
      const smooth01 = (value) => {
        const t = Math.max(0, Math.min(1, value));
        return t * t * (3 - 2 * t);
      };
      const motion = { shift: 0, grow: 0 };
      const setBox = (card, left, top, width, height) => {
        card.style.left = left + 'px';
        card.style.top = top + 'px';
        card.style.width = width + 'px';
        card.style.height = height + 'px';
        card.style.opacity = '1';
        card.style.borderColor = '';
        card.style.backgroundColor = '';
      };
      const renderStrip = () => {
        const shift = motion.shift;
        const grow = motion.grow;
        const newW = smallW + growDeltaW * grow;
        const newH = smallH + growDeltaH * grow;
        const newLeft = lineX - (SLOT_GAP + smallW) * shift - growDeltaW * grow;
        const newTop = smallY + (bigY - smallY) * grow;
        const oldW = bigW - growDeltaW * shift;
        const oldH = bigH - growDeltaH * shift;
        const oldTop = bigY + (smallY - bigY) * shift;
        const oldLeft = newLeft - SLOT_GAP - oldW;
        const smallTwoLeft = newLeft + newW + SLOT_GAP;
        const rightPeekLeft = smallTwoLeft + smallW + SLOT_GAP;
        const enteringLeft = rightPeekLeft + smallW + SLOT_GAP;
        const exitLeft = oldLeft - SLOT_GAP - smallW;
        const timelineProgress = Math.min(1, shift * 0.56 + grow * 0.44);
        const exitFade = 1 - smooth01((timelineProgress - 0.86) / 0.14);

        setBox(exitPeek, exitLeft, smallY, smallW, smallH);
        exitPeek.style.opacity = Math.max(0, exitFade);
        exitPeek.style.borderColor = 'rgba(255,255,255,0)';
        exitPeek.style.backgroundColor = 'transparent';
        setBox(bigCard, oldLeft, oldTop, oldW, oldH);
        setBox(smallOne, newLeft, newTop, newW, newH);
        setBox(smallTwo, smallTwoLeft, smallY, smallW, smallH);
        setBox(rightPeek, rightPeekLeft, smallY, smallW, smallH);
        setBox(enteringCard, enteringLeft, smallY, smallW, smallH);
      };

      renderStrip();
      const shiftDuration = 0.78;
      tl.to(motion, {
        shift: 1,
        duration: shiftDuration,
        ease: 'power3.inOut',
        onUpdate: renderStrip,
      }, 0);
      tl.to(motion, {
        grow: 1,
        duration: 0.62,
        ease: 'power3.inOut',
        onUpdate: renderStrip,
      }, shiftDuration);

      const nextHidden = hiddenQueue.length ? hiddenQueue.slice(1).concat(order[4]) : [];
      order = [order[1], order[2], order[3], enteringIdx, order[0]].concat(nextHidden);
    };

    const start = () => {
      if (!heroActive || heroScrollPaused) return;
      stop();
      timer = setInterval(rotate, INTERVAL);
    };
    const stop  = () => { if (timer) { clearInterval(timer); timer = null; } };
    const resumeHeroMotion = () => {
      if (!heroActive || isPaused || heroScrollPaused) return;
      if (activeHeroTimeline && activeHeroTimeline.paused()) activeHeroTimeline.resume();
      start();
    };
    const pauseHeroForScroll = () => {
      if (!heroActive) return;
      heroScrollPaused = true;
      stop();
      if (activeHeroTimeline && activeHeroTimeline.isActive()) activeHeroTimeline.pause();
      if (heroScrollPauseTimer) clearTimeout(heroScrollPauseTimer);
      heroScrollPauseTimer = setTimeout(() => {
        heroScrollPauseTimer = null;
        heroScrollPaused = false;
        resumeHeroMotion();
      }, 220);
    };

    // Mobile swipe: horizontal gestures change the active case while pan-y
    // keeps the page's native vertical scroll. Auto-rotation restarts with a
    // fresh interval after every completed manual gesture.
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeStartTime = 0;
    let swipeTracking = false;

    const finishSwipe = (event, cancelled = false) => {
      if (!swipeTracking) return;
      swipeTracking = false;
      if (track.hasPointerCapture?.(event.pointerId)) {
        track.releasePointerCapture(event.pointerId);
      }
      if (cancelled || !IS_MOBILE) {
        resumeHeroMotion();
        return;
      }

      const dx = event.clientX - swipeStartX;
      const dy = event.clientY - swipeStartY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const elapsed = Math.max(1, performance.now() - swipeStartTime);
      const threshold = Math.min(86, Math.max(44, window.innerWidth * 0.11));
      const quickSwipe = elapsed <= 360 && absX >= 32;
      const horizontal = absX > absY * 1.15;

      if (horizontal && (absX >= threshold || quickSwipe)) {
        suppressHeroClickUntil = performance.now() + 500;
        if (!rotateMobile(dx < 0 ? 1 : -1, true)) resumeHeroMotion();
      } else {
        resumeHeroMotion();
      }
    };

    track.addEventListener('pointerdown', event => {
      if (!IS_MOBILE || !event.isPrimary) return;
      swipeStartX = event.clientX;
      swipeStartY = event.clientY;
      swipeStartTime = performance.now();
      swipeTracking = true;
      stop();
      track.setPointerCapture?.(event.pointerId);
    }, { passive: true });
    track.addEventListener('pointerup', event => finishSwipe(event), { passive: true });
    track.addEventListener('pointercancel', event => finishSwipe(event, true), { passive: true });

    // Пока человек рассматривает карточку, не перелистываем ее из-под курсора.
    const canHoverHero = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    cards.forEach(card => {
      card.addEventListener('mouseenter', () => {
        if (!canHoverHero || IS_MOBILE) return;
        isPaused = true;
        stop();
        if (activeHeroTimeline && activeHeroTimeline.isActive()) activeHeroTimeline.pause();
      });
      card.addEventListener('mouseleave', () => {
        if (!canHoverHero || IS_MOBILE) return;
        isPaused = false;
        resumeHeroMotion();
      });
      card.addEventListener('click', (e) => {
        if (performance.now() < suppressHeroClickUntil) {
          e.preventDefault();
          return;
        }
        const href = card.dataset.href;
        if (!href || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(new URL(href, document.baseURI).href);
      });
    });

    if ('IntersectionObserver' in window) {
      heroActive = false;
      const heroObserver = new IntersectionObserver(entries => {
        heroActive = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.55);
        if (heroActive && !isPaused) resumeHeroMotion();
        else stop();
      }, { threshold: [0, 0.2, 0.55, 0.75, 1] });
      heroObserver.observe(heroEl);
    } else {
      start();
    }
    if (lenis) lenis.on('scroll', pauseHeroForScroll);
    else window.addEventListener('scroll', pauseHeroForScroll, { passive: true });
  }

  // ============================================================
  // 5. PORTFOLIO — нижние карточки растворяются под верхними
  //    Идея: пока следующая карточка приближается к верху вьюпорта,
  //    предыдущая прогрессивно блюрится и теряет прозрачность.
  // ============================================================
  initMobilePanelStacks();

  function initMobilePanelStacks() {
    if (!window.matchMedia('(orientation: portrait)').matches) return;
    /* V3 homepage has its own stacked-scroll system — skip the older v2 one. */
    if (document.body.dataset.pageVersion === 'v3') return;

    const clamp01 = value => Math.min(1, Math.max(0, value));
    const snapPx = value => {
      const ratio = Math.max(1, window.devicePixelRatio || 1);
      return Math.round(value * ratio) / ratio;
    };
    const scrollY = () => window.scrollY || window.pageYOffset || 0;
    const docTop = (el, y = scrollY()) => el.getBoundingClientRect().top + y;
    const docBottom = (el, y = scrollY()) => el.getBoundingClientRect().bottom + y;

    const stacks = [
      {
        section: document.querySelector('#portfolio'),
        head: document.querySelector('.portfolio__title'),
        panels: ['limo', 'three', 'front', 'wedding']
          .map(name => document.querySelector(`.portfolio-case[data-case="${name}"]`))
          .filter(Boolean),
        next: document.querySelector('#footer'),
      },
    ].filter(item => item.section && item.head && item.panels.length);

    if (!stacks.length) return;

    const measureStack = stack => {
      const { section, head, panels, next } = stack;
      const y = scrollY();
      const headStyles = getComputedStyle(head);
      const stickyTop = parseFloat(headStyles.top) || 40;
      const headBox = head.getBoundingClientRect();
      const panelMetrics = panels.map(panel => {
        const shift = parseFloat(panel.dataset.stackShift || '0') || 0;
        const rect = panel.getBoundingClientRect();
        return {
          top: rect.top + y - shift,
          height: rect.height,
        };
      });

      stack.metrics = {
        stickyTop,
        headHeight: headBox.height,
        stackTop: snapPx(stickyTop + headBox.height + 20),
        nextTop: next ? docTop(next, y) : docBottom(section, y),
        panels: panelMetrics,
        lastHeight: panelMetrics[panelMetrics.length - 1]?.height || 0,
      };
    };

    stacks.forEach(stack => measureStack(stack));

    const updateStack = stack => {
      const { head, panels, metrics } = stack;
      if (!metrics) return;

      const y = scrollY();
      const stackTop = metrics.stackTop;
      const nextTop = metrics.nextTop - y;
      const releaseStart = stackTop + metrics.lastHeight + 20;
      const headLeaveY = snapPx(Math.min(0, nextTop - releaseStart));
      const headTransform = headLeaveY < 0
        ? `translate3d(0, ${headLeaveY}px, 0)`
        : 'translate3d(0, 0, 0)';

      if (head.dataset.stackTransform !== headTransform) {
        head.dataset.stackTransform = headTransform;
        head.style.transform = headTransform;
      }

      const shifts = metrics.panels.map((panelMetric, i) => {
        const baseTop = panelMetric.top - y;
        const desired = Math.max(0, stackTop - baseTop);
        const shift = i === panels.length - 1 ? Math.max(0, desired + headLeaveY) : desired;
        return snapPx(shift);
      });

      metrics.panels.forEach((panelMetric, i) => {
        const panel = panels[i];
        const shift = shifts[i];
        panel.dataset.stackShift = String(shift);
      });

      metrics.panels.forEach((panelMetric, i) => {
        const panel = panels[i];
        if (i === panels.length - 1) {
          const transform = `translate3d(0, ${shifts[i]}px, 0)`;
          if (panel.dataset.stackTransform !== transform) {
            panel.dataset.stackTransform = transform;
            panel.style.transform = transform;
          }
          panel.style.opacity = '1';
          panel.style.filter = 'none';
          panel.style.pointerEvents = 'auto';
          return;
        }

        const nextMetric = metrics.panels[i + 1];
        const currentVisualTop = panelMetric.top - y + shifts[i];
        const nextVisualTop = nextMetric.top - y + shifts[i + 1];
        const fadeStart = currentVisualTop + panelMetric.height + 10;
        const fadeDistance = Math.max(1, fadeStart - stackTop);
        const p = clamp01((fadeStart - nextVisualTop) / fadeDistance);
        const scale = (1 - p * 0.05).toFixed(3);
        const opacity = (1 - p * 0.7).toFixed(3);
        const transform = `translate3d(0, ${shifts[i]}px, 0) scale(${scale})`;
        const pointerEvents = p > 0.12 ? 'none' : 'auto';

        if (panel.dataset.stackTransform !== transform) {
          panel.dataset.stackTransform = transform;
          panel.style.transform = transform;
        }
        if (panel.style.opacity !== opacity) panel.style.opacity = opacity;
        if (panel.style.filter !== 'none') panel.style.filter = 'none';
        if (panel.style.pointerEvents !== pointerEvents) panel.style.pointerEvents = pointerEvents;
      });
    };

    const update = () => {
      stacks.forEach(updateStack);
    };

    /*
      Mobile Safari can fire resize events while the browser chrome expands.
      The card positions themselves do not change on height-only resizes, so
      geometry is cached and refreshed only when width/orientation actually changes.
    */
    let measuredWidth = window.innerWidth;
    let measuredPortrait = isPortrait();
    const refreshMetrics = () => {
      stacks.forEach(stack => measureStack(stack));
      tick();
    };

    const onResize = () => {
      const nextWidth = window.innerWidth;
      const nextPortrait = isPortrait();
      const widthChanged = Math.abs(nextWidth - measuredWidth) > 2;
      const orientationChanged = nextPortrait !== measuredPortrait;
      if (!widthChanged && !orientationChanged) return;

      measuredWidth = nextWidth;
      measuredPortrait = nextPortrait;
      refreshMetrics();
    };

    if (document.fonts?.ready) {
      document.fonts.ready.then(refreshMetrics).catch(() => {});
    }
    window.addEventListener('load', refreshMetrics, { once: true });

    let stackRaf = 0;
    const tick = () => {
      if (stackRaf) return;
      stackRaf = requestAnimationFrame(() => {
        stackRaf = 0;
        update();
      });
    };
    if (lenis) lenis.on('scroll', tick);
    else window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', () => {
      measuredWidth = 0;
      requestAnimationFrame(refreshMetrics);
    }, { passive: true });
    tick();
  }

  function initMobileStackHeaders() {
    if (!window.matchMedia('(orientation: portrait)').matches) return;

    const setup = (sectionSelector, lastSelector, endTop) => {
      const section = document.querySelector(sectionSelector);
      const last = document.querySelector(lastSelector);
      if (!section || !last) return;

      ScrollTrigger.create({
        trigger: last,
        start: `top ${endTop}px`,
        end: 'bottom top',
        onEnter: () => section.classList.add('is-stack-final'),
        onLeaveBack: () => section.classList.remove('is-stack-final'),
      });
    };

    setup('#services', '.services .service:last-child', 200);
    setup('#portfolio', '.portfolio-case[data-case="wedding"]', 140);
  }

  function initPortfolioStack() {
    const cases = $$('.portfolio .case, .portfolio-case');
    if (!cases.length) return;
    if (!window.matchMedia('(max-width: 1024px)').matches) return;

    cases.forEach((card, i) => {
      if (i === cases.length - 1) return;

      // Подсказываем браузеру, что transform будет анимироваться → GPU layer
      card.style.willChange = 'transform, opacity';

      const next = cases[i + 1];
      ScrollTrigger.create({
        trigger: next,
        start: 'top 85%',
        end:   'top 35%',
        scrub: 0.4,
        onUpdate(self) {
          const p = self.progress;
          // Карточка чуть сжимается и тускнеет — намного дешевле для GPU чем blur
          const scale = (1 - p * 0.05).toFixed(3);   // 1.0 → 0.95
          const op    = (1 - p * 0.7).toFixed(3);    // 1.0 → 0.3
          card.style.transform = `scale(${scale})`;
          card.style.opacity = op;
        }
      });
    });
  }

  function initServicesStack() {
    const cards = $$('.services .service');
    if (!cards.length) return;
    if (!window.matchMedia('(max-width: 1024px)').matches) return;

    cards.forEach((card, i) => {
      if (i === cards.length - 1) return;

      card.style.willChange = 'transform, opacity';

      const next = cards[i + 1];
      ScrollTrigger.create({
        trigger: next,
        start: 'top 85%',
        end:   'top 32%',
        scrub: 0.35,
        onUpdate(self) {
          const p = self.progress;
          const scale = (1 - p * 0.05).toFixed(3);
          const op    = (1 - p * 0.7).toFixed(3);
          card.style.transform = `scale(${scale})`;
          card.style.opacity = op;
        }
      });
    });
  }

  // ============================================================
  // 7. DOCK
  //    - Магнит-кнопка появляется когда пользователь доскроллил
  //      до Portfolio (data-state="expand")
  //    - Клик по бургеру открывает меню (data-state="open")
  //    - Клик мимо — закрывает
  //    - Когда меню открыто — включаем backdrop-overlay (блюр всего)
  // ============================================================
  initDock();
  initCaseBehancePrompt();

  function initDock() {
    const dock      = $('#dock');
    const menuBtn   = $('#dock-menu-btn');
    const overlay   = $('#menu-overlay');
    if (!dock) return;

    // ---- Поведение dock-а по зонам скролла -----------------------
    //   До Services          → 'rest'   (компактная пилюля)
    //   После пролистывания Services → 'expand' (с магнитом "К услугам")
    //   На Footer          → 'hidden' (весь dock растворяется)
    // 'open' (меню развёрнуто) переопределяет всё — не трогаем.
    const services = $('#services');
    const footer   = $('#footer');

    function scrollState() {
      const vh = window.innerHeight;
      const servRect = services?.getBoundingClientRect();
      // Footer proximity is handled by footerDockOpacity() as a smooth
      // dissolve — NOT a state. Here we only pick the compact 'rest' pill vs
      // the 'expand' pill (with the "К услугам" magnet).
      if (servRect && servRect.bottom < vh * 0.55) {
        return 'expand';
      }
      return 'rest';
    }

    // The dock must DISSOLVE as it approaches the footer (never slide under
    // it). Per spec: start fading 20px before the dock's bottom edge reaches
    // the footer's top edge, fully gone 10px before. Returns 1..0.
    function footerDockOpacity() {
      if (!footer) return 1;
      const gap = footer.getBoundingClientRect().top - dock.getBoundingClientRect().bottom;
      if (gap >= 20) return 1;
      if (gap <= 10) return 0;
      return (gap - 10) / 10;
    }

    function applyFooterFade() {
      const op = footerDockOpacity();
      dock.style.opacity = String(op);
      dock.style.pointerEvents = op < 0.05 ? 'none' : '';
    }

    function reactToScroll() {
      if (dock.dataset.state === 'open') {
        dock.style.opacity = '';
        dock.style.pointerEvents = '';
        return;
      }
      setState(scrollState());
      applyFooterFade();
    }
    if (lenis) lenis.on('scroll', reactToScroll);
    else window.addEventListener('scroll', reactToScroll, { passive: true });
    // Первичный вызов — на случай если страница открыта с ненулевым скроллом
    reactToScroll();

    // ---- Открытие/закрытие меню --------------------------
    menuBtn?.addEventListener('click', () => {
      const isOpen = dock.dataset.state === 'open';
      if (isOpen) {
        // Если был open — возвращаем то состояние, которое было до открытия.
        setState(scrollState());
      } else {
        setState('open');
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || dock.dataset.state !== 'open') return;
      setState(scrollState());
      menuBtn?.focus({ preventScroll: true });
    });

    // Закрытие по клику вне дока
    document.addEventListener('click', (e) => {
      if (dock.dataset.state !== 'open') return;
      if (!dock.contains(e.target)) {
        setState(scrollState());
      }
    });

    // Клик по любой ссылке внутри меню — мягко скроллим Lenis-ом.
    $$('a[href^="#"]', dock).forEach(a => {
      a.addEventListener('click', (e) => {
        const target = $(a.getAttribute('href'));
        if (target) {
          e.preventDefault();
          // Lenis ловит data-href? Используем явно:
          if (lenis) lenis.scrollTo(target, { offset: -20, duration: 1.2 });
          else target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        // Если меню было открыто — закроем
        if (dock.dataset.state === 'open') {
          setState(scrollState());
        }
      });
    });

    $$('a[data-scroll-target]', dock).forEach(a => {
      a.addEventListener('click', () => {
        if (dock.dataset.state === 'open') {
          setState(scrollState());
        }
      });
    });

    function setState(s) {
      dock.dataset.state = s;
      menuBtn?.setAttribute('aria-expanded', String(s === 'open'));
      const menu = $('#dock-menu');
      menu?.setAttribute('aria-hidden', String(s !== 'open'));
      if (menu) menu.inert = s !== 'open';
      document.body.classList.toggle('is-menu-open', s === 'open');
      overlay?.classList.toggle('is-on', s === 'open');
    }
  }

  function initCaseBehancePrompt() {
    if (!document.body.classList.contains('case-page')) return;

    const dock = $('#dock.dock--case');
    const pill = $('.dock__pill', dock);
    const menuButton = $('.dock__menu-btn', dock);
    const backButton = $('.dock__back', dock);
    const button = $('.dock__behance-button', dock);
    const langButton = $('.dock__lang-btn', dock);
    if (!dock || !pill || !menuButton || !backButton || !button || !langButton) return;
    if (button.classList.contains('case-like--dock') || button.hasAttribute('data-case-like-current')) {
      return;
    }

    const setBehanceTarget = () => {
      const pillStyle = window.getComputedStyle(pill);
      const gap = parseFloat(pillStyle.columnGap || pillStyle.gap) || 8;
      const padLeft = parseFloat(pillStyle.paddingLeft) || 0;
      const padRight = parseFloat(pillStyle.paddingRight) || 0;
      const pillWidth = pill.getBoundingClientRect().width;
      const buttonWidth = 105;
      const menuWidth = menuButton.getBoundingClientRect().width;
      const backWidth = backButton.getBoundingClientRect().width;
      const langWidth = langButton.getBoundingClientRect().width;
      const finalWidth = padLeft + menuWidth + gap + backWidth + gap + buttonWidth + gap + langWidth + padRight;
      const buttonCenterFromFinalLeft = padLeft + menuWidth + gap + backWidth + gap + (buttonWidth / 2);
      const buttonOffsetFromDockCenter = buttonCenterFromFinalLeft - (finalWidth / 2);

      pill.style.setProperty('--behance-start-x', `${pillWidth / 2}px`);
      pill.style.setProperty('--behance-collapse-x', `${(pillWidth / 2) + buttonOffsetFromDockCenter}px`);
      pill.style.setProperty('--behance-end-x', `${buttonCenterFromFinalLeft}px`);
      pill.style.setProperty('--behance-drop-y', `${(pill.getBoundingClientRect().height / 2) + 41}px`);
    };

    setBehanceTarget();
    window.addEventListener('resize', setBehanceTarget, { passive: true });

    // The Behance reveal now plays on every device. iPhones report
    // prefers-reduced-motion and were snapping the button straight to 'ready'
    // (no message, no animation) — the studio wants the gentle reveal there too.

    let fired = false;
    const timers = [];

    const clearTimers = () => {
      while (timers.length) window.clearTimeout(timers.pop());
    };

    const start = () => {
      if (fired) return;
      fired = true;
      setBehanceTarget();
      dock.dataset.behance = 'tip';
      // Timings are spaced so each CSS transition (~0.8–0.95s) fully settles
      // before the next state fires — no more mid-transition cut-offs, so the
      // motion reads smooth/gentle instead of stepped, especially the landing.
      timers.push(window.setTimeout(() => {
        dock.dataset.behance = 'textless';
      }, 1900));
      timers.push(window.setTimeout(() => {
        dock.dataset.behance = 'pill';
      }, 2300));
      timers.push(window.setTimeout(() => {
        dock.dataset.behance = 'drop';
      }, 3300));
      timers.push(window.setTimeout(() => {
        dock.dataset.behance = 'ready';
      }, 4350));
      window.removeEventListener('scroll', check);
      if (lenis) lenis.off?.('scroll', check);
    };

    const check = () => {
      if (fired) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      if (window.scrollY / maxScroll >= 0.2) start();
    };

    if (lenis) lenis.on('scroll', check);
    else window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('pagehide', clearTimers, { once: true });
    check();
  }

  // ============================================================
  // 8. SMOOTH SCROLL для всех остальных якорных ссылок
  //    (не только в доке) — например, кнопки внутри hero-карточек.
  // ============================================================
  $$('a[href^="#"]').forEach(a => {
    if (a.closest('#dock')) return; // dock уже обработан
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -20, duration: 1.2 });
      else target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

})();
