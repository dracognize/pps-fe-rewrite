import type { SolveRequest, SolveResult, Step, Table } from './contracts'
import { zeroThreshold, type Operation } from './model'
import {
  memo,
  startTransition,
  useLayoutEffect,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, TriangleAlert, ChartSpline, ListOrdered, ChevronDown } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { Button } from './components/ui/button'
import { AnimatedBackground } from './components/motion-primitives/animated-background'
import { InView } from './components/motion-primitives/in-view'
import Plot, { formatNumber as fmt } from './Plot'
import Typeset from './Typeset'
import { SplineTitle, SplinePieces, SplineEvaluation } from './SplineMath'
import './results.css'

type AnswerProps = { result: SolveResult; request: SolveRequest }
type ListRef = React.RefObject<HTMLOListElement | null>
type ColumnLayout = {
  labels: (string | null)[][]
  tails: number[][]
  left: number[]
  right: number[]
}

// WebKit does not grant the async clipboard API to every local scheme.
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const source = document.createElement('textarea')
    source.value = text
    source.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none'
    const previousFocus = document.activeElement
    document.body.append(source)
    try {
      source.select()
      if (!document.execCommand('copy')) throw new Error('Clipboard unavailable')
    } finally {
      source.remove()
      if (previousFocus instanceof HTMLElement || previousFocus instanceof SVGElement)
        previousFocus.focus({ preventScroll: true })
    }
  }
}

function CopyButton({ label, getText }: { label: string; getText: () => string }) {
  const [notice, setNotice] = useState('')
  const timeout = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timeout.current), [])
  async function copy() {
    try {
      await copyText(getText())
      setNotice('Đã sao chép')
    } catch {
      setNotice('Không thể sao chép')
    }
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setNotice(''), 2000)
  }
  const Icon = !notice ? Copy : notice === 'Đã sao chép' ? Check : TriangleAlert
  return (
    <Button
      type="button"
      className="pps-copy"
      variant="ghost"
      size="icon"
      onClick={copy}
      aria-label={label}
      title={notice || label}
    >
      <Icon aria-hidden="true" size={15} />
      <span role="status">{notice}</span>
    </Button>
  )
}

function symbol({ op, order }: SolveRequest) {
  if (op.startsWith('spline')) return 'S'
  if (op.startsWith('fit')) return 'ŷ'
  if (op === 'divide') return 'Q'
  if (op === 'node_polynomial') return <Typeset text="ω" />
  if (op === 'derivative' && order)
    return order < 3 ? (
      'P' + '′'.repeat(order)
    ) : (
      <>
        P<sup>({order})</sup>
      </>
    )
  return 'P'
}

function Formula({ request, coefficients }: { request: SolveRequest; coefficients: number[] }) {
  const variable = request.variable || 'x'
  const terms = coefficients
    .map((coefficient, power) => ({ coefficient, power }))
    .filter(({ coefficient }) => coefficient !== 0)
  if (!request.basis) terms.reverse()

  return (
    <div className="pps-equation" tabIndex={0} aria-label="Công thức gần đúng">
      <i>{symbol(request)}</i>({variable}) ≈{' '}
      {terms.length === 0
        ? '0'
        : terms.map(({ coefficient, power }, index) => {
            const basis = request.basis?.[power]
            const constant = basis ? basis === '1' : power === 0
            const magnitude = Math.abs(coefficient)
            const unit = Math.abs(magnitude - 1) < zeroThreshold
            return (
              <span key={power} title={String(coefficient)}>
                {coefficient < 0 ? (index ? ' − ' : '−') : index ? ' + ' : ''}
                {(constant || !unit) && fmt(magnitude, 8)}
                {!constant &&
                  (basis ? (
                    <>
                      {!unit && '·'}(<Typeset text={basis} />)
                    </>
                  ) : (
                    <>
                      <i>{variable}</i>
                      {power > 1 && <sup>{power}</sup>}
                    </>
                  ))}
              </span>
            )
          })}
    </div>
  )
}

