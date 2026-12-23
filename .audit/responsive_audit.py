# Responsive audit helper: measures horizontal overflow, vertical scroll,
# body overflow mode, and key element geometry per route.
import time, json

ROUTES = [
    '/', '/feed', '/calendar', '/timeline', '/map', '/scrap-book',
    '/collection', '/settings', '/profile/budd', '/login', '/register',
    '/landing', '/pending', '/forgot-password', '/reset-password',
]

VIEWPORTS = [
    (320, 568), (360, 640), (375, 667), (390, 844), (414, 896),
    (768, 1024), (820, 1180), (1024, 768), (1280, 800), (1440, 900), (1920, 1080),
]

MEASURE_JS = """(() => {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const body = document.body;
  const de = doc.scrollWidth, dw = doc.clientWidth;
  const be = body.scrollWidth, bw = body.clientWidth;
  const overflowEls = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    if (r.right > vw + 1 || r.left < -1) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed') return;
      overflowEls.push((el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className)).slice(0, 90) + ' L' + Math.round(r.left) + ' R' + Math.round(r.right));
    }
  });
  const bodyOverflow = getComputedStyle(body).overflow;
  const htmlOverflow = getComputedStyle(doc).overflow;
  const scrollableX = [];
  document.querySelectorAll('body *').forEach(el => {
    const cs = getComputedStyle(el);
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) {
      scrollableX.push(el.tagName + '.' + (el.className || '').toString().slice(0, 60) + ' sw' + el.scrollWidth + ' cw' + el.clientWidth);
    }
  });
  return JSON.stringify({
    vw, docW: de, docClient: dw, bodyW: be, bodyClient: bw,
    hOverflow: Math.max(0, de - dw),
    bodyOverflow, htmlOverflow,
    scrollHeight: doc.scrollHeight, vh: window.innerHeight,
    canScrollY: doc.scrollHeight > window.innerHeight + 2,
    overflowEls: overflowEls.slice(0, 12),
    scrollableX: scrollableX.slice(0, 8),
    hasStage: !!document.getElementById('stage'),
    appClass: body.className.slice(0, 120),
  });
})()"""