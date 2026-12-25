import { stencils } from './methodScene'
import { useId, useRef } from 'react'
import {
  PanelLeftOpen,
  PanelLeftClose,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CornerDownLeft,
  History,
  Keyboard,
  Search,
  X,
  Check,
  BookOpen,
} from 'lucide-react'
import { DragRegion, WindowControls } from './WindowControls'
import { TextLoop } from './components/motion-primitives/text-loop'
import { Menubar } from 'radix-ui'
import { motion } from 'motion/react'
import { Button } from './components/ui/button'
import {
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandEmpty,
} from './components/ui/command'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './components/ui/dialog'
import { operations, operationFor } from './model'

import type { Operation, Op, HistoryEntry, Modal, Draft } from './model'
type Selection = { operation: Operation; select: (op: Op) => void }
type ToolbarProps = Selection & {
  modal: Modal
  setModal: (modal: Modal) => void
  recent: readonly HistoryEntry[]
  restore: (draft: Draft) => void
  clear: () => void
  focus: boolean
  toggleInput: () => void
  setToolSlot: (element: HTMLDivElement | null) => void
  changed: boolean | null
}
const groups = [...new Set(operations.map((item) => item.group))]
const inGroup = (group: string) => operations.filter((item) => item.group === group)
// Each family gets a miniature plot. Offset strokes give the curves a bevel.
const plots: [string, string, [number, number][]][] = [
  [
    '#fff5c2',
    'M4 27Q10 3 19 17T36 8',
    [
      [4, 27],
      [19, 17],
      [36, 8],
    ],
  ],
  [
    '#ceffff',
    'M5 29Q6 7 34 6M6 32Q32 30 34 10',
    [
      [6, 29],
      [34, 7],
    ],
  ],
  [
    '#ffcab3',
    'M5 26L16 10L26 24L35 13',
    [
      [5, 26],
      [16, 10],
      [26, 24],
      [35, 13],
    ],
  ],
  [
    '#e2ffcc',
    'M4 30C22 30 12 8 23 8S26 26 36 26',
    [
      [4, 30],
      [23, 8],
      [36, 26],
    ],
  ],
  [
    '#f9bef0',
    'M4 30L36 7',
    [
      [6, 20],
      [14, 29],
      [20, 13],
      [26, 20],
      [33, 6],
    ],
  ],
  ['#b6c6ff', 'M4 8C14 43 26 43 36 8M5 27Q20 -8 35 27', []],
]

function GroupIcon({ group }: { group: string }) {
  const id = useId()
  const plot = plots[groups.indexOf(group)]
  if (!plot) return null
  const [color, path, dots] = plot
  return (
    <svg className="plot-icon" viewBox="0 0 40 40" aria-hidden style={{ color }}>
      <defs>
        <linearGradient id={id} x2="0.45" y2="1">
          <stop stopColor="white" />
          <stop offset=".42" stopColor={color} />
          <stop offset=".75" stopColor={color} />
          <stop offset="1" stopColor="white" />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round">
        <path d={path} stroke={color} opacity=".36" transform="translate(0 2)" strokeWidth="4" />
        <path d={path} stroke={'url(#' + id + ')'} strokeWidth="3.2" />
      </g>
      {dots.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3.1" fill="white" stroke={color} strokeWidth="1.4" />
      ))}
    </svg>
  )
}

// Miniature five-node stencils (six for Bessel) preview the reading direction.
function Stencil({ id }: { id: Op }) {
  const order = stencils[id.replace('newton_equal_', 'newton_')]
  if (!order)
    return (
      <svg className="stencil" viewBox="0 0 36 36" aria-hidden>
        <path d="M3 28Q11 -8 18 18T33 8" stroke="#c1b8fa" fill="none" strokeWidth="2" />
        {[
          [3, 28],
          [12, 8],
          [18, 18],
          [25, 28],
          [33, 8],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="2.6" fill="#ff999d" />
        ))}
      </svg>
    )
  return (
    <svg className="stencil" viewBox="0 0 36 36" aria-hidden>
      {order.map((rows, col) =>
        Array.from({ length: order.length - col }, (_, row) => {
          const selected = rows.includes(String(row))
          const step = 29 / (order.length - 1)
          return (
            <circle
              key={row}
              cx={3 + step * col}
              cy={3 + step * row}
              r={selected ? 2.4 : 1.6}
              fill={selected ? '#ff989d' : '#787fa1'}
            />
          )
        }),
      )}
    </svg>
  )
}

