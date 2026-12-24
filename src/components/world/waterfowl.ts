// All masks are in the native coordinates of the eight 1223 × 800 scrolls.
type Brush = CanvasRenderingContext2D;

function sheet(w: number, h: number) {
  const node = document.createElement("canvas");
  node.width = w;
  node.height = h;
  return node.getContext("2d")!;
}

// Take a small piece of adjacent water or stone, feathering just its edges.
// These tiny tiles and the birds are prepared once per painting change.
function tile(map: HTMLImageElement, x: number, y: number, w: number, h: number, dx: number, dy: number, mask: string) {
  const c = sheet(w, h);
  c.translate(-x, -y);
  c.fillStyle = "#000";
  c.shadowColor = "#000";
  c.shadowBlur = 5;
  c.fill(new Path2D(mask));
  c.globalCompositeOperation = "source-in";
  c.drawImage(map, -dx, -dy);
  return (brush: Brush) => brush.drawImage(c.canvas, x, y);
}

// At the turn in the lane, the child straddles a snowdrift and the
// diagonal joints of the paving. Continue those joints across the gap.
function bend(c: Brush) {
  c.save();
  c.clip(new Path2D("M283 488Q291 482 299 489L305 501L304 530L296 533L281 534Z"));
  const snow = c.createLinearGradient(284, 490, 294, 517);
  snow.addColorStop(0, "#f3f2eb");
  snow.addColorStop(.38, "#e1e5e4");
  snow.addColorStop(.65, "#acbecb");
  snow.addColorStop(1, "#e7ebeb");
  c.fillStyle = snow;
  c.fillRect(280, 482, 27, 53);
  const curve = new Path2D("M305 495Q302 514 274 532L304 538L312 499Z");
  c.fillStyle = "#ccc4b5";
  c.strokeStyle = "#82746890";
  c.lineWidth = .9;
  c.fill(curve);
  c.stroke(curve);
  c.clip(curve);
  c.stroke(new Path2D("M294 505L309 510 M287 513L308 521 M281 521L303 529 M278 532L306 506 M290 536L307 523"));
  c.restore();
}

function plumage(map: HTMLImageElement, x: number, y: number, outline: string, icyNight: boolean) {
  const c = sheet(44, 26);
  c.translate(22 - x, 23 - y);
  c.clip(new Path2D(outline));
  if (icyNight) {
    // Only this edition lacks ducks. Paint both silhouettes in moonlight.
    const wash = c.createLinearGradient(x, y - 12, x, y);
    wash.addColorStop(0, "#373b32");
    wash.addColorStop(.5, x < 600 ? "#aba290" : "#866948");
    wash.addColorStop(1, "#1c1e21");
    c.fillStyle = wash;
    c.fillRect(x - 22, y - 23, 44, 26);
    c.fillStyle = "#171918";
    c.beginPath();
    c.ellipse(x + 6, y - 8, 9, 2.2, -.21, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#b79c5e";
    c.fillRect(x - 20, y - 16, 5, 2);
    c.fillRect(x - 13, y - 17, 1.3, 1.3);
  } else c.drawImage(map, 0, 0);
  return c.canvas;
}

export function paintGround(map: HTMLImageElement, season: string, night: boolean) {
  const winter = season === "winter";
  const icyNight = winter && night;
  if (map.naturalWidth !== 1223 || map.naturalHeight !== 800) return null;
  const stones = winter && !night ? [
    tile(map, 355, 319, 38, 54, -21, -24,
      "M364 333 Q373 321 380 333 L383 364 L362 363Z"),
    bend,
  ] : [];
  const water = icyNight ? [] : [
    tile(map, 539, 449, 65, 54, -49, winter ? 24 : -11,
      "M548 457 L564 456 L570 462 L593 463 L595 487 L568 491 L554 495Z"),
    tile(map, 590, 465, 65, 52, winter ? -91 : 0, winter ? 8 : -36,
      "M599 475 L612 472 L620 479 L643 480 L645 501 L608 508Z"),
  ];
  const drake = plumage(map, 571, 480,
    "M550 467 L554 464 C555 457 566 458 565 469 L572 467 Q582 469 591 466 L586 473 L591 472 Q581 481 558 480 Q552 476 559 470 L557 466Z", icyNight);
  const hen = plumage(map, 620, 496,
    "M601 486 L606 481 C606 474 616 474 616 484 L617 487 Q623 481 638 484 L633 489 L638 487 Q628 499 608 495 Q603 493 610 485 L609 483Z", icyNight);
  return {
    restore(c: Brush) {
      for (const fill of stones) fill(c);
      for (const fill of water) fill(c);
    },
    swim(c: Brush, t: number) {
      // Allow for the winter ice shelf and the two summer beds of lotus.
      const mid = winter ? 564 : 596;
      const range = winter ? 70 : 85;
      const angle = t * .205 + 1.78 + .09 * Math.sin(t * .52);
      const draw = (bird: HTMLCanvasElement, phase: number, y: number) => {
        const x = mid + range * Math.cos(phase);
        const yaw = Math.sin(phase);
        const side = yaw < 0 ? -1 : 1;
        const bob = Math.sin(phase * 14);
        c.save();
        c.translate(x, y);
        c.scale(side, 1);
        c.strokeStyle = night ? "#ffd491" : "#fffce8";
        for (let i = 0; i < 3; i++) {
          const age = (t * .48 + i / 3) % 1;
          c.globalAlpha = .6 * (1 - age);
          c.lineWidth = 1 - age * .5;
          c.beginPath();
          c.ellipse(age * 21 * Math.abs(yaw), 0, 17 + age * 14, 2 + age * 5, 0, -.4, Math.PI * 1.65);
          c.stroke();
        }
        c.scale(.60 + .4 * Math.abs(yaw), 1);
        c.fillStyle = "#071c1c";
        c.globalAlpha = .38;
        c.beginPath();
        c.ellipse(2, .8, 18, 2.7, -.035, 0, Math.PI * 2);
        c.fill();
        // Broken reflection in the ripples below the moving waterline.
        c.globalAlpha = .29;
        for (let i = 0; i < 7; i++) {
          c.drawImage(bird, 0, 21 - i * 3, 44, 3, -22 + 1.6 * Math.sin(2 * i + t * 4), i * 1.35, 44, 1.45);
        }
        c.globalAlpha = 1;
        c.rotate(.032 * bob);
        c.drawImage(bird, -22, -23 + bob * .56);
        c.restore();
      };
      draw(drake, angle, winter ? 477 + 4 * Math.sin(angle) : 469 + 9 * Math.sin(angle));
      draw(hen, angle - .58, 496 + 5 * Math.cos(angle * 2) + 2 * Math.sin(angle));
    },
  };
}