function summary(
  result: SolveResult,
  request: SolveRequest,
): { title: React.ReactNode; answer?: string; copy?: string } {
  const { value, remainder, roots, nodes, intervals } = result
  if (value != null)
    return {
      title: (
        <>
          <i>{symbol(request)}</i>({fmt(request.x!)})
        </>
      ),
      answer: fmt(value, 11),
      copy: String(value),
    }
  if (remainder != null) return { title: 'Số dư', answer: fmt(remainder), copy: String(remainder) }
  if (roots)
    return {
      title: <>x khi y = {fmt(request.target!)}</>,
      answer: roots.map((x) => fmt(x)).join(' ; ') || 'Không có nghiệm trong bảng',
      copy: roots.join('\n'),
    }
  if (intervals)
    return {
      title: request.op === 'isolating' ? 'Khoảng cách ly' : 'Khoảng đơn điệu',
      answer:
        intervals.map(([a, b]) => '[' + fmt(a) + ', ' + fmt(b) + ']').join('   ') ||
        'Không có khoảng phù hợp',
      copy: intervals.map((pair) => pair.join('\t')).join('\n'),
    }
  if (nodes)
    return {
      title: request.op === 'chebyshev' ? 'Mốc Chebyshev' : 'Mốc được chọn',
      answer: nodes.map((x) => fmt(x)).join(' ; '),
      copy: nodes.join('\n'),
    }
  return { title: request.op === 'multiply' ? 'Tích hai đa thức' : 'Đa thức nút' }
}

const Overview = memo(function Overview({ result, request }: AnswerProps) {
  const { title, answer, copy } = summary(result, request)
  return (
    <div className="pps-overview">
      <div className="pps-value">
        <h2 aria-live="polite">
          <span>{title}</span>
          {answer && (
            <>
              <span className="pps-equals">=</span>
              <strong className={answer.length > 20 ? 'pps-long-answer' : ''} title={copy}>
                {answer}
              </strong>
            </>
          )}
        </h2>
        {copy && <CopyButton label="Sao chép kết quả" getText={() => copy} />}
      </div>
      {result.coefficients && <Formula request={request} coefficients={result.coefficients} />}
      {result.sse != null && (
        <dl className="pps-errors">
          {(['sse', 'mse', 'rmse'] as const).map((key) => (
            <div key={key}>
              <dt>{key.toUpperCase()}</dt>
              <dd title={String(result[key])}>{fmt(result[key]!, 7)}</dd>
            </div>
          ))}
        </dl>
      )}
      {result.value != null &&
        request.nodes &&
        request.x != null &&
        (request.x < request.nodes[0]! || request.x > request.nodes.at(-1)!) && (
          <p className="pps-range-warning">
            Điểm cần tính nằm ngoài khoảng mốc. Đây là giá trị ngoại suy.
          </p>
        )}
    </div>
  )
})

function tableText(table: Table) {
  return [table.columns, ...table.rows].map((row) => row.join('\t')).join('\n')
}

// Twelve rows fill the capped table viewport, keeping the position of every
// later step stable. The full response remains available for copy and export.
const firstRows = 12
const cellsPerFrame = 1536

