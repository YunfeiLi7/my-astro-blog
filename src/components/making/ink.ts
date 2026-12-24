import { growWillow, stride } from "./willow";
import { sampleCatalogue, type Landing } from "./catalogue";

type Frame = {
  time: number;
  sway: number;
  lean: number;
  night: boolean;
  depth: number;
  origin: [number, number];
  field: [number, number, number, number];
  mouse: [number, number, number];
};

// Pigments run from old wood to fresh willow leaves. Negative values mark
// the sun (a pale moon in the night edition).
const vertex = `
  attribute vec4 point, paint;
  attribute vec3 destination;
  attribute vec4 pigment;
  uniform float time, scale, depth, night, ratio;
  uniform vec2 origin;
  uniform vec4 field;
  uniform vec3 mouse;
  uniform vec2 wind;
  varying vec4 ink;
  void main() {
    vec2 v = point.xy;
    float bend = paint.y, phase = paint.z, seed = paint.w;
    if (bend > 0.) {
      float gust = sin(time * 1.16 + phase - v.x * .005 - bend * 1.7)
        + .41 * sin(time * 2.1 - bend * 3. + phase);
      float dx = bend * (wind.x * gust + wind.y);
      v += vec2(dx, -dx * dx / (560. * bend)) + bend * seed * vec2(sin(phase + time * 3.5), cos(phase + time * 2.7));
    } else if (bend < 0.) {
      v.x += sin(v.y * 3. + time * 1.4) * 7.;
    }
    vec2 delta = v - mouse.xy;
    float d = length(delta);
    float scatter = mouse.z * (1. - smoothstep(0., 116., d));
    v += scatter * scatter * (delta * (24. + 42. * seed) / (1. + d)
        + 9. * vec2(sin(seed * 27. + time), cos(seed * 19. + time)));
    vec3 wood = mix(vec3(.085, .145, .123), vec3(.86, .79, .62), night);
    vec3 green = mix(vec3(.43, .55, .315), vec3(.405, .688, .555), night);
    vec3 sun = mix(vec3(.715, .237, .119), vec3(1., .89, .64), night);
    ink = vec4(paint.x < 0. ? sun : mix(wood, green, paint.x), point.z);
    vec2 pos = field.xy + (v / vec2(1000., 760.)) * field.zw;
    float size = point.w * scale * (1. + scatter * .6);
    if (depth > 0.) {
      // Each depth layer passes the eye at a different instant. Beyond the
      // focal plane it fans out in the exact colours of the live catalogue.
      float crossing = .155 + .405 * seed;
      if (depth < crossing) {
        float t = depth / crossing;
        float zoom = 1. / max(.035, 1. - t * t);
        vec2 p = (pos - origin) * zoom;
        pos = origin + p + vec2(-p.y, p.x) * (.12 * t * t);
        size *= min(9., pow(zoom, .85));
        ink.a *= 1. - smoothstep(.81, 1., t);
      } else {
        float t = clamp((depth - crossing) / (.735 + .075 * destination.y - crossing), 0., 1.);
        float spread = 1. - pow(1. - t, 2.55);
        vec2 p = destination.xy - origin;
        vec2 eddy = vec2(sin(point.x * .47), cos(point.y * .38)) * vec2(.09, .13);
        pos = origin + p * spread + (eddy + vec2(-p.y, p.x) * .18) * sin(spread * 3.14159);
        float lock = smoothstep(.08, .82, t);
        ink.rgb = mix(ink.rgb, pigment.rgb, lock);
        ink.a = pigment.a * smoothstep(.01, .25, t) * mix(.19, 1., lock);
        size = mix(size * 1.25, destination.z * ratio, lock);
      }
    }
    gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.);
    gl_PointSize = max(1., size);
  }
`;

const fragment = `
  precision mediump float;
  varying vec4 ink;
  void main() {
    float r = length(gl_PointCoord - vec2(.5));
    gl_FragColor = vec4(ink.rgb, ink.a * (1. - smoothstep(.23, .5, r)));
  }
`;

