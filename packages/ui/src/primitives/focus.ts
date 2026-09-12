/** Shared focus helpers for overlays that manage return focus. */
export function restoreFocus(element: HTMLElement | null): void {
  if (!element) return;
  window.requestAnimationFrame(() => {
    element.focus({ preventScroll: true });
  });
}
