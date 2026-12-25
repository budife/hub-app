export type CurlDir = 1 | -1;
export type CurlMode = "top-corner" | "bottom-corner" | "edge-mid";

// Bleed around the 820x540 spread so a lifted flap (and its shadow) can draw
// past the book's top/bottom/left/right edges without being clipped by the
// canvas bitmap bounds.
export const CURL_PAD = 120;

export interface Point {
  x: number;
  y: number;
}

export interface CurlState {
  active: boolean;
  dragging: boolean;
  hasMoved: boolean;
  animating: boolean;
  mode: CurlMode;
  dir: CurlDir;
  cornerX: number;
  cornerY: number;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  targetX: number;
  targetY: number;
  completeFlip: boolean;
  targetSpread: number;
  /** Fixed lift depth for the dual-edge mode; defaults to the small drag lift. */
  progress?: number;
  /** True when the sheet is being folded forward (not rolled back). */
  forward?: boolean;
  edgeLift?: number;
}

export interface RenderCurlParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  curl: CurlState;
  underFace: HTMLCanvasElement;
  currentFace: HTMLCanvasElement;
  backFace: HTMLCanvasElement;
  /** Pixel-space transform the canvas is drawn in (usually curl DPR). */
  baseTransform?: { a: number; b: number; c: number; d: number; e: number; f: number };
}

function clampToCircle(px: number, py: number, cx: number, cy: number, r: number): Point {
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  if (d > r && d > 0.0001) {
    return { x: cx + (dx / d) * r, y: cy + (dy / d) * r };
  }
  return { x: px, y: py };
}