function useTableProgress(result: SolveResult, current: number, paused: boolean) {
  const [progress, setProgress] = useState<{
    result: SolveResult
    counts: Record<number, number>
  } | null>(null)
  const counts = progress?.result === result ? progress.counts : null
  const large = useMemo(
    () =>
      result.steps.flatMap(({ table }, index) => {
        if (table == null) return []
        const { rows, columns } = result.tables[table]!
        if (rows.length <= firstRows || rows.length * columns.length <= cellsPerFrame) return []
        return [
          {
            index,
            length: rows.length,
            batch: Math.max(1, Math.floor(cellsPerFrame / columns.length)),
          },
        ]
      }),
    [result],
  )

  useEffect(() => {
    if (paused) return
    // Process one batch per committed frame. A jump reprioritizes unfinished
    // tables without discarding the rows or scroll offsets already on screen.
    const pending = large.filter(({ index, length }) => (counts?.[index] ?? firstRows) < length)
    const next = pending.find(({ index }) => index >= current) ?? pending[0]
    if (!next) return
    const frame = requestAnimationFrame(() => {
      const visible = (counts?.[next.index] ?? firstRows) + next.batch
      startTransition(() => setProgress({ result, counts: { ...counts, [next.index]: visible } }))
    })
    return () => cancelAnimationFrame(frame)
  }, [result, current, paused, large, counts])
  return useMemo(() => {
    const visible: Record<number, number> = {}
    for (const { index } of large) visible[index] = counts?.[index] ?? firstRows
    return visible
  }, [large, counts])
}

function measureOverflow(box: Element) {
  if (!(box instanceof HTMLElement)) return
  const more = String(box.scrollWidth - box.clientWidth - box.scrollLeft > 1)
  if (box.dataset.more !== more) box.dataset.more = more
}

function useTableOverflow(list: ListRef, result: SolveResult) {
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const boxes = new Set(
        entries.map(({ target }) => (target.tagName === 'TABLE' ? target.parentElement : target)),
      )
      for (const box of boxes) if (box) measureOverflow(box)
    })
    if (!list.current) return
    for (const box of list.current.querySelectorAll('.pps-table-wrap')) {
      observer.observe(box)
      if (box.firstElementChild) observer.observe(box.firstElementChild)
    }
    return () => observer.disconnect()
  }, [list, result])
}

const TableRow = memo(function TableRow({
  table,
  index,
  selected,
  numbers,
}: {
  table: Table
  index: number
  selected: Set<number>
  numbers: ColumnLayout
}) {
  return (
    <tr>
      {table.rows[index]!.map((value, j) => {
        const marked = selected.has(index * table.columns.length + j)
        const label = numbers.labels[index]![j]
        const tail = numbers.tails[index]![j]!
        const before = numbers.left[j]! - ((label?.length ?? 0) - tail)
        const after = numbers.right[j]! - tail
        return (
          <td
            key={j}
            data-marked={marked || undefined}
            title={value != null ? String(value) : undefined}
            style={
              (before || after) && typeof value === 'number'
                ? ({
                    '--digit-before': before + 'ch',
                    '--digit-after': after + 'ch',
                  } as React.CSSProperties)
                : undefined
            }
          >
            {marked && <span className="sr-only">{table.highlightLabel} </span>}
            {typeof value === 'string' && label != null && /[Α-Ωα-ωϕ∇∑∏]/u.test(label) ? (
              <Typeset text={label} />
            ) : (
              label
            )}
          </td>
        )
      })}
    </tr>
  )
})

