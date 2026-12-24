type Brush = CanvasRenderingContext2D;

// Centre lines follow the painted flagstones. Sample at equal distances so
// the stride doesn't speed up in the tight bends by the workshop.
function walk(d: string) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  const length = path.getTotalLength();
  const points = Array.from({ length: Math.ceil(length) + 1 }, (_, i) => path.getPointAtLength(i));
  return { points, length };
}

const west = walk("M289 533 Q324 506 315 474 C301 414 431 433 388 377 L344 322");
const east = walk("M757 661 C908 660 1016 657 1063 546");
const tea = walk("M184 251 Q203 278 257 270 C293 268 269 231 385 240");
const outline = "#43291e";
const vermilion = ["#992e1c", "#d44424", "#f38751"];
const teal = ["#224946", "#267670", "#6fb8a4"];

function oval(c: Brush, x: number, y: number, rx: number, ry: number, color: string, edge = false) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (edge) c.stroke();
}

function line(c: Brush, x: number, y: number, endX: number, endY: number, width: number, color: string) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(endX, endY);
  c.stroke();
}

// The shaft and fan pivot together in the child's forward hand.
function umbrella(c: Brush, wind: number, colors: string[]) {
  c.save();
  c.translate(7, -19);
  c.rotate(-.23 + wind * .021);
  line(c, 0, 2, 0, -29, 1.4, outline);
  line(c, -.35, 1, -.35, -27, .6, "#eac779");
  c.translate(0, -25);
  const wash = c.createLinearGradient(-10, -6, 6, 6);
  wash.addColorStop(0, colors[2]);
  wash.addColorStop(1, colors[0]);
  c.fillStyle = wash;
  c.lineWidth = .8;
  c.strokeStyle = outline;
  c.beginPath();
  c.moveTo(-21, 5);
  c.quadraticCurveTo(0, -15, 21, 5);
  for (let i = 3; i > -3; i--) c.quadraticCurveTo(i * 7 - 3.5, 3, i * 7 - 7, 5);
  c.closePath();
  c.fill();
  c.stroke();
  for (let i = -2; i <= 2; i++) line(c, 0, -5, i * 7, 4, .65, "#fae4a998");
  line(c, 0, -5, 0, -7, 1.8, outline);
  c.restore();
}

