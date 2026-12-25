import type { Draft, HistoryEntry, Modal, Op } from './model'
import type { SolveRequest, SolveResult } from './contracts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, MotionConfig, useReducedMotion } from 'motion/react'
import { ArrowRight, CircleAlert, FlaskConical, LoaderCircle, Undo2 } from 'lucide-react'
import '@fontsource-variable/geist/index.css'
import { desktop } from './WindowControls'
import './style.css'
import { Button } from './components/ui/button'
import { Toolbar, MethodHeading } from './Navigation'
import Inputs from './Inputs'
import Results from './Results'
import Surface from './Surface'
import './workbench.css'
import './dock.css'
import { initialDraft, changeOp, sampleDraft, operationFor, makeRequest } from './model'
import { solve } from './bridge'

type Output = { draft: Draft; request: SolveRequest; result: SolveResult; view: number }

function historyEntry(draft: Draft, request: SolveRequest, result: SolveResult): HistoryEntry {
  const label =
    result.value != null
      ? 'x = ' + request.x + ' → ' + Number(result.value.toPrecision(9))
      : request.target != null
        ? 'y = ' + request.target
        : request.a
          ? 'A = [' + request.a.join(', ') + ']'
          : (request.nodes?.length ?? request.count) + ' mốc'
  return { draft, label, time: new Date().toLocaleTimeString('vi-VN') }
}

