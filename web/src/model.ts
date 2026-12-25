import { requestSchema, type SolveRequest } from './contracts.ts'

export type Op = SolveRequest['op']
export type Field = keyof typeof labels
export type Draft = Record<Exclude<Field, 'boundary'>, string> & {
  op: Op
  points: [string, string][]
  boundary: string[][]
}
export type Modal = 'search' | 'recent' | 'help' | null
export type HistoryEntry = { draft: Draft; label: string; time: string }
export type Operation = {
  group: string
  id: Op
  name: string
  description: string
  fields: Field[]
  data: 'pairs' | 'nodes' | 'none'
}
type OperationRow = [Op, string, string, Field[]?, Operation['data']?]

// Inputs and request serialization share the same list of visible fields.
// Hidden fields stay in the draft so changing methods never clears a calculation.
const family = (group: string, rows: OperationRow[]): Operation[] =>
  rows.map(([id, name, description, fields = ['x'], data = 'pairs']) => ({
    id,
    name,
    description,
    group,
    fields,
    data,
  }))

export const operations = [
  ...family('Nội suy', [
    ['newton_forward', 'Newton tiến', 'Lập bảng tỷ sai phân từ mốc đầu tiên.'],
    ['newton_backward', 'Newton lùi', 'Lập bảng tỷ sai phân từ mốc cuối cùng.'],
    ['newton_equal_forward', 'Newton tiến cách đều', 'Dùng sai phân tiến trên lưới đều.'],
    ['newton_equal_backward', 'Newton lùi cách đều', 'Dùng sai phân lùi trên lưới đều.'],
    ['lagrange', 'Lagrange', 'Nội suy bằng tổng các đa thức cơ sở Lagrange.'],
    ['gauss1', 'Gauss I', 'Từ mốc giữa, lấy mốc bên phải trước. Cần số mốc lẻ, cách đều.'],
    ['gauss2', 'Gauss II', 'Từ mốc giữa, lấy mốc bên trái trước. Cần số mốc lẻ, cách đều.'],
    ['stirling', 'Stirling', 'Nội suy quanh mốc chính giữa của một số lẻ mốc cách đều.'],
    ['bessel', 'Bessel', 'Nội suy giữa hai mốc trung tâm. Cần số mốc chẵn, cách đều.'],
  ]),
  ...family('Nội suy ngược', [
    [
      'inverse',
      'Nội suy hàm ngược',
      'Tìm x theo y trên từng khoảng đơn điệu.',
      ['target', 'count', 'method'],
    ],
    [
      'inverse_iteration',
      'Lặp điểm bất động',
      'Tìm x theo y trên lưới đều với sai số cho trước.',
      ['target', 'count', 'tolerance'],
    ],
  ]),
  ...family('Mốc và khoảng', [
    ['select', 'Chọn mốc nội suy', 'Lấy một dãy mốc liên tiếp quanh x.', ['x', 'count']],
    ['select_equal', 'Chọn mốc cách đều', 'Lấy các mốc quanh x trên lưới đều.', ['x', 'count']],
    ['monotonic', 'Khoảng đơn điệu', 'Tách các đoạn tăng và giảm trong bảng điểm.', []],
    ['isolating', 'Khoảng cách ly', 'Tìm những khoảng đơn điệu chứa mức y cần tìm.', ['target']],
    [
      'chebyshev',
      'Mốc Chebyshev',
      'Sinh các mốc Chebyshev giữa hai cận.',
      ['lower', 'upper', 'count'],
      'none',
    ],
  ]),
  ...family('Spline', [
    ['spline_linear', 'Spline bậc một', 'Nối từng cặp điểm bằng một đoạn thẳng.'],
    [
      'spline_quadratic',
      'Spline bậc hai',
      'Ghép các cung parabol có cùng tiếp tuyến tại điểm nối.',
      ['x', 'alpha', 'beta', 'gamma'],
    ],
    [
      'spline_cubic',
      'Spline bậc ba',
      'Ghép các đoạn bậc ba với hai điều kiện biên.',
      ['x', 'boundary'],
    ],
  ]),
  ...family('Bình phương tối thiểu', [
    ['fit_linear', 'Hồi quy tuyến tính', 'Khớp đường thẳng với các điểm đo.'],
    ['fit_quadratic', 'Hồi quy bậc hai', 'Khớp một parabol với các điểm đo.'],
    ['fit', 'Hệ hàm cơ sở', 'Khớp tổ hợp tuyến tính của các hàm tự chọn.', ['x', 'basis']],
  ]),
  ...family('Đa thức', [
    ['evaluate', 'Giá trị đa thức', 'Tính P(x) bằng sơ đồ Horner.', ['a', 'x'], 'none'],
    [
      'divide',
      'Chia đa thức',
      'Tìm thương và số dư khi chia cho đa thức bậc nhất.',
      ['a', 'b'],
      'none',
    ],
    ['multiply', 'Nhân đa thức', 'Nhân với một đa thức bậc nhất.', ['a', 'b'], 'none'],
    ['derivative', 'Đạo hàm cấp k', 'Tính đạo hàm của đa thức tại x.', ['a', 'order', 'x'], 'none'],
    [
      'node_polynomial',
      'Đa thức nút',
      'Khai triển tích các thừa số (xᵏ − xᵢ).',
      ['variable', 'power'],
      'nodes',
    ],
  ]),
]

