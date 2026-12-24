// A 1000 × 760 ink drawing. Every grain stores position, opacity, diameter,
// pigment, bend, branch phase and a random number for the scattering motion.
export const stride = 8;
type Knot = [x: number, y: number, radius: number];

export function growWillow() {
  let seed = 372119;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const noise = () => (random() + random() + random() - 1.5) * 2;
  let grains = new Float32Array(stride * 310000), offset = 0;
  function dot(x: number, y: number, alpha: number, pigment: number, bend = 0, phase = 0) {
    if (offset === grains.length) {
      const expanded = new Float32Array(grains.length * 2);
      expanded.set(grains);
      grains = expanded;
    }
    grains[offset++] = x;
    grains[offset++] = y;
    grains[offset++] = alpha;
    grains[offset++] = 0.84 + random() ** 2 * 1.7;
    grains[offset++] = pigment;
    grains[offset++] = bend;
    grains[offset++] = phase;
    grains[offset++] = random();
  }

  // Print the sun through the foliage, letting a little paper show through.
  for (let i = 0; i < 8500; i++) {
    const angle = random() * 2 * Math.PI, radius = Math.sqrt(random()) * 46;
    dot(158 + Math.sin(angle) * radius, 145 + Math.cos(angle) * radius + noise() * 0.6, 0.43, -1);
  }

  // Catmull–Rom branches with tapered radii. Streaks run along the grain of
  // the bark, so knots, forks and exposed roots keep their volume in silhouette.
  function bough(...knots: Knot[]) {
    for (let i = 1; i < knots.length; i++) {
      const a = knots[Math.max(0, i - 2)], b = knots[i - 1], c = knots[i], d = knots[i + 1] ?? c;
      const dx = c[0] - b[0], dy = c[1] - b[1], length = Math.hypot(dx, dy);
      const count = length * (b[2] + c[2] + 1) * 1.05;
      for (let j = 0; j < count; j++) {
        const t = random(), u = 1 - t;
        const sample = (k: number) => b[k] + (c[k] - b[k]) * t * t * (3 - 2 * t)
          + 0.5 * t * u * ((c[k] - a[k]) * u - (d[k] - b[k]) * t);
        const x = sample(0), y = sample(1), width = sample(2);
        const rim = 2 * random() - 1;
        const offset = rim * width + noise() * (0.75 + width * 0.05);
        const grain = Math.sin(24 * rim + 1.8 * Math.sin(y * 0.048) + x * 0.025);
        const ink = 0.55 + rim * 0.16 + grain * 0.18 + noise() * 0.07;
        dot(x - dy / length * offset, y + dx / length * offset, ink, random() * 0.12);
      }
    }
  }

  bough([664, 658, 36], [623, 607, 29], [602, 543, 23], [587, 474, 19],
    [541, 412, 18], [517, 336, 14], [523, 264, 9], [496, 183, 5], [444, 135, 0]);
  bough([635, 646, 19], [577, 653, 9], [536, 650, 4], [485, 661, 0]);
  bough([645, 630, 21], [683, 651, 15], [724, 651, 5], [775, 666, 0]);
  bough([602, 563, 12], [617, 637, 15], [601, 654, 9], [540, 671, 0]);
  bough([585, 475, 16], [532, 425, 11], [468, 388, 11], [432, 337, 8],
    [366, 293, 6], [303, 281, 3], [259, 294, 0]);
  bough([472, 389, 9], [417, 369, 7], [366, 329, 3], [301, 321, 0]);
  bough([436, 345, 7], [417, 283, 6], [374, 211, 3], [315, 193, 0]);
  bough([516, 333, 10], [480, 276, 9], [463, 218, 6], [413, 173, 0]);
  bough([616, 579, 14], [613, 493, 14], [608, 436, 15], [636, 388, 11],
    [643, 325, 8], [627, 231, 5], [660, 169, 0]);
  bough([610, 449, 12], [651, 409, 11], [704, 375, 8], [750, 313, 6], [815, 290, 0]);
  bough([702, 378, 8], [725, 318, 5], [733, 243, 3], [699, 199, 0]);
  bough([519, 321, 10], [553, 247, 9], [560, 177, 4], [539, 114, 0]);

  // Each tuft grows from a point on a bough. Its twigs arch upwards first
  // and then hang under gravity. Each lanceolate leaf is a separate spray.
  function tuft(ax: number, ay: number, x: number, y: number, spread: number, drop: number, density: number) {
    const phase = random() * 3;
    const shade = random() * 0.46;
    bough([ax, ay, 3.5], [ax * 0.45 + x * 0.55, ay * 0.6 + y * 0.4 - 15, 2.8], [x, y, 0.7]);
    for (let s = 0; s < density; s++) {
      const side = random() * 2 - 1;
      const end = x + side * spread;
      const top = y + Math.abs(side) * 26 + noise() * 13;
      const length = drop * (0.45 + 0.68 * random()) * (1 - 0.24 * Math.abs(side));
      const wave = phase + noise() * 0.48, tone = shade + random() * 0.45;
      const depth = 0.74 + random() * 0.5, arc = 12 + random() * 35;
      const drift = noise() * 14 - 17;
      const point = (t: number) => {
        const bend = t * length / 280;
        const px = end + side * arc * (1 - Math.exp(-5 * t))
          + drift * t + Math.sin(wave + 6 * t) * t * 4;
        return [px, top + t * length, bend];
      };
      const crown = Math.min(y, top) - 16;
      bough([x, y, 0.8], [x * 0.5 + end * 0.5, crown, 0.55], [end, top, 0.3]);
      // Sunlit sprays break up the upper contour of each fountain of twigs.
      for (let k = 0; k < 7; k++) {
        const u = random(), hue = tone * 0.56 + random() * 0.46;
        const cx = x + (end - x) * u + noise() * 8;
        const cy = y + (top - y) * u - (1 - Math.abs(2 * u - 1)) * 16 + noise() * 12;
        for (let n = 0; n < 22; n++) {
          const p = noise() * 8;
          dot(cx + p, cy + noise() * 3 + p * side * 0.3, 0.36 + random() * 0.26, hue, 0.11, wave);
        }
      }
      for (let j = 0; j < length; j += 2) {
        const [px, py, bend] = point((j + random()) / length);
        dot(px + noise() * 0.6, py, 0.42, tone * 0.4, bend, wave);
      }
      let sign = 1;
      for (let j = 0; j < length; j += 5 + 6 * random()) {
        const t = j / length;
        const [px, py, bend] = point(t);
        sign *= -1;
        if (random() < 0.14) continue;
        const size = (0.7 + random() * 0.7) * depth * (1 - 0.42 * t);
        const vx = size * (sign * (5 + random() * 9) - 3);
        const vy = size * (7 + random() * 16);
        const pigment = tone + random() * 0.22;
        for (let k = 0; k < 19 * size; k++) {
          const u = random(), belly = 4 * u * (1 - u);
          const fuzz = noise() * (1.7 * belly * size + 0.32);
          dot(px + vx * u + belly * sign * size * 1.9 + fuzz, py + vy * u + noise(),
            (0.54 + random() * 0.35) * depth, pigment, bend + u * vy / 280, wave);
        }
      }
    }
  }

  tuft(355, 294, 240, 239, 89, 385, 21);
  tuft(358, 326, 274, 304, 78, 254, 17);
  tuft(369, 214, 298, 171, 60, 313, 17);
  tuft(401, 250, 374, 199, 88, 313, 22);
  tuft(428, 338, 380, 290, 45, 239, 11);
  tuft(459, 213, 388, 133, 86, 251, 20);
  tuft(500, 190, 484, 91, 86, 220, 21);
  tuft(519, 269, 462, 193, 48, 244, 13);
  tuft(554, 216, 553, 145, 78, 258, 18);
  tuft(549, 152, 587, 109, 76, 199, 21);
  tuft(628, 234, 676, 161, 106, 253, 26);
  tuft(642, 323, 630, 240, 78, 243, 14);
  tuft(733, 257, 785, 202, 75, 278, 21);
  tuft(724, 318, 737, 250, 58, 288, 16);
  tuft(765, 306, 847, 261, 66, 340, 15);

  // The grassy bank dissolves into low horizontal ripples.
  for (let i = 0; i < 7700; i++) {
    const x = 614 + noise() * 105;
    const h = 18 * Math.exp(-((x - 600) ** 2) / 18000);
    dot(x, 670 - h * random() + noise() * 3.5, random() * 0.58, random() * 0.5);
  }
  for (let i = 0; i < 65; i++) {
    const x = 520 + noise() * 56, y = 665 + noise() * 3;
    const r = 12 + random() ** 2 * 39, vx = (random() - 0.65) * r * 0.9;
    for (let j = 0; j < r * 2; j++) {
      const t = random();
      dot(x + t * t * vx + noise(), y - t * r, (1 - t * 0.78) * 0.55, random() * 0.6);
    }
  }
  for (let i = 0; i < 120; i++) {
    const x = 626 + noise() * 128, y = 679 + random() ** 2 * 64;
    for (let j = 0; j < 90; j++) dot(x + noise() * 31, y + noise() * 0.75, (748 - y) * 0.0035, 0.1, -1);
  }
  return grains.subarray(0, offset);
}
