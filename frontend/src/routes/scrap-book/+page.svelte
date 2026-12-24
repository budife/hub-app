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

        function isNewPage(page) {
          return state.newlyAddedPageIds.includes(page.id);
        }

        function buildSpreadSide(side, leaf, leafIdx, leaves) {
          const wrap = document.createElement("div");
          wrap.className = `spread-page ${side}`;
          const faceData = side === "left" ? leaf.back : leaf.front;
          const faceSide = side === "left" ? "back" : "front";
          const face = buildFace(faceData, faceSide, leaf.isHardcover, leafIdx, leaves.length);
          if (faceData.type === "paper" && isNewPage(faceData.page)) {
            face.classList.add("tuck-glow");
          }
          wrap.appendChild(face);
          if (faceData.type === "paper") {
            wrap.appendChild(buildPageAction(faceData.page, faceSide));
          }
          const dir = side === "right" ? "next" : "prev";
          wrap.addEventListener("pointerdown", (e) => {
            if (state.editingPageId || dragFlip || peelAnim) return;
            if (e.button !== undefined && e.button !== 0) return;
            const target = e.target as Element | null;
            if (target && target.closest && target.closest("button,.page-action,.add-page-slot,input,textarea,[contenteditable]")) return;
            startFlipDrag(e, dir, leafIdx);
          });
          return wrap;
        }

        function renderBook() {
          const leaves = getLeaves();
          const container = elementId("leavesContainer");
          container.innerHTML = "";
          const bookEl = elementId("book");
          bookEl.classList.toggle("edit-locked", Boolean(state.editingPageId));
          updateBookClasses();

          const k = state.flippedCount;
          if (k > 0) {
            const leftIdx = k - 1;
            container.appendChild(buildSpreadSide("left", leaves[leftIdx], leftIdx, leaves));
          }
          if (k < leaves.length) {
            const rightIdx = k;
            container.appendChild(buildSpreadSide("right", leaves[rightIdx], rightIdx, leaves));
          }

          renderDock();
          updateScale();
          syncCurlCanvasTransform();
          prewarmPeelFaces();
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

        // ---------------------------------------------------------------------
        // Canvas page-curl engine. Every page face (paper, items, Edit button,
        // cover, endpaper) is pre-rendered to an offscreen high-DPR canvas.
        // #curlCanvas then draws a geometric corner peel with Sutherland-Hodgman
        // polygon clipping and an orthogonal reflection matrix (det = -1).
        // ---------------------------------------------------------------------
        const PAGE_W = 410;
        const PAGE_H = 540;
        const SPREAD_W = 820;
        const SPREAD_H = 540;
        const SPINE_X = 410;
        const FACE_DPR = 2;
        const FONT_STACK = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        const EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        const ZIGZAG_POLY = "0% 0%, 4% 3%, 8% 0%, 12% 3%, 16% 0%, 20% 3%, 24% 0%, 28% 3%, 32% 0%, 36% 3%, 40% 0%, 44% 3%, 48% 0%, 52% 3%, 56% 0%, 60% 3%, 64% 0%, 68% 3%, 72% 0%, 76% 3%, 80% 0%, 84% 3%, 88% 0%, 92% 3%, 96% 0%, 100% 3%, 97% 4%, 100% 8%, 97% 12%, 100% 16%, 97% 20%, 100% 24%, 97% 28%, 100% 32%, 97% 36%, 100% 40%, 97% 44%, 100% 48%, 97% 52%, 100% 56%, 97% 60%, 100% 64%, 97% 68%, 100% 72%, 97% 76%, 100% 80%, 97% 84%, 100% 88%, 97% 92%, 100% 96%, 97% 100%, 96% 97%, 92% 100%, 88% 97%, 84% 100%, 80% 97%, 76% 100%, 72% 97%, 68% 100%, 64% 97%, 60% 100%, 56% 97%, 52% 100%, 48% 97%, 44% 100%, 40% 97%, 36% 100%, 32% 97%, 28% 100%, 24% 97%, 20% 100%, 16% 97%, 12% 100%, 8% 97%, 4% 100%, 0% 97%, 3% 96%, 0% 92%, 3% 88%, 0% 84%, 3% 80%, 0% 76%, 3% 72%, 0% 68%, 3% 64%, 0% 60%, 3% 56%, 0% 52%, 3% 48%, 0% 44%, 3% 40%, 0% 36%, 3% 32%, 0% 28%, 3% 24%, 0% 20%, 3% 16%, 0% 12%, 3% 8%, 0% 4%, 3% 0%";

        let curlCanvas: HTMLCanvasElement | null = null;
        let curlCtx: CanvasRenderingContext2D | null = null;
        let curlDprVal = 1;
        let layoutInv = 1;
        let imageVersion = 0;
        const imageCache = new Map<string, HTMLImageElement>();
        const imageFailed = new Set<string>();
        let pageFaceCache = new WeakMap<object, Map<string, { sig: string; canvas: HTMLCanvasElement }>>();
        const specialFaceCache = new Map<string, HTMLCanvasElement>();
        let prewarmTimer: ReturnType<typeof setTimeout> | null = null;

        function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
          const rr = Math.max(0, Math.min(r, w / 2, h / 2));
          ctx.beginPath();
          ctx.moveTo(x + rr, y);
          ctx.lineTo(x + w - rr, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
          ctx.lineTo(x + w, y + h - rr);
          ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
          ctx.lineTo(x + rr, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
          ctx.lineTo(x, y + rr);
          ctx.quadraticCurveTo(x, y, x + rr, y);
          ctx.closePath();
        }

        function ensureImage(src: string | undefined): HTMLImageElement | null {
          if (!src || imageFailed.has(src)) return null;
          let img = imageCache.get(src);
          if (img) return img;
          img = new Image();
          img.decoding = "async";
          img.onload = () => {
            imageVersion++;
            schedulePrewarmFaces();
          };
          img.onerror = () => {
            imageFailed.add(src);
            imageVersion++;
          };
          img.src = src;
          imageCache.set(src, img);
          return img;
        }

        function drawImageCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) {
          const iw = img.naturalWidth, ih = img.naturalHeight;
          if (!iw || !ih) return;
          const ir = iw / ih, br = dw / dh;
          let sx = 0, sy = 0, sw = iw, sh = ih;
          if (ir > br) { sw = ih * br; sx = (iw - sw) / 2; }
          else { sh = iw / br; sy = (ih - sh) / 2; }
          ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
        }

        let zigzagPointsCache: [number, number][] | null = null;
        function zigzagPoints(): [number, number][] {
          if (zigzagPointsCache) return zigzagPointsCache;
          const out: [number, number][] = [];
          const re = /([\d.]+)%\s+([\d.]+)%/g;
          let m: RegExpExecArray | null;
          while ((m = re.exec(ZIGZAG_POLY))) out.push([parseFloat(m[1]), parseFloat(m[2])]);
          zigzagPointsCache = out;
          return out;
        }

        function drawPaperBase(ctx: CanvasRenderingContext2D, side: string) {
          ctx.fillStyle = "#faf6ee";
          ctx.fillRect(0, 0, PAGE_W, PAGE_H);
          ctx.save();
          ctx.fillStyle = "rgba(120,108,92,0.22)";
          ctx.beginPath();
          for (let y = 9; y < PAGE_H; y += 18) {
            for (let x = 9; x < PAGE_W; x += 18) {
              ctx.moveTo(x + 1, y);
              ctx.arc(x, y, 1, 0, Math.PI * 2);
            }
          }
          ctx.fill();
          ctx.restore();
          const g = side === "front"
            ? ctx.createLinearGradient(0, 0, 18, 0)
            : ctx.createLinearGradient(PAGE_W, 0, PAGE_W - 18, 0);
          g.addColorStop(0, "rgba(39,32,23,0.20)");
          g.addColorStop(1, "rgba(39,32,23,0)");
          ctx.fillStyle = g;
          ctx.fillRect(side === "front" ? 0 : PAGE_W - 18, 0, 18, PAGE_H);
        }

        function drawPageNumber(ctx: CanvasRenderingContext2D, num: string) {
          const inv = layoutInv;
          ctx.save();
          ctx.font = `400 ${10 * inv}px ${FONT_STACK}`;
          ctx.fillStyle = "rgba(51,65,85,0.45)";
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(String(num || "1"), PAGE_W / 2, PAGE_H - 12 * inv);
          ctx.restore();
        }

        function drawNewBadge(ctx: CanvasRenderingContext2D) {
          ctx.save();
          ctx.font = `700 10px ${FONT_STACK}`;
          const label = "Baru";
          const w = ctx.measureText(label).width + 16;
          const h = 17;
          const x = PAGE_W - 14 - w, y = 46;
          roundedRectPath(ctx, x, y, w, h, h / 2);
          ctx.fillStyle = "#2563eb";
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
          ctx.restore();
        }

        function drawEditButton(ctx: CanvasRenderingContext2D, isEditing: boolean) {
          const inv = layoutInv;
          const fontPx = 11 * inv;
          ctx.save();
          ctx.font = `700 ${fontPx}px ${FONT_STACK}`;
          const label = isEditing ? "✓ Selesai" : "✎ Edit";
          const tw = ctx.measureText(label).width;
          const padX = 10 * inv, padY = 5 * inv;
          const w = tw + padX * 2;
          const h = fontPx * 1.2 + padY * 2;
          const x = PAGE_W - 10 * inv - w, y = 8 * inv;
          roundedRectPath(ctx, x, y, w, h, h / 2);
          if (isEditing) {
            ctx.fillStyle = "#059669";
            ctx.fill();
            ctx.fillStyle = "#fff";
          } else {
            ctx.fillStyle = "rgba(255,255,255,0.56)";
            ctx.fill();
            ctx.strokeStyle = "rgba(15,23,42,0.12)";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = "rgba(30,41,59,0.62)";
            ctx.globalAlpha = 0.78;
          }
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
          ctx.restore();
        }

        function drawStickerItem(ctx: CanvasRenderingContext2D, item: any) {
          const text = String(item.emoji || "");
          ctx.save();
          ctx.font = `38px ${EMOJI_FONT}`;
          const mw = ctx.measureText(text).width || 38;
          const boxW = Math.max(38, mw), boxH = 38;
          ctx.translate(item.x + boxW / 2, item.y + boxH / 2);
          ctx.rotate(((item.rot || 0) * Math.PI) / 180);
          const sc = item.scale || 1;
          ctx.scale(sc, sc);
          ctx.font = `38px ${EMOJI_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.shadowColor = "rgba(15,23,42,0.16)";
          ctx.shadowBlur = 10 * FACE_DPR;
          ctx.shadowOffsetY = 5 * FACE_DPR;
          ctx.fillStyle = "#000";
          ctx.fillText(text, 0, 2);
          ctx.restore();
        }

        function drawPhotoItem(ctx: CanvasRenderingContext2D, item: any, boxW: number, boxH: number, img: HTMLImageElement | null) {
          const fx = ensureFx(item);
          const strength = Math.max(0, Math.min(100, Number(fx.shadowStrength ?? SHADOW_DEFAULT))) / 100;
          const shadowOpacity = strength * 0.4;
          const shadowBlur = (8 + strength * 12) * FACE_DPR;
          const perf = Number(fx.perfSize ?? PERF_DEFAULT);
          const pad = 20;
          const tw = boxW + pad * 2, th = boxH + pad * 2;
          const tmp = document.createElement("canvas");
          tmp.width = Math.ceil(tw * FACE_DPR);
          tmp.height = Math.ceil(th * FACE_DPR);
          const tx = tmp.getContext("2d");
          if (!tx) return;
          tx.setTransform(FACE_DPR, 0, 0, FACE_DPR, 0, 0);
          tx.translate(pad, pad);

          const imageReady = Boolean(img && img.complete && img.naturalWidth > 0);
          const drawImgClipped = (dx: number, dy: number, dw: number, dh: number, radius: number) => {
            tx.save();
            if (radius > 0) { roundedRectPath(tx, dx, dy, dw, dh, radius); tx.clip(); }
            else { tx.beginPath(); tx.rect(dx, dy, dw, dh); tx.clip(); }
            if (imageReady) drawImageCover(tx, img as HTMLImageElement, dx, dy, dw, dh);
            else { tx.fillStyle = "#cbd5e1"; tx.fillRect(dx, dy, dw, dh); }
            tx.restore();
          };

          if (item.cutout === "polaroid") {
            tx.save();
            roundedRectPath(tx, 0, 0, 166, 168, 3);
            tx.fillStyle = "#fff";
            tx.fill();
            tx.restore();
            drawImgClipped(8, 8, 150, 112, 2);
            tx.save();
            tx.fillStyle = "#334155";
            tx.font = `600 11px ${FONT_STACK}`;
            tx.textAlign = "center";
            tx.textBaseline = "middle";
            tx.fillText(String(item.caption || ""), 83, 131.5, 138);
            tx.restore();
          } else if (item.cutout === "stamp") {
            tx.fillStyle = "#fff";
            tx.fillRect(-6, -6, 162, 124);
            const w = 162, h = 124, r = Math.max(1, perf / 2);
            const nx = Math.max(2, Math.round(w / 12) + 1);
            const ny = Math.max(2, Math.round(h / 12) + 1);
            tx.save();
            tx.globalCompositeOperation = "destination-out";
            tx.fillStyle = "#000";
            for (let i = 0; i < nx; i++) {
              const x = (i / (nx - 1)) * w - 6;
              for (const y of [-6, h - 6]) {
                tx.beginPath();
                tx.arc(x, y, r, 0, Math.PI * 2);
                tx.fill();
              }
            }
            for (let j = 0; j < ny; j++) {
              const y = (j / (ny - 1)) * h - 6;
              for (const x of [-6, w - 6]) {
                tx.beginPath();
                tx.arc(x, y, r, 0, Math.PI * 2);
                tx.fill();
              }
            }
            tx.restore();
            drawImgClipped(0, 0, 150, 112, 1);
            tx.save();
            tx.strokeStyle = "rgba(15,23,42,0.28)";
            tx.lineWidth = 1;
            tx.strokeRect(2, 2, 146, 108);
            tx.restore();
          } else if (item.cutout === "zigzag" || item.cutout === "torn") {
            const pts = item.cutout === "zigzag" ? zigzagPoints() : tornPolygonPoints(Number(fx.tearDepth ?? 55));
            tx.save();
            tx.beginPath();
            pts.forEach(([px, py], idx) => {
              const x = (px / 100) * 150;
              const y = (py / 100) * 112;
              if (idx === 0) tx.moveTo(x, y); else tx.lineTo(x, y);
            });
            tx.closePath();
            tx.clip();
            if (imageReady) drawImageCover(tx, img as HTMLImageElement, 0, 0, 150, 112);
            else { tx.fillStyle = "#cbd5e1"; tx.fillRect(0, 0, 150, 112); }
            tx.restore();
          } else {
            drawImgClipped(0, 0, 150, 112, 2);
          }

          ctx.save();
          ctx.translate(item.x + boxW / 2, item.y + boxH / 2);
          ctx.rotate(((item.rot || 0) * Math.PI) / 180);
          const sc = item.scale || 1;
          ctx.scale(sc, sc);
          ctx.translate(-(boxW / 2 + pad), -(boxH / 2 + pad));
          if (shadowOpacity > 0.001) {
            ctx.shadowColor = `rgba(15,23,42,${shadowOpacity.toFixed(3)})`;
            ctx.shadowBlur = shadowBlur;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
          }
          ctx.drawImage(tmp, 0, 0, tw, th);
          ctx.restore();
        }

        function drawTrackedText(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, spacing: number) {
          const chars = Array.from(text);
          const widths = chars.map((ch) => ctx.measureText(ch).width);
          const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
          let x = cx - total / 2;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          chars.forEach((ch, idx) => {
            ctx.fillText(ch, x, y);
            x += widths[idx] + spacing;
          });
        }

        function drawAddPageButton(ctx: CanvasRenderingContext2D, light: boolean) {
          const inv = layoutInv;
          ctx.save();
          ctx.font = `600 ${10 * inv}px ${FONT_STACK}`;
          const label = "+  Tambah Halaman";
          const tw = ctx.measureText(label).width;
          const padX = 10 * inv, padY = 5 * inv;
          const w = tw + padX * 2;
          const h = 12 * inv + padY * 2;
          const x = PAGE_W - 14 * inv - w, y = PAGE_H - 14 * inv - h;
          roundedRectPath(ctx, x, y, w, h, h / 2);
          ctx.fillStyle = light ? "rgba(30,41,59,0.06)" : "rgba(226,194,128,0.10)";
          ctx.fill();
          ctx.strokeStyle = light ? "rgba(30,41,59,0.18)" : "rgba(226,194,128,0.5)";
          ctx.lineWidth = 1 * inv;
          ctx.stroke();
          ctx.fillStyle = light ? "#334155" : "#e2c280";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
          ctx.restore();
        }

        function drawHardcoverFace(ctx: CanvasRenderingContext2D, variant: "cover" | "coverBack") {
          const g = ctx.createLinearGradient(0, 0, PAGE_W * 0.55, PAGE_H);
          g.addColorStop(0, "#243861");
          g.addColorStop(0.48, "#1b2a4a");
          g.addColorStop(1, "#101b33");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, PAGE_W, PAGE_H);
          ctx.save();
          ctx.strokeStyle = "rgba(255,255,255,0.025)";
          ctx.lineWidth = 2;
          for (let k = -PAGE_H; k < PAGE_W + PAGE_H; k += 5) {
            ctx.beginPath();
            ctx.moveTo(k, 0);
            ctx.lineTo(k + PAGE_H, PAGE_H);
            ctx.stroke();
          }
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = "rgba(226,194,128,0.55)";
          ctx.lineWidth = 1;
          roundedRectPath(ctx, 36, 36, PAGE_W - 72, PAGE_H - 72, 10);
          ctx.stroke();
          ctx.restore();

          const cx = PAGE_W / 2;
          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          if (variant === "cover") {
            ctx.font = `600 11px ${FONT_STACK}`;
            ctx.fillStyle = "#e2c280";
            drawTrackedText(ctx, "HUB EDITION · LINEN", cx, 214, 2.64);
            ctx.font = `700 32px ${FONT_STACK}`;
            ctx.fillStyle = "#f8fafc";
            ctx.fillText("Scrap Book", cx, 253);
            ctx.fillText("Digital", cx, 289);
            ctx.font = `400 13px ${FONT_STACK}`;
            ctx.fillStyle = "rgba(248,250,252,0.72)";
            ctx.fillText("Geser sudut halaman untuk membuka", cx, 325);
          } else {
            ctx.font = `600 11px ${FONT_STACK}`;
            ctx.fillStyle = "#e2c280";
            drawTrackedText(ctx, "ARSIP SELESAI", cx, 226, 2.64);
            ctx.font = `700 32px ${FONT_STACK}`;
            ctx.fillStyle = "#f8fafc";
            ctx.fillText("Hub App", cx, 267);
            ctx.font = `400 13px ${FONT_STACK}`;
            ctx.fillStyle = "rgba(248,250,252,0.72)";
            ctx.fillText("Sampul Belakang", cx, 302);
          }
          ctx.restore();
          if (variant === "coverBack") drawAddPageButton(ctx, false);
        }

        function drawEndpaperFace(ctx: CanvasRenderingContext2D, withAdd: boolean) {
          const g = ctx.createLinearGradient(0, 0, PAGE_W * 0.7, PAGE_H);
          g.addColorStop(0, "#d7dde8");
          g.addColorStop(1, "#c7d0df");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, PAGE_W, PAGE_H);
          ctx.save();
          ctx.fillStyle = "#334155";
          ctx.font = `500 12px ${FONT_STACK}`;
          drawTrackedText(ctx, "ENDPAPER · LINEN GUARD", PAGE_W / 2, PAGE_H / 2, 1.68);
          ctx.restore();
          if (withAdd) drawAddPageButton(ctx, true);
        }

        function makeFaceCanvas(drawFn: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
          const c = document.createElement("canvas");
          c.width = PAGE_W * FACE_DPR;
          c.height = PAGE_H * FACE_DPR;
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.setTransform(FACE_DPR, 0, 0, FACE_DPR, 0, 0);
            drawFn(ctx);
          }
          return c;
        }

        function drawPaperFace(ctx: CanvasRenderingContext2D, page: any, side: string, isEditing: boolean, num: string, newly: boolean) {
          drawPaperBase(ctx, side);
          if (isEditing) {
            ctx.save();
            ctx.strokeStyle = "#2563eb";
            ctx.lineWidth = 3;
            ctx.strokeRect(1.5, 1.5, PAGE_W - 3, PAGE_H - 3);
            ctx.restore();
          }
          for (const item of page.items || []) {
            if (item.kind === "sticker") {
              drawStickerItem(ctx, item);
            } else {
              const isPolaroid = item.cutout === "polaroid";
              const boxW = isPolaroid ? 166 : 150;
              const boxH = isPolaroid ? 168 : 112;
              drawPhotoItem(ctx, item, boxW, boxH, ensureImage(item.src));
            }
          }
          if (newly) drawNewBadge(ctx);
          drawPageNumber(ctx, num);
          drawEditButton(ctx, isEditing);
        }

        function getPaperFaceCanvas(page: any, isHardcover: boolean, side: string): HTMLCanvasElement {
          const isEditing = state.editingPageId === page.id;
          const newly = isNewPage(page);
          const num = getPageDisplayNumber(page);
          const sig = JSON.stringify([
            side, isHardcover ? 1 : 0, isEditing ? 1 : 0, newly ? 1 : 0, layoutInv, imageVersion, num,
            (page.items || []).map((item: any) => [
              item.id, item.kind, item.cutout || "", item.x, item.y, item.rot || 0, item.scale || 1,
              item.caption || "", item.emoji || "", item.perfSize, item.shadowStrength,
              item.fx && item.fx.tearDepth,
              item.src ? `${item.src.length}:${item.src.slice(0, 28)}:${item.src.slice(-28)}` : ""
            ])
          ]);
          let bySide = pageFaceCache.get(page);
          if (!bySide) { bySide = new Map(); pageFaceCache.set(page, bySide); }
          const cached = bySide.get(side);
          if (cached && cached.sig === sig) return cached.canvas;
          const canvas = makeFaceCanvas((ctx) => drawPaperFace(ctx, page, side, isEditing, num, newly));
          bySide.set(side, { sig, canvas });
          return canvas;
        }

        function getFaceCanvas(faceData: any, isHardcover: boolean, leafIdx: number, totalLeaves: number, side: string): HTMLCanvasElement | null {
          if (!faceData) return null;
          if (faceData.type === "paper") return getPaperFaceCanvas(faceData.page, isHardcover, side);
          const withAdd = leafIdx === totalLeaves - 1;
          const key = `${faceData.type}|${isHardcover ? 1 : 0}|${withAdd ? 1 : 0}|${layoutInv}`;
          let c = specialFaceCache.get(key);
          if (c) return c;
          c = makeFaceCanvas((ctx) => {
            if (faceData.type === "cover") drawHardcoverFace(ctx, "cover");
            else if (faceData.type === "coverBack") drawHardcoverFace(ctx, "coverBack");
            else drawEndpaperFace(ctx, withAdd);
          });
          specialFaceCache.set(key, c);
          return c;
        }

        function prewarmPeelFaces() {
          if (prewarmTimer) clearTimeout(prewarmTimer);
          prewarmTimer = setTimeout(() => {
            prewarmTimer = null;
            if (disposed || !document.getElementById("book")) return;
            const leaves = getLeaves();
            const k = state.flippedCount;
            const total = leaves.length;
            for (const idx of [k - 1, k, k + 1]) {
              if (idx < 0 || idx >= total) continue;
              const leaf = leaves[idx];
              getFaceCanvas(leaf.front, leaf.isHardcover, idx, total, "front");
              getFaceCanvas(leaf.back, leaf.isHardcover, idx, total, "back");
            }
          }, 0);
        }

        function schedulePrewarmFaces() {
          if (prewarmTimer) clearTimeout(prewarmTimer);
          prewarmTimer = setTimeout(() => {
            prewarmTimer = null;
            if (disposed || !document.getElementById("book")) return;
            const leaves = getLeaves();
            const k = state.flippedCount;
            const total = leaves.length;
            for (const idx of [k - 1, k, k + 1]) {
              if (idx < 0 || idx >= total) continue;
              const leaf = leaves[idx];
              getFaceCanvas(leaf.front, leaf.isHardcover, idx, total, "front");
              getFaceCanvas(leaf.back, leaf.isHardcover, idx, total, "back");
            }
          }, 0);
        }

        function curlDpr(): number {
          return Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        }

        function initCurlCanvas() {
          curlCanvas = document.getElementById("curlCanvas") as HTMLCanvasElement | null;
          if (!curlCanvas) return;
          curlDprVal = curlDpr();
          curlCanvas.width = Math.round(SPREAD_W * curlDprVal);
          curlCanvas.height = Math.round(SPREAD_H * curlDprVal);
          curlCtx = curlCanvas.getContext("2d");
          if (curlCtx) curlCtx.setTransform(curlDprVal, 0, 0, curlDprVal, 0, 0);
          syncCurlCanvasTransform();
        }

        function syncCurlCanvasTransform() {
          // Canvas mengikuti transform .book lewat aturan CSS bersaudara
          // (#book.is-closed + #curlCanvas), termasuk transisi buka/tutup.
          if (!curlCanvas) return;
          curlCanvas.style.transform = "";
          curlCanvas.style.transformOrigin = "";
        }

        function clearCurl() {
          if (peelDrawRaf) {
            cancelAnimationFrame(peelDrawRaf);
            peelDrawRaf = 0;
          }
          if (!curlCtx || !curlCanvas) return;
          curlCtx.save();
          curlCtx.setTransform(1, 0, 0, 1, 0, 0);
          curlCtx.clearRect(0, 0, curlCanvas.width, curlCanvas.height);
          curlCtx.restore();
          curlCtx.setTransform(curlDprVal, 0, 0, curlDprVal, 0, 0);
        }

        function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
          const sample = (t: number, a: number, b: number) => {
            const inv = 1 - t;
            return 3 * inv * inv * t * a + 3 * inv * t * t * b + t * t * t;
          };
          return (x: number) => {
            let lo = 0, hi = 1, t = x;
            for (let i = 0; i < 18; i++) {
              t = (lo + hi) / 2;
              const cx = sample(t, x1, x2);
              if (cx < x) lo = t; else hi = t;
            }
            return sample(t, y1, y2);
          };
        }
        const EASE_FLIP = cubicBezier(0.22, 0.85, 0.32, 1);
        const EASE_SPRING = cubicBezier(0.34, 1.38, 0.42, 1);

        function tracePoly(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
          if (!pts.length) return;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.closePath();
        }

        // Sutherland-Hodgman clip against the fold half-plane:
        // signed distance = (P - mid) . n. keepPositive=true keeps the peeled
        // (grabbed-corner) side, false keeps the flat side.
        function sutherlandHodgmanClip(
          poly: { x: number; y: number }[],
          mid: { x: number; y: number },
          n: { x: number; y: number },
          keepPositive: boolean
        ): { x: number; y: number }[] {
          const out: { x: number; y: number }[] = [];
          if (!poly.length) return out;
          const side = (p: { x: number; y: number }) => (p.x - mid.x) * n.x + (p.y - mid.y) * n.y;
          const eps = 1e-7;
          for (let i = 0; i < poly.length; i++) {
            const A = poly[i];
            const B = poly[(i + 1) % poly.length];
            const da = side(A), db = side(B);
            const inA = keepPositive ? da >= -eps : da <= eps;
            const inB = keepPositive ? db >= -eps : db <= eps;
            if (inA) out.push(A);
            if (inA !== inB) {
              const t = da / (da - db);
              out.push({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
            }
          }
          return out;
        }

        function linePolyIntersection(
          mid: { x: number; y: number },
          n: { x: number; y: number },
          poly: { x: number; y: number }[]
        ): { x: number; y: number }[] {
          const d = { x: -n.y, y: n.x };
          const cross = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x * b.y - a.y * b.x;
          const hits: { x: number; y: number; t: number }[] = [];
          for (let i = 0; i < poly.length; i++) {
            const A = poly[i];
            const B = poly[(i + 1) % poly.length];
            const e = { x: B.x - A.x, y: B.y - A.y };
            const den = cross(d, e);
            if (Math.abs(den) < 1e-9) continue;
            const rel = { x: A.x - mid.x, y: A.y - mid.y };
            const t = cross(rel, e) / den;
            const s = cross(rel, d) / cross(e, d);
            if (s < -1e-6 || s > 1 + 1e-6) continue;
            hits.push({ x: mid.x + t * d.x, y: mid.y + t * d.y, t });
          }
          const uniq = hits.filter((p, i) => !hits.some((q, j) => j < i && Math.hypot(p.x - q.x, p.y - q.y) < 1e-4));
          if (uniq.length < 2) return uniq.map(({ x, y }) => ({ x, y }));
          let a = uniq[0], b = uniq[0];
          for (const p of uniq) {
            if (p.t < a.t) a = p;
            if (p.t > b.t) b = p;
          }
          return [a, b].map(({ x, y }) => ({ x, y }));
        }

        // Build the peeled polygon with a slightly bulged free edge, so the
        // flap reads as a curved sheet instead of a flat triangle.
        function curveFreeEdge(
          poly: { x: number; y: number }[],
          mid: { x: number; y: number },
          n: { x: number; y: number },
          amount: number
        ) {
          const onFold = (p: { x: number; y: number }) =>
            Math.abs((p.x - mid.x) * n.x + (p.y - mid.y) * n.y) < 2.5;
          const out: { x: number; y: number }[] = [];
          const count = poly.length;
          for (let i = 0; i < count; i++) {
            const p = poly[i];
            const q = poly[(i + 1) % count];
            if (onFold(p) && onFold(q)) {
              if (!out.length || Math.hypot(out[out.length - 1].x - p.x, out[out.length - 1].y - p.y) > 0.1) {
                out.push({ ...p });
              }
              continue;
            }
            if (!out.length || Math.hypot(out[out.length - 1].x - p.x, out[out.length - 1].y - p.y) > 0.1) {
              out.push({ ...p });
            }
            const steps = 5;
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              const bulge = amount * 90 * Math.sin(Math.PI * t);
              out.push({ x: p.x + (q.x - p.x) * t + n.x * bulge, y: p.y + (q.y - p.y) * t + n.y * bulge });
            }
            if (!onFold(q) && (!out.length || Math.hypot(out[out.length - 1].x - q.x, out[out.length - 1].y - q.y) > 0.1)) {
              out.push({ ...q });
            }
          }
          return out;
        }

        function reflectPoint(p: { x: number; y: number }, mid: { x: number; y: number }, n: { x: number; y: number }) {
          const d = (p.x - mid.x) * n.x + (p.y - mid.y) * n.y;
          return { x: p.x - 2 * d * n.x, y: p.y - 2 * d * n.y };
        }

        // Perpendicular bisector between the grabbed corner C and pointer Q.
        // n is a unit normal pointing from the fold line toward C.
        function perpendicularBisector(C: { x: number; y: number }, Q: { x: number; y: number }) {
          const dx = C.x - Q.x, dy = C.y - Q.y;
          const dist = Math.hypot(dx, dy);
          const mid = { x: (C.x + Q.x) / 2, y: (C.y + Q.y) / 2 };
          if (dist < 1e-4) return { mid, n: { x: 0, y: 0 }, dist: 0 };
          return { mid, n: { x: dx / dist, y: dy / dist }, dist };
        }

        // Both spine anchor endpoints (SPINE_X, 0) and (SPINE_X, H) must stay
        // outside the peeled half-plane, otherwise the fold would cross the
        // spine. If the pointer violates that, scale Q back toward C until the
        // fold passes exactly through the spine anchor.
        function clampToSpineAnchors(C: { x: number; y: number }, Q: { x: number; y: number }) {
          const q = {
            x: Math.max(0, Math.min(SPREAD_W, Q.x)),
            y: Math.max(0, Math.min(SPREAD_H, Q.y))
          };
          const violates = (P: { x: number; y: number }) => {
            const { mid, n, dist } = perpendicularBisector(C, P);
            if (dist < 1e-4) return true;
            const dTop = (SPINE_X - mid.x) * n.x + (0 - mid.y) * n.y;
            const dBottom = (SPINE_X - mid.x) * n.x + (SPREAD_H - mid.y) * n.y;
            return dTop > 1e-3 || dBottom > 1e-3;
          };
          if (!violates(q)) return q;
          let lo = 0, hi = 1;
          for (let i = 0; i < 26; i++) {
            const t = (lo + hi) / 2;
            const P = { x: C.x + (q.x - C.x) * t, y: C.y + (q.y - C.y) * t };
            if (violates(P)) hi = t; else lo = t;
          }
          return { x: C.x + (q.x - C.x) * lo, y: C.y + (q.y - C.y) * lo };
        }

        // Pure orthogonal reflection across the fold line: M = I - 2 n n^T.
        // det(M) = -1, zero zoom/skew (used to render the folded underside).
        function reflectionMatrix(mid: { x: number; y: number }, n: { x: number; y: number }) {
          const a = 1 - 2 * n.x * n.x;
          const c = -2 * n.x * n.y;
          const b = c;
          const d = 1 - 2 * n.y * n.y;
          return {
            a, b, c, d,
            e: mid.x - a * mid.x - c * mid.y,
            f: mid.y - b * mid.x - d * mid.y
          };
        }

        function drawPeelFrame(spec: any, corner: { x: number; y: number }, rawQ: { x: number; y: number }) {
          if (!curlCtx || !curlCanvas || !spec) return;
          const ctx = curlCtx;
          clearCurl();
          const Q = clampToSpineAnchors(corner, rawQ);
          const { mid, n, dist } = perpendicularBisector(corner, Q);
          const rect = spec.activeRect;

          // Underlying spread faces (revealed beneath the peeled corner).
          const fillBackdrop = (x: number) => {
            ctx.fillStyle = "#e9e5de";
            ctx.fillRect(x, 0, PAGE_W, PAGE_H);
          };
          if (spec.underLeft) ctx.drawImage(spec.underLeft, 0, 0, PAGE_W, PAGE_H);
          else fillBackdrop(0);
          if (spec.underRight) ctx.drawImage(spec.underRight, PAGE_W, 0, PAGE_W, PAGE_H);
          else fillBackdrop(PAGE_W);

          if (dist < 0.75) {
            ctx.drawImage(spec.activeCanvas, rect.x, 0, PAGE_W, PAGE_H);
            return;
          }

          const pagePoly = [
            { x: rect.x, y: 0 },
            { x: rect.x + PAGE_W, y: 0 },
            { x: rect.x + PAGE_W, y: PAGE_H },
            { x: rect.x, y: PAGE_H }
          ];
          const peeled = sutherlandHodgmanClip(pagePoly, mid, n, true);
          const flat = sutherlandHodgmanClip(pagePoly, mid, n, false);
          const curlAmount = Math.max(0, Math.min(1, dist / 90));
          const foldPts = linePolyIntersection(mid, n, pagePoly);
          const curvedPeeled = curlAmount > 0.01
            ? curveFreeEdge(peeled, mid, n, curlAmount)
            : peeled;
          const folded = curvedPeeled.map((pt) => reflectPoint(pt, mid, n));


          // Unpeeled (flat) remainder of the current page.
          if (flat.length >= 3) {
            ctx.save();
            tracePoly(ctx, flat);
            ctx.clip();
            ctx.drawImage(spec.activeCanvas, rect.x, 0, PAGE_W, PAGE_H);
            ctx.restore();
          }

          // Shadow that the lifted page casts onto the newly revealed page.
          if (curvedPeeled.length >= 3) {
            ctx.save();
            tracePoly(ctx, curvedPeeled);
            ctx.clip();
            const len = Math.min(110, Math.max(24, dist * 0.5));
            const g = ctx.createLinearGradient(mid.x, mid.y, mid.x + n.x * len, mid.y + n.y * len);
            g.addColorStop(0, `rgba(15,23,42,${(0.30 * curlAmount).toFixed(3)})`);
            g.addColorStop(0.38, `rgba(15,23,42,${(0.10 * curlAmount).toFixed(3)})`);
            g.addColorStop(1, "rgba(15,23,42,0)");
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, SPREAD_W, SPREAD_H);
            ctx.restore();
          }

          // Isolated cast shadow of the folded flap: clipped to the spread minus
          // the flap itself (even-odd), so it never bleeds over the flap.
          if (folded.length >= 3 && curlAmount > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, SPREAD_W, SPREAD_H);
            ctx.moveTo(folded[0].x, folded[0].y);
            for (let i = 1; i < folded.length; i++) ctx.lineTo(folded[i].x, folded[i].y);
            ctx.closePath();
            ctx.clip("evenodd");
            ctx.save();
            ctx.translate(9 * curlAmount, 11 * curlAmount);
            tracePoly(ctx, folded);
            ctx.fillStyle = `rgba(15,23,42,${(0.20 * curlAmount).toFixed(3)})`;
            if ("filter" in ctx) (ctx as any).filter = `blur(${(7 * curlAmount).toFixed(1)}px)`;
            ctx.fill();
            ctx.restore();
            ctx.restore();
          }

          // Folded underside: clip to the reflected polygon, apply the pure
          // reflection matrix (det = -1), draw the pre-rendered reverse face.
          if (folded.length >= 3 && curlAmount > 0) {
            ctx.save();
            tracePoly(ctx, folded);
            ctx.clip();

            ctx.save();
            ctx.globalAlpha = curlAmount;
            const m = reflectionMatrix(mid, n);
            ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
            ctx.drawImage(spec.flapCanvas, rect.x, 0, rect.w, PAGE_H);
            ctx.restore();

            // Paper curl light/shadow gradient across the folded flap.
            const len = Math.min(150, Math.max(36, dist * 0.55));
            const sg = ctx.createLinearGradient(mid.x, mid.y, mid.x - n.x * len, mid.y - n.y * len);
            sg.addColorStop(0, `rgba(255,255,255,${(0.34 * curlAmount).toFixed(3)})`);
            sg.addColorStop(0.10, `rgba(255,255,255,${(0.10 * curlAmount).toFixed(3)})`);
            sg.addColorStop(0.45, `rgba(15,23,42,${(0.05 * curlAmount).toFixed(3)})`);
            sg.addColorStop(1, `rgba(15,23,42,${(0.14 * curlAmount).toFixed(3)})`);
            ctx.fillStyle = sg;
            ctx.fillRect(0, 0, SPREAD_W, SPREAD_H);

            // Crisp crease: a thin light catch-light on the flap and a tight
            // contact shadow on the flat page. This is what sells the bend.
            // Use the fold line itself, not precomputed intersections, so a
            // tangent/touching fold still draws the crease.
            if (curlAmount > 0.02) {
              const dx = -n.y;
              const dy = n.x;
              const far = 1000;
              const band = Math.min(38, 12 + dist * 0.14);
              const flapBand = ctx.createLinearGradient(
                mid.x - n.x * band, mid.y - n.y * band,
                mid.x + n.x * band, mid.y + n.y * band
              );
              flapBand.addColorStop(0, `rgba(255,255,255,${(0.34 * curlAmount).toFixed(3)})`);
              flapBand.addColorStop(0.45, `rgba(255,255,255,${(0.08 * curlAmount).toFixed(3)})`);
              flapBand.addColorStop(0.62, `rgba(15,23,42,${(0.06 * curlAmount).toFixed(3)})`);
              flapBand.addColorStop(1, "rgba(15,23,42,0)");
              ctx.save();
              tracePoly(ctx, folded);
              ctx.clip();
              ctx.fillStyle = flapBand;
              ctx.fillRect(0, 0, SPREAD_W, SPREAD_H);
              ctx.restore();

              const flatBand = ctx.createLinearGradient(
                mid.x - n.x * band, mid.y - n.y * band,
                mid.x + n.x * band, mid.y + n.y * band
              );
              flatBand.addColorStop(0, "rgba(15,23,42,0)");
              flatBand.addColorStop(0.42, "rgba(15,23,42,0)");
              flatBand.addColorStop(0.55, `rgba(15,23,42,${(0.18 * curlAmount).toFixed(3)})`);
              flatBand.addColorStop(0.82, `rgba(15,23,42,${(0.05 * curlAmount).toFixed(3)})`);
              flatBand.addColorStop(1, "rgba(15,23,42,0)");
              ctx.save();
              tracePoly(ctx, flat);
              ctx.clip();
              ctx.fillStyle = flatBand;
              ctx.fillRect(0, 0, SPREAD_W, SPREAD_H);
              ctx.restore();

              ctx.save();
              tracePoly(ctx, folded);
              ctx.clip();
              ctx.strokeStyle = `rgba(255,255,255,${(0.42 * curlAmount).toFixed(3)})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(mid.x - dx * far, mid.y - dy * far);
              ctx.lineTo(mid.x + dx * far, mid.y + dy * far);
              ctx.stroke();
              ctx.restore();

              ctx.save();
              tracePoly(ctx, flat);
              ctx.clip();
              ctx.strokeStyle = `rgba(15,23,42,${(0.30 * curlAmount).toFixed(3)})`;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(mid.x - dx * far, mid.y - dy * far);
              ctx.lineTo(mid.x + dx * far, mid.y + dy * far);
              ctx.stroke();
              ctx.restore();
            }

            tracePoly(ctx, folded);
            ctx.strokeStyle = `rgba(15,23,42,${(0.16 * curlAmount).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
        }

        function makePeelSpec(dir: "next" | "prev", leafIndex: number, totalLeaves = getLeaves().length) {
          const leaves = getLeaves();
          const leaf = leaves[leafIndex];
          if (!leaf) return null;
          const isNext = dir === "next";
          const activePage = isNext ? leaf.front : leaf.back;
          const flapFace = isNext ? leaf.back : leaf.front;
          const underLeftLeaf = leaves[leafIndex - 1];
          const underRightLeaf = leaves[leafIndex + 1];
          const underLeft = underLeftLeaf
            ? getFaceCanvas(underLeftLeaf.back, underLeftLeaf.isHardcover, leafIndex - 1, totalLeaves, "back")
            : null;
          const underRight = underRightLeaf
            ? getFaceCanvas(underRightLeaf.front, underRightLeaf.isHardcover, leafIndex + 1, totalLeaves, "front")
            : null;
          const activeRect = isNext
            ? { x: SPINE_X, y: 0, w: PAGE_W, h: PAGE_H }
            : { x: 0, y: 0, w: PAGE_W, h: PAGE_H };
          const freeX = isNext ? SPREAD_W : 0;
          const mirrorX = isNext ? 0 : SPREAD_W;
          return {
            dir,
            leafIndex,
            activeRect,
            activeCanvas: getFaceCanvas(activePage, leaf.isHardcover, leafIndex, totalLeaves, isNext ? "front" : "back"),
            flapCanvas: getFaceCanvas(flapFace, leaf.isHardcover, leafIndex, totalLeaves, isNext ? "back" : "front"),
            underLeft,
            underRight,
            frontType: activePage.type,
            autoCorner: { x: freeX, y: SPREAD_H },
            autoQEnd: { x: mirrorX, y: SPREAD_H }
          };
        }

        // Torn edges are generated rather than hand-typed, so the depth
        // slider morphs the same shape instead of swapping polygons.
        function tornPolygonPoints(depth) {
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
          return pts;
        }

        function tornPolygon(depth) {
          return "polygon(" + tornPolygonPoints(depth).map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(", ") + ")";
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
            face.querySelector(".add-page-slot")?.addEventListener("pointerdown", (e) => e.stopPropagation());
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
              face.querySelector(".add-page-slot")?.addEventListener("pointerdown", (e) => e.stopPropagation());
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

        let dragFlip: any = null;
        let peelAnim: { raf: number } | null = null;
        let peelPointerEl: HTMLDivElement | null = null;
        let peelDrawRaf = 0;

        function showPeelPointer(clientX: number, clientY: number) {
          if (!peelPointerEl) {
            const el = document.createElement("div");
            el.className = "peel-pointer";
            el.innerHTML = `<span class="peel-pointer-dot"></span><span class="peel-pointer-label">Geser balik untuk melepas</span>`;
            document.body.appendChild(el);
            peelPointerEl = el;
          }
          peelPointerEl.style.transform = `translate3d(${clientX}px, ${clientY}px, 0)`;
          peelPointerEl.classList.add("show");
        }

        function hidePeelPointer() {
          if (peelPointerEl) peelPointerEl.classList.remove("show");
        }

        function cancelPeelAnimation() {
          if (peelAnim) {
            cancelAnimationFrame(peelAnim.raf);
            peelAnim = null;
          }
        }

        function peelScalar(corner: { x: number; y: number }, Q: { x: number; y: number }, qEnd: { x: number; y: number }) {
          const vx = qEnd.x - corner.x, vy = qEnd.y - corner.y;
          const len2 = vx * vx + vy * vy || 1;
          return Math.max(0, Math.min(1, ((Q.x - corner.x) * vx + (Q.y - corner.y) * vy) / len2));
        }

        function startPeelAnimation(
          spec: any,
          corner: { x: number; y: number },
          fromScalar: number,
          toScalar: number,
          duration: number,
          ease: (x: number) => number,
          onDone?: () => void
        ) {
          cancelPeelAnimation();
          const qEnd = spec.autoQEnd;
          const t0 = performance.now();
          const apply = (now: number) => {
            if (!peelAnim) return;
            const t = Math.min(1, (now - t0) / duration);
            const u = Math.max(0, Math.min(1, fromScalar + (toScalar - fromScalar) * ease(t)));
            const q = {
              x: corner.x + (qEnd.x - corner.x) * u,
              y: corner.y + (qEnd.y - corner.y) * u
            };
            drawPeelFrame(spec, corner, q);
            if (t < 1) {
              peelAnim.raf = requestAnimationFrame(apply);
            } else {
              peelAnim = null;
              if (toScalar === 0) clearCurl();
              onDone?.();
            }
          };
          peelAnim = { raf: 0 };
          peelAnim.raf = requestAnimationFrame(apply);
        }

        function applyFlipCount(nextCount: number, options: { keepCurl?: boolean } = {}) {
          const leaves = getLeaves();
          const clamped = Math.max(0, Math.min(leaves.length, Math.round(nextCount)));
          const prev = state.flippedCount;
          if (clamped === prev) return;
          cancelPeelAnimation();
          state.flippedCount = clamped;
          renderBook();
          scheduleSave();
          scheduleApiSave();
          if (!options.keepCurl && Math.abs(clamped - prev) > 1) clearCurl();
          prewarmPeelFaces();
        }

        function flipTo(nextCount: number) {
          const leaves = getLeaves();
          if (state.editingPageId) {
            showToast("Selesai edit halaman dulu sebelum membalik.");
            return;
          }
          if (dragFlip) return;
          const clamped = Math.max(0, Math.min(leaves.length, Math.round(nextCount)));
          if (clamped === state.flippedCount) return;
          const diff = clamped - state.flippedCount;
          if (Math.abs(diff) === 1) {
            const dir = diff > 0 ? "next" : "prev";
            const leafIndex = dir === "next" ? state.flippedCount : state.flippedCount - 1;
            const spec = makePeelSpec(dir, leafIndex, leaves.length);
            applyFlipCount(clamped);
            if (spec) {
              startPeelAnimation(spec, spec.autoCorner, 0, 1, 760, EASE_FLIP, () => {
                clearCurl();
                prewarmPeelFaces();
              });
            } else {
              clearCurl();
            }
          } else {
            applyFlipCount(clamped);
            clearCurl();
          }
        }

        function startFlipDrag(e: PointerEvent, dir: "next" | "prev", leafIndex: number) {
          e.preventDefault();
          e.stopPropagation();
          if (state.editingPageId || dragFlip || peelAnim) return;
          if (dir === "next" && state.flippedCount !== leafIndex) return;
          if (dir === "prev" && state.flippedCount !== leafIndex + 1) return;

          const leaves = getLeaves();
          const leaf = leaves[leafIndex];
          if (!leaf) return;
          const spec = makePeelSpec(dir, leafIndex, leaves.length);
          if (!spec) return;

          const bookEl0 = document.getElementById("book");
          if (!bookEl0) return;
          syncCurlCanvasTransform();
          const rectPx = bookEl0.getBoundingClientRect();
          if (rectPx.width < 10) return;
          const layoutScale = Math.max(0.0001, rectPx.width / SPREAD_W);
          const toSpread = (cx: number, cy: number) => ({
            x: (cx - rectPx.left) / layoutScale,
            y: (cy - rectPx.top) / layoutScale
          });
          const cornerTop = Math.max(48, Math.min(SPREAD_H - 48, (e.clientY - rectPx.top) / layoutScale));
          const corner = { x: dir === "next" ? SPREAD_W : 0, y: cornerTop };
          let lastClientX = e.clientX, lastClientY = e.clientY;
          let lastQ = toSpread(e.clientX, e.clientY);
          let armed = false;
          let holdTimer: ReturnType<typeof setTimeout> | null = null;
          const targetEl = bookEl0.querySelector(".face") ? (bookEl0 as HTMLElement) : null;

          dragFlip = { dir, leafIndex, targetEl, cornerTop, isHardcover: leaf.isHardcover, spec };

          const armPeel = () => {
            if (armed || !dragFlip) return;
            armed = true;
            clearCurl();
            drawPeelFrame(spec, corner, lastQ);
          };

          const onMove = (ev: PointerEvent) => {
            if (!dragFlip) return;
            ev.preventDefault();
            lastClientX = ev.clientX;
            lastClientY = ev.clientY;
            lastQ = toSpread(ev.clientX, ev.clientY);
            if (armed) drawPeelFrame(spec, corner, lastQ);
            showPeelPointer(ev.clientX, ev.clientY);
          };

          const cleanup = () => {
            if (holdTimer) {
              clearTimeout(holdTimer);
              holdTimer = null;
            }
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            dragFlip = null;
            hidePeelPointer();
          };

          const commitDrag = (ev: PointerEvent) => {
            const Q = toSpread(ev.clientX, ev.clientY);
            const clampedQ = clampToSpineAnchors(corner, Q);
            const reach = dir === "next"
              ? (SPREAD_W - clampedQ.x) / SPREAD_W
              : clampedQ.x / SPREAD_W;
            const willFlip = armed && reach > 0.16;
            if (willFlip) {
              const nextCount = dir === "next" ? leafIndex + 1 : leafIndex;
              applyFlipCount(nextCount, { keepCurl: true });
              const current = peelScalar(corner, clampedQ, spec.autoQEnd);
              startPeelAnimation(spec, corner, current, 1, 620, EASE_FLIP, () => {
                clearCurl();
                prewarmPeelFaces();
              });
            } else {
              const current = peelScalar(corner, clampedQ, spec.autoQEnd);
              if (armed && current > 0.002) {
                startPeelAnimation(spec, corner, current, 0, 520, EASE_SPRING, () => clearCurl());
              } else {
                cancelPeelAnimation();
                clearCurl();
              }
            }
          };

          function onUp(ev: PointerEvent) {
            if (!dragFlip) return;
            const wasArmed = armed;
            if (wasArmed) {
              commitDrag(ev);
            } else {
              cancelPeelAnimation();
              clearCurl();
            }
            cleanup();
          }

          window.addEventListener("pointermove", onMove, { passive: false });
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);

          holdTimer = setTimeout(() => {
            holdTimer = null;
            if (!dragFlip) return;
            armPeel();
            showPeelPointer(lastClientX, lastClientY);
          }, 110);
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
            document.querySelectorAll(".tuck-glow").forEach((n) => n.classList.remove("tuck-glow"));
            document.querySelectorAll(".tuck-badge.show").forEach((n) => n.classList.remove("show"));
          }, 2400);
        }

        function updateBookCentering() {
          // Keep book classes in sync after structural changes
          updateBookClasses();
          prewarmPeelFaces();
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
          const nextInv = 1 / applied;
          if (Math.abs(nextInv - layoutInv) > 0.002) {
            layoutInv = nextInv;
            schedulePrewarmFaces();
          }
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

  