function run(c: Brush, route: ReturnType<typeof walk>, time: number, scale: number, colors: string[], air: DOMStringMap) {
  const { points, length } = route;
  const wet = air.weather === "rain" || air.weather === "snow";
  // Brief pauses at both ends, with a smooth deceleration before turning.
  const period = length / (41 * scale);
  const phase = time % (period * 2 + 3);
  const direction = phase < period + 1.5 ? 1 : -1;
  const u = Math.min(1, (phase % (period + 1.5)) / period);
  const progress = u - Math.sin(u * Math.PI * 2) * .085;
  const distance = (direction > 0 ? progress : 1 - progress) * length;
  const { x, y } = points[Math.round(distance)];
  const next = points[Math.min(points.length - 1, Math.round(distance + 4))];
  const face = Math.abs(next.x - x) < .65 ? 1 : Math.sign(next.x - x);
  const speed = u === 1 ? 0 : .71 - Math.cos(u * Math.PI * 2) * .29;
  const stride = progress * length / (6 * scale);
  const swing = Math.sin(stride) * speed;
  const bob = speed * 2.4 * Math.sin(stride) ** 2 + .35 * Math.sin(time * 3);
  const winter = air.season === "winter";
  const night = air.light === "night";
  c.save();
  c.translate(x, y);
  c.scale(scale * direction * face, scale);
  c.lineCap = "round";
  oval(c, -1, 0, 11, 2.35, "#21151145");
  c.translate(0, -bob);
  // Opposite knees flex on the return stroke. Shoes meet the path on landing.
  for (const side of [-1, 1]) {
    const knee = side * (1.3 + swing * 3.5) + speed * 1.65;
    const lift = Math.max(0, side * Math.cos(stride)) * speed;
    const ankle = side * (1.8 + swing * 7) - lift * 4;
    const foot = -1 + bob * (1 - lift) - lift * 5;
    const cloth = side < 0 ? "#392e2c" : "#564339";
    line(c, side, -12, knee, -7, 4.8, cloth);
    line(c, knee, -7, ankle, foot, 3.9, cloth);
    oval(c, ankle + .8, foot, 3, 1.4, "#251e20");
    line(c, ankle - 1, foot + 1, ankle + 3, foot + 1, .7, "#d6c3a1");
  }
  c.rotate(speed * .10);
  line(c, 3, -21, 6 + 3 * swing, -16 + 3 * swing, 4, colors[0]);
  const robe = c.createLinearGradient(-7, -13, 5, -20);
  robe.addColorStop(0, colors[0]);
  robe.addColorStop(.65, colors[1]);
  robe.addColorStop(1, colors[2]);
  c.fillStyle = robe;
  c.lineWidth = .8;
  c.strokeStyle = outline;
  c.beginPath();
  c.moveTo(-4, -23);
  c.quadraticCurveTo(0, -26, 4, -23);
  c.lineTo(6, -11);
  c.quadraticCurveTo(1, -8, -7 - speed, -11);
  c.closePath();
  c.fill();
  c.stroke();
  line(c, -6, -12, 5, -11.5, .85, "#ffd785a8");
  line(c, 3, -22, 3.5, -14, .8, colors[0]);
  oval(c, 3, -18, .8, .7, "#ffe69b");
  if (wet) umbrella(c, Number(air.wind || 0), colors);
  const elbow = -4 - 3 * swing;
  const handX = wet ? 7 : elbow + 5;
  const handY = wet ? -19 : -14 - (1 - swing) * 2;
  line(c, -3, -21, elbow, -16, 5, colors[0]);
  line(c, elbow, -16, handX - 1, handY, 4.4, colors[1]);
  line(c, handX - 1.6, handY - 1.6, handX - 1.6, handY + 1.6, 1.3, "#ffdea3");
  oval(c, handX + .2, handY, 1.55, 1.45, "#f3bc88");
  c.lineWidth = .75;
  c.strokeStyle = outline;
  oval(c, 0, -27.5, 5, 5.2, "#301d19", true);
  oval(c, 1.7, -26.5, 4.15, 3.6, "#f6c08f");
  oval(c, -2.7, -27, 1.9, 3.15, "#36221b");
  oval(c, 3.55, -27, .6, .86, "#251713");
  oval(c, 2.4, -25.6, 1.15, .63, "#ed8666");
  oval(c, -.4, -30.6, 4.6, 1.82, "#2d1c1b");
  if (winter) {
    oval(c, -.3, -31, 5.4, 3.1, colors[0], true);
    line(c, -5, -30.3, 4.5, -29.7, 1.6, "#f6debb");
    oval(c, -3, -34, 1.9, 1.6, "#f6debb");
  } else {
    oval(c, -3.3, -32.8, 2.6, 2.5, "#271e1a");
    line(c, -5.2, -31, -1.2, -32, 1.25, colors[1]);
  }
  if (night) {
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "#11172a72";
    c.fillRect(-28, -53, 60, 58);
  }
  c.restore();
}

export function children(c: Brush, t: number, air: DOMStringMap) {
  if (air.season === "winter" && air.light === "day" && air.weather === "rain") {
    // The winter festival painting also has families watching from the bridge.
    for (const [x, y, size] of [[207, 267, .7], [707, 309, .91], [695, 369, .68],
      [741, 396, .85], [826, 488, 1.25], [229, 549, 1], [371, 597, 1.17], [602, 662, 1.16]]) {
      c.save();
      c.translate(x - 7 * size, y);
      c.scale(size, size);
      c.lineCap = "round";
      umbrella(c, Number(air.wind || 0) + 2 * Math.sin(t * 2 + x), vermilion);
      c.restore();
    }
  }
  run(c, west, t + 1.5, 1.03, vermilion, air);
  run(c, east, t + 4.3, 1.08, air.season === "winter" ? vermilion : teal, air);
  if (air.light === "day" && air.season !== "winter") run(c, tea, t + .6, .72, teal, air);
}
