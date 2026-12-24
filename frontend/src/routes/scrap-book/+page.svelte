<script lang="ts">
  // @ts-nocheck - vanilla book port mirrors the standalone HTML implementation.
  import { onDestroy, onMount } from 'svelte';
  import { hubScrapbook } from '../../lib/api';
  import './scrap-book.css';

  type Cutout = 'polaroid' | 'stamp' | 'zigzag' | 'torn';

  type ScrapItem = {
    id: string;
    kind: 'photo' | 'sticker';
    cutout?: Cutout;
    src?: string;
    emoji?: string;
    caption?: string;
    x: number;
    y: number;
    rot: number;
    scale: number;
    perfSize?: number;
    shadowStrength?: number;
    fx?: {
      perforation?: number;
      tearDepth?: number;
      shadowOpacity?: number;
      shadowBlur?: number;
    };
  };

  type ScrapPage = {
    id: string;
    label: string;
    items: ScrapItem[];
  };

  type ScrapState = {
    pages: ScrapPage[];
    flippedCount: number;
    activeCutout: Cutout;
    editingPageId: string | null;
    selectedItemId: string | null;
    newlyAddedPageIds: string[];
  };

  // Vanilla book port: keep the original DOM/transform logic untouched.
  function elementId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing #${id}`);
    return el;
  }

  let bootStarted = false;
  let disposed = false;
  onDestroy(() => {
    disposed = true;
    if (typeof document !== "undefined") {
      document.body.classList.remove("scrapbook-route");
    }
  });

  function boot() {
    if (bootStarted) return;
    bootStarted = true;
    document.body.classList.add("scrapbook-route");

        const STORAGE_KEY = "hub_scrapbook_3d_v1";

        function makeSvgDataUrl(title, sub, c1, c2) {
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="320" viewBox="0 0 420 320">
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
            <rect width="420" height="320" fill="url(#g)"/>
            <circle cx="330" cy="82" r="46" fill="rgba(255,255,255,0.28)"/>
            <path d="M0 245 Q110 185 220 238 T420 218 L420 320 L0 320 Z" fill="rgba(15,23,42,0.26)"/>
            <text x="26" y="268" fill="#ffffff" font-family="sans-serif" font-size="28" font-weight="700">${title}</text>
            <text x="26" y="298" fill="rgba(255,255,255,0.85)" font-family="sans-serif" font-size="16">${sub}</text>
          </svg>`;
          return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
        }

        function createDefaultPages() {
          return [
            {
              id: "p1",
              label: "Halaman 1",
              items: [
                { id: "i1", kind: "photo", cutout: "polaroid", src: makeSvgDataUrl("Sunset Bedugul", "BALI 2026", "#f97316", "#7c2d12"), caption: "Sunset di Bedugul", x: 34, y: 24, rot: -3, scale: 1 },
                { id: "i2", kind: "photo", cutout: "stamp", src: makeSvgDataUrl("BALI 2026", "ULUWATU", "#0ea5e9", "#1e3a8a"), x: 215, y: 42, rot: 5, scale: 0.85 },
                { id: "i3", kind: "sticker", emoji: "🌴", x: 256, y: 268, rot: -8, scale: 1.1 }
              ]
            },
            {
              id: "p2",
              label: "Halaman 2",
              items: [
                { id: "i4", kind: "photo", cutout: "zigzag", src: makeSvgDataUrl("Kopi Es Tak Kie", "BLOK M", "#b45309", "#451a03"), x: 30, y: 30, rot: -2, scale: 1 },
                { id: "i5", kind: "photo", cutout: "torn", src: makeSvgDataUrl("Blok M Vibes", "JAKARTA", "#334155", "#0f172a"), x: 185, y: 226, rot: 3, scale: 0.96 },
                { id: "i6", kind: "sticker", emoji: "☕", x: 292, y: 46, rot: 10, scale: 1.05 }
              ]
            },
            { id: "p3", label: "Halaman 3", items: [] },
            { id: "p4", label: "Halaman 4", items: [] }
          ];
        }

        const PERF_DEFAULT = 6.2;
        const SHADOW_DEFAULT = 45;

        function ensureFx(item) {
          if (!item.fx) item.fx = {};
          if (typeof item.perfSize !== "number") {
            item.perfSize = typeof item.fx.perforation === "number"
              ? Math.round((3 + (item.fx.perforation / 100) * 9) * 10) / 10
              : PERF_DEFAULT;
          }
          if (typeof item.shadowStrength !== "number") {
            if (typeof item.fx.shadowStrength === "number") {
              item.shadowStrength = item.fx.shadowStrength;
            } else if (typeof item.fx.shadowOpacity === "number") {
              item.shadowStrength = Math.round((item.fx.shadowOpacity / 0.4) * 100);
            } else {
              item.shadowStrength = SHADOW_DEFAULT;
            }
          }
          item.perfSize = Math.max(3, Math.min(12, item.perfSize));
          item.shadowStrength = Math.max(0, Math.min(100, item.shadowStrength));
          if (typeof item.fx.tearDepth !== "number") item.fx.tearDepth = 55;
          return item;
        }

        function normalizePages(pages) {
          (pages || []).forEach((page) => {
            (page.items || []).forEach(ensureFx);
          });
          return pages;
        }

        function loadState() {
          try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed.pages) && parsed.pages.length >= 2) {
                return {
                  pages: normalizePages(parsed.pages),
                  flippedCount: Number(parsed.flippedCount) || 0,
                  activeCutout: parsed.activeCutout || "polaroid",
                  editingPageId: null,
                  selectedItemId: null,
                  newlyAddedPageIds: []
                };
              }
            }
          } catch (_) {}
          return {
            pages: normalizePages(createDefaultPages()),
            flippedCount: 0,
            activeCutout: "polaroid",
            editingPageId: null,
            selectedItemId: null,
            newlyAddedPageIds: []
          };
        }

        let state = loadState();
        const leafEls = [];

        const leafTimers = new WeakMap();
        const leafZHandlers = new WeakMap();

        let dragFlip = null;
        let rafId = null;
        let targetProgress = 0;
        let renderProgress = 0;

        let dragItem = null;

        let apiLoaded = false;
        let apiSaveTimer: ReturnType<typeof setTimeout> | null = null;
        let saveTimer: ReturnType<typeof setTimeout> | null = null;

        function scheduleSave() {
          if (saveTimer) clearTimeout(saveTimer);
          saveTimer = setTimeout(() => {
            saveTimer = null;
            saveState();
          }, 200);
        }

        function flushSave() {
          if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
          }
          saveState();
        }

        function serializePages() {
          return state.pages.map((page) => ({
            id: page.id,
            label: page.label,
            items: (page.items ?? []).map((item) => ({
              id: item.id,
              kind: item.kind,
              cutout: item.cutout ?? 'none',
              src: item.src,
              emoji: item.emoji,
              caption: item.caption,
              x: item.x,
              y: item.y,
              rot: item.rot ?? 0,
              scale: item.scale ?? 1,
              perfSize: item.perfSize ?? PERF_DEFAULT,
              shadowStrength: item.shadowStrength ?? SHADOW_DEFAULT,
              fx: item.fx || undefined,
            })),
          }));
        }

        function scheduleApiSave() {
          if (!apiLoaded) return;
          if (apiSaveTimer) clearTimeout(apiSaveTimer);
          apiSaveTimer = setTimeout(() => {
            try {
              const p = hubScrapbook.save(serializePages());
              if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (_) {}
          }, 800);
        }

        function saveState() {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
              pages: state.pages,
              flippedCount: state.flippedCount,
              activeCutout: state.activeCutout
            }));
          } catch (_) {}
          scheduleApiSave();
        }

        function getLeaves() {
          const leaves = [{ front: { type: "cover" }, back: { type: "endpaper" }, isHardcover: true }];
          for (let i = 0; i < state.pages.length; i += 2) {
            leaves.push({
              front: { type: "paper", page: state.pages[i] },
              back: { type: "paper", page: state.pages[i + 1] || { id: `empty-${i+1}`, label: `Halaman ${i+2}`, items: [] } },
              isHardcover: false
            });
          }
          leaves.push({ front: { type: "endpaper" }, back: { type: "coverBack" }, isHardcover: true });
          return leaves;
        }

        function renderBook() {
          const leaves = getLeaves();
          const container = elementId("leavesContainer");
          container.innerHTML = "";
          leafEls.length = 0;

          const isEditLocked = Boolean(state.editingPageId);
          const bookEl = elementId("book");
          bookEl.classList.toggle("edit-locked", isEditLocked);
          updateBookClasses();

          leaves.forEach((leaf, idx) => {
            const el = document.createElement("div");
            el.className = "leaf";
            el.dataset.index = idx;

            if (leaf.front.type === "paper" && state.newlyAddedPageIds.includes(leaf.front.page.id)) {
              el.classList.add("tuck-glow");
            }

            const isFlipped = idx < state.flippedCount;
            const baseZ = isFlipped ? 10 + idx : 100 - idx;
            el.style.zIndex = baseZ;
            el.style.transform = isFlipped ? "rotateY(-180deg)" : "rotateY(0deg)";

            const frontFace = buildFace(leaf.front, "front", leaf.isHardcover, idx, leaves.length);
            const backFace = buildFace(leaf.back, "back", leaf.isHardcover, idx, leaves.length);

            el.append(frontFace, backFace);

            addFlipZones(el, idx, leaves);
            if (leaf.front.type === "paper") el.append(buildPageAction(leaf.front.page, "front"));
            if (leaf.back.type === "paper") el.append(buildPageAction(leaf.back.page, "back"));

            container.appendChild(el);
            leafEls.push(el);
          });

          renderDock();
          updateScale();
          syncLeafVisibility();
        }

        function addFlipZones(el, idx, leaves) {
          const isFlipped = idx < state.flippedCount;
          if (isFlipped) {
            // Flipped leaf sits on the left page; the whole back side is the
            // grab area so dragging right always pulls it back.
            const fz = document.createElement("div");
            fz.className = "flip-zone left flipped";
            fz.addEventListener("pointerdown", (e) => startFlipDrag(e, idx, "prev"));
            el.append(fz);
          } else {
            const rz = document.createElement("div");
            rz.className = "flip-zone right";
            rz.addEventListener("pointerdown", (e) => startFlipDrag(e, idx, "next"));
            el.append(rz);
            const prevIdx = idx - 1;
            if (prevIdx >= 0 && prevIdx < state.flippedCount && idx < leaves.length - 1) {
              // Left zone on the current right page drags the previous leaf back.
              const lz = document.createElement("div");
              lz.className = "flip-zone left";
              lz.addEventListener("pointerdown", (e) => startFlipDrag(e, prevIdx, "prev"));
              el.append(lz);
            }
          }
        }

        function syncFlipZones() {
          const leaves = getLeaves();
          leafEls.forEach((el, idx) => {
            el.querySelectorAll(".flip-zone").forEach((zone) => zone.remove());
            addFlipZones(el, idx, leaves);
          });
        }

        function syncLeafVisibility() {
          leafEls.forEach((el, idx) => {
            // Keep the active spread plus its two neighbours visible so the
            // next/previous page is already painted when a drag starts.
            const active = Math.abs(idx - state.flippedCount) <= 2 || el.classList.contains("flipping");
            el.style.visibility = active ? "" : "hidden";
            el.style.pointerEvents = active ? "" : "none";
          });
        }

        function getPageDisplayNumber(page) {
          const idx = state.pages.findIndex((p) => p.id === page.id);
          return idx >= 0 ? idx + 1 : pageNumber(page.label, 1);
        }

        function buildPageAction(page, side) {
          const isEditing = state.editingPageId === page.id;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `${isEditing ? "page-done" : "page-edit"} page-action ${side === "back" ? "is-back" : "is-front"}`;
          btn.textContent = isEditing ? "✓ Selesai" : "✎ Edit";
          btn.dataset.pageId = page.id;
          const num = getPageDisplayNumber(page);
          btn.setAttribute("aria-label", isEditing ? `Selesai edit Halaman ${num}` : `Edit Halaman ${num}`);
          const stop = (e) => e.stopPropagation();
          btn.addEventListener("pointerdown", stop);
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleEditPage(page.id);
          });
          return btn;
        }

        function makeFx() {
          return { tearDepth: 55 };
        }

        function fxForItem(item) {
          ensureFx(item);
          return {
            perfSize: item.perfSize,
            shadowStrength: item.shadowStrength,
            tearDepth: item.fx.tearDepth,
          };
        }

        // A stamped card is a white frame with a ring of holes. The frame and
        // holes live in an inline SVG mask so the hole size can be driven by
        // one slider without re-rendering the book.
        const maskCache = new Map<string, string>();
        const MASK_CACHE_MAX = 64;

        function stampMaskSvg(perfSize) {
          const size = Math.max(3, Math.min(12, perfSize));
          const key = String(size);
          const cached = maskCache.get(key);
          if (cached) return cached;
          const w = 162;
          const h = 124;
          const r = size / 2;
          const gap = 12;
          const nx = Math.max(2, Math.round(w / gap) + 1);
          const ny = Math.max(2, Math.round(h / gap) + 1);
          const circles = [];
          for (let i = 0; i < nx; i++) {
            const x = (i / (nx - 1)) * w;
            circles.push(`<circle cx='${x.toFixed(1)}' cy='0' r='${r.toFixed(2)}' fill='transparent'/>`);
            circles.push(`<circle cx='${x.toFixed(1)}' cy='${h}' r='${r.toFixed(2)}' fill='transparent'/>`);
          }
          for (let j = 0; j < ny; j++) {
            const y = (j / (ny - 1)) * h;
            circles.push(`<circle cx='0' cy='${y.toFixed(1)}' r='${r.toFixed(2)}' fill='transparent'/>`);
            circles.push(`<circle cx='${w}' cy='${y.toFixed(1)}' r='${r.toFixed(2)}' fill='transparent'/>`);
          }
          const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'><rect width='${w}' height='${h}' fill='white'/>${circles.join("")}</svg>`;
          const out = `url("data:image/svg+xml;utf8,${svg}")`;
          if (maskCache.size >= MASK_CACHE_MAX) maskCache.delete(maskCache.keys().next().value);
          maskCache.set(key, out);
          return out;
        }

        function setCss(el: HTMLElement, name: string, value: string) {
          if (el.style.getPropertyValue(name) === value) return;
          el.style.setProperty(name, value);
        }

        function removeCss(el: HTMLElement, name: string) {
          if (el.style.getPropertyValue(name)) el.style.removeProperty(name);
        }

        // Paper curl: canvas 2D, clipped polygon + reflected flap + drop shadow.
        // Geometry mirrors the page-turn demo: a grab point on the free edge
        // defines a fold line, the peeled corner is clipped and reflected.
        const CURL_W = 820;
        const CURL_H = 540;
        const CURL_SPINE = 410;
        const curlDpr = () => Math.min(window.devicePixelRatio || 1, 2);

        let curlCanvas = null as HTMLCanvasElement | null;
        let curlCtx = null as CanvasRenderingContext2D | null;
        let curlReleaseRaf = null;

        function initCurlCanvas() {
          curlCanvas = document.getElementById("curlCanvas") as HTMLCanvasElement | null;
          if (!curlCanvas) return;
          const dpr = curlDpr();
          curlCanvas.width = Math.round(CURL_W * dpr);
          curlCanvas.height = Math.round(CURL_H * dpr);
          curlCtx = curlCanvas.getContext("2d");
          if (curlCtx) curlCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function clearCurl() {
          if (!curlCtx || !curlCanvas) return;
          curlCtx.setTransform(1, 0, 0, 1, 0, 0);
          curlCtx.clearRect(0, 0, curlCanvas.width, curlCanvas.height);
          curlCtx.setTransform(curlDpr(), 0, 0, curlDpr(), 0, 0);
        }

        function cancelCurlRelease() {
          if (curlReleaseRaf) cancelAnimationFrame(curlReleaseRaf);
          curlReleaseRaf = null;
        }

        function tracePoly(c: CanvasRenderingContext2D, poly: { x: number; y: number }[]) {
          if (!poly.length) return;
          c.beginPath();
          c.moveTo(poly[0].x, poly[0].y);
          for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y);
          c.closePath();
        }

        function clipPolygon(poly: { x: number; y: number }[], mid: { x: number; y: number }, n: { x: number; y: number }, keepPositive: boolean) {
          const out: { x: number; y: number }[] = [];
          const sgn = keepPositive ? 1 : -1;
          for (let i = 0; i < poly.length; i++) {
            const A = poly[i];
            const B = poly[(i + 1) % poly.length];
            const dA = ((A.x - mid.x) * n.x + (A.y - mid.y) * n.y) * sgn;
            const dB = ((B.x - mid.x) * n.x + (B.y - mid.y) * n.y) * sgn;
            if (dA >= 0) out.push(A);
            if ((dA >= 0 && dB < 0) || (dA < 0 && dB >= 0)) {
              const t = dA / (dA - dB);
              out.push({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
            }
          }
          return out;
        }

        function reflectPoint(P: { x: number; y: number }, mid: { x: number; y: number }, n: { x: number; y: number }) {
          const d = (P.x - mid.x) * n.x + (P.y - mid.y) * n.y;
          return { x: P.x - 2 * d * n.x, y: P.y - 2 * d * n.y };
        }

        function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
          const cx = 3 * x1;
          const bx = 3 * (x2 - x1) - cx;
          const ax = 1 - cx - bx;
          const cy = 3 * y1;
          const by = 3 * (y2 - y1) - cy;
          const ay = 1 - cy - by;
          const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
          const sy = (t: number) => ((ay * t + by) * t + cy) * t;
          const sdx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
          return (x: number) => {
            let t = Math.max(0, Math.min(1, x));
            for (let i = 0; i < 8; i++) {
              const dx = sx(t) - x;
              const d = sdx(t);
              if (Math.abs(dx) < 1e-5 || Math.abs(d) < 1e-7) break;
              t -= dx / d;
              if (t < 0) t = 0;
              if (t > 1) t = 1;
            }
            return sy(t);
          };
        }

        const EASE_FLIP = cubicBezier(0.22, 0.85, 0.32, 1);
        const EASE_SPRING = cubicBezier(0.34, 1.38, 0.42, 1);

        function drawCurl(progress: number, cornerTop: boolean, isHardcover: boolean) {
          if (!curlCtx) return;
          clearCurl();
          if (isHardcover) return;
          const p = Math.max(0, Math.min(1, progress));
          if (p <= 0 || p >= 1) return;

          const theta = Math.PI * p;
          const bend = Math.sin(theta);
          const freeX = CURL_SPINE + CURL_SPINE * Math.cos(theta);
          const avail = Math.abs(freeX - CURL_SPINE);
          const d = Math.min(bend * 150, avail * 0.58);
          if (d < 3) return;

          const dirX = freeX > CURL_SPINE ? -1 : 1;
          const dirY = cornerTop ? 1 : -1;
          const orig = { x: freeX, y: cornerTop ? 0 : CURL_H };
          const inner = { x: freeX + dirX * d, y: orig.y + dirY * d };
          const mid = { x: (orig.x + inner.x) / 2, y: (orig.y + inner.y) / 2 };
          const nRaw = { x: orig.x - inner.x, y: orig.y - inner.y };
          const nLen = Math.hypot(nRaw.x, nRaw.y) || 1;
          const n = { x: nRaw.x / nLen, y: nRaw.y / nLen };

          const pagePoly = [
            { x: CURL_SPINE, y: 0 },
            { x: freeX, y: 0 },
            { x: freeX, y: CURL_H },
            { x: CURL_SPINE, y: CURL_H }
          ];
          const peeled = clipPolygon(pagePoly, mid, n, true);
          const folded = peeled.map((pt) => reflectPoint(pt, mid, n));
          if (folded.length < 3) return;

          const dist = Math.hypot(orig.x - inner.x, orig.y - inner.y);
          const curlAmount = Math.min(1, Math.max(0, d / 70));

          // Shadow in the peeled region, like the demo's under-page gradient.
          if (peeled.length >= 3) {
            curlCtx.save();
            tracePoly(curlCtx, peeled);
            curlCtx.clip();
            const shadowGrad = curlCtx.createLinearGradient(
              mid.x,
              mid.y,
              mid.x + n.x * Math.min(72, dist * 0.45),
              mid.y + n.y * Math.min(72, dist * 0.45)
            );
            shadowGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.28 * curlAmount).toFixed(3)})`);
            shadowGrad.addColorStop(0.4, `rgba(15, 23, 42, ${(0.09 * curlAmount).toFixed(3)})`);
            shadowGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
            curlCtx.fillStyle = shadowGrad;
            curlCtx.fillRect(0, 0, CURL_W, CURL_H);
            curlCtx.restore();
          }

          // The folded-over corner: drop shadow, paper tone, reflected page
          // texture, and a bright crease along the fold line.
          curlCtx.save();
          curlCtx.shadowColor = `rgba(15, 23, 42, ${(0.26 * curlAmount).toFixed(3)})`;
          curlCtx.shadowBlur = Math.min(34, 10 + dist * 0.08) * curlAmount;
          curlCtx.shadowOffsetX = -n.x * 6 * curlAmount;
          curlCtx.shadowOffsetY = 6 * curlAmount;
          tracePoly(curlCtx, folded);
          curlCtx.fillStyle = "#faf6ee";
          curlCtx.fill();
          curlCtx.shadowColor = "transparent";
          curlCtx.clip();

          const minX = Math.min(...folded.map((pt) => pt.x));
          const maxX = Math.max(...folded.map((pt) => pt.x));
          const minY = Math.min(...folded.map((pt) => pt.y));
          const maxY = Math.max(...folded.map((pt) => pt.y));
          curlCtx.fillStyle = "rgba(120, 108, 92, 0.18)";
          for (let y = Math.floor(minY / 18) * 18; y <= maxY; y += 18) {
            for (let x = Math.floor(minX / 18) * 18; x <= maxX; x += 18) {
              curlCtx.fillRect(x + 1, y + 1, 1.5, 1.5);
            }
          }

          const backLen = Math.min(180, Math.max(80, dist * 0.7));
          const backGrad = curlCtx.createLinearGradient(
            mid.x,
            mid.y,
            mid.x - n.x * backLen,
            mid.y - n.y * backLen
          );
          backGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.18 * curlAmount).toFixed(3)})`);
          backGrad.addColorStop(0.14, `rgba(255, 255, 255, ${(0.52 * curlAmount).toFixed(3)})`);
          backGrad.addColorStop(0.32, `rgba(255, 255, 255, ${(0.08 * curlAmount).toFixed(3)})`);
          backGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.06 * curlAmount).toFixed(3)})`);
          curlCtx.fillStyle = backGrad;
          curlCtx.fillRect(0, 0, CURL_W, CURL_H);

          tracePoly(curlCtx, folded);
          curlCtx.strokeStyle = `rgba(15, 23, 42, ${(0.12 * curlAmount).toFixed(3)})`;
          curlCtx.lineWidth = 1;
          curlCtx.stroke();
          curlCtx.restore();

          // Crisp crease highlight along the fold itself.
          curlCtx.save();
          curlCtx.beginPath();
          curlCtx.moveTo(inner.x, orig.y);
          curlCtx.lineTo(orig.x, inner.y);
          curlCtx.strokeStyle = `rgba(255, 255, 255, ${(0.5 * curlAmount).toFixed(3)})`;
          curlCtx.lineWidth = 1.2;
          curlCtx.stroke();
          curlCtx.restore();
        }

        function startCurlRelease(from: number, to: number, cornerTop: boolean, duration: number, ease: (t: number) => number) {
          cancelCurlRelease();
          const t0 = performance.now();
          const step = (now: number) => {
            const t = Math.min(1, (now - t0) / duration);
            const p = from + (to - from) * ease(t);
            drawCurl(p, cornerTop, false);
            if (t < 1) curlReleaseRaf = requestAnimationFrame(step);
            else {
              curlReleaseRaf = null;
              clearCurl();
            }
          };
          curlReleaseRaf = requestAnimationFrame(step);
        }

        // Torn edges are generated rather than hand-typed, so the depth
        // slider morphs the same shape instead of swapping polygons.
        function tornPolygon(depth) {
          const d = (depth / 100) * 16;
          const rand = (n) => {
            const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
            return x - Math.floor(x);
          };
          const pts = [];
          for (let i = 0; i < 8; i++) {
            const x = i * 12.5;
            pts.push([x, 0]);
            pts.push([x + 6.25, d * (0.35 + 0.65 * rand(i + 1))]);
          }
          pts.push([100, 0]);
          for (let i = 0; i < 8; i++) {
            const y = i * 12.5;
            pts.push([100, y]);
            pts.push([100 - d * (0.3 + 0.7 * rand(i + 11)), y + 6.25]);
          }
          pts.push([100, 100]);
          for (let i = 0; i < 8; i++) {
            const x = 100 - i * 12.5;
            pts.push([x, 100]);
            pts.push([x - 6.25, 100 - d * (0.3 + 0.7 * rand(i + 21))]);
          }
          pts.push([0, 100]);
          for (let i = 0; i < 8; i++) {
            const y = 100 - i * 12.5;
            pts.push([0, y]);
            pts.push([d * (0.3 + 0.7 * rand(i + 31)), y - 6.25]);
          }
          pts.push([0, 0]);
          return "polygon(" + pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(", ") + ")";
        }

        function applyFx(el, item) {
          const fx = fxForItem(item);
          const strength = Math.max(0, Math.min(100, fx.shadowStrength)) / 100;
          const shadowOpacity = strength * 0.40;
          const shadowBlur = 8 + strength * 12;
          setCss(el, "--perf-size", `${fx.perfSize}px`);
          setCss(el, "--shadow-opacity", String(shadowOpacity));
          setCss(el, "--shadow-blur", `${shadowBlur}px`);
          if (item.cutout === "stamp") {
            setCss(el, "--stamp-mask", stampMaskSvg(fx.perfSize));
          } else {
            removeCss(el, "--stamp-mask");
          }
          const img = el.querySelector("img");
          if (img && item.cutout === "torn") {
            const clip = tornPolygon(fx.tearDepth);
            if (img.style.clipPath !== clip) img.style.clipPath = clip;
          } else if (img) {
            removeCss(img, "clip-path");
          }
        }

        function buildFace(faceData, side, isHardcover, leafIdx = 0, totalLeaves = 0) {
          const face = document.createElement("div");
          face.className = `face ${side}`;

          if (faceData.type === "cover") {
            face.classList.add("hardcover", "front");
            face.innerHTML = `<div class="cover-frame"><div class="cover-kicker">Hub Edition · Linen</div><div class="cover-title">Scrap Book<br/>Digital</div><div class="cover-sub">Geser atau klik untuk membuka</div></div>`;
            face.addEventListener("click", () => {
              if (!state.editingPageId && state.flippedCount === 0) flipTo(1);
            });
            return face;
          }

          if (faceData.type === "coverBack") {
            face.classList.add("hardcover", "back", "cover-back");
            face.innerHTML = `<div class="tuck-sheet ${state.newlyAddedPageIds.length ? "play" : ""}"></div><div class="cover-frame"><div class="cover-kicker">Arsip Selesai</div><div class="cover-title">Hub App</div><div class="cover-sub">Sampul Belakang</div></div><button type="button" class="add-page-slot" aria-label="Tambah Halaman"><span class="add-page-icon">+</span><span>Tambah Halaman</span></button>`;
            face.querySelector(".add-page-slot")?.addEventListener("click", (e) => {
              e.stopPropagation();
              addNewPage();
            });
            return face;
          }

          if (faceData.type === "endpaper") {
            face.classList.add("endpaper");
            if (leafIdx === totalLeaves - 1) {
              face.innerHTML = `<span>Endpaper · Linen Guard</span><button type="button" class="add-page-slot" aria-label="Tambah Halaman"><span class="add-page-icon">+</span><span>Tambah Halaman</span></button>`;
              face.querySelector(".add-page-slot")?.addEventListener("click", (e) => {
                e.stopPropagation();
                addNewPage();
              });
            } else {
              face.textContent = "Endpaper · Linen Guard";
            }
            return face;
          }

          const page = faceData.page;
          const isEditing = state.editingPageId === page.id;
          face.classList.add("paper");
          if (isEditing) face.classList.add("editing");

          const sheen = document.createElement("div");
          sheen.className = "crease-sheen";
          face.appendChild(sheen);

          const pageNumberEl = document.createElement("div");
          pageNumberEl.className = "page-number";
          pageNumberEl.textContent = String(getPageDisplayNumber(page));
          face.appendChild(pageNumberEl);

          const badge = document.createElement("div");
          badge.className = `tuck-badge ${state.newlyAddedPageIds.includes(page.id) ? "show" : ""}`;
          badge.textContent = "Baru";
          face.appendChild(badge);

          const layer = document.createElement("div");
          layer.className = "items-layer";

          page.items.forEach((item) => {
            const el = document.createElement("div");
            el.className = "scrap-item";
            el.dataset.kind = item.kind;
            if (item.cutout) el.classList.add(`cutout-${item.cutout}`);
            if (state.selectedItemId === item.id && isEditing) el.classList.add("selected");
            el.style.left = `${item.x}px`;
            el.style.top = `${item.y}px`;
            el.style.transform = `rotate(${item.rot || 0}deg) scale(${item.scale || 1})`;

            if (item.kind === "sticker") {
              el.innerHTML = `<div class="scrap-sticker">${item.emoji}</div>`;
            } else {
              const img = document.createElement("img");
              img.src = item.src;
              img.alt = item.caption || "Foto";
              el.appendChild(img);

              if (item.cutout === "polaroid") {
                if (isEditing) {
                  const cap = document.createElement("div");
                  cap.className = "scrap-caption scrap-caption--editable";
                  cap.contentEditable = "true";
                  cap.spellcheck = false;
                  cap.textContent = item.caption || "";
                  cap.addEventListener("pointerdown", (e) => e.stopPropagation());
                  cap.addEventListener("mousedown", (e) => e.stopPropagation());
                  cap.addEventListener("keydown", (e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      cap.blur();
                    }
                  });
                  cap.addEventListener("input", () => {
                    item.caption = cap.textContent.trim();
                    saveState();
                  });
                  cap.addEventListener("blur", () => {
                    item.caption = cap.textContent.trim();
                    saveState();
                  });
                  el.appendChild(cap);
                } else {
                  const cap = document.createElement("div");
                  cap.className = "scrap-caption";
                  cap.textContent = item.caption || "";
                  el.appendChild(cap);
                }
              }
            }

            // Apply per-item fx (shadow, perforation mask, torn clip-path)
            if (item.kind === "photo") {
              applyFx(el, item);
            }

            el.addEventListener("pointerdown", (e) => {
              if (!isEditing) return;
              e.stopPropagation();
              state.selectedItemId = item.id;
              renderDock();
              document.querySelectorAll(".scrap-item").forEach((n) => n.classList.remove("selected"));
              el.classList.add("selected");

              dragItem = {
                item,
                el,
                startX: e.clientX,
                startY: e.clientY,
                origX: item.x,
                origY: item.y,
                maxX: 280,
                maxY: 390
              };
              el.setPointerCapture(e.pointerId);
            });

            el.addEventListener("pointermove", (e) => {
              if (!dragItem || dragItem.item.id !== item.id) return;
              const nx = Math.max(8, Math.min(dragItem.maxX, dragItem.origX + (e.clientX - dragItem.startX)));
              const ny = Math.max(8, Math.min(dragItem.maxY, dragItem.origY + (e.clientY - dragItem.startY)));
              item.x = nx;
              item.y = ny;
              el.style.left = `${nx}px`;
              el.style.top = `${ny}px`;
            });

            el.addEventListener("pointerup", () => {
              if (dragItem && dragItem.item.id === item.id) {
                dragItem = null;
                saveState();
              }
            });

            layer.appendChild(el);
          });

          face.appendChild(layer);
          return face;
        }

        function holdLeafZUntilDone(el, targetZ) {
          const prevTimer = leafTimers.get(el);
          if (prevTimer) clearTimeout(prevTimer);
          const prevEnd = leafZHandlers.get(el);
          if (prevEnd) el.removeEventListener("transitionend", prevEnd);
          leafZHandlers.delete(el);
          el.style.zIndex = 260;

          const finish = () => {
            const timer = leafTimers.get(el);
            if (timer) clearTimeout(timer);
            leafTimers.delete(el);
            el.style.zIndex = targetZ;
            el.classList.remove("flipping", "spring-back");
            el.removeEventListener("transitionend", onEnd);
            leafZHandlers.delete(el);
            syncLeafVisibility();
            const book = el.closest(".book");
            if (book && !book.querySelector(".leaf.flipping")) bookEl0.classList.remove("is-flipping");
          };
          const onEnd = (ev) => {
            if (ev.propertyName === "transform") finish();
          };
          el.addEventListener("transitionend", onEnd);
          leafTimers.set(el, setTimeout(finish, 760));
        }

        function flipTo(nextCount) {
          if (state.editingPageId) return;
          const totalLeaves = getLeaves().length;
          const clamped = Math.max(0, Math.min(totalLeaves, nextCount));
          const prev = state.flippedCount;
          state.flippedCount = clamped;
          cancelCurlRelease();
          clearCurl();

          let hasFlipping = false;
          leafEls.forEach((el, idx) => {
            const wasFlipped = idx < prev;
            const willFlip = idx < clamped;
            const targetZ = willFlip ? 10 + idx : 100 - idx;
            el.classList.remove("no-transition", "spring-back");
            if (wasFlipped !== willFlip) {
              holdLeafZUntilDone(el, targetZ);
              el.classList.add("flipping");
              hasFlipping = true;
            } else {
              el.style.zIndex = targetZ;
            }
            el.style.transform = willFlip ? "rotateY(-180deg) skewY(0deg) scaleX(1)" : "rotateY(0deg) skewY(0deg) scaleX(1)";
              });

          if (hasFlipping) {
            elementId("book").classList.add("is-flipping");
          }

          renderDock();
          syncFlipZones();
          updateBookClasses();
          syncLeafVisibility();
          saveState();
        }

        function startFlipDrag(e, leafIndex, dir) {
          if (state.editingPageId) return;
          const totalLeaves = getLeaves().length;
          if (leafIndex < 0 || leafIndex >= totalLeaves) return;
          e.preventDefault();
          e.stopPropagation();

          const el = leafEls[leafIndex];
          const pendingZ = leafTimers.get(el);
          if (pendingZ) clearTimeout(pendingZ);
          leafTimers.delete(el);
          const pendingEnd = leafZHandlers.get(el);
          if (pendingEnd) el.removeEventListener("transitionend", pendingEnd);
          leafZHandlers.delete(el);
          const isHardcover = leafIndex === 0 || leafIndex === totalLeaves - 1;
          // Start at the exact end state to avoid an initial jump.
          const startProgress = dir === "next" ? 0 : 1;

          const bookEl0 = elementId("book");
          const bm = getComputedStyle(bookEl0).transform;
          if (curlCanvas) curlCanvas.style.transform = bm && bm !== "none" ? bm : "none";
          clearCurl();

          const bookEl = bookEl0.getBoundingClientRect();
          const relY = bookEl.height > 0 ? (e.clientY - bookEl.top) / bookEl.height : 0.5;
          const cornerTop = relY < 0.5;

          dragFlip = {
            leafIndex,
            el,
            dir,
            isHardcover,
            cornerTop,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            startT: performance.now(),
            lastT: performance.now(),
            velocity: 0
          };

          targetProgress = startProgress;
          renderProgress = startProgress;
          el.classList.add("flipping", "no-transition");
          el.style.zIndex = 260;
          bookEl0.classList.add("is-flipping");

          const onMove = (ev) => {
            if (!dragFlip) return;
            const dx = ev.clientX - dragFlip.startX;
            const span = 240;
            let p = dir === "next" ? Math.max(0, Math.min(1, -dx / span)) : Math.max(0, Math.min(1, 1 - dx / span));
            const now = performance.now();
            const dt = Math.max(8, now - dragFlip.lastT);
            dragFlip.velocity = (ev.clientX - dragFlip.lastX) / dt;
            dragFlip.lastX = ev.clientX;
            dragFlip.lastY = ev.clientY;
            dragFlip.lastT = now;
            targetProgress = p;
          };

          const cleanupDrag = (ev) => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", cleanupDrag);
            if (!dragFlip) return;
            cancelAnimationFrame(rafId);
            rafId = null;

            const { leafIndex: idx, el: targetEl, dir: d, velocity, lastX, lastY, startX, startY, startT, cornerTop, isHardcover } = dragFlip;
            dragFlip = null;
            bookEl0.classList.remove("is-dragging");
            const isTap = ev?.type !== "pointercancel"
              && Math.abs(lastX - startX) < 6
              && Math.abs(lastY - startY) < 6
              && performance.now() - startT < 350;

            if (isTap) {
              const leaf = getLeaves()[idx];
              const page = idx < state.flippedCount ? leaf?.back : leaf?.front;
              if (page) {
                clearCurl();
                targetEl.style.zIndex = String(idx < state.flippedCount ? 10 + idx : 100 - idx);
                targetEl.style.transform = idx < state.flippedCount
                  ? "rotateY(-180deg) skewY(0deg) scaleX(1)"
                  : "rotateY(0deg) skewY(0deg) scaleX(1)";
                targetEl.classList.remove("no-transition", "flipping");
                bookEl0.classList.remove("is-flipping");
                return;
              }
            }

            const shouldCommit = d === "next"
              ? (targetProgress > 0.30 || velocity < -0.45)
              : (targetProgress < 0.70 || velocity > 0.45);

            const nextCount = shouldCommit ? (d === "next" ? idx + 1 : idx) : state.flippedCount;
            const isSpringBack = nextCount === state.flippedCount;
            if (isSpringBack) targetEl.classList.add("spring-back");
            else targetEl.classList.remove("spring-back");
            targetEl.classList.remove("no-transition");
            
            state.flippedCount = nextCount;
            const targetZ = nextCount > idx ? 10 + idx : 100 - idx;
            holdLeafZUntilDone(targetEl, targetZ);

            // Set a clean transform list so that the CSS transition interpolates all parts.
            const final = nextCount > idx ? "rotateY(-180deg) skewY(0deg) scaleX(1)" : "rotateY(0deg) skewY(0deg) scaleX(1)";
            targetEl.style.transform = final;
            targetEl.querySelectorAll(".crease-sheen").forEach((s) => (s.style.opacity = "0"));
            cancelCurlRelease();
            if (isHardcover) clearCurl();
            else startCurlRelease(renderProgress, isSpringBack ? 0 : 1, cornerTop, isSpringBack ? 560 : 720, isSpringBack ? EASE_SPRING : EASE_FLIP);

            renderDock();
            syncFlipZones();
            updateBookClasses();
            saveState();
          };

          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            cleanupDrag();
          };

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", cleanupDrag);
          stepDragFrame();
        }

        function stepDragFrame() {
          if (!dragFlip) return;
          renderProgress += (targetProgress - renderProgress) * 0.24;
          const deg = -180 * renderProgress;
          const bend = dragFlip.isHardcover ? 0 : Math.sin(renderProgress * Math.PI);
          drawCurl(renderProgress, dragFlip.cornerTop, dragFlip.isHardcover);
          const skewY = bend * (dragFlip.dir === "next" ? -3.2 : 3.2);
          const scaleX = 1 - bend * 0.03;

          dragFlip.el.style.transform = `rotateY(${deg}deg) skewY(${skewY}deg) scaleX(${scaleX})`;
          dragFlip.el.querySelectorAll(".crease-sheen").forEach((s) => {
            s.style.opacity = String(Math.min(0.65, bend * 0.65));
          });

          rafId = requestAnimationFrame(stepDragFrame);
        }

        function toggleEditPage(pageId) {
          state.editingPageId = state.editingPageId === pageId ? null : pageId;
          state.selectedItemId = null;
          elementId("stickerPopover").classList.remove("show");
          renderBook();
        }

        function getEditingPage() {
          return state.pages.find((p) => p.id === state.editingPageId) || null;
        }

        function addSticker(emoji) {
          const page = getEditingPage();
          if (!page) return;
          page.items.push({
            id: "s-" + Date.now(),
            kind: "sticker",
            emoji,
            x: 110 + Math.random() * 140,
            y: 90 + Math.random() * 170,
            rot: (Math.random() - 0.5) * 18,
            scale: 1
          });
          saveState();
          renderBook();
        }

        function pageNumber(label, fallback) {
          const m = /(\d+)/.exec(label || "");
          return m ? Number(m[1]) : fallback;
        }

        function addNewPage() {
          if (state.editingPageId) return;

          const n1 = state.pages.length + 1;
          const n2 = n1 + 1;
          const pA = { id: `p-${Date.now()}-a`, label: `Halaman ${n1}`, items: [] };
          const pB = { id: `p-${Date.now()}-b`, label: `Halaman ${n2}`, items: [] };
          state.pages.push(pA, pB);

          // The last paper leaf is immediately before the endpaper. Keep it
          // unflipped so its front stays on the right; for an odd page count,
          // pA fills the previous leaf's verso and pB is the new right-hand front.
          const leaves = getLeaves();
          const targetLeafIndex = leaves.length - 2;
          const targetLeaf = leaves[targetLeafIndex];
          const leftFace = leaves[targetLeafIndex - 1]?.back;
          const rightFace = targetLeaf?.front;

          state.flippedCount = targetLeafIndex;
          state.newlyAddedPageIds = [pA.id, pB.id];

          const ripple = elementId("backRipple");
          ripple.classList.remove("play");
          void ripple.offsetWidth;
          ripple.classList.add("play");

          renderBook();
          updateBookCentering();
          saveState();

          const leftLabel = leftFace?.type === "paper" ? leftFace.page.label : `Halaman ${n1}`;
          const rightLabel = rightFace?.type === "paper" ? rightFace.page.label : `Halaman ${n2}`;
          showToast(`Halaman ${pageNumber(leftLabel, n1)}–${pageNumber(rightLabel, n2)} ditambahkan di bagian belakang`, () => {
            flipTo(targetLeafIndex);
          });

          setTimeout(() => {
            state.newlyAddedPageIds = [];
            document.querySelectorAll(".leaf.tuck-glow").forEach((n) => n.classList.remove("tuck-glow"));
            document.querySelectorAll(".tuck-badge.show").forEach((n) => n.classList.remove("show"));
          }, 2400);
        }

        function updateBookCentering() {
          // Keep book classes in sync after structural changes
          updateBookClasses();

          const leaves = getLeaves();
          const target = state.flippedCount;
          if (target < 0 || target >= leaves.length - 1) return;

          // Re-apply the spread z-order after renderBook replaces leafEls.
          const newZ = Math.max(100 - target, 100 - (leaves.length - 1) + 1);
          const endZ = Math.min(100 - (leaves.length - 1), newZ - 1);
          leafEls.forEach((el, idx) => {
            const zIndex = idx < state.flippedCount
              ? 10 + idx
              : idx === state.flippedCount
                ? newZ
                : idx === leaves.length - 1
                  ? endZ
                  : 100 - idx;
            el.style.zIndex = String(zIndex);
            el.dataset.spreadZ = String(zIndex);
          });
          syncLeafVisibility();
        }

        let toastTimer = null;
        function showToast(msg, onAction) {
          const toast = elementId("toast");
          elementId("toastText").textContent = msg;
          const btn = elementId("toastAction");
          btn.onclick = () => {
            toast.classList.remove("show");
            onAction();
          };
          toast.classList.add("show");
          clearTimeout(toastTimer);
          toastTimer = setTimeout(() => toast.classList.remove("show"), 4200);
        }

        function getEditingSide(pageId) {
          const pageIdx = state.pages.findIndex((p) => p.id === pageId);
          if (pageIdx < 0) return "right";
          const leafIdx = 1 + Math.floor(pageIdx / 2);
          return leafIdx === state.flippedCount ? "right" : "left";
        }

        let editDockRaf = 0;
        function positionEditDock() {
          const wrap = document.querySelector(".dock-wrap");
          const app = document.querySelector(".app");
          if (!wrap || !wrap.classList.contains("is-open")) return;
          const bookEl = elementId("book");
          if (!bookEl) return;
          const rect = bookEl.getBoundingClientRect();
          const gap = 18;
          const margin = 8;
          const w = wrap.offsetWidth;
          const h = wrap.offsetHeight;
          const side = wrap.classList.contains("side-left") ? "left" : "right";
          const rawX = side === "left" ? rect.left - gap - w : rect.right + gap;
          const x = Math.max(margin, Math.min(window.innerWidth - w - margin, rawX));
          const centerY = rect.top + rect.height / 2;
          const y = Math.max(margin + h / 2, Math.min(window.innerHeight - margin - h / 2, centerY));
          wrap.style.left = `${x}px`;
          wrap.style.top = `${y}px`;
          if (app) {
            app.style.setProperty("--dock-x", `${x}px`);
            app.style.setProperty("--dock-y", `${y}px`);
            app.style.setProperty("--dock-w", `${w}px`);
            app.style.setProperty("--dock-h", `${h}px`);
          }
        }

        function scheduleEditDockPosition() {
          if (editDockRaf) cancelAnimationFrame(editDockRaf);
          editDockRaf = requestAnimationFrame(() => {
            editDockRaf = 0;
            positionEditDock();
          });
        }

        function renderDock() {
          const dock = elementId("dock");
          if (dock) {
            dock.onpointerdown = (e) => e.stopPropagation();
            dock.onclick = (e) => e.stopPropagation();
          }
          const dockWrap = document.querySelector(".dock-wrap");
          const app = document.querySelector(".app");
          const totalLeaves = getLeaves().length;
          const isEditing = Boolean(state.editingPageId);

          if (isEditing) {
            const side = getEditingSide(state.editingPageId);
            dockWrap?.classList.add("is-open");
            dockWrap?.classList.toggle("side-left", side === "left");
            dockWrap?.classList.toggle("side-right", side === "right");
            app?.classList.add("is-editing");
            app?.classList.toggle("editing-left", side === "left");
            app?.classList.toggle("editing-right", side === "right");
            const page = getEditingPage();
            const item = page?.items.find((i) => i.id === state.selectedItemId);
            const fx = item && item.kind === "photo" ? fxForItem(item) : { perfSize: PERF_DEFAULT, shadowStrength: SHADOW_DEFAULT, tearDepth: 55 };
            const isPhoto = Boolean(item && item.kind === "photo");
            const perfDisabled = !isPhoto || item.cutout !== "stamp";
            const shadowDisabled = !isPhoto;
            dock.innerHTML = `
              <div class="segmented">
                ${["polaroid", "stamp", "zigzag", "torn"].map((c) => {
                  const label = { polaroid: "Polaroid", stamp: "Perangko", zigzag: "Zig-zag", torn: "Sobekan" }[c];
                  return `<button type="button" class="${state.activeCutout === c ? "active" : ""}" data-cutout="${c}">${label}</button>`;
                }).join("")}
              </div>
              <button id="uploadBtn" class="pill-btn pill-blue" type="button">Foto</button>
              <button id="stickerBtn" class="pill-btn pill-primary" type="button">+ Stiker</button>
              <div class="fx-panel${isPhoto ? "" : " is-disabled"}">
                <div class="fx-row">
                  <label for="perfSlider">Lubang Perforasi</label>
                  <input id="perfSlider" type="range" min="3" max="12" step="0.2" value="${fx.perfSize}" data-fx="perfSize" aria-label="Lubang Perforasi" ${perfDisabled ? "disabled" : ""}>
                  <output>${fx.perfSize.toFixed(1)}px</output>
                </div>
                <div class="fx-row">
                  <label for="shadowSlider">Kekuatan Bayangan</label>
                  <input id="shadowSlider" type="range" min="0" max="100" step="1" value="${fx.shadowStrength}" data-fx="shadowStrength" aria-label="Kekuatan Bayangan" ${shadowDisabled ? "disabled" : ""}>
                  <output>${Math.round(fx.shadowStrength)}%</output>
                </div>
              </div>
              ${item ? `
<div class="divider"></div>
<div class="item-controls">
  <button type="button" data-action="rot-ccw">↺</button>
  <button type="button" data-action="rot-cw">↻</button>
  <button type="button" data-action="scale-up">+</button>
  <button type="button" data-action="scale-down">-</button>
  <button type="button" class="danger" data-action="delete">🗑</button>
</div>
` : ""}
            `;

            dock.querySelectorAll("[data-cutout]").forEach((btn) => {
              btn.onclick = () => {
                state.activeCutout = btn.dataset.cutout;
                if (state.selectedItemId) {
                  const p = getEditingPage();
                  const item = p?.items.find((i) => i.id === state.selectedItemId);
                  if (item && item.kind === "photo") {
                    item.cutout = state.activeCutout;
                    ensureFx(item);
                  }
                }
                saveState();
                renderBook();
                renderDock();
              };
            });

            elementId("uploadBtn").onclick = () => elementId("photoInput").click();
            elementId("stickerBtn").onclick = (e) => {
              e.stopPropagation();
              elementId("stickerPopover").classList.toggle("show");
            };
            dock.querySelectorAll("[data-action]").forEach((btn) => {
              const action = btn.dataset.action;
              btn.onclick = (e) => {
                e.stopPropagation();
                if (action === "delete") {
                  const p = getEditingPage();
                  const item = p?.items.find((i) => i.id === state.selectedItemId);
                  if (p && item) {
                    p.items = p.items.filter((i) => i.id !== item.id);
                    state.selectedItemId = null;
                    saveState();
                    renderBook();
                  }
                } else if (action === "rot-ccw") {
                  updateSelectedTransform((i) => { i.rot = (i.rot || 0) - 8; });
                } else if (action === "rot-cw") {
                  updateSelectedTransform((i) => { i.rot = (i.rot || 0) + 8; });
                } else if (action === "scale-up") {
                  updateSelectedTransform((i) => { i.scale = Math.min(1.8, (i.scale || 1) * 1.12); });
                } else if (action === "scale-down") {
                  updateSelectedTransform((i) => { i.scale = Math.max(0.5, (i.scale || 1) * 0.88); });
                }
              };
            dock.querySelectorAll("[data-fx]").forEach((input) => {
                const key = input.dataset.fx;
                const applyFxSlider = (e) => {
                  e.stopPropagation();
                  const p = getEditingPage();
                  const it = p?.items.find((i) => i.id === state.selectedItemId);
                  if (!it || it.kind !== "photo") return;
                  ensureFx(it);
                  const val = Number(input.value);
                  if (key === "perfSize") it.perfSize = val;
                  else if (key === "shadowStrength") it.shadowStrength = val;
                  else if (key === "tearDepth") it.fx.tearDepth = val;
                  const el = document.querySelector(".scrap-item.selected");
                  if (el) applyFx(el, it);
                  const out = input.closest(".fx-row")?.querySelector("output");
                  if (out) out.textContent = key === "perfSize" ? `${val.toFixed(1)}px` : key === "shadowStrength" ? `${Math.round(val)}%` : String(val);
                  scheduleSave();
                };
                input.addEventListener("pointerdown", (e) => e.stopPropagation());
                input.addEventListener("input", (e) => applyFxSlider(e));
                input.addEventListener("change", (e) => { applyFxSlider(e); flushSave(); });
              });
            });
            positionEditDock();
            scheduleEditDockPosition();
            return;
          }

        function updateSelectedTransform(mutate: (i: any) => void) {
          const p = getEditingPage();
          const i = p?.items.find((x) => x.id === state.selectedItemId);
          if (!i) return;
          mutate(i);
          const el = document.querySelector(".scrap-item.selected");
          if (el) el.style.transform = `rotate(${i.rot || 0}deg) scale(${i.scale || 1})`;
          saveState();
        }

          // Normal mode: hide dock, show pill
          dockWrap?.classList.remove("is-open", "side-left", "side-right");
          app?.classList.remove("is-editing", "editing-left", "editing-right");
          dock.innerHTML = "";

          const statusLabel = `${Math.max(1, state.flippedCount)} / ${totalLeaves}`;

          // Update floating pill
          const pillInd = elementId("pageIndicator");
          if (pillInd) pillInd.textContent = statusLabel;
          const prevPill = elementId("prevPillBtn");
          const nextPill = elementId("nextPillBtn");
          if (prevPill) prevPill.disabled = state.flippedCount <= 0;
          if (nextPill) nextPill.disabled = state.flippedCount >= totalLeaves;
        }

        function updateBookClasses() {
          const bookEl = elementId("book");
          if (!bookEl) return;
          const totalLeaves = getLeaves().length;
          bookEl.classList.toggle("is-closed", state.flippedCount === 0);
          bookEl.classList.toggle("is-finished", totalLeaves > 0 && state.flippedCount >= totalLeaves);
          const ripple = elementId("backRipple");
          if (ripple && state.flippedCount === 0) ripple.classList.remove("play");
        }

        function updateScale() {
          const stage = elementId("stage");
          const scaler = elementId("bookScaler");
          const gutter = 16;
          const sw = stage.clientWidth - gutter;
          const sh = stage.clientHeight - gutter;
          const scale = Math.min(1.15, sw / 860, sh / 580);
          const applied = Math.max(0.36, scale);
          scaler.style.transform = `translate(-50%, -50%) scale(${applied})`;
          scaler.style.setProperty("--book-inv", String(1 / applied));
          if (state.editingPageId) scheduleEditDockPosition();
        }

        function compressImage(file) {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = String(reader.result || "");
              const img = new Image();
              img.onload = () => {
                const maxDim = 900;
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                if (scale === 1 && dataUrl.length < 400000) {
                  resolve(dataUrl);
                  return;
                }
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext("2d");
                if (!ctx) {
                  resolve(dataUrl);
                  return;
                }
                ctx.fillStyle = "#fff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.82));
              };
              img.onerror = () => resolve(dataUrl);
              img.src = dataUrl;
            };
            reader.onerror = () => resolve("");
            reader.readAsDataURL(file);
          });
        }

        elementId("photoInput").addEventListener("change", async (e) => {
          const page = getEditingPage();
          if (!page) return;
          const pageId = page.id;
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          for (let idx = 0; idx < files.length; idx++) {
            const file = files[idx];
            const src = await compressImage(file);
            const current = getEditingPage();
            if (!src || !current || current.id !== pageId) break;
            current.items.push({
              id: "ph-" + Date.now() + "-" + idx,
              kind: "photo",
              cutout: state.activeCutout,
              fx: makeFx(),
              perfSize: PERF_DEFAULT,
              shadowStrength: SHADOW_DEFAULT,
              src,
              caption: file.name.replace(/\.[^.]+$/, ""),
              x: 48 + idx * 20,
              y: 48 + idx * 20,
              rot: (Math.random() - 0.5) * 8,
              scale: 1
            });
            saveState();
          }
          renderBook();
        });

        document.querySelectorAll("#stickerPopover button").forEach((btn) => {
          btn.addEventListener("click", () => {
            addSticker(btn.dataset.sticker);
            elementId("stickerPopover").classList.remove("show");
          });
        });



        window.addEventListener("keydown", (e) => {
          if (state.editingPageId) return;
          if (e.key === "ArrowRight") flipTo(state.flippedCount + 1);
          if (e.key === "ArrowLeft") flipTo(state.flippedCount - 1);
        });

        let resizeRaf = null;
        const scheduleScale = () => {
          if (resizeRaf) cancelAnimationFrame(resizeRaf);
          resizeRaf = requestAnimationFrame(() => {
            resizeRaf = null;
            updateScale();
          });
        };

        window.addEventListener("resize", scheduleScale, { passive: true });
        window.addEventListener("pagehide", flushSave);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden") flushSave();
        });
        if ("ResizeObserver" in window) {
          const ro = new ResizeObserver(scheduleScale);
          ro.observe(elementId("stage"));
        }
        elementId("prevPillBtn").onclick = () => flipTo(state.flippedCount - 1);
        elementId("nextPillBtn").onclick = () => flipTo(state.flippedCount + 1);
        renderBook();
        initCurlCanvas();

        async function loadApiPages() {
          try {
            const data = await hubScrapbook.load();
            if (disposed || !document.getElementById("stage")) return;
            const pages = data?.pages;
            if (!Array.isArray(pages) || pages.length === 0) return;
            const newFormat = pages.every((p: any) => Array.isArray(p.items));

            if (newFormat) {
              state.pages = pages.map((p: any) => ({
                id: p.id,
                label: p.label ?? `Halaman ${state.pages.findIndex((pg) => pg.id === p.id) + 1}`,
                items: p.items ?? [],
              }));
              state.flippedCount = 0;
              state.editingPageId = null;
              state.selectedItemId = null;
              renderBook();
            } else if (!localStorage.getItem(STORAGE_KEY)) {
              state.pages = pages.map((p: any, i: number) => {
                const items = (p.stamps ?? []).map((s: any, j: number) =>
                  s.img
                    ? { id: `legacy-${p.id}-${j}-${s.label}`, kind: 'photo', cutout: 'none', src: s.img, caption: s.label, x: 40 + j * 20, y: 40 + j * 20, rot: 0, scale: 1 }
                    : { id: `legacy-${p.id}-${j}-${s.label}`, kind: 'sticker', emoji: s.label, x: 40 + j * 20, y: 40 + j * 20, rot: 0, scale: 1 }
                );
                return { id: p.id, label: p.label ?? `Halaman ${i + 1}`, items };
              });
              state.flippedCount = 0;
              renderBook();
            } else {
              // Keep local edits; next save migrates server row.
              apiLoaded = true;
              scheduleApiSave();
              return;
            }
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({ pages: state.pages, flippedCount: state.flippedCount, activeCutout: state.activeCutout }));
            } catch (_) {}
          } catch (_) {}
          apiLoaded = true;
          scheduleApiSave();
        }

        loadApiPages();
  }

  onMount(boot);
</script>

<svelte:head>
  <title>Hub App · Scrap Book Digital</title>
</svelte:head>

<div class="app">
    <main id="stage" class="stage">
      <div id="bookScaler" class="book-scaler">
        <div id="book" class="book">
          <div id="backRipple" class="back-stack-ripple"></div>
          <div id="leavesContainer"></div>
          <div class="book-shadow"></div>
        </div>
        <canvas id="curlCanvas" class="curl-canvas" width="820" height="540" aria-hidden="true"></canvas>
      </div>
    </main>

    <div id="pagePill" class="page-pill" aria-label="Navigasi halaman">
      <button id="prevPillBtn" class="pill-arrow" type="button" aria-label="Halaman sebelumnya">←</button>
      <span id="pageIndicator" class="pill-page">1 / 1</span>
      <button id="nextPillBtn" class="pill-arrow" type="button" aria-label="Halaman berikutnya">→</button>
    </div>

    <div id="stickerPopover" class="sticker-popover">
      <button type="button" data-sticker="✈️">✈️</button>
      <button type="button" data-sticker="☕">☕</button>
      <button type="button" data-sticker="🌴">🌴</button>
      <button type="button" data-sticker="📷">📷</button>
      <button type="button" data-sticker="✨">✨</button>
      <button type="button" data-sticker="💌">💌</button>
    </div>

    <div class="dock-wrap">
      <div id="dock" class="dock"></div>
    </div>

    <div id="toast" class="toast">
      <span id="toastText"></span>
      <button id="toastAction" type="button">Lihat</button>
    </div>

    <input id="photoInput" type="file" accept="image/*" multiple hidden />
  </div>

  
