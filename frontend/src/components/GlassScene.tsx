import { useEffect, useRef } from 'react'

/*
 * Cena WebGL atrás da interface. O canvas desenha o fundo e, sobre ele, um vidro
 * na posição de cada elemento marcado com data-glass ("panel" ou "pill"), mais uma
 * gota que segue o ponteiro e se funde com eles. O HTML continua por cima, normal.
 * Sem WebGL2, nada muda: os elementos mantêm o estilo original.
 */
const MAX_SHAPES = 16

const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D sharp, soft;
uniform vec2 res;
uniform float scroll, scale;
uniform int count;
uniform vec4 box[${MAX_SHAPES}];   // centro x, centro y, meia largura, meia altura
uniform vec2 kind[${MAX_SHAPES}];  // raio do canto, fosco (0 a 1)
out vec4 color;

float sdf(vec2 p, int i) {
  vec2 q = abs(p - box[i].xy) - box[i].zw + kind[i].x;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - kind[i].x;
}
float shape(vec2 p, out float frost) {
  float d = 1e5;
  frost = 0.0;
  float k = 34.0 * scale;
  for (int i = 0; i < count; i++) {
    float s = sdf(p, i);
    float h = clamp(0.5 + 0.5 * (d - s) / k, 0.0, 1.0);
    d = mix(d, s, h) - k * h * (1.0 - h);
    frost = mix(frost, kind[i].y, h);
  }
  return d;
}
vec3 look(vec2 p, float frost) {
  vec2 uv = vec2(p.x, p.y + scroll) / res;
  return mix(texture(sharp, uv).rgb, texture(soft, uv).rgb, frost);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  float frost, unused;
  float d = shape(p, frost);
  vec3 outside = look(p, 0.0) * (1.0 - 0.35 * exp(-max(d, 0.0) / (20.0 * scale)));
  if (d > 1.0) { color = vec4(outside, 1.0); return; }

  vec2 e = vec2(1.0, 0.0);
  vec2 n = normalize(vec2(shape(p + e.xy, unused) - shape(p - e.xy, unused),
                          shape(p + e.yx, unused) - shape(p - e.yx, unused)) + 1e-5);
  float edge = 1.0 - clamp(-d / (44.0 * scale), 0.0, 1.0);
  float bend = edge * edge * edge;
  vec2 shift = -n * bend * 90.0 * scale;
  vec2 split = n * bend * 12.0 * scale;

  vec3 glass = vec3(look(p + shift - split, frost).r,
                    look(p + shift, frost).g,
                    look(p + shift + split, frost).b);
  glass = mix(glass, vec3(0.06, 0.03, 0.04), frost * 0.5 * (1.0 - bend));  // contraste do texto
  float light = abs(dot(n, normalize(vec2(-0.6, -0.8))));
  glass += smoothstep(-3.0 * scale, -0.5, d) * (0.12 + 0.7 * light * light * light);
  glass += pow(edge, 6.0) * light * light * 0.16;

  color = vec4(mix(glass, outside, smoothstep(-0.8, 0.8, d)), 1.0);
}`

/** Fundo que se repete na vertical, para a rolagem não ter emenda. */
function paintBackground(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  c.fillStyle = '#3a0f14'
  c.fillRect(0, 0, width, height)

  const unit = Math.max(width, height)
  const blobs: [number, number, number, string][] = [
    [0.12, 0.1, 0.42, '#c0392b'],
    [0.85, 0.2, 0.38, '#e8862e'],
    [0.6, 0.55, 0.45, '#7a1f5c'],
    [0.08, 0.72, 0.36, '#23567a'],
    [0.9, 0.85, 0.34, '#b8304f'],
  ]
  for (const [x, y, r, hue] of blobs) {
    for (const wrap of [-height, 0, height]) {
      const gradient = c.createRadialGradient(x * width, y * height + wrap, 0, x * width, y * height + wrap, r * unit)
      gradient.addColorStop(0, hue)
      gradient.addColorStop(1, `${hue}00`)
      c.fillStyle = gradient
      c.fillRect(0, 0, width, height)
    }
  }

  const cell = height / Math.round(height / (unit / 30))
  c.strokeStyle = 'rgba(236,231,211,0.16)'
  c.lineWidth = Math.max(1, unit / 900)
  c.beginPath()
  for (let x = 0; x <= width; x += cell) {
    c.moveTo(x, 0)
    c.lineTo(x, height)
  }
  for (let y = 0; y <= height; y += cell) {
    c.moveTo(0, y)
    c.lineTo(width, y)
  }
  c.stroke()

  // Letras grandes e horários dão à lente o que entortar.
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = 'rgba(236,231,211,0.2)'
  c.font = `italic ${width * 0.22}px "Instrument Serif", serif`
  c.fillText('Veritas', width * 0.62, height * 0.4)
  c.fillText('PJe-Calc', width * 0.36, height * 0.86)
  c.fillStyle = 'rgba(236,231,211,0.5)'
  c.font = `600 ${unit / 75}px "Hanken Grotesk", sans-serif`
  const times = ['08:02', '12:00', '13:00', '17:58', '07:57', '18:03']
  for (let i = 0; i < 48; i++) {
    c.fillText(times[i % times.length], ((i * 0.381) % 1) * width, ((i * 0.618) % 1) * height * 0.96 + height * 0.02)
  }
  return canvas
}

function setup(canvas: HTMLCanvasElement): (() => void) | undefined {
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl) return

  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program))
    return
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const textures = [0, 1].map((unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    return texture
  })

  const at = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    res: at('res'), scroll: at('scroll'), scale: at('scale'),
    count: at('count'), box: at('box'), kind: at('kind'),
  }
  gl.uniform1i(at('sharp'), 0)
  gl.uniform1i(at('soft'), 1)

  let scale = 1
  const resize = () => {
    scale = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(window.innerWidth * scale)
    canvas.height = Math.round(window.innerHeight * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(uniforms.res, canvas.width, canvas.height)

    const sharp = paintBackground(canvas.width, canvas.height)
    // Desfoque barato: reduzir e deixar a amostragem linear ampliar.
    const small = document.createElement('canvas')
    small.width = Math.ceil(canvas.width / 8)
    small.height = Math.ceil(canvas.height / 8)
    const context = small.getContext('2d')!
    context.filter = 'blur(2px)'
    context.drawImage(sharp, 0, 0, small.width, small.height)
    ;[sharp, small].forEach((image, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, textures[unit])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    })
  }

  const pointer = { x: -999, y: -999 }
  const drop = { x: -999, y: -999 }
  const move = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    pointer.x = event.clientX
    pointer.y = event.clientY
    if (drop.x < 0) Object.assign(drop, pointer)
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const box = new Float32Array(MAX_SHAPES * 4)
  const kind = new Float32Array(MAX_SHAPES * 2)
  let frame = 0

  const draw = () => {
    let count = 0
    const add = (x: number, y: number, w: number, h: number, radius: number, frost: number) => {
      if (count === MAX_SHAPES) return
      box.set([(x + w / 2) * scale, (y + h / 2) * scale, (w / 2) * scale, (h / 2) * scale], count * 4)
      kind.set([Math.min(radius, w / 2, h / 2) * scale, frost], count * 2)
      count++
    }
    for (const element of document.querySelectorAll<HTMLElement>('[data-glass]')) {
      const r = element.getBoundingClientRect()
      if (!r.width || r.bottom < -40 || r.top > window.innerHeight + 40) continue
      // Blocos que ainda não entraram na tela (Reveal) não ganham vidro.
      if (element.closest('.opacity-0')) continue
      const pill = element.dataset.glass === 'pill'
      add(r.x, r.y, r.width, r.height, pill ? r.height / 2 : 28, pill ? 0.12 : 0.85)
    }
    if (drop.x >= 0) {
      const ease = reduced ? 1 : 0.14
      drop.x += (pointer.x - drop.x) * ease
      drop.y += (pointer.y - drop.y) * ease
      add(drop.x - 46, drop.y - 46, 92, 92, 46, 0)
    }
    gl.uniform1i(uniforms.count, count)
    gl.uniform4fv(uniforms.box, box)
    gl.uniform2fv(uniforms.kind, kind)
    gl.uniform1f(uniforms.scale, scale)
    gl.uniform1f(uniforms.scroll, window.scrollY * scale * 0.5)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    frame = requestAnimationFrame(draw)
  }

  resize()
  let alive = true
  void document.fonts.ready.then(() => alive && resize())
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', move)
  document.documentElement.classList.add('glass-on')
  draw()

  return () => {
    alive = false
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', resize)
    window.removeEventListener('pointermove', move)
    document.documentElement.classList.remove('glass-on')
  }
}

export function GlassScene() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => (ref.current ? setup(ref.current) : undefined), [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />
}
