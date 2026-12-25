import { z } from 'zod'

const number = z.number()
const numbers = z.array(number)
const pair = z.tuple([number, number])
const samples = { nodes: numbers, values: numbers }
const query = { ...samples, x: number }
const count = z.int().positive()
const boundaryRow = z.tuple([number, number, number, number, number])

// The editor always supplies x, even for methods whose C++ API allows a midpoint.
export const requestSchema = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.enum([
      'newton_forward',
      'newton_backward',
      'newton_equal_forward',
      'newton_equal_backward',
      'lagrange',
      'gauss1',
      'gauss2',
      'bessel',
      'stirling',
      'fit_linear',
      'fit_quadratic',
      'spline_linear',
    ]),
    ...query,
  }),
  z.strictObject({
    op: z.literal('inverse'),
    ...samples,
    target: number,
    count,
    method: z.enum(['lagrange', 'forward', 'backward']),
  }),
  z.strictObject({
    op: z.literal('inverse_iteration'),
    ...samples,
    target: number,
    count,
    tolerance: number,
  }),
  z.strictObject({ op: z.enum(['select', 'select_equal']), ...query, count }),
  z.strictObject({ op: z.literal('monotonic'), ...samples }),
  z.strictObject({ op: z.literal('isolating'), ...samples, target: number }),
  z.strictObject({ op: z.literal('chebyshev'), lower: number, upper: number, count }),
  z.strictObject({
    op: z.literal('spline_quadratic'),
    ...query,
    alpha: number,
    beta: number,
    gamma: number,
  }),
  z.strictObject({
    op: z.literal('spline_cubic'),
    ...query,
    boundary: z.tuple([boundaryRow, boundaryRow]),
  }),
  z.strictObject({ op: z.literal('fit'), ...query, basis: z.array(z.string()) }),
  z.strictObject({ op: z.literal('evaluate'), a: numbers, x: number }),
  z.strictObject({ op: z.enum(['divide', 'multiply']), a: numbers, b: pair }),
  z.strictObject({
    op: z.literal('derivative'),
    a: numbers,
    x: number,
    order: z.int().nonnegative(),
  }),
  z.strictObject({
    op: z.literal('node_polynomial'),
    nodes: numbers,
    power: count,
    variable: z.string(),
  }),
])

// Permit reading a shared field as possibly undefined without allowing it on unrelated commands.
type UnionKeys<T> = T extends unknown ? keyof T : never
type Exclusive<T, Keys extends PropertyKey = UnionKeys<T>> = T extends unknown
  ? T & Partial<Record<Exclude<Keys, keyof T>, never>>
  : never
export type SolveRequest = Exclusive<z.infer<typeof requestSchema>>
export type Pair = z.infer<typeof pair>

const index = z.int().nonnegative()
const step = z.object({
  title: z.string(),
  text: z.string(),
  table: index.optional(),
  kind: z.enum(['splinePieces', 'splineEvaluation']).optional(),
})
const table = z.object({
  title: z.string(),
  columns: z.array(z.string()),
  rows: z.array(z.array(number.nullable())),
  highlights: z.array(z.tuple([index, index])),
  highlightLabel: z.string(),
  backwardDifferences: z.boolean().optional(),
})
export type Step = z.infer<typeof step>
export type Table = z.infer<typeof table>

const resultSchema = z
  .object({
    steps: z.array(step).min(1),
    tables: z.array(table),
    value: number.optional(),
    remainder: number.optional(),
    sse: number.optional(),
    mse: number.optional(),
    rmse: number.optional(),
    coefficients: numbers.optional(),
    splineExpansion: z.array(numbers).optional(),
    nodes: numbers.optional(),
    values: numbers.optional(),
    roots: numbers.optional(),
    intervals: z.array(pair).optional(),
    curve: z.array(pair).optional(),
  })
  .refine(
    ({ steps, tables }) =>
      steps.every((s) => s.table === undefined || s.table < tables.length) &&
      tables.every(
        (t) =>
          t.rows.every((row) => row.length === t.columns.length) &&
          t.highlights.every(([i, j]) => t.rows[i]?.[j] != null),
      ),
  )
