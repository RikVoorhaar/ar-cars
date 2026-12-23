/**
 * Height for the page if iOS makes it too short, or null if it is fine. Under a translucent status
 * bar iOS leaves out the height of that bar, so there is a strip of background at the bottom.
 * `inset` is the part of the page below the status bar: without any, the page starts underneath it
 * and has the right size. A larger difference means an iPad window rather than the whole screen.
 */
export function missingHeight(page: number, screen: number, inset: number): number | null {
  const missing = screen - page;
  return inset > 0 && missing > 0 && missing <= inset + 8 ? screen : null;
}

/**
 * Icons on the Home Screen keep the status bar of the day they were added. New ones have an opaque
 * bar, as iOS blurs everything near a translucent one; this is for the older ones.
 */
export function trackScreenHeight(): void {
  const standalone = 'standalone' in navigator && navigator.standalone === true;
  if (!standalone) return;
  // As tall as the page really is, which `innerHeight` does not always tell.
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:100%;visibility:hidden;pointer-events:none;' +
    'box-sizing:border-box;padding-top:env(safe-area-inset-top)';
  document.body.append(probe);
  const update = () => {
    const { width, height } = window.screen; // iOS does not swap these when the device turns
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const full = portrait ? Math.max(width, height) : Math.min(width, height);
    const page = Math.min(window.innerHeight, probe.offsetHeight);
    const wanted = missingHeight(page, full, parseFloat(getComputedStyle(probe).paddingTop) || 0);
    const { style } = document.documentElement;
    if (wanted) style.setProperty('--screen-height', `${wanted}px`);
    else style.removeProperty('--screen-height');
  };
  update();
  // The first sizes after a start or a turn may still change, and not always with an event.
  new ResizeObserver(update).observe(probe);
  for (const event of ['resize', 'orientationchange', 'pageshow'])
    window.addEventListener(event, () => {
      update();
      setTimeout(update, 600);
    });
  setTimeout(update, 600);
}