const StepTable = memo(function StepTable({
  table,
  count = table.rows.length,
}: {
  table: Table
  count?: number
}) {
  const selected = useMemo(
    () => new Set(table.highlights.map(([row, col]) => row * table.columns.length + col)),
    [table],
  )
  // Center the whole column of numbers, keeping decimal points aligned even
  // when some rows have a sign or an exponent and others are integers.
  const numbers = useMemo(() => {
    const left = table.columns.map(() => 0)
    const right = table.columns.map(() => 0)
    const labels = table.rows.map((row) =>
      row.map((value) => (typeof value === 'number' ? fmt(value) : value)),
    )
    const tails = labels.map((row, i) =>
      row.map((label, column) => {
        if (label == null || typeof table.rows[i]![column] !== 'number') return 0
        const split = label.search(/[.e]/)
        const width = split < 0 ? 0 : label.length - split
        left[column] = Math.max(left[column]!, label.length - width)
        right[column] = Math.max(right[column]!, width)
        return width
      }),
    )
    return { labels, tails, left, right }
  }, [table])
  if (!table.rows.length)
    return <p className="pps-detail-empty">Không có dòng nào thỏa điều kiện.</p>
  const pending = count < table.rows.length
  return (
    <>
      <div
        onScroll={(event) => measureOverflow(event.currentTarget)}
        className="pps-table-wrap"
        tabIndex={0}
      >
        <table aria-label={table.title} aria-busy={pending} aria-rowcount={table.rows.length + 1}>
          <thead>
            <tr>
              {table.columns.map((label, i) => (
                <th key={i} scope="col">
                  <Typeset text={label} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.slice(0, count).map((_, i) => (
              <TableRow key={i} table={table} index={i} selected={selected} numbers={numbers} />
            ))}
          </tbody>
        </table>
      </div>
      {!!selected.size && <div className="key-note">{table.highlightLabel}</div>}
    </>
  )
})

function readingArea(list: HTMLOListElement) {
  const pane = list.closest<HTMLElement>('.result-pane')!
  const standalone = ['auto', 'scroll'].includes(getComputedStyle(pane).overflowY)
  const scroller = standalone ? pane : document.scrollingElement!
  const top = standalone ? pane.getBoundingClientRect().top + pane.clientTop : 0
  const margin = parseFloat(getComputedStyle(list.firstElementChild!).scrollMarginTop) || 0
  // offsetTop is relative to the positioned list and ignores the entrance
  // transform of an individual step, even if selected before it is visible.
  return { scroller, margin, line: top + margin - list.getBoundingClientRect().top }
}

const StepPicker = memo(function StepPicker({
  steps,
  list,
  current,
  setCurrent,
}: {
  steps: Step[]
  list: ListRef
  current: number
  setCurrent: (n: number) => void
}) {
  const jump = useRef<{ scroller: Element; top: number } | null>(null)
  const arrival = useRef<Animation | null>(null)
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    const pane = list.current?.closest<HTMLElement>('.result-pane')
    if (!pane) return
    function update() {
      if (!list.current || list.current.hidden) return
      const { scroller, line } = readingArea(list.current)
      // Several short steps can share the same clamped scroll position.
      // Keep the explicit choice until the reader actually scrolls away.
      if (
        jump.current?.scroller === scroller &&
        Math.abs(jump.current.top - scroller.scrollTop) < 1
      )
        return
      jump.current = null
      const max = scroller.scrollHeight - scroller.clientHeight
      if (
        max > 1 &&
        scroller.scrollTop >= max - 1 &&
        (list.current.firstElementChild as HTMLLIElement).offsetTop < line
      ) {
        setCurrent(steps.length - 1)
        return
      }
      const anchors = list.current.children as HTMLCollectionOf<HTMLLIElement>
      let low = 0,
        high = anchors.length
      while (low < high) {
        const middle = Math.floor((low + high) / 2)
        if (anchors[middle]!.offsetTop <= line + 1) low = middle + 1
        else high = middle
      }
      setCurrent(Math.max(0, low - 1))
    }
    pane.addEventListener('scroll', update)
    window.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    update()
    return () => {
      pane.removeEventListener('scroll', update)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [list, steps, setCurrent])
  const goTo = useCallback(
    (index: number, keyboard = false) => {
      if (!list.current) return
      const target = list.current.children[index]
      if (!(target instanceof HTMLElement)) return
      const { scroller, line } = readingArea(list.current)
      scroller.scrollTop += target.offsetTop - line
      jump.current = { scroller, top: scroller.scrollTop }
      setCurrent(index)
      const heading = target.querySelector('h3')
      if (!heading) return
      if (keyboard) heading.focus({ preventScroll: true })
      arrival.current?.cancel()
      if (!reduceMotion) {
        arrival.current = heading.animate(
          [
            { color: 'var(--accent)', transform: 'translateX(5px)' },
            { color: 'inherit', transform: 'translateX(0)' },
          ],
          { duration: 150, easing: 'ease-out' },
        )
      }
    },
    [list, reduceMotion, setCurrent],
  )
  useEffect(() => {
    function onDigit(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        !/^[1-9]$/.test(event.key)
      )
        return
      const index = Number(event.key) - 1
      if (
        index >= steps.length ||
        !list.current ||
        list.current.closest('[hidden],[inert],[aria-busy="true"]')
      )
        return
      if (
        !(event.target instanceof Element) ||
        (event.target instanceof HTMLElement && event.target.isContentEditable) ||
        event.target.closest?.(
          'input,textarea,select,[role="textbox"],[role="combobox"],[aria-haspopup="menu"][aria-expanded="true"]',
        ) ||
        document.querySelector(
          'dialog[open],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]',
        )
      )
        return
      event.preventDefault()
      goTo(index, true)
    }
    window.addEventListener('keydown', onDigit)
    return () => {
      window.removeEventListener('keydown', onDigit)
      arrival.current?.cancel()
    }
  }, [goTo, list, steps.length])
  const start = Math.max(0, Math.min(current - 4, steps.length - 9))
  return (
    <div className="step-navigation">
      <nav className="step-track" aria-label="Chuyển bước">
        {steps.slice(start, start + 9).map(({ title }, offset) => {
          const i = start + offset
          return (
            <button
              key={i}
              onClick={() => goTo(i)}
              aria-current={i === current ? 'step' : undefined}
              aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
              title={title}
              aria-label={'Bước ' + (i + 1) + ', ' + title}
            >
              {i + 1}
            </button>
          )
        })}
      </nav>
      <label className="step-picker" title={`Bước ${current + 1} / ${steps.length} · Đi tới bước`}>
        Bước {current + 1} / {steps.length}
        <ChevronDown size={13} />
        <select
          aria-label="Đi tới bước"
          value={current}
          onChange={(event) => goTo(Number(event.target.value))}
        >
          {steps.map(({ title }, i) => (
            <option value={i} key={i}>
              {i + 1}. {title.slice(0, 70)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
})

const SolutionStep = memo(function SolutionStep({
  result,
  index,
  active,
  query,
  count,
}: {
  result: SolveResult
  index: number
  active: boolean
  query?: number
  count?: number
}) {
  const { title, text, table, kind } = result.steps[index]!
  return (
    <InView as="li" delay={Math.min(index, 2) * 0.022} aria-current={active ? 'step' : undefined}>
      <div className="step-heading">
        <h3 tabIndex={-1}>
          {kind === 'splinePieces' ? <SplineTitle /> : <Typeset text={title} />}
        </h3>
        {table != null && (
          <CopyButton
            label={'Sao chép bảng ' + result.tables[table]!.title}
            getText={() => tableText(result.tables[table]!)}
          />
        )}
      </div>
      {kind === 'splinePieces' ? (
        <SplinePieces table={result.tables[0]!} expansion={result.splineExpansion} />
      ) : kind === 'splineEvaluation' ? (
        <SplineEvaluation result={result} query={query!} />
      ) : (
        <p>
          <Typeset text={text} />
        </p>
      )}
      {table != null && <StepTable table={result.tables[table]!} count={count} />}
    </InView>
  )
})

export default function Results({
  result,
  request,
  operation,
  onQuery,
  toolSlot,
}: AnswerProps & {
  operation: Operation
  onQuery: (x: number) => void
  toolSlot: HTMLElement | null
}) {
  const [desktop, setDesktop] = useState(() => window.innerWidth >= 760)
  useEffect(() => {
    const width = matchMedia('(min-width:760px)')
    const sync = () => setDesktop(width.matches)
    width.addEventListener('change', sync)
    return () => width.removeEventListener('change', sync)
  }, [])
  const list = useRef<HTMLOListElement>(null)
  const [current, setCurrent] = useState(0)
  const [mode, setMode] = useState('solution')
  const reduceMotion = useReducedMotion()
  const hasPlot = result.curve || request.values || request.op === 'chebyshev'
  const plot = mode === 'plot' && !!hasPlot
  const counts = useTableProgress(result, current, plot)
  useTableOverflow(list, result)
  // Reserve only the missing space below the answer. This lets the last
  // heading reach the same reading line as every other step.
  useLayoutEffect(() => {
    const ol = list.current
    if (!ol) return
    const last = ol.lastElementChild as HTMLLIElement | null
    if (plot || !last) return
    const section = ol.parentElement!
    const pane = section.closest<HTMLElement>('.result-pane')!
    const overview = ol.nextElementSibling as HTMLElement
    const fitTail = () => {
      const { scroller, margin } = readingArea(ol)
      const gap = parseFloat(getComputedStyle(section).rowGap) || 0
      const bottom = parseFloat(getComputedStyle(pane).paddingBottom) || 0
      const missing =
        scroller.clientHeight - margin - last.offsetHeight - gap - overview.offsetHeight - bottom
      section.style.paddingBottom = Math.max(0, Math.ceil(missing) + 2) + 'px'
    }
    fitTail()
    const observer = new ResizeObserver(fitTail)
    observer.observe(last)
    observer.observe(overview)
    if (readingArea(ol).scroller === pane) observer.observe(pane)
    window.addEventListener('resize', fitTail)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fitTail)
      section.style.removeProperty('padding-bottom')
    }
  }, [list, result, plot, desktop])
  const solution = () =>
    [
      operation.name,
      ...result.steps.map(({ title, text, table, kind }, index) =>
        [
          String(index + 1) + '. ' + title,
          kind === 'splinePieces' || kind === 'splineEvaluation'
            ? text.replace(
                /S(\d+)\(/g,
                (_, digits: string) =>
                  'S' + digits.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'.charAt(Number(d))) + '(',
              )
            : text,
          table != null && tableText(result.tables[table]!),
        ]
          .filter(Boolean)
          .join('\n'),
      ),
      summary(result, request).copy,
    ]
      .filter(Boolean)
      .join('\n\n')

  const tools = (
    <div className="reader-tools">
      <div className="reader-choice" role="group" aria-label="Chế độ xem">
        <AnimatedBackground
          defaultValue={plot ? 'plot' : 'solution'}
          onValueChange={setMode}
          className="reader-highlight"
          transition={{ duration: reduceMotion ? 0 : 0.12 }}
        >
          <button data-id="solution" aria-pressed={!plot}>
            <ListOrdered size={16} />
            Lời giải
          </button>
          <button data-id="plot" aria-pressed={!!plot} disabled={!hasPlot}>
            <ChartSpline size={16} />
            Đồ thị
          </button>
        </AnimatedBackground>
      </div>
      {!plot && (
        <StepPicker steps={result.steps} list={list} current={current} setCurrent={setCurrent} />
      )}
      <CopyButton label="Sao chép lời giải" getText={solution} />
    </div>
  )

  return (
    <section className="pps-results" aria-label={'Lời giải ' + operation.name}>
      {desktop && toolSlot ? createPortal(tools, toolSlot) : tools}
      <ol ref={list} className="derivation" hidden={!!plot} style={{ position: 'relative' }}>
        {result.steps.map((_, index) => (
          <SolutionStep
            key={index}
            index={index}
            active={index === current}
            result={result}
            query={request.x}
            count={counts[index]}
          />
        ))}
      </ol>
      <Overview result={result} request={request} />
      {plot && request.op === 'fit' && !result.curve && (
        <p>Hàm không xác định tại một số điểm. Đồ thị chỉ hiển thị các mốc.</p>
      )}
      {plot && <Plot request={request} result={result} onQuery={onQuery} />}
    </section>
  )
}
