import { useEffect, useRef, useState } from 'react';

const VERTEX = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_light;
uniform float u_scroll;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  float aspect = u_res.x / u_res.y;
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  vec2 mouse = (u_mouse - 0.5) * vec2(aspect, -1.0);
  uv.y += u_scroll * 0.16;

  float t = u_time * 0.045;
  vec2 p = uv * 1.26;
  float w1 = fbm(p + vec2(t, -t * 0.6));
  float w2 = fbm(p * 1.55 + vec2(0.0, t * 0.75) + w1 * 0.55);
  vec2 warp = vec2(w1, w2) - 0.5;
  p += warp * 0.6;

  float d = length(uv - mouse * 0.38);
  p += normalize(uv - mouse * 0.38 + 0.0001) * 0.035 * exp(-d * 1.5);

  float n1 = fbm(p * 1.35 + vec2(t * 0.85, -t * 0.4));
  float n2 = fbm(p * 0.82 + vec2(-t * 0.35, t * 0.5));
  float n3 = fbm(p * 0.55 + vec2(t * 0.22, -t * 0.3));

  vec3 base = mix(vec3(0.018, 0.022, 0.038), vec3(0.945, 0.925, 0.875), u_light);
  vec3 sky = mix(vec3(0.72, 0.80, 0.94), vec3(0.31, 0.38, 0.51), u_light);
  vec3 lilac = mix(vec3(0.83, 0.73, 0.88), vec3(0.52, 0.37, 0.48), u_light);
  vec3 peach = mix(vec3(0.95, 0.75, 0.64), vec3(0.60, 0.42, 0.31), u_light);
  vec3 rose = mix(vec3(0.86, 0.64, 0.70), vec3(0.53, 0.36, 0.42), u_light);

  float band1 = smoothstep(0.30, 0.80, n1 + 0.08 * sin(uv.x * 2.2 + t * 7.0));
  float band2 = smoothstep(0.47, 0.90, n2);
  float band3 = smoothstep(0.58, 0.95, n3);
  float band4 = smoothstep(0.62, 0.98, fbm(uv * 0.75 + vec2(t * 0.4, -u_scroll)));

  vec3 col = base;
  col = mix(col, sky, band1 * 0.30 * (1.0 - u_light * 0.35));
  col = mix(col, lilac, band2 * 0.34 * (1.0 - u_light * 0.42));
  col = mix(col, peach, band3 * 0.20 * (1.0 - u_light * 0.52));
  col = mix(col, rose, band4 * 0.17 * (1.0 - u_light * 0.45));

  float glow = exp(-d * 1.35);
  col += mix(vec3(0.55, 0.60, 0.74), vec3(1.0, 0.94, 0.78), u_light) * glow * 0.055;
  col += sky * smoothstep(0.45, 1.15, uv.y) * 0.025 * (1.0 - u_light * 0.5);

  float vig = smoothstep(1.5, 0.32, length(uv * vec2(0.82, 1.0)));
  col *= mix(0.72, 1.0, vig);
  col += (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * 0.016;

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? 'Shader compile error');
  }
  return shader;
}

function link(gl: WebGLRenderingContext) {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!program) throw new Error('Could not create program');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(log ?? 'Program link error');
  }
  return program;
}

export function AuroraCanvas({ theme }: { theme: 'dark' | 'light' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      setFailed(true);
      return;
    }

    let program: WebGLProgram;
    try {
      program = link(gl);
    } catch (error) {
      console.warn('Aurora shader failed:', error);
      setFailed(true);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);

    const locations = {
      res: gl.getUniformLocation(program, 'u_res'),
      time: gl.getUniformLocation(program, 'u_time'),
      mouse: gl.getUniformLocation(program, 'u_mouse'),
      light: gl.getUniformLocation(program, 'u_light'),
      scroll: gl.getUniformLocation(program, 'u_scroll'),
    };

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const dprCap = coarse ? 1.25 : 1.6;
    let width = 1;
    let height = 1;
    let raf = 0;
    let visible = true;
    let running = true;
    let mouseX = 0.55;
    let mouseY = 0.46;
    let targetX = mouseX;
    let targetY = mouseY;
    let started = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      width = Math.max(1, Math.floor(rect.width * dpr));
      height = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const draw = (now: number) => {
      if (!running) return;
      resize();
      mouseX += (targetX - mouseX) * 0.055;
      mouseY += (targetY - mouseY) * 0.055;
      const time = (now - started) / 1000;
      gl.useProgram(program);
      gl.uniform2f(locations.res, width, height);
      gl.uniform1f(locations.time, reduced ? 4.0 : time);
      gl.uniform2f(locations.mouse, mouseX, mouseY);
      gl.uniform1f(locations.light, theme === 'light' ? 1 : 0);
      gl.uniform1f(locations.scroll, window.scrollY / Math.max(1, window.innerHeight));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduced) raf = requestAnimationFrame(draw);
    };

    const onPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      targetX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      targetY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    };

    const onVisibility = () => {
      running = visible && !document.hidden;
      if (running) {
        started = performance.now() - 1000;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        onVisibility();
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [theme]);

  return (
    <div className="aurora" aria-hidden="true">
      <div className="aurora__fallback" />
      <canvas ref={canvasRef} className={`aurora__canvas ${failed ? 'is-failed' : ''}`} />
      <div className="aurora__grid" />
    </div>
  );
}
