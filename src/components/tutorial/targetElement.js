// Resolve the tutorial target element the same way for the spotlight overlay,
// the tooltip bubble and the highlight outline.
//
// A selector can match several elements (e.g. every `.section-card` on the
// document page). `querySelector` returns the first one in DOM order, which may
// be scrolled out of view or hidden — so the spotlight and the bubble end up on
// a different element than the one the user is looking at. Prefer the first
// match that is actually visible in the viewport, then the first laid-out match.
export function resolveTutorialTarget(selector) {
  if (!selector) return null;
  let nodes;
  try {
    nodes = Array.from(document.querySelectorAll(selector));
  } catch {
    return null;
  }
  if (nodes.length === 0) return null;

  const laidOut = nodes.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (laidOut.length === 0) return null;

  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const inView = laidOut.find((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  });
  return inView || laidOut[0];
}