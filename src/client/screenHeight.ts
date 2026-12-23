/**
 * As a Home Screen app with a translucent status bar, iOS reports a page height that is too short
 * by the height of the status bar, which leaves a strip of background at the bottom. There the app
 * always covers the whole screen, so use the size of the screen instead.
 */
export function trackScreenHeight(): void {
  const standalone = 'standalone' in navigator && navigator.standalone === true;
  if (!standalone) return;
  const update = () => {
    const { width, height } = window.screen; // iOS does not swap these when the device turns
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const full = portrait ? Math.max(width, height) : Math.min(width, height);
    // A much larger difference means a resized iPad window rather than a missing status bar.
    const missing = full - window.innerHeight;
    const style = document.documentElement.style;
    if (missing > 0 && missing < 100) style.setProperty('--screen-height', `${full}px`);
    else style.removeProperty('--screen-height');
  };
  update();
  window.addEventListener('resize', update);
}
