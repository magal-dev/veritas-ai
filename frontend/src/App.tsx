import { ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { BrandBar } from '@/components/BrandBar'
import { DownloadStep } from '@/components/DownloadStep'
import { HomeScreen } from '@/components/HomeScreen'
import { ProcessingStep } from '@/components/ProcessingStep'
import { ReviewStep } from '@/components/ReviewStep'
import { Stepper, type FlowStep } from '@/components/Stepper'
import { UploadStep } from '@/components/UploadStep'
import { createJob, discardJob, downloadExport, getPreview, updateExtraction } from '@/lib/api'
import { clearStoredJobId, readStoredJobId, storeJobId } from '@/lib/job-session'
import type { ApiError, ExtractionResult, ExtractionUpdateBody } from '@/lib/types'

type View = 'home' | 'flow'

type SessionState = {
  jobId: string
  fileName: string
  extraction: ExtractionResult | null
}

const emptySession: SessionState = {
  jobId: '',
  fileName: '',
  extraction: null,
}

const TITLE = [
  { text: 'Extração' },
  { text: 'inteligente' },
  { text: 'de' },
  { text: 'dados', italic: true },
  { text: 'processuais', italic: true },
]

function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as ApiError).message)
  }
  return 'Falha de comunicação com a API. Confirme se o backend está em http://127.0.0.1:8765.'
}

export default function App() {
  const [view, setView] = useState<View>(() => (readStoredJobId() ? 'flow' : 'home'))
  const [step, setStep] = useState<FlowStep>(() => (readStoredJobId() ? 'processing' : 'upload'))
  const [session, setSession] = useState<SessionState>(emptySession)
  const [busy, setBusy] = useState(() => Boolean(readStoredJobId()))
  const [error, setError] = useState<string | null>(null)
  const [discarded, setDiscarded] = useState(false)
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewSaveError, setReviewSaveError] = useState<string | null>(null)
  const [reviewRevision, setReviewRevision] = useState(0)

  const reset = useCallback(() => {
    clearStoredJobId()
    setStep('upload')
    setSession(emptySession)
    setBusy(false)
    setError(null)
    setDiscarded(false)
    setReviewSaveError(null)
    setReviewSaving(false)
    setReviewRevision(0)
  }, [])

  useEffect(() => {
    const jobId = readStoredJobId()
    if (!jobId) return
    let active = true
    getPreview(jobId)
      .then((preview) => {
        if (!active) return
        setSession({ jobId, fileName: '', extraction: preview.extraction })
        setStep('review')
      })
      .catch(() => {
        clearStoredJobId()
        if (!active) return
        setView('home')
        setStep('upload')
        setSession(emptySession)
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [])

  function goTo(next: View) {
    setView(next)
    window.scrollTo({ top: 0 })
  }

  async function handleSaveReview(body: ExtractionUpdateBody) {
    if (!session.jobId) return
    setReviewSaving(true)
    setReviewSaveError(null)
    try {
      const preview = await updateExtraction(session.jobId, body)
      setSession((current) => ({
        ...current,
        extraction: preview.extraction,
      }))
      setReviewRevision((value) => value + 1)
    } catch (err) {
      setReviewSaveError(errorMessage(err))
    } finally {
      setReviewSaving(false)
    }
  }

  async function handleDiscard() {
    if (session.jobId) {
      try {
        await discardJob(session.jobId)
      } catch {
        /* sessão já pode ter expirado */
      }
    }
    clearStoredJobId()
    setDiscarded(true)
    setStep('download')
    setSession(emptySession)
  }

  async function handleUpload(files: File[]) {
    const fileName = files.length === 1 ? files[0].name : `${files.length} arquivos`
    setBusy(true)
    setError(null)
    setStep('processing')
    clearStoredJobId()
    setSession({ jobId: '', fileName, extraction: null })
    try {
      const created = await createJob(files)
      storeJobId(created.job_id)
      const preview = await getPreview(created.job_id)
      setSession({
        jobId: created.job_id,
        fileName,
        extraction: preview.extraction,
      })
      setStep('review')
    } catch (err) {
      setError(errorMessage(err))
      setStep('upload')
    } finally {
      setBusy(false)
    }
  }

  async function handleDownload() {
    if (!session.jobId) {
      setError('Sessão inexistente. Envie os arquivos novamente.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const blob = await downloadExport(session.jobId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'veritas-pjecalc.zip'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      await discardJob(session.jobId)
      clearStoredJobId()
      setDiscarded(true)
      setSession(emptySession)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Só volta à apresentação sem sessão aberta, para não abandonar dados em memória.
  const canLeaveFlow = !busy && !session.jobId

  return (
    <div className="min-h-svh">
      {view === 'home' ? (
        <HomeScreen onStart={() => goTo('flow')} />
      ) : (
        <>
          <header className="grain grain-dark relative overflow-hidden bg-burgundy text-offwhite">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-1/4 -top-1/2 h-[140%] w-3/4 animate-drift rounded-full bg-[radial-gradient(closest-side,rgba(236,231,211,0.10),transparent)]"
            />
            <div className="relative mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-8 pt-5 sm:px-8 sm:pb-9 sm:pt-6">
              <BrandBar onHome={canLeaveFlow ? () => goTo('home') : undefined} />
              <h1 className="font-display text-[34px] leading-[1.05] tracking-[-0.02em] sm:text-5xl" aria-label="Extração inteligente de dados processuais">
                {TITLE.map((word, index) => (
                  <span key={word.text} aria-hidden className="inline-block overflow-hidden pb-1 align-bottom">
                    <span
                      className={`inline-block animate-reveal ${word.italic ? 'italic text-offwhite/80' : ''}`}
                      style={{ animationDelay: `${250 + index * 90}ms` }}
                    >
                      {word.text}
                      {'\u00A0'}
                    </span>
                  </span>
                ))}
              </h1>
            </div>
          </header>

          <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:gap-12 sm:px-8 sm:py-14">
            <Stepper current={step} />

            <div key={step} className="animate-rise">
              {step === 'upload' && (
                <UploadStep busy={busy} error={error} onSubmit={handleUpload} />
              )}
              {step === 'processing' && (
                <ProcessingStep fileName={session.fileName || 'a sessão anterior'} />
              )}
              {step === 'review' && session.extraction && (
                <ReviewStep
                  key={`${session.jobId}-${reviewRevision}`}
                  extraction={session.extraction}
                  saving={reviewSaving}
                  saveError={reviewSaveError}
                  onSave={handleSaveReview}
                  onContinue={() => setStep('download')}
                  onDiscard={() => void handleDiscard()}
                />
              )}
              {step === 'download' && (
                <DownloadStep
                  busy={busy}
                  discarded={discarded}
                  error={error}
                  onDownload={() => void handleDownload()}
                  onRestart={reset}
                />
              )}
            </div>
          </main>
        </>
      )}

      <footer className={view === 'home' ? 'border-t border-rule pb-24' : 'border-t border-rule'}>
        <div className="mx-auto flex max-w-5xl items-start gap-4 px-4 py-6 sm:px-8 sm:py-8">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
          <p className="max-w-2xl text-[13px] leading-relaxed text-ink-muted">
            <span className="eyebrow mr-2 text-ink">Privacy by Design</span>
            Não há contas, histórico nem armazenamento de conteúdo processual. O PostgreSQL,
            quando disponível, registra só metadados operacionais (duração, status, contagem
            de páginas).
          </p>
        </div>
      </footer>
    </div>
  )
}
