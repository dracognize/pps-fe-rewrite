import type { Pair, SolveRequest, SolveResult } from './contracts'
import { useLayoutEffect, useRef, useState } from 'react'
import { Expand, X } from 'lucide-react'
import { Button } from './components/ui/button'

type PlotProps = { request: SolveRequest; result: SolveResult; onQuery: (x: number) => void }

export function formatNumber(value: number, precision = 9) {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toPrecision(precision))
  return String(Number.isFinite(rounded) ? rounded : value)
}

// Normalize first so a wide domain never overflows while mapping to pixels.
function scale(values: number[], start: number, end: number, count: number) {
  const magnitude = Math.max(...values.map(Math.abs)) || 1
  const min = Math.min(...values) / magnitude
  const max = Math.max(...values) / magnitude
  const padding = max === min ? 0.5 : (max - min) * 0.05
  const lo = min - padding
  const hi = max + padding
  const px = (v: number) => start + ((v / magnitude - lo) / (hi - lo)) * (end - start)
  const ideal = ((hi - lo) * magnitude) / count
  const unit = 10 ** Math.floor(Math.log10(ideal))
  const step = [1, 2, 2.5, 5, 10].find((n) => n * unit >= ideal * 0.88)! * unit
  const first = Math.ceil((lo * magnitude) / step)
  const ticks: { pos: number; label: string }[] = []
  for (let i = 0; i < count * 2; i++) {
    const value = (first + i) * step
    if (!Number.isFinite(value) || value / magnitude > hi) break
    const label = formatNumber(value, 5)
    if (ticks.at(-1)?.label !== label) ticks.push({ pos: px(value), label })
  }
  return { px, ticks }
}

function Grid({
  x,
  y,
  width,
  height,
  flat,
}: {
  x: ReturnType<typeof scale>
  y: ReturnType<typeof scale>
  width: number
  height: number
  flat: boolean
}) {
  const left = flat ? 18 : 52
  const base = flat ? height / 2 : height - 28
  return (
    <g className="pps-grid">
      {x.ticks.map(({ pos, label }) => (
        <g key={label}>
          <line
            x1={pos}
            x2={pos}
            y1={flat ? base - 8 : 8}
            y2={base + 4}
            className={label === '0' ? 'is-axis' : ''}
          />
          <text x={pos} y={base + 19} textAnchor="middle">
            {label}
          </text>
        </g>
      ))}
      {y.ticks.map(({ pos, label }) => (
        <g key={label}>
          <line
            x1={left}
            x2={width - 16}
            y1={pos}
            y2={pos}
            className={label === '0' ? 'is-axis' : ''}
          />
          <text x={left - 9} y={pos + 4} textAnchor="end">
            {label}
          </text>
        </g>
      ))}
      <line x1={left} x2={width - 16} y1={base} y2={base} className="is-axis" />
    </g>
  )
}

function Label({
  point,
  width,
  flat,
  preview,
}: {
  point: Pair & { px: number; py: number }
  width: number
  flat: boolean
  preview: boolean
}) {
  const [x, y] = point
  const text = flat ? formatNumber(x, 8) : formatNumber(x, 6) + ' , ' + formatNumber(y, 7)
  const w = Math.min(text.length * 7.3 + 22, width - 12)
  const left = Math.max(6, Math.min(width - w - 6, point.px - w / 2))
  const top = point.py < 50 ? point.py + 16 : point.py - 42
  return (
    <g transform={`translate(${left} ${top})`} className={preview ? 'pps-preview' : 'pps-pin'}>
      <rect width={w} height="26" rx="6" />
      <text x={w / 2} y="17" textAnchor="middle">
        {text}
      </text>
    </g>
  )
}

