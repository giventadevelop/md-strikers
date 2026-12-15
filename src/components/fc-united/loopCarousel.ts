/** Click steps feel immediate; autoplay steps glide a little slower. */
const CLICK_MS = 650;
const AUTO_MS = 1100;

type Motion = { raf: number; target: number };
const motions = new WeakMap<HTMLElement, Motion>();

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

/**
 * Advance a duplicated horizontal track by one card.
 * - Steps always land on a card edge: a click during a running step continues from that step's
 *   target (no half-card drift), so rapid clicks queue up smoothly instead of jerking.
 * - The wrap to the other copy of the cards shifts both the current position and the target by
 *   one full set, so it is invisible.
 */
export function stepLoop(el: HTMLElement, direction: -1 | 1, itemCount: number, opts: { auto?: boolean } = {}) {
  const card = el.querySelector<HTMLElement>('[data-carousel-card]');
  if (!card || itemCount < 1) return;
  const styles = getComputedStyle(el);
  const gap = parseFloat(styles.columnGap || styles.gap) || 0;
  const step = card.getBoundingClientRect().width + gap;
  if (step <= 1) return;
  const setWidth = step * itemCount;

  const running = motions.get(el);
  if (running) cancelAnimationFrame(running.raf);

  let current = el.scrollLeft;
  let base = running ? running.target : Math.round(current / step) * step;

  if (direction < 0 && base <= 1) {
    base += setWidth;
    current += setWidth;
    el.scrollLeft = current;
  } else if (direction > 0 && base >= setWidth - 1) {
    base -= setWidth;
    current -= setWidth;
    el.scrollLeft = current;
  }

  const target = Math.max(0, base + direction * step);
  const from = current;
  const duration = opts.auto ? AUTO_MS : CLICK_MS;
  const ease = opts.auto ? easeInOut : easeOutCubic;
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    el.scrollLeft = target;
    motions.delete(el);
    return;
  }
  const start = performance.now();

  const run = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    el.scrollLeft = from + (target - from) * ease(t);
    if (t < 1) {
      motions.set(el, { raf: requestAnimationFrame(run), target });
    } else {
      el.scrollLeft = target;
      motions.delete(el);
    }
  };
  motions.set(el, { raf: requestAnimationFrame(run), target });
}
