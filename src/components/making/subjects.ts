import { stride } from "./willow";

// Draw from the same hand-painted scroll as the courtyard. Each stencil follows
// a landmark on the original 1536 × 1024 sheet, including its small details.
const subjects = new Set(["gate", "library", "rocks", "pavilion", "bridge", "hut", "boat", "lotus"]);
let sheet: HTMLCanvasElement | undefined;
let loading: Promise<void> | undefined;

async function prepareSheet(variant: "summer" | "winter") {
  const image = new Image();
  image.fetchPriority = "high";
  image.src = "/world/ink/" + variant + ".webp";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const plate = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = plate.data;
  // Reserve the pale paper. A soft threshold still picks up the thin timbers,
  // strands of bamboo, drystone joints and pale mountain washes.
  for (let i = 0; i < data.length; i += 4) {
    const ink = Math.max(0, (215 - data[i + 1]) / 163);
    const x = (i / 4) % canvas.width, y = Math.floor(i / 4 / canvas.width);
    const bamboo = x < 387 && (y < 218 || (x < 125 && y < 302));
    const pine = x > 1170 && y < 215;
    const lotus = y > 814 && x > 517 && x < 910;
    const grove = (x > 612 && x < 763 && y > 251 && y < 373)
      || (x > 1040 && x < 1200 && y > 447 && y < 585)
      || (x > 1420 && y > 338 && y < 469) || (x > 320 && x < 560 && y > 798);
    const green = bamboo || pine || lotus || grove;
    const wash = .44 + .13 * Math.sin(x * .12 + y * .036) + .15 * Math.cos(y * .133);
    data[i] = 0;
    data[i + 1] = green ? 255 * wash : 0;
    data[i + 2] = green ? (bamboo ? 52 : 25) * Math.max(.15, 1 - ink) : 0;
    data[i + 3] = 255 * ink ** 1.58;
  }
  ctx.putImageData(plate, 0, 0);
  sheet = canvas;
}

