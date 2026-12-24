export type Landing = {
  positions: Float32Array;
  colors: Uint8Array;
};

// Paint only the visible ink. The chapter remains in its live layout
// behind the cover, so the same measurements work after wrapping or a resize.
export function sampleCatalogue(viewport: DOMRect, count: number): Landing {
  const surface = document.createElement("canvas");
  const ratio = Math.min(1.6, 1760 / viewport.width, 1200 / viewport.height);
  const width = surface.width = Math.ceil(viewport.width * ratio);
  const height = surface.height = Math.ceil(viewport.height * ratio);
  const ctx = surface.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(ratio, ratio);
  ctx.translate(-viewport.left, -viewport.top);
  const visible = (b: DOMRect) => b.width > 0 && b.height > 0 && b.bottom > viewport.top
    && b.top < viewport.bottom && b.right > 0 && b.left < viewport.width;
  const content = document.querySelector("#ink-content > main") ?? document.querySelector("#ink-content")!;
  for (const image of content.querySelectorAll("img")) {
    const b = image.getBoundingClientRect();
    if (!visible(b) || !image.naturalWidth || !image.naturalHeight) continue;
    if (new URL(image.currentSrc || image.src).origin !== location.origin) continue;
    const style = getComputedStyle(image);
    if (style.visibility === "hidden" || style.opacity === "0") continue;
    const cover = style.objectFit === "cover";
    const zoom = Math.max(b.width / image.naturalWidth, b.height / image.naturalHeight);
    const w = cover ? b.width / zoom : image.naturalWidth;
    const h = cover ? b.height / zoom : image.naturalHeight;
    ctx.save();
    const radius = style.borderRadius.includes("%") ? b.width / 2 : parseFloat(style.borderRadius);
    if (radius && ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(b.left, b.top, b.width, b.height, radius);
      ctx.clip();
    }
    ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) / 2, w, h, b.left, b.top, b.width, b.height);
    ctx.restore();
  }

  // A range supplies the actual position of every glyph on multibyte,
  // multiline titles. No duplicate strings or hand-set line breaks.
  ctx.textBaseline = "middle";
  const range = document.createRange();
  // A slightly translucent text layer distinguishes ink from photographs,
  // even in a row where a heading sits directly beside its cover.
  ctx.globalAlpha = 0.96;
  const labels = "h1,h2,h3,.product-card .text-secondary,#pond-books strong,.font-mono,.rubric,.post-title,.archive-title,.tags-content";
  for (const label of content.querySelectorAll(labels)) {
    const rect = label.getBoundingClientRect();
    if (!visible(rect)) continue;
    const style = getComputedStyle(label);
    if (style.visibility === "hidden" || style.opacity === "0") continue;
    ctx.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
    ctx.fillStyle = style.color;
    const text = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) {
      let start = 0;
      for (const glyph of text.currentNode.nodeValue ?? "") {
        range.setStart(text.currentNode, start);
        start += glyph.length;
        range.setEnd(text.currentNode, start);
        const box = range.getBoundingClientRect();
        const letter = style.textTransform === "uppercase" ? glyph.toUpperCase() : glyph;
        if (letter.trim() && visible(box)) ctx.fillText(letter, box.left, box.top + box.height / 2);
      }
    }
  }

  const pixels = ctx.getImageData(0, 0, width, height).data;
  const occupied = new Uint32Array(width * height);
  // Give small glyphs more, finer grains than broad photographic areas.
  // Top and bottom fill the same index buffer without a second readback.
  let photos = 0, glyphs = 0;
  for (let i = 0; i < occupied.length; i++) {
    if (pixels[i * 4 + 3] < 64) continue;
    if (pixels[i * 4 + 3] < 250) occupied[occupied.length - ++glyphs] = i;
    else occupied[photos++] = i;
  }
  // A remote map or a client-rendered archive may not have drawn anything
  // yet. Let the ink recede into the centre instead of cutting the flight.
  if (!photos && !glyphs) {
    const center = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) center[3*i] = center[3*i + 1] = 0.5;
    return { positions: center, colors: new Uint8Array(count * 4) };
  }
  const textShare = photos ? Math.min(0.24, glyphs / count) : 1;
  const diameter = (size: number, share: number) => Math.min(5.6,
    Math.max(1.15, 1.83 * Math.sqrt(size / Math.max(1, share * count)) / ratio));
  const imageDot = diameter(photos, 1 - textShare), textDot = diameter(glyphs, textShare);
  const positions = new Float32Array(count * 3);
  const colors = new Uint8Array(count * 4);
  // Jitter each sample within its cell to avoid regular lines across flat colour.
  let seed = 71273;
  const jitter = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const t = (Math.floor((i * 0.61803398875 % 1) * count) + jitter()) / count;
    const text = t < textShare;
    const pixel = text ? occupied[occupied.length - 1 - Math.floor(t * glyphs / textShare)]
      : occupied[Math.floor((t - textShare) * photos / (1 - textShare))];
    positions[3 * i] = (pixel % width + jitter()) / width;
    positions[3 * i + 1] = (Math.floor(pixel / width) + jitter()) / height;
    positions[3 * i + 2] = text ? textDot : imageDot;
    for (let c = 0; c < 4; c++) colors[4 * i + c] = pixels[4 * pixel + c];
  }
  return { positions, colors };
}
