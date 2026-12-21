import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { LiquidGlass } from '@/components/LiquidGlass'
import { cn } from '@/lib/utils'

const TABS = [
  { id: '', label: 'Início' },
  { id: 'sessao', label: 'Como funciona' },
  { id: 'registro', label: 'Privacidade' },
  { id: 'comecar', label: 'Começar' },
]
const TAB_WIDTH = 124

/** Menu com uma lente líquida: arraste-a sobre os itens e solte para ir à seção. */
export function LiquidTabs() {
  const ref = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const [drag, setDrag] = useState<number | null>(null)

  // Ao rolar a página, a lente acompanha a seção visível.
  useEffect(() => {
    const update = () => {
      let current = 0
      TABS.forEach((tab, index) => {
        const section = tab.id ? document.getElementById(tab.id) : null
        if (section && section.getBoundingClientRect().top < window.innerHeight * 0.45) current = index
      })
      setActive(current)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  function position(event: PointerEvent) {
    const left = event.clientX - ref.current!.getBoundingClientRect().left - TAB_WIDTH / 2
    return Math.min(Math.max(left, 0), TAB_WIDTH * (TABS.length - 1))
  }

  function go(index: number) {
    setActive(index)
    const id = TABS[index].id
    if (id) document.getElementById(id)?.scrollIntoView()
    else window.scrollTo({ top: 0 })
  }

  const dragging = drag !== null
  const left = drag ?? active * TAB_WIDTH

  return (
    <nav
      data-adapt
      ref={ref}
      aria-label="Seções"
      className="relative hidden h-10 touch-none select-none lg:flex"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        setDrag(position(event))
      }}
      onPointerMove={(event) => {
        if (dragging) setDrag(position(event))
      }}
      onPointerUp={(event) => {
        if (!dragging) return
        setDrag(null)
        go(Math.round(position(event) / TAB_WIDTH))
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {TABS.map((tab, index) => (
        <button
          key={tab.label}
          type="button"
          // O clique do ponteiro é tratado no <nav>; aqui fica o do teclado.
          onClick={(event) => {
            if (event.detail === 0) go(index)
          }}
          style={{ width: TAB_WIDTH }}
          className="cursor-grab rounded-full text-[13px] font-semibold active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offwhite/70"
        >
          {tab.label}
        </button>
      ))}
      <LiquidGlass
        aria-hidden
        className={cn(
          'pointer-events-none absolute top-0 h-10 bg-white/10 transition-[left,scale] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          dragging && 'scale-x-110 scale-y-[1.45] bg-white/5 duration-150',
        )}
        style={{ left, width: TAB_WIDTH }}
      />
    </nav>
  )
}