export const initialDraft: Draft = {
  op: 'newton_forward',
  points: [
    ['0', '1'],
    ['1', '2.8'],
    ['2', '2.2'],
    ['3', '3.6'],
    ['4', '3.1'],
  ],
  x: '2.5',
  target: '2.5',
  count: '3',
  method: 'lagrange',
  tolerance: '1e-8',
  lower: '-1',
  upper: '1',
  alpha: '1',
  beta: '1',
  gamma: '0',
  boundary: [
    ['1', '0', '0', '0', '0'],
    ['0', '0', '0', '1', '0'],
  ],
  basis: '1\nx\nx^2',
  a: '1 -2 0 1',
  b: '-1 1',
  order: '1',
  power: '1',
  variable: 'x',
}

function requireInput(ok: unknown, message: string, field?: string): asserts ok {
  if (!ok) throw Object.assign(new Error(message), { field })
}

export function operationFor(op: Op) {
  const method = operations.find((item) => item.id === op)
  requireInput(method, 'Hãy chọn một phương pháp có trong danh sách.', 'op')
  return method
}

export function sampleDraft(op: Op) {
  operationFor(op)
  const draft = structuredClone(initialDraft)
  draft.op = op
  if (op === 'bessel') draft.points.push(['5', '2.4'])
  if (op === 'chebyshev') draft.count = '8'
  if (op === 'inverse_iteration') {
    draft.points = [
      ['10', '3'],
      ['12', '7'],
      ['14', '11'],
      ['16', '15'],
      ['18', '19'],
    ]
    draft.target = '5'
  }
  return draft
}

export function changeOp(draft: Draft, op: Op) {
  operationFor(op)
  if (op === draft.op) return draft
  // Only replace stock examples. A hand-edited table survives method switches.
  if (JSON.stringify(draft) === JSON.stringify(sampleDraft(draft.op))) return sampleDraft(op)
  return { ...draft, op }
}

export const labels = {
  x: 'Điểm cần tính',
  target: 'Giá trị y',
  count: 'Số mốc',
  tolerance: 'Sai số ε',
  method: 'Phương pháp nội suy',
  lower: 'Cận dưới',
  upper: 'Cận trên',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  variable: 'Tên biến',
  power: 'Số mũ k',
  order: 'Cấp đạo hàm k',
  a: 'Hệ số đa thức A',
  b: 'Hệ số bậc nhất B',
  basis: 'Hàm cơ sở',
  boundary: 'Điều kiện biên',
}

function asNumber(text: string, label: string, field?: string) {
  const raw = String(text).trim().replace('−', '-').replace(',', '.')
  requireInput(raw, `Hãy nhập ${label}.`, field)
  requireInput(
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) && Number.isFinite(Number(raw)),
    `${label} cần là một số hữu hạn.`,
    field,
  )
  return Number(raw)
}

function lines(text: string) {
  const rows = text
    .split(/\r\n?|\n/)
    .map((row) => row.split('#', 1)[0]!.trim())
    .filter(Boolean)
  requireInput(rows.length, 'Không có dữ liệu để nhập.')
  return rows
}

function coefficients(text: string, field: 'a' | 'b') {
  const tokens = lines(text).flatMap((line) => line.split(/[\s,;]+/))
  const values = tokens.map((value, i) => asNumber(value, `hệ số ${field}${i}`, field))
  if (field === 'a') requireInput(values.length <= 256, 'A có tối đa 256 hệ số.', field)
  else
    requireInput(
      values.length === 2 && values[1] !== 0,
      'Nhập hai hệ số b₀, b₁ với b₁ khác 0.',
      field,
    )
  return values
}

// Match the C++ grid and endpoint checks before submitting a request.
export const zeroThreshold = 1e-12

