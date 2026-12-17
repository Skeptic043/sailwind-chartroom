// The "oil" artwork appearance: Custom Paintings' Oil filter at its default strength, on RGBA pixels with their
// alpha kept. Chartroom at Sea's OilPaint.cs is the same filter, so a picture looks alike in both apps.
export const OIL_STRENGTH = 0.5;

// A Kuwahara filter: each pixel takes the average colour of whichever of its four neighbouring squares is the most
// even, which flattens texture into brush patches while keeping edges; then a warm, faded tone and a faint canvas
// weave. Summed-area tables make each square's sums four lookups. Changes `data` in place.
export function oilPaint(data, width, height, amount = OIL_STRENGTH) {
  if (!(amount > 0) || width <= 0 || height <= 0) return data;
  const radius = Math.max(1, Math.round((2 + 12 * amount) * Math.max(width, height) / 1024));
  const stride = width + 1;
  const size = stride * (height + 1);
  const sumR = new Float64Array(size), sumG = new Float64Array(size), sumB = new Float64Array(size);
  const sumL = new Float64Array(size), sumL2 = new Float64Array(size);
  for (let y = 0; y < height; y++) {
    let rowR = 0, rowG = 0, rowB = 0, rowL = 0, rowL2 = 0;
    const above = y * stride, here = (y + 1) * stride;
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], l = (r * 77 + g * 150 + b * 29) >> 8;
      rowR += r; rowG += g; rowB += b; rowL += l; rowL2 += l * l;
      sumR[here + x + 1] = sumR[above + x + 1] + rowR;
      sumG[here + x + 1] = sumG[above + x + 1] + rowG;
      sumB[here + x + 1] = sumB[above + x + 1] + rowB;
      sumL[here + x + 1] = sumL[above + x + 1] + rowL;
      sumL2[here + x + 1] = sumL2[above + x + 1] + rowL2;
    }
  }
  const area = (sums, a, b, c, d) => sums[d] - sums[b] - sums[c] + sums[a];
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius), bottom = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius), right = Math.min(width - 1, x + radius);
      let best = Infinity, bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
      for (let q = 0; q < 4; q++) {
        const x0 = (q & 1) === 0 ? left : x, x1 = (q & 1) === 0 ? x : right;
        const y0 = (q & 2) === 0 ? top : y, y1 = (q & 2) === 0 ? y : bottom;
        const a = y0 * stride + x0, b = y0 * stride + x1 + 1, c = (y1 + 1) * stride + x0, d = (y1 + 1) * stride + x1 + 1;
        const n = (x1 - x0 + 1) * (y1 - y0 + 1);
        const mean = area(sumL, a, b, c, d) / n;
        const variance = area(sumL2, a, b, c, d) / n - mean * mean;
        if (variance < best) { best = variance; bx0 = x0; bx1 = x1; by0 = y0; by1 = y1; }
      }
      const a = by0 * stride + bx0, b = by0 * stride + bx1 + 1, c = (by1 + 1) * stride + bx0, d = (by1 + 1) * stride + bx1 + 1;
      const count = (bx1 - bx0 + 1) * (by1 - by0 + 1);
      const o = (y * width + x) * 4;
      data[o] = Math.trunc(area(sumR, a, b, c, d) / count);
      data[o + 1] = Math.trunc(area(sumG, a, b, c, d) / count);
      data[o + 2] = Math.trunc(area(sumB, a, b, c, d) / count);
    }
  }
  grade(data, width, height, 0.35 * amount, 0.15 * amount, 0.05 * amount);
  return data;
}

// Warmth tints towards sepia, fade lowers contrast and saturation with lifted shadows, and weave presses in a
// canvas pattern.
function grade(data, width, height, warmth, fade, weave) {
  // About 300 canvas threads along the longer side.
  const thread = 2 * Math.PI / Math.max(2, Math.max(width, height) / 300);
  const byte = (value) => value <= 0 ? 0 : value >= 255 ? 255 : Math.trunc(value + 0.5);
  for (let y = 0; y < height; y++) {
    const weaveY = Math.sin(y * thread);
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];
      const gray = r * 0.299 + g * 0.587 + b * 0.114;
      const tint = 0.45 * warmth;
      r += (Math.min(255, gray * 1.12) - r) * tint;
      g += (gray * 0.98 - g) * tint;
      b += (gray * 0.78 - b) * tint;
      const flat = 0.25 * fade;
      r += (gray - r) * flat;
      g += (gray - g) * flat;
      b += (gray - b) * flat;
      r = r * (1 - 0.18 * fade) + 34 * fade;
      g = g * (1 - 0.18 * fade) + 26 * fade;
      b = b * (1 - 0.18 * fade) + 14 * fade;
      let shade = 1;
      if (weave > 0) {
        let hash = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
        hash = (hash ^ (hash >>> 13)) >>> 0;
        hash = Math.imul(hash, 0x5bd1e995) >>> 0;
        const grain = (hash & 0xff) / 127.5 - 1;
        shade *= 1 + weave * (0.6 * Math.sin(x * thread) * weaveY + 0.4 * grain);
      }
      data[i] = byte(r * shade);
      data[i + 1] = byte(g * shade);
      data[i + 2] = byte(b * shade);
    }
  }
}
