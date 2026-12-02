// Native-scroll progress for a tall section with a sticky stage.
// No scroll hijacking: we only read scroll position and report p in [0, 1].
export function trackProgress(section, onProgress) {
  let raf = 0;
  let active = false;
  let last = -1;

  const read = () => {
    raf = 0;
    const rect = section.getBoundingClientRect();
    const travel = section.offsetHeight - window.innerHeight;
    const p = travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 0;
    if (p !== last) {
      last = p;
      onProgress(p);
    }
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(read); };

  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !active) {
      active = true;
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule);
      schedule();
    } else if (!entry.isIntersecting && active) {
      active = false;
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      schedule(); // settle on the final value
    }
  });
  io.observe(section);
  schedule();

  return {
    // Scroll the page so that the section shows progress p (used by stage buttons).
    scrollTo(p) {
      const top = section.getBoundingClientRect().top + window.scrollY;
      const travel = section.offsetHeight - window.innerHeight;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: top + travel * p, behavior: reduce ? 'auto' : 'smooth' });
    },
  };
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const range = (p, a, b) => clamp01((p - a) / (b - a));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