const uniform = new Set([
  'newton_equal_forward',
  'newton_equal_backward',
  'gauss1',
  'gauss2',
  'stirling',
  'bessel',
  'select_equal',
  'inverse_iteration',
])

function dataFor({ points, op }: Draft, data: Operation['data']) {
  if (data === 'none') return {}
  const minimum = data === 'nodes' ? 1 : op === 'fit_quadratic' ? 3 : 2
  requireInput(
    points.length >= minimum && points.length <= 128,
    `Cần từ ${minimum} đến 128 mốc.`,
    'points',
  )
  const nodes = points.map(([x], i) => asNumber(x, `x ở dòng ${i + 1}`, `x${i}`))
  if (data === 'nodes') return { nodes }
  const values = points.map(([, y], i) => asNumber(y, `y ở dòng ${i + 1}`, `y${i}`))
  const step = (nodes.at(-1)! - nodes[0]!) / (nodes.length - 1)
  const tolerance = Math.min(1e-9 * step, zeroThreshold * Math.max(1, step))
  for (let i = 1; i < nodes.length; i++) {
    requireInput(
      nodes[i]! > nodes[i - 1]!,
      `x ở dòng ${i + 1} phải lớn hơn x ở dòng ${i}.`,
      `x${i}`,
    )
  }
  if (uniform.has(op)) {
    for (let i = 1; i < nodes.length; i++) {
      requireInput(
        Math.abs(nodes[i]! - nodes[i - 1]! - step) <= tolerance,
        `${operationFor(op).name} cần các mốc x cách đều. Kiểm tra dòng ${i + 1}.`,
        `x${i}`,
      )
    }
  }
  if (op === 'bessel')
    requireInput(
      nodes.length % 2 === 0,
      'Bessel cần số mốc chẵn. Hãy thêm hoặc bớt một dòng.',
      'points',
    )
  if (['gauss1', 'gauss2', 'stirling'].includes(op)) {
    requireInput(
      nodes.length % 2 === 1,
      `${operationFor(op).name} cần số mốc lẻ. Hãy thêm hoặc bớt một dòng.`,
      'points',
    )
  }
  return { nodes, values }
}

function readField(draft: Draft, field: Field) {
  if (field === 'boundary') {
    return draft.boundary.map((row, i) =>
      row.map((value, j) =>
        asNumber(value, `hệ số biên hàng ${i + 1}, cột ${j + 1}`, `boundary${i}${j}`),
      ),
    )
  }
  const raw = draft[field]
  switch (field) {
    case 'a':
    case 'b':
      return coefficients(raw, field)
    case 'variable':
      requireInput(/^\p{L}$/u.test(raw.trim()), 'Tên biến cần là một chữ cái.', field)
      return raw.trim()
    case 'method':
      requireInput(
        ['forward', 'backward', 'lagrange'].includes(raw),
        'Chọn Lagrange hoặc Newton tiến, lùi.',
        field,
      )
      return raw
    case 'basis': {
      const functions = lines(raw)
      requireInput(
        functions.length <= Math.min(32, draft.points.length),
        'Số hàm cơ sở không được vượt quá số điểm hoặc 32 hàm.',
        field,
      )
      return functions
    }
    default:
      return asNumber(raw, labels[field], field)
  }
}

export function makeRequest(draft: Draft): SolveRequest {
  const { op } = draft
  const { fields, data } = operationFor(op)
  const input: Record<string, unknown> = {
    op,
    ...dataFor(draft, data),
    ...Object.fromEntries(fields.map((field) => [field, readField(draft, field)] as const)),
  }
  const limits = {
    count: op === 'chebyshev' ? [1, 256] : [2, draft.points.length],
    order: [0, 256],
    power: [1, Math.min(16, Math.floor(256 / draft.points.length))],
  } as const
  for (const key of ['count', 'order', 'power'] as const) {
    if (!fields.includes(key)) continue
    const [lo, hi] = limits[key]
    const value = input[key]
    requireInput(
      typeof value === 'number' && Number.isInteger(value) && value >= lo && value <= hi,
      `${labels[key]} phải là số nguyên từ ${lo} đến ${hi}.`,
      key,
    )
  }
  const parsed = requestSchema.safeParse(input)
  requireInput(parsed.success, 'Thiếu hoặc sai dữ liệu của phương pháp đã chọn.')
  const result = parsed.data
  if (result.op === 'chebyshev')
    requireInput(result.upper > result.lower, 'Cận trên phải lớn hơn cận dưới.', 'upper')
  if (result.op === 'inverse_iteration')
    requireInput(result.tolerance > 0, 'Sai số phải lớn hơn 0.', 'tolerance')
  switch (result.op) {
    case 'spline_linear':
    case 'spline_quadratic':
    case 'spline_cubic':
    case 'select':
    case 'select_equal': {
      const lower = result.nodes[0]!,
        upper = result.nodes.at(-1)!
      const bound = Math.max(lower, Math.min(result.x, upper))
      requireInput(
        Math.abs(result.x - bound) <= zeroThreshold * Math.min(1, upper - lower),
        `Chọn x trong đoạn [${lower}, ${upper}].`,
        'x',
      )
      result.x = bound
    }
  }
  return result
}

