import { useEffect, useRef } from 'react'

/*
 * Refração que funciona também no Safari/iOS, onde backdrop-filter não aceita
 * filtro SVG: a faixa da página atrás do vidro é redesenhada num canvas 2D
 * (fundos, imagens e palavras) e um shader entorta esse desenho.
 */
const FRAGMENT = `
precision highp float;
uniform sampler2D page;
uniform vec2 res;
uniform float scale;
float sdf(vec2 p) {
  float r = res.y * 0.5;
  vec2 q = abs(p - res * 0.5) - res * 0.5 + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  float d = sdf(p);
  vec2 e = vec2(1.0, 0.0);
  vec2 n = normalize(vec2(sdf(p + e.xy) - sdf(p - e.xy), sdf(p + e.yx) - sdf(p - e.yx)) + 1e-5);
  float edge = 1.0 - clamp(-d / (14.0 * scale), 0.0, 1.0);
  float bend = edge * edge;
  vec2 at = p - n * bend * 11.0 * scale;
  vec2 split = n * bend * 1.2 * scale;
  // Miolo desfocado para o texto da barra ficar legível; a borda continua nítida.
  float blur = 9.0 * scale * (1.0 - edge);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 48; i++) {
    float a = float(i) * 2.39996;
    vec2 o = at + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 48.0) * blur;
    c += vec3(texture2D(page, (o - split) / res).r,
              texture2D(page, o / res).g,
              texture2D(page, (o + split) / res).b);
  }
  c /= 48.0;
  // Quase transparente: só puxa de leve para vinho ou creme, conforme o que há atrás.
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 tint = mix(vec3(0.373, 0.11, 0.11), vec3(0.925, 0.906, 0.827), smoothstep(0.4, 0.6, luma));
  c = mix(c, tint, 0.35 * (1.0 - edge));
  float light = abs(dot(n, normalize(vec2(-0.5, -0.85))));
  c += smoothstep(-2.5 * scale, -0.3, d) * (0.1 + 0.65 * light * light * light);
  c += pow(edge, 5.0) * light * light * 0.14;
  float alpha = 1.0 - smoothstep(-0.8, 0.4, d);
  gl_FragColor = vec4(c * alpha, alpha);
}`

/** Desenha no canvas o que está na página dentro do retângulo `area`. */
function paintPage(c: CanvasRenderingContext2D, area: DOMRect, skip: Element) {
  const touches = (r: DOMRect) =>
    r.width > 0 && r.bottom > area.top && r.top < area.bottom && r.right > area.left && r.left < area.right
  c.fillStyle = getComputedStyle(document.body).backgroundColor
  c.fillRect(0, 0, area.width, area.height)

  const walk = (element: Element, opacity: number) => {
    if (element === skip || element.tagName === 'SCRIPT' || element.tagName === 'svg') return
    const style = getComputedStyle(element)
    const alpha = opacity * Number(style.opacity)
    if (alpha < 0.05 || style.visibility === 'hidden' || style.display === 'none') return
    const box = element.getBoundingClientRect()
    c.globalAlpha = alpha
    if (touches(box)) {
      const x = box.left - area.left
      const y = box.top - area.top
      c.fillStyle = style.backgroundColor
      c.beginPath()
      if (c.roundRect) c.roundRect(x, y, box.width, box.height, Math.min(parseFloat(style.borderTopLeftRadius) || 0, box.height / 2))
      else c.rect(x, y, box.width, box.height)
      c.fill()
      for (const [width, color, top] of [[style.borderTopWidth, style.borderTopColor, y], [style.borderBottomWidth, style.borderBottomColor, y + box.height - 1]] as const) {
        if (!parseFloat(width)) continue
        c.fillStyle = color
        c.fillRect(x, top, box.width, parseFloat(width))
      }
      if (element instanceof HTMLImageElement && element.complete) c.drawImage(element, x, y, box.width, box.height)
    }
    for (const node of element.childNodes) {
      if (node instanceof Element) walk(node, alpha)
      else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const range = document.createRange()
        range.selectNodeContents(node)
        if (!touches(range.getBoundingClientRect())) continue
        c.globalAlpha = alpha
        c.fillStyle = style.color
        c.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        c.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
        c.textBaseline = 'middle'
        for (const match of node.textContent.matchAll(/\S+/g)) {
          range.setStart(node, match.index)
          range.setEnd(node, match.index + match[0].length)
          const word = range.getBoundingClientRect()
          if (!touches(word)) continue
          const text = style.textTransform === 'uppercase' ? match[0].toUpperCase() : match[0]
          c.fillText(text, word.left - area.left, word.top - area.top + word.height / 2)
        }
      }
    }
  }
  const root = document.getElementById('root')
  if (root) walk(root, 1)
  c.globalAlpha = 1
}

/** Marca cada peça da barra como sobre fundo claro ou escuro, para ela trocar de cor. */
function adaptTones(c: CanvasRenderingContext2D, area: DOMRect, host: Element, scale: number) {
  for (const element of host.querySelectorAll<HTMLElement>('[data-adapt]')) {
    const box = element.getBoundingClientRect()
    if (!box.width) continue
    const { data } = c.getImageData(
      Math.round((box.left - area.left) * scale),
      Math.round((box.top - area.top) * scale),
      Math.max(1, Math.round(box.width * scale)),
      Math.max(1, Math.round(box.height * scale)),
    )
    let sum = 0
    let count = 0
    for (let i = 0; i < data.length; i += 4 * 7) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      count++
    }
    element.dataset.tone = sum / count > 135 ? 'light' : 'dark'
  }
}

export function Refraction() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const host = canvas?.parentElement
    const gl = canvas?.getContext('webgl')
    const page = document.createElement('canvas')
    const context = page.getContext('2d', { willReadFrequently: true })
    if (!canvas || !host || !gl || !context) return

    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

    let frame = 0
    const draw = () => {
      frame = 0
      const area = host.getBoundingClientRect()
      if (!area.width) return
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.round(area.width * scale)
      const height = Math.round(area.height * scale)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = page.width = width
        canvas.height = page.height = height
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      paintPage(context, area, host)
      adaptTones(context, area, host, scale)
      gl.viewport(0, 0, width, height)
      gl.uniform2f(gl.getUniformLocation(program, 'res'), width, height)
      gl.uniform1f(gl.getUniformLocation(program, 'scale'), scale)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      canvas.dataset.on = ''
    }
    const request = () => {
      frame ||= requestAnimationFrame(draw)
    }
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    // Animações e troca de tela também mudam o que está atrás.
    const timer = window.setInterval(request, 200)
    request()
    return () => {
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      window.clearInterval(timer)
      cancelAnimationFrame(frame)
    }
  }, [])

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-10 h-full w-full rounded-[inherit]" />
}
