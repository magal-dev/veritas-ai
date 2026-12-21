import { Fragment, useEffect, useId, useRef, useState, type HTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

/* Só o Chromium aplica filtro SVG em backdrop-filter; os demais ficam com o desfoque. */
const CAN_REFRACT = typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent)

const CHANNELS = [
  { name: 'r', strength: 0.5, matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'g', strength: 0.45, matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { name: 'b', strength: 0.4, matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
]

type Size = { width: number; height: number }

/** Mapa de deslocamento de uma lente em forma de cápsula: R = eixo x, G = eixo y, 128 = parado. */
function lensMap({ width, height }: Size, bezel: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return ''
  const image = context.createImageData(width, height)
  const radius = height / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5
      const dx = px - Math.min(Math.max(px, radius), width - radius)
      const dy = y + 0.5 - radius
      const distance = Math.hypot(dx, dy)
      const edge = Math.max(0, 1 - Math.max(0, radius - distance) / bezel)
      const strength = distance ? (edge * edge) / distance : 0
      const i = (y * width + x) * 4
      image.data[i] = 128 - dx * strength * 127
      image.data[i + 1] = 128 - dy * strength * 127
      image.data[i + 2] = 128
      image.data[i + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

export function LiquidGlass({ className, children, style, ...props }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  const id = `lente-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [lens, setLens] = useState<(Size & { map: string }) | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!element || !CAN_REFRACT) return
    const observer = new ResizeObserver(() => {
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      if (size.width && size.height) setLens({ ...size, map: lensMap(size, size.height * 0.5) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const filter = `${lens ? `url(#${id}) ` : ''}blur(${lens ? 0.4 : 10}px) saturate(${lens ? 1.15 : 1.7})`

  return (
    <div
      ref={ref}
      className={cn(
        'glass rounded-full',
        className,
      )}
      style={{ backdropFilter: filter, WebkitBackdropFilter: filter, ...style }}
      {...props}
    >
      {lens && (
        <svg aria-hidden className="absolute h-0 w-0">
          <filter
            id={id}
            x="0"
            y="0"
            width={lens.width}
            height={lens.height}
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={lens.map} width={lens.width} height={lens.height} result="map" />
            {/* Cada cor desvia um pouco diferente: é a franja colorida na borda. */}
            {CHANNELS.map(({ name, strength, matrix }) => (
              <Fragment key={name}>
                <feDisplacementMap in="SourceGraphic" in2="map" scale={lens.height * strength} xChannelSelector="R" yChannelSelector="G" />
                <feColorMatrix values={matrix} result={name} />
              </Fragment>
            ))}
            <feBlend in="r" in2="g" mode="screen" />
            <feBlend in2="b" mode="screen" />
          </filter>
        </svg>
      )}
      {children}
    </div>
  )
}