function MethodDock({ operation, select }: Selection) {
  function reflect({ currentTarget, clientX }: React.PointerEvent<HTMLElement>) {
    const bounds = currentTarget.getBoundingClientRect()
    currentTarget.style.setProperty('--light', clientX - bounds.left + 'px')
  }
  return (
    <Menubar.Root
      onPointerMove={reflect}
      className="method-dock"
      aria-label="Nhóm phương pháp"
      loop
    >
      {groups.map((group, i) => (
        <Menubar.Menu key={group} value={group}>
          <Menubar.Trigger
            className="dock-key"
            aria-label={group}
            title={group}
            style={{ '--tint': plots[i]?.[0] } as React.CSSProperties}
            aria-current={operation.group === group ? 'true' : undefined}
          >
            {operation.group === group && (
              <motion.span
                layoutId="dock-glass"
                className="lens"
                transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              />
            )}
            <GroupIcon group={group} />
            <span className="group-name">{group}</span>
          </Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="method-menu" sideOffset={6} collisionPadding={12} loop>
              <Menubar.Label>
                <GroupIcon group={group} />
                {group}
              </Menubar.Label>
              {inGroup(group).map((item) => (
                <Menubar.Item
                  key={item.id}
                  aria-current={item.id === operation.id ? 'page' : undefined}
                  onSelect={() => select(item.id)}
                  textValue={item.name}
                >
                  {i === 0 && <Stencil id={item.id} />}
                  <div>
                    {item.name}
                    <small>{item.description}</small>
                  </div>
                  {item.id === operation.id && <Check size={17} />}
                </Menubar.Item>
              ))}
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      ))}
    </Menubar.Root>
  )
}

export function MethodHeading({ operation, select, search }: Selection & { search: () => void }) {
  const methods = inGroup(operation.group)
  const index = methods.indexOf(operation)
  function adjacent(offset: number) {
    return methods[(index + offset + methods.length) % methods.length] ?? operation
  }
  return (
    <div className="method-heading">
      <div className="method-context">
        <span>{operation.group}</span>
        <div className="cycle">
          {[-1, 1].map((offset) => {
            const next = adjacent(offset)
            return (
              <button
                key={offset}
                title={next.name}
                aria-label={(offset < 0 ? 'Trước, ' : 'Sau, ') + next.name}
                onClick={() => select(next.id)}
              >
                {offset < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
              </button>
            )
          })}
        </div>
      </div>
      <div className="heading-line">
        <h1>
          <button onClick={search} aria-label={'Đổi phương pháp, hiện tại ' + operation.name}>
            <TextLoop>{operation.name}</TextLoop>
            <ChevronDown size={18} />
          </button>
        </h1>
      </div>
      <p>{operation.description}</p>
    </div>
  )
}
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
}
function match(value: string, query: string, keywords: string[] = []) {
  const haystack = normalize([value, ...keywords].join(' '))
  const phrase = normalize(query).trim().replace(/\s+/g, ' ')
  const name = normalize(keywords[0] ?? '')
  if (name === phrase) return 1
  if (name.includes(phrase)) return 0.9
  const words = haystack.split(/[\s_.,]+/)
  return phrase.split(' ').every((token) => words.some((word) => word.startsWith(token))) ? 0.5 : 0
}

