export interface WritingViewport { height: number; top: number; keyboard: boolean }

/** Follow the visible viewport, including the pan browsers apply to focused editors. */
export function watchWritingViewport(change: (viewport: WritingViewport | null) => void) {
  const visual = window.visualViewport;
  if (!visual) { change(null); return () => {}; }
  let width = window.innerWidth;
  let fullHeight = window.innerHeight;
  let current: WritingViewport | null = null;
  let initialized = false;
  let frame = 0;
  const update = () => {
    frame = 0;
    if (width !== window.innerWidth) {
      width = window.innerWidth;
      fullHeight = window.innerHeight;
    }
    fullHeight = Math.max(fullHeight, window.innerHeight, visual.height);
    // Browser zoom keeps its native panning; it is not a keyboard resize.
    const zoomed = Math.abs(visual.scale - 1) > .01;
    const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]') ?? false;
    const keyboard = window.matchMedia('(max-width: 767px)').matches && fullHeight - visual.height > 150
      && (editing || !!current?.keyboard || window.innerHeight - visual.height > 150);
    const next = zoomed ? null : { height: visual.height, top: visual.offsetTop, keyboard };
    if (!initialized || next?.height !== current?.height || next?.top !== current?.top || next?.keyboard !== current?.keyboard) {
      initialized = true;
      current = next;
      change(next);
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  update();
  visual.addEventListener('resize', schedule);
  visual.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  return () => {
    cancelAnimationFrame(frame);
    visual.removeEventListener('resize', schedule);
    visual.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    document.removeEventListener('focusin', schedule);
    document.removeEventListener('focusout', schedule);
  };
}
