// Stroke IDs are part of the chart format. Keep names and recipes in step with At Sea.
export const groups = {
  "Ink": {
    "fine": "Fine liner",
    "fountain": "Fountain pen",
    "calligraphy": "Calligraphy",
    "highlighter": "Highlighter"
  },
  "Pencil": {
    "mechanical": "Mechanical",
    "sketch": "Hard sketch",
    "graphite": "Soft graphite",
    "charcoal": "Charcoal"
  },
  "Paint": {
    "round": "Round",
    "flat": "Flat",
    "bristle": "Dry bristle",
    "dry-ink": "Dry ink"
  },
  "Texture": {
    "stipple": "Stippling",
    "sponge": "Sponge",
    "splatter": "Splatter",
    "rake": "Rough rake"
  }
};
export const brushes = Object.assign({}, ...Object.values(groups));
export const isBrush = id => typeof id === "string" && Object.hasOwn(brushes, id);

// Strands, half width, separation, lateral jitter, grain, opacity.
const ribbons = {
  "fountain": [1, 0.48, 0, 0, 0.035, 1],
  "calligraphy": [1, 0.56, 0, 0, 0, 1],
  "mechanical": [1, 0.14, 0, 0.04, 0.12, 0.73],
  "sketch": [3, 0.087, 0.145, 0.13, 0.57, 0.68],
  "graphite": [6, 0.12, 0.15, 0.17, 0.55, 0.65],
  "flat": [1, 0.55, 0, 0, 0.06, 0.92],
  "rake": [4, 0.052, 0.29, 0.05, 0.38, 0.95]
};

// Draw the original monochrome tips as alpha masks. Spacing is a fraction of
// the nominal diameter. Rotation and opacity are Chartroom brush settings.
const tips = {
  "dry-ink": { file: "bristles_compact_mini", spacing: 0.075, opacity: 0.88, rotate: false },
  "charcoal": { file: "chalk", spacing: 0.13, opacity: 0.64, rotate: true },
  "bristle": { file: "bristle", spacing: 0.085, opacity: 0.87, rotate: false },
  "stipple": { file: "bristles_circle_medium", spacing: 0.35, opacity: 1, rotate: true },
  "sponge": { file: "chalk_sparse", spacing: 0.24, opacity: 0.85, rotate: true },
  "splatter": { file: "splat_dots", spacing: 0.72, opacity: 1, rotate: true }
};

export async function loadTips() {
  await Promise.all(Object.values(tips).map(async tip => {
    const image = new Image();
    image.src = new URL("../assets/sailwind/deevad-" + tip.file + ".png", import.meta.url);
    await image.decode();
    const mask = document.createElement("canvas");
    mask.width = image.width;
    mask.height = image.height;
    const c = mask.getContext("2d");
    c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, mask.width, mask.height);
    for (let i = 0; i < pixels.data.length; i += 4) pixels.data[i+3] = 255-pixels.data[i];
    c.putImageData(pixels, 0, 0);
    c.globalCompositeOperation = "source-in";
    tip.mask = mask;
  }));
}

function pressureScale(s, index, t = 0) {
  const pr = s.pressures;
  if (!pr?.length) return 1;
  const a = pr[Math.max(0, Math.min(pr.length - 1, index))];
  const b = pr[Math.max(0, Math.min(pr.length - 1, index + (t > 0 ? 1 : 0)))];
  const p = Math.max(0.05, Math.min(1, a + (b - a) * t));
  return 0.25 + 0.95 * p;
}

function stampStroke(ctx, s, origin, zoom, width, tip) {
  if (!tip.mask) return;
  const mask = tip.mask;
  if (tip.color !== s.color) {
    const c = mask.getContext("2d");
    c.fillStyle = s.color;
    c.fillRect(0, 0, mask.width, mask.height);
    tip.color = s.color;
  }
  ctx.globalAlpha = s.opacity/100 * tip.opacity;
  ctx.imageSmoothingQuality = "medium";
  let seed = 17;
  const ratio = mask.height/mask.width;
  function stamp(x, y, scale) {
    const w = width * scale, h = w * ratio;
    ctx.save();
    ctx.translate(origin.x+x*zoom, origin.y-y*zoom);
    if (tip.rotate) ctx.rotate((seed = seed*16807%2147483647)/2147483647 * Math.PI*2);
    ctx.drawImage(mask, -w/2, -h/2, w, h);
    ctx.restore();
  }
  const p = s.points, spacing = Math.max(.4, s.width*tip.spacing);
  stamp(p[0], p[1], pressureScale(s, 0));
  let next = spacing;
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i]-p[i-2], dy = p[i+1]-p[i-1], length = Math.hypot(dx,dy)*s.baseZoom;
    for (; next <= length; next += Math.max(spacing, length/128)) {
      const frac = next / length;
      stamp(p[i-2]+dx*frac, p[i-1]+dy*frac, pressureScale(s, i/2 - 1, frac));
    }
    next -= length;
  }
}