function Graph({ result, request, onQuery }: PlotProps) {
  const svg = useRef<SVGSVGElement>(null)
  const [{ width, height }, setSize] = useState({ width: 680, height: 290 })
  const [cursor, setCursor] = useState<number | null>(null)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      if (width && height) setSize({ width, height })
    })
    if (svg.current) observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])

  const flat = request.op === 'chebyshev'
  const nodes: Pair[] = flat
    ? result.nodes!.map((x) => [x, 0])
    : (request.values || []).map((y, i) => [request.nodes![i]!, y])
  const curve = result.curve || []
  const target = request.target
  const roots: Pair[] = target == null ? [] : (result.roots || []).map((x) => [x, target])
  const samples = curve.length ? curve : nodes
  const points = [...samples, ...nodes, ...roots]
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  if (flat) xs.push(request.lower, request.upper)
  if (request.target != null) ys.push(request.target)
  const x = scale(xs, flat ? 18 : 52, width - 16, Math.max(2, Math.floor((width - 60) / 70)))
  const y = flat
    ? { ticks: [], px: () => height / 2 }
    : scale(ys, height - 28, 10, Math.max(2, Math.floor(height / 46)))
  const pos = ([a, b]: Pair) => `${x.px(a)},${y.px(b)}`
  const inside = request.x != null && request.x >= Math.min(...xs) && request.x <= Math.max(...xs)
  const query: Pair | null = result.value != null && inside ? [request.x, result.value] : null
  const hovered = cursor == null ? undefined : samples[cursor]
  const focus = hovered ?? query
  const writable = curve.length > 0 && request.x != null
  const pointLabel = (point: Pair) => (flat ? String(point[0]) : point.join(', '))

  function closest(pixel: number) {
    return samples.reduce(
      (best, sample, i) =>
        Math.abs(x.px(sample[0]) - pixel) < Math.abs(x.px(samples[best]![0]) - pixel) ? i : best,
      0,
    )
  }
  function handleKey(event: React.KeyboardEvent<SVGSVGElement>) {
    const start = cursor ?? (query ? closest(x.px(query[0])) : 0)
    const last = samples.length - 1
    const directions: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowUp: 1,
    }
    if (Object.hasOwn(directions, event.key)) {
      const step = event.shiftKey ? 10 : 1
      setCursor(Math.max(0, Math.min(last, start + directions[event.key]! * step)))
    } else if (event.key === 'Home') setCursor(0)
    else if (event.key === 'End') setCursor(last)
    else if (event.key === 'Enter' && writable) {
      onQuery(samples[start]![0])
      setCursor(null)
    } else if (event.key === 'Escape' && cursor != null) setCursor(null)
    else return
    event.preventDefault()
  }
  const pointerIndex = (event: React.MouseEvent<SVGSVGElement>) =>
    closest(event.clientX - event.currentTarget.getBoundingClientRect().left)
  const hint =
    'Dùng phím mũi tên để đọc tọa độ.' +
    (writable ? ' Nhấn Enter hoặc bấm vào đồ thị để tính tại mốc mới.' : '')
  return (
    <svg
      ref={svg}
      className="pps-graph"
      data-editable={writable}
      tabIndex={0}
      role="slider"
      aria-label={hint}
      aria-valuemin={0}
      aria-valuemax={samples.length - 1}
      aria-valuenow={cursor ?? (query ? closest(x.px(query[0])) : 0)}
      aria-valuetext={pointLabel(focus || samples[0]!)}
      onPointerMove={(event) => setCursor(pointerIndex(event))}
      onPointerLeave={() => setCursor(null)}
      onBlur={() => setCursor(null)}
      onKeyDown={handleKey}
      onClick={(event) => {
        if (writable) onQuery(samples[pointerIndex(event)]![0])
        setCursor(null)
      }}
    >
      <title>{hint}</title>
      <Grid {...{ x, y, width, height, flat }} />
      {result.intervals?.map(([start, end], i) => (
        <line
          key={i}
          y1={height - 28}
          y2={height - 28}
          x1={x.px(start)}
          x2={x.px(end)}
          stroke="var(--accent)"
          strokeOpacity={i % 2 ? 0.36 : 0.8}
          strokeWidth="3"
        />
      ))}
      {curve.length > 0 && <polyline className="pps-curve" points={curve.map(pos).join(' ')} />}
      {request.target != null && (
        <line
          className="pps-guide"
          x1="52"
          y1={y.px(request.target)}
          x2={width - 16}
          y2={y.px(request.target)}
        />
      )}
      {inside && (
        <line
          className="pps-guide"
          x1={x.px(request.x)}
          x2={x.px(request.x)}
          y1={query ? y.px(query[1]) : 10}
          y2={height - 28}
        />
      )}
      {nodes.map(([a, b], i) => (
        <circle
          key={i}
          className="pps-sample"
          data-dim={!!result.values && !result.nodes!.includes(a)}
          cx={x.px(a)}
          cy={y.px(b)}
          r={nodes.length > 35 ? 2.4 : 4.75}
        />
      ))}
      {[...roots, ...(query ? [query] : [])].map((p, i) => (
        <g key={i} transform={`translate(${pos(p)})`} className="pps-marker">
          <circle r="12" opacity=".13" />
          <path d="M 0 -8 L 8 0 L 0 8 L -8 0 Z" stroke="white" strokeWidth="2" />
        </g>
      ))}
      {hovered && (
        <g transform={`translate(${pos(hovered)})`}>
          <circle r="5" stroke="white" strokeWidth="2" fill="var(--ink)" />
        </g>
      )}
      {focus && (
        <Label
          point={Object.assign([...focus] as Pair, { px: x.px(focus[0]), py: y.px(focus[1]) })}
          width={width}
          flat={flat}
          preview={!!hovered}
        />
      )}
    </svg>
  )
}

function legendLabel(op: string) {
  if (op.startsWith('fit')) return 'Đường hồi quy'
  if (op.startsWith('spline')) return 'Spline'
  if (op === 'derivative') return 'Đạo hàm'
  if (['multiply', 'divide', 'evaluate'].includes(op)) return 'Đa thức'
  return 'Đường nội suy'
}

export default function Plot(props: PlotProps) {
  const modal = useRef<HTMLDialogElement>(null)
  const [expanded, setExpanded] = useState(false)
  const { request, result } = props
  const flat = request.op === 'chebyshev'
  const legend = (
    <div className="pps-legend">
      {result.curve && (
        <span>
          <b className="line" />
          {legendLabel(request.op)}
        </span>
      )}
      {(flat || request.values) && (
        <span>
          <b className="dot" />
          {result.nodes ? (flat ? 'Mốc Chebyshev' : 'Mốc được chọn') : 'Dữ liệu'}
        </span>
      )}
      {request.x != null && (
        <span>
          <b className="diamond" />
          Điểm cần tính
        </span>
      )}
      {request.target != null && (
        <span>
          <b className="diamond" />y = {formatNumber(request.target)}
        </span>
      )}
    </div>
  )
  return (
    <figure className="pps-plot" data-flat={flat}>
      <figcaption>
        {legend}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title="Phóng to đồ thị"
          aria-label="Phóng to đồ thị"
          onClick={() => {
            setExpanded(true)
            modal.current?.showModal()
          }}
        >
          <Expand size={15} />
        </Button>
      </figcaption>
      <Graph {...props} />
      <dialog
        className="pps-plot-modal"
        ref={modal}
        onClose={() => setExpanded(false)}
        aria-label="Đồ thị phóng to"
      >
        <div>
          {legend}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Đóng đồ thị"
            onClick={() => modal.current?.close()}
          >
            <X size={18} />
          </Button>
        </div>
        {expanded && <Graph {...props} />}
      </dialog>
    </figure>
  )
}
