import { growWillow, stride } from "./willow";

type Frame = {
  time: number;
  sway: number;
  lean: number;
  night: boolean;
  scroll: number;
  mouse: [number, number, number];
};

// Pigments run from old wood to fresh willow leaves. Negative values mark
// the sun (a pale moon in the night edition).
const vertex = `
  attribute vec4 point, paint;
  uniform float time, scale, scroll, night;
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
    float drift = scroll * scroll * (seed + .35);
    v += drift * vec2(190. * sin(seed * 11.) - 98., 320. * seed);
    vec3 wood = mix(vec3(.085, .145, .123), vec3(.86, .79, .62), night);
    vec3 green = mix(vec3(.43, .55, .315), vec3(.405, .688, .555), night);
    vec3 sun = mix(vec3(.715, .237, .119), vec3(1., .89, .64), night);
    ink = vec4(paint.x < 0. ? sun : mix(wood, green, paint.x), point.z * (1. - scroll));
    gl_Position = vec4(v.x / 500. - 1., 1. - v.y / 380., 0., 1.);
    gl_PointSize = max(1., point.w * scale * (1. + scatter * .6 + drift));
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

export function createInk(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { antialias: false, depth: false, powerPreference: "low-power" });
  const grains = growWillow();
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
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, grains, gl.STATIC_DRAW);
  const [xy, ink] = ["point", "paint"].map(key => gl.getAttribLocation(program, key));
  const [time, scale, night, mouse, scroll, wind] = ["time", "scale", "night", "mouse", "scroll", "wind"]
    .map(key => gl.getUniformLocation(program, key));
  gl.enableVertexAttribArray(xy);
  gl.enableVertexAttribArray(ink);
  const count = grains.length / stride;
  return {
    draw(frame: Frame) {
      const step = canvas.clientWidth < 650 ? 4 : 2;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.vertexAttribPointer(xy, 4, gl.FLOAT, false, stride * step * 4, 0);
      gl.vertexAttribPointer(ink, 4, gl.FLOAT, false, stride * step * 4, 16);
      gl.uniform1f(time, frame.time);
      gl.uniform1f(scale, canvas.width / 1000 * Math.sqrt(step) * 0.97);
      gl.uniform1f(night, Number(frame.night));
      gl.uniform3fv(mouse, frame.mouse);
      gl.uniform2f(wind, frame.sway, frame.lean);
      gl.uniform1f(scroll, frame.scroll);
      gl.drawArrays(gl.POINTS, 0, Math.floor(count / step));
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// Low-density CPU edition for browsers with hardware acceleration disabled.
function canvasInk(canvas: HTMLCanvasElement, grains: Float32Array) {
  const ctx = canvas.getContext("2d")!;
  const day = ["#ad482c", "#213a32", "#395143", "#58704b", "#738e54"];
  const dusk = ["#ffe4ac", "#dfc79d", "#b2c7a5", "#88b699", "#6eac89"];
  return {
    draw({ time, night, mouse, scroll, sway, lean }: Frame) {
      const colors = night ? dusk : day;
      const scale = canvas.width / 1000;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, 1000, 761);
      for (let i = 0; i < grains.length; i += stride * 6) {
        let x = grains[i], y = grains[i + 1];
        const bend = grains[i + 5], phase = grains[i + 6], seed = grains[i + 7];
        if (bend > 0) x += bend * (sway * Math.sin(time * 1.16 + phase - x * 0.005 - bend * 1.7) + lean);
        else if (bend < 0) x += Math.sin(y * 3 + time * 1.4) * 7;
        const dx = x - mouse[0], dy = y - mouse[1], d = Math.sqrt(dx * dx + dy * dy);
        const force = mouse[2] * Math.max(0, 1 - d / 116) ** 2 * (24 + 42 * seed) / (1 + d);
        const drift = scroll ** 2 * (seed + 0.35);
        x += dx * force + drift * (190 * Math.sin(seed * 11) - 98);
        y += dy * force + drift * 320 * seed;
        const size = grains[i + 3] * 1.6;
        ctx.fillStyle = colors[Math.max(0, 1 + Math.floor(grains[i + 4] * 3))];
        ctx.globalAlpha = grains[i + 2] * (1 - scroll);
        ctx.fillRect(x, y, size, size);
      }
    },
    dispose() {},
  };
}
