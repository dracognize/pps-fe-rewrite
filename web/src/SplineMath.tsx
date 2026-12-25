import type { Table, SolveResult } from './contracts'
import { memo } from 'react'
import { formatNumber } from './Plot'
import { zeroThreshold } from './model'
import './spline-math.css'

function Scalar({ value }: { value: number }) {
  const [mantissa, exponent] = formatNumber(Math.abs(value), 12).split('e')
  return (
    <>
      {value < 0 && <mo>−</mo>}
      <mn>{mantissa}</mn>
      {exponent && (
        <>
          <mo>×</mo>
          <msup>
            <mn>10</mn>
            <mn>{exponent.replace('-', '−')}</mn>
          </msup>
        </>
      )}
    </>
  )
}

function Segment({ index }: { index?: number }) {
  return (
    <msub>
      <mi>S</mi>
      {index == null ? <mi>i</mi> : <mn>{index}</mn>}
    </msub>
  )
}

export function SplineTitle() {
  return (
    <math>
      <mi>S</mi>
      <mo>(</mo>
      <mi>x</mi>
      <mo>)</mo>
      <mo>=</mo>
      <Segment />
      <mo>(</mo>
      <mi>x</mi>
      <mo>−</mo>
      <msub>
        <mi>x</mi>
        <mi>i</mi>
      </msub>
      <mo>)</mo>
    </math>
  )
}

// Make each signed term a unit so line breaks never detach a sign or an exponent.
function Polynomial({ coefficients, variable }: { coefficients: number[]; variable: 'x' | 't' }) {
  const terms = coefficients
    .map((value, power) => ({ value, power }))
    .reverse()
    .filter((term) => term.value !== 0)
  if (!terms.length)
    return (
      <math>
        <mn>0</mn>
      </math>
    )
  return terms.map(({ value, power }, i) => (
    <math key={power}>
      {i > 0 ? <mo rspace="0.24em">{value < 0 ? '−' : '+'}</mo> : value < 0 && <mo>−</mo>}
      {(power === 0 || Math.abs(Math.abs(value) - 1) >= zeroThreshold) && (
        <Scalar value={Math.abs(value)} />
      )}
      {power === 1 && <mi>{variable}</mi>}
      {power > 1 && (
        <msup>
          <mi>{variable}</mi>
          <mn>{power}</mn>
        </msup>
      )}
    </math>
  ))
}

// The coefficient table is in ascending powers of t. The solver selects the
// correct branch even at a knot shared by two inclusive intervals.
export const SplinePieces = memo(function SplinePieces({
  table,
  expansion,
}: {
  table: Table
  expansion?: number[][]
}) {
  const selected = table.highlights[0]![0]
  return (
    <div className="spline-math">
      <math className="local-variable">
        <mi>t</mi>
        <mo>=</mo>
        <mi>x</mi>
        <mo>−</mo>
        <msub>
          <mi>x</mi>
          <mi>i</mi>
        </msub>
      </math>
      <div className="branches" role="list" aria-label="Các đa thức trên từng đoạn">
        {table.rows.map((row, i) => {
          const [lower, upper, ...coefficients] = row as [number, number, ...number[]]
          const expanded = expansion?.[i]
          return (
            <div
              role="listitem"
              className="branch"
              key={i}
              data-selected={i === selected || undefined}
            >
              {i === selected && <span className="sr-only">Đoạn chứa điểm cần tính</span>}
              <math className="branch-name">
                <Segment index={i} />
                <mo>(</mo>
                <mi>t</mi>
                <mo>)</mo>
                <mo>=</mo>
              </math>
              <div>
                <div className="polynomial">
                  <Polynomial coefficients={coefficients} variable="t" />
                </div>
                {!!expanded?.length && (
                  <div className="polynomial expanded">
                    <math>
                      <mo>=</mo>
                    </math>
                    <Polynomial coefficients={expanded} variable="x" />
                  </div>
                )}
              </div>
              <math className="domain">
                <Scalar value={lower} />
                <mo>≤</mo>
                <mi>x</mi>
                <mo>≤</mo>
                <Scalar value={upper} />
              </math>
            </div>
          )
        })}
      </div>
    </div>
  )
})

export function SplineEvaluation({ result, query }: { result: SolveResult; query: number }) {
  const table = result.tables[0]!
  const i = table.highlights[0]![0]
  const left = table.rows[i]![0]!
  return (
    <div className="spline-math evaluation">
      <math>
        <mi>t</mi>
        <mo>=</mo>
        <Scalar value={query} />
        <mo>−</mo>
        {left < 0 && <mo>(</mo>}
        <Scalar value={left} />
        {left < 0 && <mo>)</mo>}
        <mo>=</mo>
        <Scalar value={query - left} />
      </math>
      <div>
        <math>
          <mi>S</mi>
          <mo>(</mo>
          <Scalar value={query} />
          <mo>)</mo>
        </math>
        <math>
          <mo>=</mo>
          <Segment index={i} />
          <mo>(</mo>
          <Scalar value={query - left} />
          <mo>)</mo>
        </math>
        <math>
          <mo>=</mo>
          <Scalar value={result.value!} />
        </math>
      </div>
    </div>
  )
}