function clipPolygon(poly: Point[], mid: Point, n: Point, keepPositive: boolean): Point[] {
  const out: Point[] = [];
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

function reflectPoint(P: Point, mid: Point, n: Point): Point {
  const d = (P.x - mid.x) * n.x + (P.y - mid.y) * n.y;
  return { x: P.x - 2 * d * n.x, y: P.y - 2 * d * n.y };
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: Point[]): void {
  if (!poly.length) return;
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
}

export function clampFoldToSpineAnchors(
  orig: Point,
  grab: Point,
  dir: CurlDir,
  width: number,
  height: number
): Point {
  const halfW = width / 2;
  const diagRadius = Math.hypot(halfW, height);
  const topAnchor: Point = { x: halfW, y: 0 };
  const botAnchor: Point = { x: halfW, y: height };
  const rTop = Math.hypot(orig.x - topAnchor.x, orig.y - topAnchor.y);
  const rBot = Math.hypot(orig.x - botAnchor.x, orig.y - botAnchor.y);

  let clamped: Point = { x: grab.x, y: grab.y };
  for (let i = 0; i < 3; i++) {
    clamped = clampToCircle(clamped.x, clamped.y, topAnchor.x, topAnchor.y, Math.min(rTop, diagRadius));
    clamped = clampToCircle(clamped.x, clamped.y, botAnchor.x, botAnchor.y, Math.min(rBot, diagRadius));
  }

  clamped.x = dir === 1 ? Math.min(orig.x, clamped.x) : Math.max(orig.x, clamped.x);
  return clamped;
}

/**
 * Reset the 2D state (transform, clip, alpha, composite, shadow, filter)
 * before a new frame. `ctx.reset()` is the only way to clear an unbalanced
 * clip; older engines fall back to restoring the captured transform.
 */
function resetCanvas2D(
  ctx: CanvasRenderingContext2D,
  baseTransform?: { a: number; b: number; c: number; d: number; e: number; f: number }
): void {
  const maybeReset = ctx as CanvasRenderingContext2D & { reset?: () => void };
  // Reset to identity first, then restore the caller's known base. Capturing
  // the current transform would preserve a transform leaked by a previous
  // frame.
  if (typeof maybeReset.reset === "function") maybeReset.reset();
  else ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.filter = "none";
  if (baseTransform) ctx.setTransform(baseTransform.a, baseTransform.b, baseTransform.c, baseTransform.d, baseTransform.e, baseTransform.f);
}

export function renderPageCurl({
  ctx,
  width: W,
  height: H,
  curl,
  underFace,
  currentFace,
  backFace,
  baseTransform
}: RenderCurlParams): void {
  const PAD = CURL_PAD;
  // Always start from a clean transform/clip/composite state. A leaked scale
  // or clip from the previous frame would skew the underFace/currentFace
  // planes and make the page look mirrored at the end of the flip.
  resetCanvas2D(ctx, baseTransform);
  ctx.clearRect(0, 0, W + PAD * 2, H + PAD * 2);
  if (!curl.active) return;

  ctx.save();
  ctx.translate(PAD, PAD);

  const dir = curl.dir;
  const halfW = W / 2;
  const pagePoly: Point[] =
    dir === 1
      ? [{ x: halfW, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: halfW, y: H }]
      : [{ x: 0, y: 0 }, { x: halfW, y: 0 }, { x: halfW, y: H }, { x: 0, y: H }];
  const mode: CurlMode =
    curl.mode ?? (curl.cornerY <= 0 ? "top-corner" : curl.cornerY >= H ? "bottom-corner" : "edge-mid");
  // A flip reveals the page underneath once the lifted sheet is mostly
  // gone. Without this the old page keeps its flat silhouette across the
  // spread and looks stuck behind the flap at progress > 0.7. The final
  // frame is painted before the DOM is committed and the canvas cleared.
  const progress = typeof curl.progress === "number" ? Math.max(0, Math.min(1, curl.progress)) : 0;
  const revealing = Boolean((curl.animating || curl.completeFlip) && progress > 0.7);

  if (mode === "edge-mid") {
    const pullX = Math.max(0, Math.min(W, dir === 1 ? W - curl.grabX : curl.grabX));
    if (pullX < 1.5) {
      ctx.restore();
      return;
    }

    const curlAmount = Math.min(1, Math.max(0, pullX / 90));
    const liftCap = curl.edgeLift ?? 96;
    // During a drag the cap stays small (96) so only a narrow fore-edge band
    // lifts. The animation can raise the cap toward the spread width to fold
    // the whole page onto the spine as the turn completes.
    const liftX = Math.min(liftCap, pullX);
    (window as any).__lastLiftX = liftX;
    (window as any).__lastPullX = pullX;
    (window as any).__lastMode = curl.mode;
    (window as any).__lastCanvasId = ctx.canvas.id;
    const grabY = Math.max(0, Math.min(H, curl.grabY));
    const grabBias = (grabY / H - 0.5) * 2; // -1 top, +1 bottom
    const shear = grabBias * liftX * 0.55;
    const foldTopX = dir === 1 ? W - liftX : liftX;
    const margin = Math.min(liftX * 0.15, 48);
    const minFold = dir === 1 ? halfW + margin : margin;
    const maxFold = dir === 1 ? W - margin : halfW - margin;
    const foldBotX = Math.max(minFold, Math.min(maxFold, foldTopX + shear));
    const foldMid: Point = { x: (foldTopX + foldBotX) * 0.5, y: H / 2 };
    const creaseDX = foldBotX - foldTopX;
    const creaseLen = Math.hypot(creaseDX, H) || 1;
    let n: Point = { x: H / creaseLen, y: -creaseDX / creaseLen };
    if (dir === -1) {
      n = { x: -n.x, y: -n.y };
    }
    const peeled = clipPolygon(pagePoly, foldMid, n, true);
    const folded = peeled.map((p) => reflectPoint(p, foldMid, n));

    if (peeled.length < 3) {
      ctx.restore();
      return;
    }

    // Page stays flat except for the fore-edge band, which folds back toward
    // the spine as one continuous strip. Both the top and bottom corners move
    // with it, so a mid-edge grab lifts both ends symmetrically.
    ctx.save();
    tracePoly(ctx, pagePoly);
    ctx.clip();
    ctx.drawImage(currentFace, 0, 0, currentFace.width, currentFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
    ctx.restore();

    ctx.save();
    tracePoly(ctx, peeled);
    ctx.clip();
    ctx.drawImage(underFace, 0, 0, underFace.width, underFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
    const peelGrad = ctx.createLinearGradient(foldMid.x, 0, dir === 1 ? W : 0, 0);
    peelGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.16 * curlAmount).toFixed(3)})`);
    peelGrad.addColorStop(0.35, `rgba(15, 23, 42, ${(0.07 * curlAmount).toFixed(3)})`);
    peelGrad.addColorStop(0.50, `rgba(15, 23, 42, ${(0.02 * curlAmount).toFixed(3)})`);
    peelGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = peelGrad;
    ctx.fillRect(0, 0, W, H);
    // Underface lighting simulates reading from the back: brighter near the fold.
    const underGrad = ctx.createLinearGradient(foldMid.x, 0, dir === 1 ? W : 0, 0);
    underGrad.addColorStop(0, `rgba(18, 28, 42, ${(0.03 * curlAmount).toFixed(3)})`);
    underGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = underGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    if (revealing) {
      // The sheet is mostly folded away: paint the page underneath across
      // the whole lifting side, then keep the front only in the band still
      // curling. This prevents the old page silhouette hanging over the new
      // page when progress passes 0.7.
      ctx.save();
      tracePoly(ctx, pagePoly);
      ctx.clip();
      ctx.drawImage(underFace, 0, 0, underFace.width, underFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
      ctx.restore();
      if (peeled.length >= 3) {
        ctx.save();
        tracePoly(ctx, peeled);
        ctx.clip();
        ctx.drawImage(currentFace, 0, 0, currentFace.width, currentFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
        ctx.restore();
      }
    }

    if (folded.length >= 3) {
      ctx.save();
      ctx.shadowColor = `rgba(15, 23, 42, ${(0.2 * curlAmount).toFixed(3)})`;
      ctx.shadowBlur = Math.min(8, 4 + liftX * 0.06) * curlAmount;
      ctx.shadowOffsetX = (dir === 1 ? -1 : 1) * 3 * curlAmount;
      ctx.shadowOffsetY = 4 * curlAmount;

      tracePoly(ctx, folded);
      ctx.fillStyle = "#faf6ee";
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      const flapInner = dir === 1 ? foldMid.x - Math.min(140, liftX * 1.3) : foldMid.x + Math.min(140, liftX * 1.3);
      const flapGrad = ctx.createLinearGradient(foldMid.x, 0, flapInner, 0);
      flapGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.10 * curlAmount).toFixed(3)})`);
      flapGrad.addColorStop(0.15, `rgba(15, 23, 42, ${(0.20 * curlAmount).toFixed(3)})`);
      flapGrad.addColorStop(0.34, `rgba(255, 255, 255, ${(0.40 * curlAmount).toFixed(3)})`);
      flapGrad.addColorStop(0.48, `rgba(255, 255, 255, ${(0.14 * curlAmount).toFixed(3)})`);
      flapGrad.addColorStop(0.65, `rgba(255, 255, 255, ${(0.06 * curlAmount).toFixed(3)})`);
      flapGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.05 * curlAmount).toFixed(3)})`);
      ctx.fillStyle = flapGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      const d0 = foldMid.x * n.x + foldMid.y * n.y;
      const rA = 1 - 2 * n.x * n.x;
      const rB = -2 * n.x * n.y;
      const rD = 1 - 2 * n.y * n.y;
      const rE = 2 * d0 * n.x;
      const rF = 2 * d0 * n.y;

      ctx.save();
      ctx.globalAlpha = 0.98;
      // Pure reflection (det = -1). The page is translated to the lifting
      // side first; drawImage maps the full face canvas onto that half so
      // underFace/currentFace/backFace share one coordinate frame.
      ctx.transform(rA, rB, rB, rD, rE, rF);
      ctx.translate(dir === 1 ? halfW : 0, 0);
      ctx.drawImage(backFace, 0, 0, backFace.width, backFace.height, halfW, 0, halfW, H);
      ctx.restore();

      tracePoly(ctx, folded);
      ctx.strokeStyle = `rgba(15, 23, 42, ${(0.12 * curlAmount).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // The crease runs between the fore-edge at top and bottom; clip it so
      // the padded bleed margin never draws past the book.
      ctx.save();
      tracePoly(ctx, pagePoly);
      ctx.clip();
      const creaseUX = creaseDX / creaseLen;
      const creaseUY = H / creaseLen;
      ctx.beginPath();
      ctx.moveTo(foldMid.x - creaseUX * 1000, foldMid.y - creaseUY * 1000);
      ctx.lineTo(foldMid.x + creaseUX * 1000, foldMid.y + creaseUY * 1000);
      ctx.strokeStyle = `rgba(15, 23, 42, ${(0.1 * curlAmount).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      // Rim highlight on the folded edge
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.12 * curlAmount).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      tracePoly(ctx, folded);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  const orig: Point = { x: curl.cornerX, y: curl.cornerY };
  const clamped = clampFoldToSpineAnchors(orig, { x: curl.grabX, y: curl.grabY }, dir, W, H);

  const dist = Math.hypot(clamped.x - orig.x, clamped.y - orig.y);
  if (dist < 1.5) {
    ctx.restore();
    return;
  }

  const curlAmount = Math.min(1, Math.max(0, dist / 90));
  const mid: Point = { x: (orig.x + clamped.x) * 0.5, y: (orig.y + clamped.y) * 0.5 };
  const nxRaw = orig.x - clamped.x;
  const nyRaw = orig.y - clamped.y;
  const nLen = Math.hypot(nxRaw, nyRaw) || 1;
  const n: Point = { x: nxRaw / nLen, y: nyRaw / nLen };

  const peeled = clipPolygon(pagePoly, mid, n, true);
  const flat = clipPolygon(pagePoly, mid, n, false);
  const folded = peeled.map((p) => reflectPoint(p, mid, n));

  if (peeled.length >= 3) {
    ctx.save();
    tracePoly(ctx, peeled);
    ctx.clip();
    ctx.drawImage(underFace, 0, 0, underFace.width, underFace.height, dir === 1 ? halfW : 0, 0, halfW, H);

    const shadowGrad = ctx.createLinearGradient(
      mid.x,
      mid.y,
      mid.x + n.x * Math.min(130, dist * 0.6),
      mid.y + n.y * Math.min(130, dist * 0.6)
    );
    shadowGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.22 * curlAmount).toFixed(3)})`);
    shadowGrad.addColorStop(0.55, `rgba(15, 23, 42, ${(0.07 * curlAmount).toFixed(3)})`);
    shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (flat.length >= 3) {
    ctx.save();
    tracePoly(ctx, flat);
    ctx.clip();
    ctx.drawImage(currentFace, 0, 0, currentFace.width, currentFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
    ctx.restore();
  }

  if (revealing) {
    // Same rule as the edge mode: once the sheet is mostly folded, show the
    // page underneath everywhere except the corner that is still curling.
    ctx.save();
    tracePoly(ctx, pagePoly);
    ctx.clip();
    ctx.drawImage(underFace, 0, 0, underFace.width, underFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
    ctx.restore();
    if (peeled.length >= 3) {
      ctx.save();
      tracePoly(ctx, peeled);
      ctx.clip();
      ctx.drawImage(currentFace, 0, 0, currentFace.width, currentFace.height, dir === 1 ? halfW : 0, 0, halfW, H);
      ctx.restore();
    }
  }

  if (folded.length >= 3) {
    ctx.save();
    // Canvas shadow blur is the most expensive per-frame op (it rasterizes a
    // blurred copy of the flap every frame). Keep it short and faint.
    ctx.shadowColor = `rgba(15, 23, 42, ${(0.18 * curlAmount).toFixed(3)})`;
    ctx.shadowBlur = Math.min(8, 4 + dist * 0.025) * curlAmount;
    ctx.shadowOffsetX = -n.x * 5 * curlAmount;
    ctx.shadowOffsetY = 5 * curlAmount;

    tracePoly(ctx, folded);
    ctx.fillStyle = '#faf6ee';
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    const d0 = mid.x * n.x + mid.y * n.y;
    const rA = 1 - 2 * n.x * n.x;
    const rB = -2 * n.x * n.y;
    const rD = 1 - 2 * n.y * n.y;
    const rE = 2 * d0 * n.x;
    const rF = 2 * d0 * n.y;

    ctx.save();
    ctx.globalAlpha = 0.98;
    ctx.transform(rA, rB, rB, rD, rE, rF);
    ctx.translate(dir === 1 ? halfW : 0, 0);
    ctx.drawImage(backFace, 0, 0, backFace.width, backFace.height, halfW, 0, halfW, H);
    ctx.restore();

    const backGrad = ctx.createLinearGradient(
      mid.x,
      mid.y,
      mid.x - n.x * Math.min(230, Math.max(90, dist * 0.8)),
      mid.y - n.y * Math.min(230, Math.max(90, dist * 0.8))
    );
    backGrad.addColorStop(0, `rgba(15, 23, 42, ${(0.10 * curlAmount).toFixed(3)})`);
    backGrad.addColorStop(0.12, `rgba(15, 23, 42, ${(0.20 * curlAmount).toFixed(3)})`);
    backGrad.addColorStop(0.28, `rgba(255, 255, 255, ${(0.50 * curlAmount).toFixed(3)})`);
    backGrad.addColorStop(0.48, `rgba(255, 255, 255, ${(0.07 * curlAmount).toFixed(3)})`);
    backGrad.addColorStop(0.75, `rgba(15, 23, 42, ${(0.04 * curlAmount).toFixed(3)})`);
    backGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.02 * curlAmount).toFixed(3)})`);
    ctx.fillStyle = backGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    tracePoly(ctx, folded);
    ctx.strokeStyle = `rgba(15, 23, 42, ${(0.12 * curlAmount).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // The crease guide is 2000px long; clip it to the spread so the bleed
    // margin added for the lifted flap never shows a stray line past the book.
    ctx.save();
    tracePoly(ctx, pagePoly);
    ctx.clip();
    const creaseX = -n.y;
    const creaseY = n.x;
    ctx.beginPath();
    ctx.moveTo(mid.x - creaseX * 1000, mid.y - creaseY * 1000);
    ctx.lineTo(mid.x + creaseX * 1000, mid.y + creaseY * 1000);
    ctx.strokeStyle = `rgba(15, 23, 42, ${(0.10 * curlAmount).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    // Rim highlight on the folded edge
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.12 * curlAmount).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    tracePoly(ctx, folded);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  ctx.restore();
}