export type SolveResult = z.infer<typeof resultSchema>
export const responseSchema = z.union([
  z.strictObject({ result: resultSchema }),
  z.strictObject({ error: z.string() }),
])

// The wire format has no request ID or method. Verify the parts used by the
// renderer against the original command before exposing them to React.
function matchesRequest(request: SolveRequest, result: SolveResult): boolean {
  const { value, steps, tables, roots, intervals, nodes, values, remainder, coefficients } = result
  const kinds = steps.flatMap((step) => (step.kind ? [step.kind] : []))
  if (kinds.length && !request.op.startsWith('spline_')) return false
  if (value !== undefined && request.x === undefined) return false
  if (roots && request.target === undefined) return false
  if (values && values.length !== nodes?.length) return false
  if (result.sse !== undefined && (result.mse === undefined || result.rmse === undefined))
    return false

  switch (request.op) {
    case 'spline_linear':
    case 'spline_quadratic':
    case 'spline_cubic': {
      const pieces = tables[0]
      const width = { spline_linear: 4, spline_quadratic: 5, spline_cubic: 6 }[request.op]
      return (
        value !== undefined &&
        kinds[0] === 'splinePieces' &&
        kinds[1] === 'splineEvaluation' &&
        !!pieces &&
        pieces.highlights.length > 0 &&
        pieces.columns.length === width &&
        pieces.rows.length === request.nodes.length - 1 &&
        (!result.splineExpansion ||
          (result.splineExpansion.length === pieces.rows.length &&
            result.splineExpansion.every((row) => !row.length || row.length === width - 2))) &&
        pieces.rows.every((row) => !row.includes(null))
      )
    }
    case 'inverse':
    case 'inverse_iteration':
      return !!roots && !!intervals
    case 'monotonic':
    case 'isolating':
      return !!intervals
    case 'select':
    case 'select_equal':
      return nodes?.length === request.count && values?.length === request.count
    case 'chebyshev':
      return nodes?.length === request.count
    case 'fit':
    case 'fit_linear':
    case 'fit_quadratic':
      return value !== undefined && !!coefficients && result.sse !== undefined
    case 'divide':
      return remainder !== undefined && !!coefficients
    case 'multiply':
    case 'node_polynomial':
      return !!coefficients
    default:
      return value !== undefined && !!coefficients
  }
}

// The solver stores each difference at its first node. Newton backward
// reads it at the last node, so move both the cell and its highlight.
function backwardTable(table: Table): Table {
  const offset = (column: number) => Math.max(0, column - 1)
  return {
    ...table,
    columns: table.columns.map((label) => label.replace(/^Δ/, '∇')),
    rows: table.rows.map((row, i) => row.map((_, j) => table.rows[i - offset(j)]?.[j] ?? null)),
    highlights: table.highlights.map(([i, j]) => [i + offset(j), j]),
  }
}

function solutionTable(request: SolveRequest, table: Table, index: number): Table {
  if (table.backwardDifferences) return backwardTable(table)
  if (index !== 0) return table
  if (request.op === 'derivative') {
    // Each division removes one leading power. Preserve actual zero coefficients.
    return {
      ...table,
      rows: table.rows.map((row, i) => row.map((value, j) => (j > 0 && j <= i ? null : value))),
    }
  }
  if (request.op === 'node_polynomial') {
    const [node, ...powers] = table.columns
    const seed = Array<null>(powers.length + 1).fill(null)
    return {
      ...table,
      columns: ['i', node!, ...powers.reverse()],
      rows: [[...seed, 1], ...table.rows.map((row, i) => [i, row[0]!, ...row.slice(1).reverse()])],
      highlights: table.highlights.map(([i, j]) => [i + 1, j === 0 ? 1 : powers.length + 2 - j]),
    }
  }
  return table
}

export function readResponse(request: SolveRequest, response: unknown): SolveResult {
  const parsed = responseSchema.safeParse(response)
  if (parsed.success) {
    if ('error' in parsed.data) throw new Error(parsed.data.error)
    const result = parsed.data.result
    if (matchesRequest(request, result)) {
      result.tables = result.tables.map((t, index) => solutionTable(request, t, index))
      return result
    }
  }
  throw new Error('Cấu trúc lời giải từ bộ tính C++ không hợp lệ.')
}
