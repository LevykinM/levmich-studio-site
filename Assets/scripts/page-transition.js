(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coverTime = 250;
  const holdTime = 130;
  const revealTime = 680;
  let initialEntry = !reduceMotion.matches;
  let navigating = false;
  let entryTimer;
  let recoveryTimer;

  function reveal() {
    if (reduceMotion.matches) {
      delete root.dataset.pageTransition;
    } else {
      root.dataset.pageTransition = 'reveal';
      entryTimer = window.setTimeout(() => {
        delete root.dataset.pageTransition;
      }, revealTime);
    }
    window.dispatchEvent(new Event('levmich:page-reveal'));
  }

  function queueReveal() {
    window.clearTimeout(entryTimer);
    root.dataset.pageTransition = 'hold';
    entryTimer = window.setTimeout(reveal, holdTime);
  }

  function enter() {
    if (!initialEntry) return;
    initialEntry = false;
    queueReveal();
  }

  function cover() {
    initialEntry = false;
    window.clearTimeout(entryTimer);
    root.dataset.pageTransition = 'cover';
    return new Promise(resolve => {
      const timeout = window.setTimeout(finish, coverTime + 70);
      function finish() {
        root.removeEventListener('animationend', onAnimationEnd);
        window.clearTimeout(timeout);
        resolve();
      }
      function onAnimationEnd(event) {
        if (event.animationName === 'site-cover') finish();
      }
      root.addEventListener('animationend', onAnimationEnd);
    });
  }

  function canAnimate(url) {
    if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return false;
    if (/^\/admin(?:\/|$)/.test(url.pathname)) return false;
    const filename = url.pathname.split('/').pop();
    if (filename.includes('.') && !/\.html?$/i.test(filename)) return false;
    return url.pathname !== window.location.pathname || url.search !== window.location.search;
  }

  async function navigate(href) {
    const url = new URL(href, document.baseURI);
    if (!canAnimate(url) || reduceMotion.matches) {
      window.location.assign(url.href);
      return;
    }
    if (navigating) return;
    navigating = true;
    await cover();
    window.location.assign(url.href);
    // The original page is still active if the browser cancels navigation.
    recoveryTimer = window.setTimeout(() => {
      navigating = false;
      queueReveal();
    }, 2400);
  }

  async function swap(change) {
    if (reduceMotion.matches) {
      change();
      return;
    }
    await cover();
    try {
      change();
    } finally {
      queueReveal();
    }
  }

  window.levmichPageTransition = { navigate, swap };
  if (initialEntry) {
    root.dataset.pageTransition = 'hold';
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', enter, { once: true });
    } else {
      enter();
    }
  }

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    window.clearTimeout(recoveryTimer);
    navigating = false;
    initialEntry = false;
    if (!reduceMotion.matches) queueReveal();
    else reveal();
  });

  window.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || (link.target && link.target.toLowerCase() !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href, document.baseURI);
    if (!canAnimate(url) || reduceMotion.matches) return;
    event.preventDefault();
    navigate(url.href);
  });
})();
