(() => {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const active = new Map();
  const registered = new WeakSet();
  const entryLine = .8;
  const offer = document.querySelector('.offer-page main');
  const brief = document.querySelector('.brief');
  let frame = 0;

  function splitWords(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeValue.trim() && !node.parentElement.closest('select')) textNodes.push(node);
    }

    return textNodes.flatMap(node => {
      const phrase = document.createElement('span');
      const words = [];
      // Keep non-breaking spaces inside a word group so prices and typography wrap as before.
      for (const part of node.nodeValue.split(/([ \t\n\r\f]+)/u)) {
        if (!part) continue;
        if (!part.trim()) {
          phrase.append(part);
          continue;
        }
        // Keep non-breaking groups on one line while animating their words separately.
        const pieces = part.split(/(\u00a0(?=[\p{L}\p{N}]))/u);
        const group = pieces.length > 1 ? document.createElement('span') : phrase;
        if (group !== phrase) {
          group.className = 'home-motion-word-group';
          phrase.append(group);
        }
        for (const piece of pieces) {
          if (!piece.trim()) {
            group.append(piece);
            continue;
          }
          const word = document.createElement('span');
          word.className = 'home-motion-word';
          word.textContent = piece;
          group.append(word);
          words.push(word);
        }
      }
      node.replaceWith(phrase);
      return words;
    });
  }

  function prepareText(elements, inReadingOrder = false) {
    const phrases = elements.filter(element => !element.querySelector('.home-motion-word')).map(splitWords);
    const sequences = inReadingOrder ? [phrases.flat()] : phrases;
    for (const words of sequences) {
      const maxDelay = inReadingOrder ? 1140 : 260;
      const stagger = Math.min(55, maxDelay / Math.max(1, words.length - 1));
      words.forEach((word, index) => {
        word.style.setProperty('--home-word-delay', `${stagger * index}ms`);
      });
    }
  }

  function register(anchor, layers, text, { inReadingOrder = false, getTrigger } = {}) {
    if (registered.has(anchor)) return;
    registered.add(anchor);
    prepareText(text, inReadingOrder);
    layers.forEach(layer => layer.classList.add('home-motion-layer'));
    anchor.dataset.homeRevealing = 'waiting';
    active.set(anchor, { layers, getTrigger });
    requestCheck();
  }

  function finish(anchor) {
    delete anchor.dataset.homeRevealing;
    active.get(anchor).layers.forEach(layer => layer.classList.remove('home-motion-layer'));
    active.delete(anchor);
  }

  function requestCheck() {
    if (!frame && active.size) frame = requestAnimationFrame(checkEntries);
  }

  function checkEntries() {
    frame = 0;
    if (document.documentElement.dataset.pageTransition === 'hold') return;
    if (offer || brief) {
      for (const anchor of active.keys()) {
        if (anchor.dataset.homeRevealing === 'waiting') anchor.dataset.homeRevealing = 'playing';
      }
      return;
    }
    const viewport = window.innerHeight;
    const atBottom = window.scrollY + viewport >= document.documentElement.scrollHeight - 2;
    const started = [];
    for (const [anchor, entry] of active) {
      if (anchor.dataset.homeRevealing !== 'waiting') continue;
      const { element, line } = entry.getTrigger?.() ?? { element: anchor, line: entryLine };
      const bounds = element.getBoundingClientRect();
      // Use the layout position even when the block itself starts 30 px lower.
      const waitingLayer = element.matches('.home-motion-layer[data-home-revealing="waiting"]');
      const top = bounds.top - (waitingLayer ? 30 : 0);
      if (bounds.height && (top <= viewport * line || (atBottom && top < viewport))) {
        started.push(anchor);
      }
    }
    started.forEach(anchor => { anchor.dataset.homeRevealing = 'playing'; });
  }

  if (offer) {
    const intro = offer.querySelector('.offer-intro');
    register(intro, [intro], [...intro.querySelectorAll('h1, p')], { inReadingOrder: true });
    offer.querySelectorAll('.offer-included > h2, .offer-cases > h2').forEach(title => register(title, [title], [title]));
    offer.querySelectorAll('.offer-feature').forEach(card => {
      register(card, [card], [...card.querySelectorAll('h3, p')]);
    });
    const estimate = offer.querySelector('.offer-estimate');
    register(estimate, [estimate], [...estimate.querySelectorAll('h2, h3, legend, label, dt, dd, p, output, .studio-button')]);
    const related = offer.querySelector('.offer-related');
    if (related) register(related, [related], [...related.querySelectorAll('h2, .offer-related__link')]);
    offer.querySelectorAll('.offer-case').forEach(card => {
      register(card, [card], [...card.querySelectorAll(':scope > span:not(.offer-case__media)')]);
    });
  }

  if (brief) {
    const intro = brief.querySelector('.brief__intro');
    register(intro, [intro], [...intro.querySelectorAll('h1, p')]);

    const form = brief.querySelector('.brief__form');
    const formCopy = '.brief__label, .brief__choice [data-copy], .brief__channels .brief__choice > span, #contact-hint, .brief__button';
    register(form, [form], [...form.querySelectorAll(formCopy)]);

    const success = brief.querySelector('.brief__success');
    const observeSuccess = new MutationObserver(() => {
      if (success.hidden) return;
      observeSuccess.disconnect();
      const layers = [...success.querySelectorAll('.brief__success-art, .brief__success-copy, .brief__success-back')];
      const copy = [...success.querySelectorAll('.brief__success-copy p, .brief__success-subtitle-en, .brief__success-back span')];
      register(success, layers, copy);
    });
    observeSuccess.observe(success, { attributes: true, attributeFilter: ['hidden'] });
  }

  const about = document.querySelector('.studio-intro');
  if (about) {
    const intro = about.querySelector('.studio-intro__inner');
    const portraits = intro.querySelector('.studio-intro__portraits');
    const bio = intro.querySelector('.studio-intro__text');
    const portrait = portraits.querySelector('.studio-intro__portrait');

    // A lazy image can finish decoding after its collage has already appeared.
    portrait.dataset.portraitLoading = '';
    const revealPortrait = () => { delete portrait.dataset.portraitLoading; };
    const decodePortrait = () => { portrait.decode().then(revealPortrait, revealPortrait); };
    if (portrait.complete) {
      decodePortrait();
    } else {
      portrait.addEventListener('load', decodePortrait, { once: true });
      portrait.addEventListener('error', revealPortrait, { once: true });
    }

    const singleColumn = window.matchMedia('(orientation: portrait)');
    const biography = { element: bio, line: .68 };
    register(portraits, [portraits], [], {
      getTrigger: () => singleColumn.matches ? { element: portraits, line: entryLine } : biography,
    });
    register(bio, [bio], [...bio.querySelectorAll('h2, li, p')], {
      inReadingOrder: true,
      getTrigger: () => biography,
    });

    const pointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    const resetPortraits = () => {
      portraits.style.removeProperty('--portrait-motion-x');
      portraits.style.removeProperty('--portrait-motion-y');
    };
    about.addEventListener('pointermove', event => {
      if (!pointer.matches || reducedMotion.matches || event.pointerType === 'touch') return;
      const bounds = intro.getBoundingClientRect();
      const x = clamp((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      const y = clamp((event.clientY - bounds.top) / bounds.height) * 2 - 1;
      portraits.style.setProperty('--portrait-motion-x', `${x * 17}px`);
      portraits.style.setProperty('--portrait-motion-y', `${y * 13}px`);
    }, { passive: true });
    about.addEventListener('pointerleave', resetPortraits);
    about.addEventListener('pointercancel', resetPortraits);
    window.addEventListener('blur', resetPortraits);
    pointer.addEventListener('change', resetPortraits);
    reducedMotion.addEventListener('change', resetPortraits);
  }

  document.querySelectorAll('.home-section-title, .portfolio__title').forEach(title => register(title, [title], [title]));
  document.querySelectorAll('.home-service').forEach(card => {
    register(card, [card], [...card.querySelectorAll('h3, .home-service__description, .home-service__price, .studio-button')]);
  });

  const gallery = document.querySelector('.portfolio__grid');
  if (gallery) {
    function prepareCases() {
      if (reducedMotion.matches) return;
      gallery.querySelectorAll('.portfolio-case').forEach(card => {
        const title = card.querySelector('.portfolio-case__title');
        const layers = [...card.querySelectorAll('.portfolio-case__media, .portfolio-case__meta')];
        if (!title || !layers.length) return;
        if (!registered.has(card)) register(card, layers, [title]);
        else if (!title.querySelector('.home-motion-word')) prepareText([title]);
      });
    }
    prepareCases();
    // The published case list can replace a title or add a card after the page loads.
    new MutationObserver(prepareCases).observe(gallery, { childList: true, subtree: true });
  }

  window.addEventListener('scroll', requestCheck, { passive: true });
  window.addEventListener('resize', requestCheck, { passive: true });
  window.addEventListener('pageshow', requestCheck);
  window.addEventListener('levmich:page-reveal', requestCheck);
  window.addEventListener('load', requestCheck, { once: true });
  document.fonts?.ready.then(requestCheck);
  document.addEventListener('animationend', event => {
    if (event.animationName !== 'home-block-reveal') return;
    const anchor = event.target.closest('[data-home-revealing]');
    if (anchor) finish(anchor);
  });
  document.addEventListener('focusin', event => {
    const anchor = event.target.closest('[data-home-revealing]');
    if (anchor) finish(anchor);
  });
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    for (const anchor of active.keys()) finish(anchor);
  });
})();
