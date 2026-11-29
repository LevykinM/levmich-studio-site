(() => {
  'use strict';

  const cursor = document.querySelector('.offer-cases-cursor');
  const gallery = document.querySelector('.offer-cases__grid');
  if (!cursor || !gallery) return;

  const desktopHover = window.matchMedia(
    '(orientation: landscape) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  let frame = 0;
  let x = 0;
  let y = 0;
  let targetX = 0;
  let targetY = 0;

  function positionCursor() {
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function followPointer() {
    x += (targetX - x) * .24;
    y += (targetY - y) * .24;
    if (Math.hypot(targetX - x, targetY - y) < .5) {
      x = targetX;
      y = targetY;
      frame = 0;
    } else {
      frame = window.requestAnimationFrame(followPointer);
    }
    positionCursor();
  }

  function moveCursor(event) {
    if (!desktopHover.matches || event.pointerType === 'touch') return;
    targetX = Math.max(8, Math.min(event.clientX + 12, document.documentElement.clientWidth - cursor.offsetWidth - 8));
    targetY = Math.max(8, event.clientY - 46);
    if (!cursor.classList.contains('is-visible')) {
      x = targetX;
      y = targetY;
      positionCursor();
      cursor.classList.add('is-visible');
    } else if (!frame) {
      frame = window.requestAnimationFrame(followPointer);
    }
  }

  function hideCursor() {
    cursor.classList.remove('is-visible');
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  gallery.querySelectorAll('.offer-case').forEach(card => {
    card.addEventListener('pointerenter', moveCursor);
    card.addEventListener('pointermove', moveCursor, { passive: true });
    card.addEventListener('pointerleave', hideCursor);
    card.addEventListener('pointercancel', hideCursor);
  });
  gallery.addEventListener('click', hideCursor);
  window.addEventListener('blur', hideCursor);
  window.addEventListener('pagehide', hideCursor);
  desktopHover.addEventListener('change', hideCursor);
})();
