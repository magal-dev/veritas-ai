import { createPortal } from 'react-dom'

import { LiquidGlass } from '@/components/LiquidGlass'
import { LiquidTabs } from '@/components/LiquidTabs'
import { Refraction } from '@/components/Refraction'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Badge } from '@/components/ui/badge'

type BrandBarProps = {
  /** Quando presente, a marca vira um botão de volta à apresentação. */
  onHome?: () => void
  /** Mostra o menu das seções da apresentação. */
  nav?: boolean
}

export function BrandBar({ onHome, nav }: BrandBarProps) {
  const brand = (
    <>
      {/* Máscara em vez de <img>: o logo assume a cor do texto. */}
      <span
        aria-hidden
        className="h-9 w-9 animate-pop bg-current"
        style={{ mask: 'url("/logo-light.png") center / contain no-repeat' }}
      />
      <span className="font-display text-2xl tracking-[0.04em] animate-fade [animation-delay:200ms]">
        Veritas AI
      </span>
    </>
  )

  // Fora do <header>, para o vidro ficar fixo por cima de toda a página.
  const bar = createPortal(
    <LiquidGlass className="fixed left-1/2 top-2.5 z-50 flex h-14 w-[calc(100%-1rem)] max-w-6xl -translate-x-1/2 items-center justify-between gap-4 bg-burgundy/45 pl-4 pr-2.5 text-offwhite sm:top-3.5 sm:pl-6">
      <Refraction />
      {onHome ? (
        <button
          data-adapt
          type="button"
          onClick={onHome}
          title="Voltar à apresentação"
          className="flex cursor-pointer items-center gap-3 rounded-main transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offwhite/70"
        >
          {brand}
        </button>
      ) : (
        <div data-adapt className="flex items-center gap-3">{brand}</div>
      )}
      {nav && <LiquidTabs />}
      <div data-adapt className="flex items-center gap-3">
        <Badge className="animate-fade border-current/30 text-current [animation-delay:400ms]">
          Fundação 0.1
        </Badge>
        <ThemeToggle />
      </div>
    </LiquidGlass>,
    document.body,
  )

  // O espaçador preserva o layout original do cabeçalho.
  return <div className="h-9">{bar}</div>
}