export async function createInk(canvas: HTMLCanvasElement, subject: string, signal: AbortSignal) {
  let grains: Float32Array;
  if (subject === "willow") {
    grains = growWillow();
  } else {
    const { prepareSubject, paintSubject } = await import("./subjects");
    await prepareSubject(subject);
    if (signal.aborted) return;
    grains = paintSubject(subject);
  }
  let gl: WebGLRenderingContext | null;
  try { gl = canvas.getContext("webgl", { antialias: false, depth: false, powerPreference: "low-power" }); }
  catch { gl = null; }
  if (!gl) return canvasInk(canvas, grains);
  const program = gl.createProgram()!;
  const buffer = gl.createBuffer();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    throw new Error("Unable to link the ink shader");
  }
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, grains, gl.STATIC_DRAW);
  const [xy, ink] = ["point", "paint"].map(key => gl.getAttribLocation(program, key));
  const [time, scale, night, mouse, depth, wind, field, origin, ratio] =
    ["time", "scale", "night", "mouse", "depth", "wind", "field", "origin", "ratio"]
    .map(key => gl.getUniformLocation(program, key));
  gl.enableVertexAttribArray(xy);
  gl.enableVertexAttribArray(ink);
  const count = grains.length / stride;
  const positions = gl.createBuffer(), colors = gl.createBuffer();
  const target = gl.getAttribLocation(program, "destination");
  const pigment = gl.getAttribLocation(program, "pigment");
  const step = (rect: Frame["field"]) => canvas.clientWidth * rect[2] < 650 ? 4 : 2;
  return {
    prepare(rect: Frame["field"]) {
      const landing = sampleCatalogue(canvas.getBoundingClientRect(), Math.floor(count / step(rect)));
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      gl.bufferData(gl.ARRAY_BUFFER, landing.positions, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(target, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, colors);
      gl.bufferData(gl.ARRAY_BUFFER, landing.colors, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(pigment, 4, gl.UNSIGNED_BYTE, true, 0, 0);
      gl.uniform1f(ratio, canvas.width / canvas.clientWidth);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    },
    draw(frame: Frame) {
      const skip = step(frame.field);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (frame.depth > 0) {
        gl.enableVertexAttribArray(target);
        gl.enableVertexAttribArray(pigment);
      } else {
        gl.disableVertexAttribArray(target);
        gl.disableVertexAttribArray(pigment);
      }
      gl.vertexAttribPointer(xy, 4, gl.FLOAT, false, stride * skip * 4, 0);
      gl.vertexAttribPointer(ink, 4, gl.FLOAT, false, stride * skip * 4, 16);
      gl.uniform1f(time, frame.time);
      gl.uniform1f(scale, frame.field[2] * canvas.width / 1000 * Math.sqrt(skip) * 0.97);
      gl.uniform1f(night, Number(frame.night));
      gl.uniform3fv(mouse, frame.mouse);
      gl.uniform2f(wind, frame.sway, frame.lean);
      gl.uniform4fv(field, frame.field);
      gl.uniform2fv(origin, frame.origin);
      gl.uniform1f(depth, frame.depth);
      gl.drawArrays(gl.POINTS, 0, Math.floor(count / skip));
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteBuffer(colors);
      gl.deleteBuffer(positions);
      gl.deleteProgram(program);
    },
  };
}

export function smooth(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// Low-density CPU edition for browsers with hardware acceleration disabled.
function canvasInk(canvas: HTMLCanvasElement, grains: Float32Array) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering unavailable");
  const day = ["#ad482c", "#213a32", "#395143", "#58704b", "#738e54"];
  const dusk = ["#ffe4ac", "#dfc79d", "#b2c7a5", "#88b699", "#6eac89"];
  const swatches = Array.from({ length: 4096 }, (_, i) => "#" + i.toString(16).padStart(3, "0"));
  let landing: Landing;
  const skip = stride * (navigator.hardwareConcurrency <= 4 ? 8 : 6);
  return {
    prepare() {
      landing = sampleCatalogue(canvas.getBoundingClientRect(), Math.ceil(grains.length / skip));
    },
    draw({ time, night, mouse, depth, field, origin, sway, lean }: Frame) {
      const colors = night ? dusk : day;
      const ratio = canvas.width / canvas.clientWidth;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0, n = 0; i < grains.length; i += skip, n++) {
        let x = grains[i], y = grains[i + 1];
        const bend = grains[i + 5], phase = grains[i + 6], seed = grains[i + 7];
        if (bend > 0) x += bend * (sway * Math.sin(time * 1.16 + phase - x * 0.005 - bend * 1.7) + lean);
        else if (bend < 0) x += Math.sin(y * 3 + time * 1.4) * 7;
        const dx = x - mouse[0], dy = y - mouse[1], d = Math.sqrt(dx * dx + dy * dy);
        const force = mouse[2] * Math.max(0, 1 - d / 116) ** 2 * (24 + 42 * seed) / (1 + d);
        let size = grains[i + 3] * 1.6 * w * field[2] / 1000;
        let color = colors[Math.max(0, 1 + Math.floor(grains[i + 4] * 3))];
        let alpha = grains[i + 2];
        x = field[0] + field[2] * (x + dx * force) / 1000;
        y = field[1] + field[3] * (y + dy * force) / 760;
        const crossing = 0.155 + 0.405 * seed;
        if (depth >= crossing) {
          const u = landing.positions[3 * n], v = landing.positions[3 * n + 1];
          const t = Math.min(1, (depth - crossing) / (0.735 + 0.075 * v - crossing));
          const spread = 1 - (1 - t) ** 2.55, curl = Math.sin(spread * Math.PI);
          const a = u - origin[0], b = v - origin[1];
          x = origin[0] + a * spread + curl * (Math.sin(grains[i] * 0.47) * 0.09 - b * 0.18);
          y = origin[1] + b * spread + curl * (Math.cos(grains[i + 1] * 0.38) * 0.13 + a * 0.18);
          const lock = smooth((t - 0.08) / 0.74), c = 4 * n, rgb = landing.colors;
          if (lock > seed) color = swatches[(rgb[c] >> 4) * 256 + (rgb[c+1] >> 4) * 16 + (rgb[c+2] >> 4)];
          alpha = rgb[c + 3] / 255 * smooth((t - 0.01) / 0.24) * (0.19 + 0.81 * lock);
          size += (landing.positions[3 * n + 2] * 0.76 - size) * lock;
        } else if (depth > 0) {
          const t = depth / crossing, zoom = 1 / Math.max(0.035, 1 - t * t);
          const a = (x - origin[0]) * zoom, b = (y - origin[1]) * zoom;
          x = origin[0] + a - b * 0.12 * t * t;
          y = origin[1] + b + a * 0.12 * t * t;
          size *= Math.min(9, zoom ** 0.85);
          alpha *= 1 - smooth((t - 0.81) / 0.19);
        }
        if (x < 0 || x > 1 || y < 0 || y > 1 || alpha < 0.01) continue;
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(x * w - size / 2, y * h - size / 2, size, size);
      }
    },
    dispose() {},
  };
}