// File and clipboard readers return a new table only after every cell has parsed.
export function parseGrid(text: string, singleColumn = false) {
  const rows = lines(text)
  const split = (row: string) => {
    const delimiter = /[;\t]/.test(row) ? /[;\t]/ : singleColumn || !row.includes(',') ? /\s+/ : /,/
    return row.split(delimiter).map((cell) =>
      cell
        .trim()
        .replace(/^"(.*)"$/, '$1')
        .trim(),
    )
  }
  const grid = rows.map(split)
  if (/^(x|nodes?),(y|values?)$/i.test(grid[0]!.join(','))) grid.shift()
  requireInput(grid.length && grid.length <= 128, 'Nhập từ 1 đến 128 dòng dữ liệu.')
  const width = grid[0]!.length
  requireInput(width === 1 || width === 2, 'Mỗi dòng cần một hoặc hai cột số.')
  return grid.map((row, i) => {
    requireInput(row.length === width, `Dòng ${i + 1} không đủ hoặc thừa cột.`)
    return row.map((cell) => String(asNumber(cell, `Dữ liệu ở dòng ${i + 1}`)))
  })
}

export function pasteGrid(
  points: Draft['points'],
  text: string,
  row: number,
  column: number,
  nodesOnly = false,
): Draft['points'] {
  const block = parseGrid(text, nodesOnly)
  requireInput(block.length + row <= 128, 'Bảng điểm chứa tối đa 128 dòng.')
  requireInput(
    block[0]!.length === 1 || (!nodesOnly && column === 0),
    'Hãy dán bảng hai cột vào ô x.',
  )
  // A whole table pasted over the example must not inherit its trailing rows.
  if (row === 0 && column === 0 && block.length > 1 && (nodesOnly || block[0]!.length === 2)) {
    return block.map(([x, y = '']) => [x!, y])
  }
  const next: Draft['points'] = points.map((pair) => [...pair])
  block.forEach((cells, offset) => {
    const target = (next[row + offset] ??= ['', ''])
    cells.forEach((cell, j) => {
      target[column + j] = cell
    })
  })
  return next
}

export function filePatch(
  files: { text: string; name: string }[],
  field: 'points' | 'nodes' | 'a' | 'b' | 'basis',
): Partial<Draft> {
  requireInput(
    files.length === 1 || (field === 'points' && files.length === 2),
    'Chọn một tệp hoặc cặp nodes.txt và values.txt.',
  )
  const { text, name } = files[0]!
  if (field === 'basis') return { basis: lines(text).join('\n') }
  if (field === 'a' || field === 'b') return { [field]: coefficients(text, field).join(' ') }
  if (field === 'nodes') {
    const grid = parseGrid(text, true)
    requireInput(grid[0]!.length === 1, 'Nhập một mốc x trên mỗi dòng.')
    return { points: grid.map(([x]) => [x!, '']) }
  }
  if (files.length === 1) {
    const grid = parseGrid(text)
    requireInput(
      grid[0]!.length === 2,
      `${name} cần hai cột x, y. Hoặc chọn cùng lúc nodes.txt và values.txt.`,
    )
    return { points: grid.map((row) => [row[0]!, row[1]!]) }
  }
  const readColumn = (stem: 'nodes' | 'values') => {
    const file = files.find((item) => item.name.toLowerCase() === stem + '.txt')
    requireInput(file, 'Chọn cùng lúc nodes.txt và values.txt của PPS.')
    return lines(file.text).map((row, index) =>
      String(asNumber(row, `${file.name}, dòng ${index + 1}`)),
    )
  }
  const xs = readColumn('nodes'),
    ys = readColumn('values')
  requireInput(xs.length === ys.length && xs.length <= 128, 'Hai tệp cần cùng số dòng, tối đa 128.')
  return { points: xs.map((x, i) => [x, ys[i]!]) }
}