export async function prepareSubject(subject: string) {
  if (sheet || !subjects.has(subject)) return;
  loading ??= prepareSheet("summer").catch(() => prepareSheet("winter")).finally(() => { loading = undefined; });
  // Never replace a landmark with a different one on a slow connection.
  // The visitor may enter even while the ink sheet is on its way.
  let timer = 0;
  try {
    await Promise.race([loading, new Promise((_, reject) => {
      timer = window.setTimeout(() => reject(new Error("Garden artwork timed out")), 12_000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export function paintSubject(subject: string): Float32Array {
  if (!sheet || !subjects.has(subject)) throw new Error("Missing ink subject");
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 760;
  const g = canvas.getContext("2d")!;
  const source = sheet;
  let seed = 122334;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = () => (rand() + rand() + rand() - 1.5) * 2;
  const { sin, cos, PI } = Math;
  g.lineCap = "round";
  g.lineJoin = "round";

  // Composite a silhouette, anchoring (sx,sy) at (x,y) on the new paper.
  function print(mask: string, sx: number, sy: number, x: number, y: number, scale: number, weight = 1) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    g.translate(-sx, -sy);
    const shape = new Path2D(mask);
    g.clip(shape);
    g.globalAlpha = weight;
    g.drawImage(source, 0, 0);
    // Dry brush at the edge so a crop never ends on a solid rule.
    g.globalCompositeOperation = "destination-out";
    for (const width of [31, 17, 7]) {
      g.globalAlpha = width === 7 ? .9 : .43;
      g.lineWidth = width;
      g.stroke(shape);
    }
    g.restore();
  }

  // Alpha is ink load, green is verdigris, blue carries flexibility.
  function draw(path: string | Path2D, weight = 1, width = 0, tint = 0, bend = 0) {
    const shape = typeof path === "string" ? new Path2D(path) : path;
    g.globalAlpha = Math.min(1, weight);
    g.strokeStyle = g.fillStyle = `rgb(0, ${tint * 255}, ${bend * 255})`;
    if (width) {
      g.lineWidth = width;
      g.stroke(shape);
    } else {
      g.fill(shape, "evenodd");
    }
  }

  function dab(x: number, y: number, w: number, h: number, weight: number, tint = 0, bend = 0, angle = 0) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, angle, 0, PI * 2);
    draw(p, weight, 0, tint, bend);
  }

  function birds(x: number, y: number, s = 1) {
    for (const [dx, dy, size] of [[0, 0, 1], [67, -21, .69], [101, 9, .52]]) {
      g.save();
      g.translate(x + dx * s, y + dy * s);
      g.rotate(noise() * .21);
      g.scale(s * size, s * size);
      draw("M-32 -10 Q-10 -12 0 1 Q12 -17 32 -16 Q11 -9 0 9 Q-10 -4 -32 -10Z", .93);
      g.restore();
    }
  }

  function reeds(x: number, y: number, s: number) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    for (let i = 0; i < 68; i++) {
      const t = noise() * 32;
      const h = 28 + 84 * rand() ** 2, dx = t * .55 + noise() * 21;
      const p = new Path2D();
      p.moveTo(t, 0);
      p.quadraticCurveTo(t + dx * .16, -h * .66, t + dx, -h);
      draw(p, .52, 1.1 + rand() * 2, rand() * .7, .17);
      if (h > 89) dab(t + dx, -h, 2.5, 15, .59, .37, .22, dx * .012);
    }
    g.restore();
  }

  function mountains(x: number, y: number, scale: number, strength = .74) {
    print("M320 81 Q367 29 491 38 L677 0 766 0 1007 47 1111 84 1120 154 1030 143 909 136 771 136 583 174 327 161Z",
      704, 8, x, y, scale, strength);
  }

  function blossom() {
    // Leave the paper showing through the petals and trace the folds twice.
    const petals = [
      "M476 188 Q444 190 415 141 Q459 137 487 177Z",
      "M488 182 Q529 136 572 146 Q524 195 488 186Z",
      "M487 186 Q462 168 457 104 Q484 116 496 158Z",
      "M489 182 Q484 144 534 107 Q536 160 510 178Z",
      "M488 184 Q472 130 503 83 Q531 148 488 184Z",
    ];
    for (const petal of petals) {
      draw(petal, .09, 0, .42, .11);
      draw(petal, .71, 2.8, .24, .14);
    }
    for (let i = 0; i < 20; i++) {
      const t = noise() * 11;
      dab(486 + t, 175 + noise() * 4, 1.6, 7, .72, .41, .12, t * .037);
    }
  }

  function boatman() {
    // Broad sleeves, a bamboo hat and a pole which just touches the water.
    draw("M239 520 L245 516 253 481 264 487 253 522Z M265 487 L282 493 284 516 298 522 275 521Z", .95);
    draw("M247 438 L264 424 262 414 279 413 Q285 427 273 430 L272 438 Q281 462 305 493 Q264 503 236 486 L252 455Z", .78);
    draw("M241 420 Q255 408 267 397 Q287 405 303 412Z", .9);
    draw("M139 587 L303 406", .87, 3.2);
    draw("M251 436 Q267 445 281 428 L290 433 278 458 266 454 238 478 221 491 220 479Z", .9);
  }

  // Lift broken reflections out of the wet part of the print. The gaps
  // between strokes widen towards the foreground.
  let shoreline = 758;
  function water(y: number) {
    shoreline = y;
    g.save();
    g.globalAlpha = 1;
    g.translate(0, y);
    g.scale(1, -.64);
    g.drawImage(canvas, 0, 0, 1000, y, 0, -y, 1000, y);
    g.restore();
    for (let i = 0; i < 215; i++) {
      const x = 520 + noise() * 177, h = rand() ** 2;
      dab(x, y + (750 - y) * h, rand() * 60 + 4, .6 + rand(), .13 * (1 - h));
    }
  }

  let sunX = 174, sunY = 142;
  switch (subject) {
    case "gate":
      sunX = 766; sunY = 109;
      mountains(439, 32, .72, .53);
      print("M0 540 L68 598 106 583 143 609 227 582 317 618 350 665 396 716 515 727 633 762 592 852 513 898 481 990 424 1015 10 1018 0 934Z",
        239, 811, 463, 426, 1.46);
      break;
    case "library":
      mountains(588, 42, .83, .52);
      print("M645 163 L805 126 970 121 1083 171 1148 229 1173 300 1199 413 719 416 711 367 674 348 593 283 640 219 694 220Z",
        858, 274, 508, 367, 1.78);
      reeds(808, 609, .76);
      water(615);
      break;
    case "rocks":
      sunX = 813; sunY = 168;
      mountains(680, 357, .79);
      birds(715, 282, .82);
      print("M0 0 H252 L251 112 357 144 411 222 267 231 257 293 284 385 281 444 168 474 12 449Z",
        140, 217, 369, 319, 1.45);
      reeds(605, 659, .78);
      water(672);
      break;
    case "pavilion":
      mountains(447, 205, .86, .52);
      birds(325, 116, .82);
      print("M1154 510 L1221 444 1301 449 1355 409 1400 440 1419 377 1472 356 1536 340 V721 H1167 L1185 655 1221 593 1178 553Z",
        1356, 562, 527, 363, 1.86);
      reeds(243, 609, .94);
      water(614);
      break;
    case "bridge":
      mountains(558, 154, 1.04, .89);
      birds(329, 125, .83);
      print("M664 588 L739 553 764 573 803 535 851 520 950 503 1014 527 1066 480 1167 480 1158 653 981 653 853 642 697 660Z",
        922, 557, 536, 422, 1.67);
      reeds(185, 548, .89);
      water(543);
      break;
    case "hut":
      mountains(384, 76, .75, .44);
      print("M1164 194 L1270 114 1356 49 1443 43 1536 118 V307 L1463 332 1311 371 1191 341 1149 316 1203 265Z",
        1367, 223, 556, 386, 1.94);
      reeds(342, 601, .81);
      water(632);
      break;
    case "boat":
      mountains(574, 117, 1.03, .92);
      birds(299, 287, 1.06);
      print("M902 762 H1270 V866 H902Z", 1074, 833, 500, 512, 2.52);
      boatman();
      reeds(160, 599, .92);
      water(572);
      break;
    case "lotus":
      mountains(722, 177, .68, .58);
      birds(754, 111, .8);
      print("M529 859 L632 842 646 800 683 797 694 840 823 834 865 990 861 1024 549 1024 497 901Z",
        663, 924, 489, 390, 2.51);
      blossom();
      water(641);
      break;
  }

  // Randomised stippling retains the dry edges and paper gaps of each mark.
  const pixels = g.getImageData(0, 0, 1000, 760).data;
  const grains = new Float32Array(stride * 295000);
  let offset = 0;
  function dot(x: number, y: number, alpha: number, pigment: number, bend: number) {
    if (x < 74 || x > 965 || y < 1 || y > 759 || offset >= grains.length) return;
    grains[offset++] = x;
    grains[offset++] = y;
    grains[offset++] = alpha;
    grains[offset++] = .84 + rand() ** 2 * 1.7;
    grains[offset++] = pigment;
    grains[offset++] = bend;
    grains[offset++] = x * .013 + y * .002;
    grains[offset++] = rand();
  }
  for (let i = 0; i < 8500; i++) {
    const angle = rand() * 2 * PI, r = Math.sqrt(rand()) * 46;
    dot(sunX + sin(angle) * r, sunY + cos(angle) * r + noise() * .6, .43, -1, 0);
  }
  const mass = new Float32Array(1000 * 760);
  const left = subject === "gate" ? 110 : subject === "rocks" ? 160 : 75;
  let area = 0;
  for (let y = 0; y < 760; y++) {
    const reflection = y > shoreline ? (.21 + .54 * rand()) * (1 - (y - shoreline) / (760 - shoreline)) : 1;
    for (let x = 75; x < 965; x++) {
      const i = y * 1000 + x;
      const alpha = pixels[4 * i + 3];
      if (!alpha) continue;
      const edge = Math.min(1, (x - left) / 96, (965 - x) / 89, (752 - y) / 92, y / 61);
      const halo = Math.min(1, ((x - sunX) ** 2 + (y - sunY) ** 2 - 2025) / 3300);
      mass[i] = alpha / 255 * Math.max(0, edge * Math.max(0, halo) * reflection);
      area += mass[i];
    }
  }
  const density = Math.min(4.8, 266000 / Math.max(1, area));
  for (let i = 0; i < mass.length; i++) {
    if (mass[i] <= 0) continue;
    const x = i % 1000, y = Math.floor(i / 1000);
    const spread = .63 + (1 - mass[i]) * 1.13;
    const bend = y > shoreline ? -1 : pixels[i * 4 + 2] / 255;
    const pigment = pixels[4 * i + 1] / 255;
    const count = Math.floor(mass[i] * density + rand());
    for (let j = 0; j < count; j++) {
      dot(x + noise() * (bend < 0 ? 7 : spread), y + noise() * spread, .37 + rand() * .47,
        Math.max(pigment, rand() * .19), bend);
    }
  }
  return grains.subarray(0, offset);
}