function Workspace() {
  const [draft, setDraft] = useState(initialDraft)
  const reduced = useReducedMotion()
  const [focus, setFocus] = useState(false)
  const [toolSlot, setToolSlot] = useState<HTMLDivElement | null>(null)
  const [modal, setModal] = useState<Modal | null>(null)
  const [output, setOutput] = useState<Output | null>(null)
  const [error, setError] = useState('')
  const [recent, setRecent] = useState<HistoryEntry[]>([])
  const [busy, setBusy] = useState(false)
  const [previous, setPrevious] = useState<Draft | null>(null)
  const sequence = useRef(0)
  const operation = operationFor(draft.op)
  const changed = !!output && output.draft !== draft
  const resultPane = useRef<HTMLDivElement>(null)
  const formPane = useRef<HTMLDivElement>(null)

  const anchor = useRef<{ step: HTMLLIElement; top: number } | null>(null)
  const lastField = useRef<HTMLElement | null>(null)

  // Reflow changes wrapping and table widths. Pin the step the reader sees,
  // rather than restoring an absolute scroll position from the previous width.
  function toggleInput() {
    const pane = resultPane.current
    const field = document.activeElement
    if (!pane) return
    if (!focus && field instanceof HTMLElement && formPane.current?.contains(field)) {
      lastField.current = field
      document.querySelector<HTMLButtonElement>('.toggle-input')?.focus({ preventScroll: true })
    }
    const step = pane.querySelector<HTMLLIElement>('li[aria-current=step]')
    if (step && step.offsetHeight) anchor.current = { step, top: step.getBoundingClientRect().top }
    setFocus(!focus)
  }
  useLayoutEffect(() => {
    const saved = anchor.current
    anchor.current = null
    const pane = resultPane.current
    if (!pane) return
    let observer: ResizeObserver | undefined
    if (window.innerWidth < 760) {
      if (!focus && saved) window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
    } else if (saved) {
      // Keep the selected heading stationary while text wraps at the new width.
      const pin = () => {
        if (saved.step.matches('[aria-current=step]') && saved.step.isConnected)
          pane.scrollTop += saved.step.getBoundingClientRect().top - saved.top
      }
      pin()
      observer = new ResizeObserver(pin)
      observer.observe(pane)
      if (saved.step.parentElement) observer.observe(saved.step.parentElement)
    }
    if (!focus && lastField.current) {
      lastField.current.focus({ preventScroll: true })
      lastField.current = null
    }
    const stop = () => observer?.disconnect()
    const timer = setTimeout(stop, 320)
    pane.addEventListener('wheel', stop, { once: true })
    pane.addEventListener('pointerdown', stop, { once: true })
    return () => {
      stop()
      clearTimeout(timer)
      pane.removeEventListener('wheel', stop)
      pane.removeEventListener('pointerdown', stop)
    }
  }, [focus, reduced])

  async function calculate(
    next: Draft,
    { remember = true, scroll = false, keepView = false } = {},
  ) {
    const token = ++sequence.current
    setDraft(next)
    setBusy(true)
    setError('')
    try {
      const request = makeRequest(next)
      const result = await solve(request)
      if (token !== sequence.current) return
      setOutput((last) => ({
        request,
        result,
        draft: next,
        view: keepView && last ? last.view : token,
      }))
      if (remember) {
        const entry = historyEntry(next, request, result)
        setRecent((list) =>
          [
            entry,
            ...list.filter((item) => JSON.stringify(item.draft) !== JSON.stringify(next)),
          ].slice(0, 20),
        )
      }
      if (scroll)
        requestAnimationFrame(() => {
          if (resultPane.current) resultPane.current.scrollTop = 0
          if (window.innerWidth < 760) resultPane.current?.scrollIntoView({ block: 'start' })
        })
    } catch (failure) {
      if (token !== sequence.current) return
      setFocus(false)
      setError(failure instanceof Error ? failure.message : String(failure))
      setOutput(null)
      requestAnimationFrame(() => {
        const pane = formPane.current
        const invalid = pane?.querySelector<HTMLElement>('[aria-invalid=true]')
        invalid?.focus({ preventScroll: true })
        invalid?.scrollIntoView({ block: 'nearest' })
      })
    } finally {
      if (token === sequence.current) setBusy(false)
    }
  }
  function edit(next: Draft) {
    ++sequence.current
    setBusy(false)
    setDraft(next)
    setError('')
    setPrevious(null)
  }
  function open(next: Draft) {
    setModal(null)
    setPrevious(null)
    if (formPane.current) formPane.current.scrollTop = 0
    if (resultPane.current) resultPane.current.scrollTop = 0
    calculate(next, { remember: false })
  }
  const select = (op: Op) => open(changeOp(draft, op))
  const run = () => calculate(draft, { scroll: true })
  useEffect(() => {
    calculate(initialDraft, { remember: false })
  }, [])
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setModal(modal === 'search' ? null : 'search')
      } else if (!modal && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        if (!event.repeat) toggleInput()
      } else if (!modal && event.key === 'Enter') {
        event.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="shell" data-focus={focus} data-desktop={desktop}>
      <Toolbar
        {...{
          operation,
          modal,
          setModal,
          select,
          recent,
          focus,
          toggleInput,
          setToolSlot,
          changed,
        }}
        restore={(next) => {
          open(next)
          setPrevious(draft)
        }}
        clear={() => setRecent([])}
      />
      <motion.main
        initial={false}
        animate={{ '--reveal': focus ? 0 : 1 }}
        transition={{ duration: reduced ? 0 : 0.26, ease: [0.28, 0.04, 0.18, 1] }}
      >
        <div className="input-pane" id="inputs" inert={focus || undefined}>
          <div className="input-sheet">
            <div ref={formPane} className="form-scroll">
              <div className="page-heading">
                <div className="surface">
                  <Surface method={draft.op} />
                </div>
                <MethodHeading {...{ operation, select }} search={() => setModal('search')} />
              </div>
              <Inputs draft={draft} onChange={edit} />
            </div>
            {error && (
              <p className="input-error" role="alert">
                <CircleAlert size={17} />
                {error}
              </p>
            )}
            <div className="form-actions">
              <Button
                variant="outline"
                className="example"
                onClick={() => {
                  const next = previous || sampleDraft(draft.op)
                  open(next)
                  if (!previous) setPrevious(draft)
                }}
              >
                {previous ? (
                  <>
                    <Undo2 />
                    Hoàn tác
                  </>
                ) : (
                  <>
                    <FlaskConical />
                    Dữ liệu mẫu
                  </>
                )}
              </Button>
              <Button className="run" onClick={run} disabled={busy}>
                {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}Xem lời giải
                <kbd>Ctrl ↵</kbd>
              </Button>
            </div>
          </div>
        </div>
        <div className="result-pane" ref={resultPane} aria-busy={busy}>
          {changed && (
            <div className="stale" role="status">
              Dữ liệu đã thay đổi. <button onClick={run}>Tính lại</button>
            </div>
          )}
          {output ? (
            <div inert={changed || undefined}>
              <Results
                toolSlot={toolSlot}
                key={output.view}
                result={output.result}
                request={output.request}
                operation={operationFor(output.request.op)}
                onQuery={(x) => calculate({ ...draft, x: String(x) }, { keepView: true })}
              />
            </div>
          ) : (
            <p className="placeholder">
              {busy ? 'Đang tính…' : 'Kiểm tra dữ liệu rồi chọn Xem lời giải.'}
            </p>
          )}
        </div>
      </motion.main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <Workspace />
  </MotionConfig>,
)