function SearchPalette({ operation, select }: Selection) {
  const navigated = useRef(false)
  // cmdk can still point to the previous match when Enter follows input immediately.
  function selectExact(event: React.KeyboardEvent<HTMLDivElement>) {
    if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) navigated.current = true
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || navigated.current) return
    if (!(event.target instanceof HTMLInputElement)) return
    const phrase = normalize(event.target.value).trim().replace(/\s+/g, ' ')
    const item = operations.find((op) => normalize(op.name) === phrase)
    if (!item) return
    event.preventDefault()
    event.stopPropagation()
    select(item.id)
  }
  return (
    <Command onKeyDownCapture={selectExact} filter={match} label="Tìm phương pháp" loop>
      <CommandInput
        onValueChange={() => {
          navigated.current = false
        }}
        placeholder="Nhập tên hoặc loại bài toán…"
        aria-label="Tìm phương pháp"
      />
      <CommandList>
        <CommandEmpty>Không tìm thấy phương pháp phù hợp.</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group} heading={group}>
            {inGroup(group).map((item) => (
              <CommandItem
                key={item.id}
                value={item.id}
                keywords={[item.name, item.group, item.description]}
                onSelect={() => select(item.id)}
              >
                <GroupIcon group={group} />
                {item.name}
                {item.id === operation.id && <Check className="ml-auto" />}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <div className="palette-footer">
        <kbd>↑</kbd>
        <kbd>↓</kbd> Di chuyển{' '}
        <kbd>
          <CornerDownLeft size={12} />
        </kbd>{' '}
        Chọn <kbd>Esc</kbd> Đóng
      </div>
    </Command>
  )
}

const titles = { search: 'Tìm phương pháp', recent: 'Lịch sử tính', help: 'Sử dụng PPS' }
export function Toolbar({
  operation,
  modal,
  setModal,
  select,
  recent,
  restore,
  clear,
  focus,
  toggleInput,
  setToolSlot,
  changed,
}: ToolbarProps) {
  const label = focus ? 'Hiện nhập liệu' : 'Ẩn nhập liệu'
  return (
    <header className="toolbar">
      <div className="bar-start">
        <div
          className="brand"
          title="PPS — Phương pháp số"
          data-webview-drag=""
          data-webview-maximize="double"
        >
          <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d="M3 23 Q12 -3 20 14 T37 5"
                transform={'translate(0 ' + i * 3 + ')'}
                stroke={['#fff5c2', '#ffcab3', '#f9bef0', '#b6c6ff', '#ceffff'][i]}
                strokeWidth="2"
                fill="none"
              />
            ))}
          </svg>
          <b aria-label="Phương pháp số">PPS</b>
        </div>
        {focus ? (
          <button className="focus-name" title={operation.name} onClick={() => setModal('search')}>
            <TextLoop>{operation.name}</TextLoop>
            <ChevronDown size={15} />
          </button>
        ) : (
          <MethodDock {...{ operation, select }} />
        )}
        <button
          className="toggle-input"
          onClick={toggleInput}
          aria-controls="inputs"
          aria-expanded={!focus}
          aria-label={label}
          title={label + ' (Ctrl B)'}
          aria-keyshortcuts="Control+B"
        >
          {focus ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          <span>{focus ? 'Hiện' : 'Ẩn'}</span>
        </button>
      </div>
      <DragRegion />
      <button
        className="open-search"
        aria-label="Tìm phương pháp"
        title="Tìm phương pháp (Ctrl K)"
        onClick={() => setModal('search')}
      >
        <Search size={15} />
        <span>Tìm phương pháp</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="tool-slot" ref={setToolSlot} inert={changed || undefined} />
      <div className="actions">
        <Button
          variant="ghost"
          aria-label="Lịch sử tính"
          title="Lịch sử tính"
          onClick={() => setModal('recent')}
        >
          <History />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Hướng dẫn và phím tắt"
          title="Hướng dẫn và phím tắt"
          onClick={() => setModal('help')}
        >
          <Keyboard />
        </Button>
      </div>
      <WindowControls />
      <Dialog open={!!modal} onOpenChange={(open) => !open && setModal(null)}>
        <DialogContent
          className={modal === 'search' ? 'palette' : 'tool-dialog'}
          showCloseButton={modal !== 'search'}
        >
          <DialogTitle className={modal === 'search' ? 'sr-only' : ''}>
            {modal && titles[modal]}
          </DialogTitle>
          <DialogDescription className="sr-only">Phương pháp số</DialogDescription>
          {modal === 'search' && <SearchPalette operation={operation} select={select} />}
          {modal === 'recent' && (
            <>
              <p>Các phép tính trong phiên này. Chọn một dòng để mở lại dữ liệu.</p>
              {recent.length ? (
                <>
                  <div className="recent-list">
                    {recent.map(({ draft, label, time }, i) => (
                      <button key={i} onClick={() => restore(draft)}>
                        <span>
                          {operationFor(draft.op).name}
                          <small>{label}</small>
                        </span>
                        <time>{time}</time>
                      </button>
                    ))}
                  </div>
                  <Button variant="outline" onClick={clear}>
                    <X />
                    Xóa lịch sử
                  </Button>
                </>
              ) : (
                <p>Chưa có phép tính nào được lưu.</p>
              )}
            </>
          )}
          {modal === 'help' && (
            <>
              <p>
                <BookOpen size={17} /> Chọn một phương pháp để xem ví dụ. Bạn có thể dán hai cột x,
                y từ bảng tính vào ô đầu tiên hoặc nhập tệp dữ liệu.
              </p>
              <p>
                Các mốc x cần tăng dần. Dùng dấu chấm cho phần thập phân. Chọn một vị trí trên đường
                cong để tính tại hoành độ đó.
              </p>
              <p>
                Nút <b>Dữ liệu mẫu</b> thay bộ dữ liệu hiện tại bằng ví dụ của phương pháp đang
                chọn. Lịch sử giữ tối đa 20 phép tính đến khi đóng ứng dụng.
              </p>
              <div className="shortcuts">
                <span>Tìm phương pháp</span>
                <kbd>Ctrl K</kbd>
                <span>Ẩn hoặc hiện nhập liệu</span>
                <kbd>Ctrl B</kbd>
                <span>Bật hoặc tắt toàn màn hình</span>
                <kbd>F11</kbd>
                <span>Đi tới bước khi đọc lời giải</span>
                <kbd>1–9</kbd>
                <span>Xem lời giải</span>
                <kbd>Ctrl Enter</kbd>
                <span>Đóng hộp thoại</span>
                <kbd>Esc</kbd>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </header>
  )
}
