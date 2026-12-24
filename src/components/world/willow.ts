// Attachment points follow the forks and fronds on the original painting.
// Each clump has a start, horizontal reach and hanging length.
const shoots = [
  [450, 222, -66, 102], [468, 193, -47, 76], [513, 170, 42, 94],
  [489, 214, -11, 122], [504, 224, 30, 156], [533, 235, 16, 132],
  [544, 255, 43, 157], [557, 242, 55, 123], [574, 256, 75, 105],
  [479, 283, 16, 106], [531, 278, 23, 114], [568, 221, 83, 79],
];
const bare = [
  [445, 244, -58, 85], [469, 229, -53, 58], [497, 198, 55, 64],
  [523, 263, 1, 113], [529, 268, 54, 139], [550, 274, 42, 96],
  [563, 260, 65, 104], [467, 291, 30, 100],
];

export function crosswind(air: DOMStringMap) {
  const angle = (Number(air.direction || 0) + 18) * Math.PI / 180;
  return -Math.sin(angle) * Math.min(10, Number(air.wind || 0));
}

export function willow(c: CanvasRenderingContext2D, t: number, air: DOMStringMap) {
  const winter = air.season === "winter";
  const autumn = air.season === "autumn";
  const night = air.light === "night";
  const growth = Number(air.growth || 0);
  const wind = crosswind(air);
  const breeze = Math.min(10, Number(air.wind || 0));
  const pace = t * (1.15 + .075 * breeze);
  const branches = new Path2D();
  const spray = [new Path2D(), new Path2D(), new Path2D()];
  const tones = autumn
    ? night ? ["#78622e", "#ad883a", "#e8c466"] : ["#927125", "#d5a744", "#f7da74"]
    : night ? ["#344a29", "#73823e", "#95a859"] : ["#60822e", "#97b436", "#dbdf63"];

  (winter ? bare : shoots).forEach(([x, y, dx, len], cluster) => {
    const lag = pace - x * .016;
    const gust = .62 + .38 * Math.cos(lag * .52 + 1.5);
    const pressure = (3.2 + breeze * 2.25) * gust;
    for (let i = 0; i < (winter ? 3 : 5); i++) {
      const size = len * (.91 + .14 * Math.cos(i * 2 + cluster));
      const offset = dx + 6 * (i - 2);
      const phase = lag + i * .5;
      const steps = Math.ceil(len / 6);
      branches.moveTo(x, y);
      let previousX = x;
      for (let k = 1; k <= steps; k++) {
        const f = k / steps;
        // Drag grows along the strand. A travelling wave reaches the tip last.
        const wave = Math.sin(phase - 2 * f) + .4 * Math.sin(phase * 1.8 - f * 3);
        const bend = f * f * (wind * 2.7 + pressure * wave);
        const px = x + offset * (1 - (1 - f) ** 2) + bend;
        const py = y + size * f - Math.sin(f * Math.PI) * 19 - .17 * Math.abs(bend);
        branches.lineTo(px, py);
        const tilt = (px - previousX) * 1.5;
        previousX = px;
        if (winter || k < 3 || (autumn && (k * 19 + i * 11) % 23 > growth * 23)) continue;
        const seed = (i + k * 13 + cluster) % 8;
        const side = (k + i) % 2 ? -1 : 1;
        const length = (.76 + .045 * seed) * (3 + growth * 10);
        const reach = length * (.45 * side + .15 * wave) + growth * tilt;
        const leaf = spray[seed % 3];
        const w = .8 + 1.1 * growth;
        leaf.moveTo(px, py);
        leaf.quadraticCurveTo(px + reach * .52 + w, py + length * .42, px + reach, py + length);
        leaf.quadraticCurveTo(px + reach * .52 - w, py + length * .42, px, py);
      }
    }
  });
  c.save();
  c.lineWidth = winter ? .95 : .78;
  c.globalAlpha = winter ? .62 : .54;
  c.strokeStyle = winter ? (night ? "#818476" : "#534739") : tones[0];
  c.stroke(branches);
  c.globalAlpha = .84;
  spray.forEach((group, i) => {
    c.fillStyle = tones[i];
    c.fill(group);
  });
  c.restore();
}