export function paintBrush(ctx, s, origin, zoom, width) {
  const id = s.brush, p = s.points;
  if (tips[id]) return stampStroke(ctx,s,origin,zoom,width,tips[id]);
  ctx.globalAlpha = s.opacity/100 * (id === "highlighter" ? .32 : 1);
  ctx.fillStyle = ctx.strokeStyle = s.color;
  const line = width*(id === "fine" ? .38 : id === "highlighter" ? 1.35 : 1);
  if (p.length === 2) {
    const line0 = line * pressureScale(s, 0);
    const x = origin.x+p[0]*zoom, y = origin.y-p[1]*zoom;
    ctx.translate(x,y);
    if (id === "calligraphy") ctx.rotate(-.64);
    if (id === "flat" || id === "highlighter" || id === "calligraphy") {
      ctx.fillRect(-line0/2,-line0*.19,line0,line0*.38);
    } else {
      ctx.beginPath();
      ctx.arc(0,0,Math.max(.5,line0*(id === "mechanical" ? .14 : .5)),0,2*Math.PI);
      ctx.fill();
    }
    return;
  }
  if (id === "round" || id === "fine" || id === "highlighter") {
    if (s.pressures?.length * 2 === p.length && id !== "highlighter") {
      for (let i = 2; i < p.length; i += 2) {
        const x0 = origin.x+p[i-2]*zoom, y0 = origin.y-p[i-1]*zoom;
        const x1 = origin.x+p[i]*zoom, y1 = origin.y-p[i+1]*zoom;
        const r0 = line * pressureScale(s, i/2 - 1) / 2;
        const r1 = line * pressureScale(s, i/2) / 2;
        const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
        if (len > 0.001) {
          const nx = -dy / len, ny = dx / len;
          ctx.beginPath();
          ctx.moveTo(x0 - nx * r0, y0 - ny * r0);
          ctx.lineTo(x0 + nx * r0, y0 + ny * r0);
          ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
          ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x0, y0, r0, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(origin.x+p.at(-2)*zoom, origin.y-p.at(-1)*zoom, line * pressureScale(s, p.length/2 - 1) / 2, 0, 2 * Math.PI);
      ctx.fill();
      return;
    }
    ctx.lineCap = id === "highlighter" ? "square" : "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = line;
    ctx.beginPath();
    for (let i = 0; i < p.length; i += 2) ctx.lineTo(origin.x+p[i]*zoom, origin.y-p[i+1]*zoom);
    ctx.stroke();
    return;
  }
  const [count, radius, pitch, jitter, grain, opacity] = ribbons[id];
  const prevX = [], prevY = [];
  let seed = 17, distance = 0;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const taper = id === "fountain" || id === "sketch" || id === "graphite" || id === "rake";
  let total = 0;
  if (taper) for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1])*s.baseZoom;
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i]-p[i-2], dy = p[i+1]-p[i-1];
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const pixels = len*s.baseZoom;
    const steps = grain || jitter ? Math.min(64, Math.ceil(pixels/2)) : 1;
    for (let j = distance ? 1 : 0; j <= steps; j++) {
      const x = origin.x+(p[i-2]+dx*j/steps)*zoom, y = origin.y-(p[i-1]+dy*j/steps)*zoom;
      const nx = dy/len, ny = dx/len;
      const nib = id === "calligraphy" ? .88 : id === "flat" ? .24 : 0;
      const ax = (nx*(1-nib)+nib*.8)*width, ay = (ny*(1-nib)-nib*.6)*width;
      const angle = Math.abs(.8*nx-.6*ny);
      const frac = j / steps;
      const stylus = pressureScale(s, i/2 - 1, frac);
      const at = distance+pixels*frac;
      const fade = taper ? .15+.85*Math.min(1, at/s.width, Math.max(0,total-at)/(2*s.width)) : 1;
      const pressure = id === "fountain" ? .36+.72*angle : id === "flat" ? .87+.29*angle : 1;
      for (let k = 0; k < count; k++) {
        const offset = (k-(count-1)/2)*pitch + (noise()-.5)*jitter;
        const r = radius*pressure*stylus*(1-grain*noise())*fade;
        const a = offset-r, b = offset+r;
        if (distance || j) {
          ctx.globalAlpha = s.opacity/100*opacity*(1-grain*noise());
          ctx.beginPath();
          ctx.moveTo(prevX[k],prevY[k]); ctx.lineTo(prevX[k+count],prevY[k+count]);
          ctx.lineTo(x+ax*b,y+ay*b); ctx.lineTo(x+ax*a,y+ay*a);
          ctx.closePath(); ctx.fill();
        }
        prevX[k] = x+ax*a; prevY[k] = y+ay*a;
        prevX[k+count] = x+ax*b; prevY[k+count] = y+ay*b;
      }
    }
    distance += pixels;
  }
}
