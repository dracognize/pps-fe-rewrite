// Small illustrative models, independent of the values in the editor.
const ice = '#ceffff',
  lilac = '#b6c6ff',
  rose = '#ff91a6',
  gold = '#fff5c2'
const { sin, cos, PI } = Math
export type Point = [number, number, number]
type ParametricSurface = (t: number, v: number) => Point
export type Piece =
  | { kind: 'bead'; points: [Point]; color: string; radius: number }
  | { kind: 'wire'; points: Point[]; color: string; width: number; alpha: number }

const samples = (n: number, fn: (t: number, i: number) => Point) =>
  Array.from({ length: n + 1 }, (_, i) => fn(i / n, i))

export const stencils: Readonly<Record<string, readonly string[]>> = {
  newton_forward: ['0', '0', '0', '0', '0'],
  newton_backward: ['4', '3', '2', '1', '0'],
  gauss1: ['2', '2', '1', '1', '0'],
  gauss2: ['2', '1', '1', '0', '0'],
  stirling: ['2', '12', '1', '01', '0'],
  bessel: ['23', '2', '12', '1', '01', '0'],
}

export function methodScene(method: string): Piece[] {
  const pieces: Piece[] = []
  const bead = (p: Point, color = ice, radius = 7) =>
    pieces.push({ kind: 'bead', points: [p], color, radius })
  const wire = (points: Point[], color = ice, width = 2, alpha = 1) =>
    pieces.push({ kind: 'wire', points, color, width, alpha })
  const sheet = (at: ParametricSurface, color: string) => {
    for (let i = -12; i <= 12; i++) {
      const edge = Math.abs(i) === 12
      wire(
        samples(72, (t) => at(t, i / 12)),
        i < 0 ? lilac : color,
        edge ? 2.6 : 1.2,
        edge ? 1 : 0.43,
      )
    }
    for (let i = 0; i <= 24; i++)
      wire(
        samples(12, (t) => at(i / 24, 2 * t - 1)),
        color,
        1,
        0.35,
      )
  }
  const axis = (height = 0) =>
    wire(
      [
        [-112, height, 0],
        [112, height, 0],
      ],
      ice,
      1.5,
      0.55,
    )
  const order = stencils[method.replace('newton_equal_', 'newton_')]
  if (order) {
    // Each node is derived from two neighbours in the preceding column.
    const n = order.length - 1
    const node = (i: number, j: number): Point => {
      const u = i / n,
        v = (2 * j + i) / n - 1
      return [202 * u - 101, -87 * v, method.includes('equal') ? 0 : 45 * cos(PI * u) - 50 * v * v]
    }
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const p = node(i, j),
          active = order[i]?.includes(String(j))
        bead(p, active ? gold : (i + j) % 2 ? lilac : ice, active ? 12 : 8)
        if (j < n - i) wire([p, node(i, j + 1)], lilac, 1.6, 0.6)
        if (i)
          for (const row of [j, j + 1]) {
            const lit = active && order[i - 1]?.includes(String(row))
            wire([p, node(i - 1, row)], lit ? gold : ice, lit ? 4 : 1.7, lit ? 1 : 0.6)
          }
      }
  } else if (method === 'lagrange') {
    for (const i of [-1, 0, 1]) {
      const curve = (x: number): Point => [
        94 * x,
        94 * (i ? (x * (x + i)) / 2 : 1 - x * x) - 45,
        48 * i,
      ]
      wire(
        samples(48, (t) => curve(2 * t - 1)),
        [ice, rose, lilac][i + 1],
        5,
      )
      for (const x of [-1, 0, 1]) bead(curve(x), x === i ? gold : ice)
    }
  } else if (method === 'chebyshev') {
    wire(
      samples(90, (t) => [100 * cos(PI * t), 100 * sin(PI * t), 0]),
      gold,
      3,
    )
    axis()
    for (let i = 0; i < 7; i++) {
      const a = (PI * (2 * i + 1)) / 14,
        x = 100 * cos(a)
      const p: Point = [x, 100 * sin(a), 0],
        q: Point = [x, 0, 0]
      wire([p, q], lilac, 2)
      bead(p, gold, 5)
      bead(q, ice, 5)
    }
  } else if (method.startsWith('spline')) {
    const y = method === 'spline_quadratic' ? [-52, 16, 16, -52, 16] : [-48, 42, -48, 42, -48]
    const at: ParametricSurface = (t, v) => {
      const i = Math.min(3, Math.floor(4 * t)),
        u = t * 4 - i
      const base = y[i],
        end = y[i + 1],
        slope = [0, 136, -136, 0][i]
      if (base === undefined || end === undefined || slope === undefined)
        throw new RangeError('Spline sampling parameter outside [0, 1]')
      const delta = end - base
      const height = method.endsWith('quadratic')
        ? slope * u + (delta - slope) * u * u
        : delta * (method.endsWith('linear') ? u : u * u * (3 - 2 * u))
      return [224 * t - 112, base + height, 46 * v + 22 * sin(PI * t)]
    }
    sheet(at, '#e2ffcc')
    for (let i = 0; i <= 4; i++) {
      wire([at(i / 4, -1), at(i / 4, 1)], gold, 3)
      bead(at(i / 4, 1), gold)
    }
  } else if (method.startsWith('fit')) {
    const at: ParametricSurface = (t, v) => [
      204 * t - 102,
      method === 'fit_linear'
        ? 92 * t - 46
        : method === 'fit_quadratic'
          ? 370 * (t - 0.5) ** 2 - 46
          : 40 * sin(7 * t),
      52 * v,
    ]
    sheet(at, rose)
    for (let i = 0; i < 12; i++) {
      const p = at(i / 11, sin(i * 5)),
        q: Point = [p[0], p[1] + 46 * cos(i * 2.27), p[2]]
      wire([p, q], gold, 2)
      bead(q, rose, 6)
    }
  } else if (method === 'inverse_iteration') {
    wire(
      [
        [-90, -90, 0],
        [90, 90, 0],
      ],
      lilac,
      2,
    )
    const f = (x: number) => 60 - 0.6 * x
    wire(
      [
        [-90, f(-90), 0],
        [90, f(90), 0],
      ],
      ice,
      4,
    )
    let x = -85
    for (let i = 0; i < 7; i++) {
      wire(
        [
          [x, x, i * 9],
          [x, f(x), i * 9],
          [f(x), f(x), (i + 1) * 9],
        ],
        gold,
        3,
      )
      bead([x, f(x), i * 9], rose)
      x = f(x)
    }
  } else if (['inverse', 'isolating', 'monotonic', 'select', 'select_equal'].includes(method)) {
    const point = (t: number): Point => [
      210 * t - 105,
      54 * sin(3 * PI * t - PI / 2),
      32 * cos(3 * PI * t),
    ]
    if (method === 'inverse' || method === 'isolating') {
      sheet((t, v) => [216 * t - 108, 0, 52 * v], ice)
      for (const t of [1 / 6, 1 / 2, 5 / 6]) bead(point(t), gold, 10)
      if (method === 'isolating')
        for (const t of [0.38, 0.62])
          wire(
            [
              [210 * t - 105, -72, 0],
              [210 * t - 105, 72, 0],
            ],
            rose,
            3,
          )
    } else if (method === 'monotonic') {
      for (let i = 0; i < 3; i++)
        wire(
          samples(30, (t) => point((t + i) / 3)),
          i === 1 ? rose : ice,
          7,
        )
      for (let i = 0; i <= 3; i++) bead(point(i / 3), gold)
    } else {
      axis(-70)
      for (let i = 0; i <= 8; i++) {
        const p = point(method === 'select' ? (i + 0.28 * sin(i * 3.7)) / 8 : i / 8)
        wire([p, [p[0], -70, 0]], lilac, 2)
        bead(p, i > 2 && i < 6 ? gold : ice, 8)
      }
    }
    wire(samples(72, point), method === 'inverse' ? rose : gold, 3)
  } else {
    // Polynomial roots, a tangent, or the nested stages of Horner's scheme.
    if (method === 'evaluate') {
      const coil = (t: number): Point => [
        200 * t - 100,
        (88 - 67 * t) * cos(8 * PI * t),
        (88 - 67 * t) * sin(8 * PI * t),
      ]
      sheet((t, v) => {
        const [x, y, z] = coil(t)
        return [x + 12 * v, y, z]
      }, ice)
      for (let i = 0; i <= 4; i++) bead(coil(i / 4), gold)
    } else {
      const poly = (x: number): Point => [x * 100, 210 * x * (x * x - 0.64), 0]
      axis()
      wire(
        samples(80, (t) => poly(2 * t - 1)),
        ice,
        4,
      )
      if (method === 'derivative')
        wire(
          [
            [-56, 75, 0],
            [56, -75, 0],
          ],
          gold,
          4,
        )
      else if (method !== 'node_polynomial')
        wire(
          samples(48, (t) => [200 * t - 100, 122 * ((2 * t - 1) ** 2 - 0.64), 52]),
          method === 'multiply' ? rose : lilac,
          4,
        )
      for (const x of [-0.8, 0, 0.8]) bead(poly(x), gold, method === 'divide' && x === 0.8 ? 14 : 8)
    }
  }
  return pieces
}
