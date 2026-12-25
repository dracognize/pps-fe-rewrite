import { useId, useRef, useState } from 'react'
import { FileUp, Plus, X } from 'lucide-react'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { filePatch, initialDraft, labels, makeRequest, operationFor, pasteGrid } from './model'
import Typeset from './Typeset'
import './inputs.css'
import type { Draft, Field as FieldName } from './model'

type InputProps = {
  draft: Draft
  apply: (patch: Partial<Draft>) => void
  report: (message: string) => void
  invalid?: string
}
type ImportProps = Pick<InputProps, 'apply' | 'report'> & {
  field: 'points' | 'nodes' | 'a' | 'b' | 'basis'
}

function ImportButton({ field, apply, report }: ImportProps) {
  const picker = useRef<HTMLInputElement>(null)
  const pairs = field === 'points'
  const hint = pairs
    ? 'Chọn CSV hai cột hoặc chọn cùng lúc nodes.txt và values.txt'
    : 'Nhập ' + (field === 'nodes' ? 'mốc x' : labels[field]).toLowerCase() + ' từ tệp văn bản'

  async function load(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!selected.length) return
    try {
      if (selected.some((file) => file.size > 256 * 1024))
        throw new Error('Mỗi tệp chỉ nên chứa tối đa 256 KB.')
      const files = await Promise.all(
        selected.map(async (file) => ({ name: file.name, text: await file.text() })),
      )
      apply(filePatch(files, field))
    } catch (error) {
      report(
        error instanceof Error && error.name === 'Error'
          ? error.message
          : 'Không đọc được tệp. Hãy chọn tệp văn bản hoặc CSV.',
      )
    }
  }

  return (
    <>
      <input
        ref={picker}
        type="file"
        accept=".txt,.csv,.tsv,text/plain,text/csv"
        hidden
        multiple={pairs}
        onChange={load}
        aria-label={hint}
      />
      <Button
        type="button"
        size="xs"
        variant="ghost"
        className="import-points"
        title={hint}
        aria-label={hint}
        onClick={() => picker.current?.click()}
      >
        <FileUp aria-hidden="true" /> Nhập tệp
      </Button>
    </>
  )
}

function PointTable({
  draft,
  apply,
  report,
  invalid,
  nodesOnly,
}: InputProps & { nodesOnly: boolean }) {
  const { points } = draft
  const table = useRef<HTMLTableElement>(null)
  const columns = nodesOnly ? ['x'] : ['x', 'y']
  const help = useId()
  const canAdd = points.length < 128
  const canRemove = points.length > (nodesOnly ? 1 : 2)
  const widths = columns.map(() => 0)
  const tails = points.map((pair) =>
    columns.map((_, column) => {
      const text = pair[column] ?? ''
      const split = text.search(/[.,eE]/)
      const width = split < 0 ? 0 : text.length - split
      widths[column] = Math.max(widths[column] ?? 0, width)
      return width
    }),
  )

  function focus(row: number, column: number) {
    requestAnimationFrame(() => {
      const input = table.current?.querySelector<HTMLInputElement>(`[data-cell="${row}-${column}"]`)
      input?.focus()
      input?.select()
    })
  }

  function append(column = 0) {
    if (!canAdd) return
    apply({ points: [...points, ['', '']] })
    focus(points.length, column)
  }

  function remove(index: number) {
    if (!canRemove) return
    apply({ points: points.filter((_, i) => i !== index) })
    focus(Math.min(index, points.length - 2), 0)
  }

  function paste(event: React.ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    const text = event.clipboardData.getData('text/plain').trim()
    if (!/[\n\r\t;]/.test(text)) return
    event.preventDefault()
    try {
      apply({ points: pasteGrid(points, text, row, column, nodesOnly) })
    } catch (error) {
      report(error instanceof Error ? error.message : 'Không thể dán bảng.')
    }
  }

  function navigate(event: React.KeyboardEvent<HTMLInputElement>, row: number, column: number) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return
    const { key, shiftKey } = event
    if (event.altKey && key === 'Delete') {
      event.preventDefault()
      remove(row)
    } else if (key === 'Enter' || key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault()
      const next = row + (key === 'ArrowUp' || (shiftKey && key === 'Enter') ? -1 : 1)
      if (next === points.length && key === 'Enter') append(column)
      else if (next >= 0 && next < points.length) focus(next, column)
    } else if (
      key === 'Tab' &&
      !shiftKey &&
      column === columns.length - 1 &&
      row + 1 < points.length
    ) {
      event.preventDefault()
      focus(row + 1, 0)
    } else if (key === 'Tab' && shiftKey && !column && row > 0) {
      event.preventDefault()
      focus(row - 1, columns.length - 1)
    }
  }

  function edit(index: number, column: number, text: string) {
    const next = points.slice()
    const previous = points[index]
    if (!previous) return
    next[index] = column === 0 ? [text, previous[1]] : [previous[0], text]
    apply({ points: next })
  }

  return (
    <section className="point-editor">
      <div className="input-heading">
        <h3>{nodesOnly ? 'Mốc nội suy' : 'Bảng điểm'}</h3>
        <ImportButton field={nodesOnly ? 'nodes' : 'points'} apply={apply} report={report} />
      </div>
      <div className="point-sheet">
        <div className="point-window">
          <table
            ref={table}
            aria-describedby={help}
            aria-label={nodesOnly ? 'Mốc nội suy' : 'Bảng điểm'}
          >
            <thead>
              <tr>
                <th scope="col" className="point-index">
                  i
                </th>
                {columns.map((key) => (
                  <th scope="col" key={key}>
                    {key}ᵢ
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((pair, row) => (
                <tr key={row}>
                  <th scope="row" className="point-index">
                    {row}
                  </th>
                  {columns.map((key, column) => (
                    <td key={key}>
                      <Input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        className="point-cell"
                        aria-label={`${key} ở dòng ${row + 1}`}
                        style={
                          {
                            '--digit-gap':
                              (widths[column] ?? 0) - (tails[row]?.[column] ?? 0) + 'ch',
                            '--digit-width': (pair[column]?.length ?? 0) + 'ch',
                          } as React.CSSProperties
                        }
                        aria-invalid={invalid === key + row}
                        data-cell={`${row}-${column}`}
                        value={pair[column]}
                        onChange={(event) => edit(row, column, event.target.value)}
                        onKeyDown={(event) => navigate(event, row, column)}
                        onPaste={(event) => paste(event, row, column)}
                      />
                      {canRemove && column === columns.length - 1 && (
                        <Button
                          variant="ghost"
                          type="button"
                          size="icon-xs"
                          className="drop-point"
                          aria-label={`Xóa dòng ${row + 1}`}
                          title="Xóa dòng (Alt + Delete)"
                          onClick={() => remove(row)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          className="add-point"
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => append()}
          disabled={!canAdd}
        >
          <Plus aria-hidden="true" /> {canAdd ? 'Thêm dòng' : 'Đủ 128 dòng'}
        </Button>
      </div>
      <p id={help}>
        Dán {nodesOnly ? 'cột x' : 'x, y'} vào ô đầu để thay bảng (≥ 2 dòng).
        <span className="sr-only"> Enter để xuống dòng, Alt và Delete để xóa dòng.</span>
      </p>
    </section>
  )
}

const boundaryColumns = ['S″(x₀)', 'S′(xₙ)', 'S′(x₀)', 'S″(xₙ)', 'γ']

function Boundary({ draft, apply, invalid }: Omit<InputProps, 'report'>) {
  function edit(i: number, j: number, text: string) {
    const boundary = draft.boundary.map((row) => row.slice())
    const row = boundary[i]
    if (!row) return
    row[j] = text
    apply({ boundary })
  }
  return (
    <fieldset className="input-wide">
      <div className="input-heading">
        <h3>Điều kiện biên</h3>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => apply({ boundary: initialDraft.boundary })}
        >
          Biên tự nhiên
        </Button>
      </div>
      <div className="input-matrix">
        {boundaryColumns.map((name) => (
          <span key={name}>
            <Typeset text={name} />
          </span>
        ))}
        {draft.boundary.map((row, i) =>
          row.map((value, j) => (
            <Input
              key={`${i}-${j}`}
              aria-label={`Biên ${i + 1}, ${boundaryColumns[j]}`}
              aria-invalid={invalid === `boundary${i}${j}`}
              inputMode="decimal"
              value={value}
              onChange={(event) => edit(i, j, event.target.value)}
            />
          )),
        )}
      </div>
    </fieldset>
  )
}

function Field({ field, draft, apply, invalid, report }: InputProps & { field: FieldName }) {
  const id = useId()
  const label = labels[field]
  if (field === 'boundary') return <Boundary {...{ draft, apply, invalid }} />
  const attributes = {
    id,
    value: draft[field],
    'aria-invalid': invalid === field,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
    ) => apply({ [field]: event.target.value }),
  }
  if (field === 'method')
    return (
      <div className="input-wide">
        <label htmlFor={id}>{label}</label>
        <select {...attributes}>
          <option value="lagrange">Lagrange</option>
          <option value="forward">Newton tiến</option>
          <option value="backward">Newton lùi</option>
        </select>
      </div>
    )
  if (field === 'a' || field === 'b' || field === 'basis')
    return (
      <div className="input-wide">
        <div className="input-heading">
          <label htmlFor={id}>{label}</label>
          <ImportButton {...{ field, apply, report }} />
        </div>
        <textarea
          rows={field === 'basis' ? 4 : 2}
          spellCheck={false}
          {...attributes}
          aria-describedby={id + '-info'}
        />
        <p id={id + '-info'}>
          {field === 'basis'
            ? 'Mỗi dòng một hàm, ví dụ 1, x hoặc sin(x).'
            : field === 'a'
              ? 'Nhập a₀ a₁ a₂ … theo bậc tăng dần.'
              : 'Nhập b₀ b₁ cho B(x) = b₀ + b₁x.'}
        </p>
      </div>
    )
  const integer = ['count', 'power', 'order'].includes(field)
  const prefix = field === 'x' || field === 'target'
  return (
    <div className={prefix || ['order', 'tolerance'].includes(field) ? 'input-wide' : ''}>
      <label htmlFor={id}>{label}</label>
      <div className={prefix ? 'input-prefix' : ''}>
        {prefix && <span aria-hidden="true">{field === 'x' ? 'x' : 'y'} =</span>}
        <Input
          {...attributes}
          inputMode={integer ? 'numeric' : field === 'variable' ? 'text' : 'decimal'}
          autoComplete="off"
        />
      </div>
    </div>
  )
}

export default function Inputs({
  draft,
  onChange,
}: {
  draft: Draft
  onChange: (draft: Draft) => void
}) {
  const { fields, data } = operationFor(draft.op)
  const [issue, setIssue] = useState<{ draft: Draft; message: string } | null>(null)
  let invalid: string | undefined
  try {
    makeRequest(draft)
  } catch (error) {
    if (error instanceof Error && 'field' in error && typeof error.field === 'string')
      invalid = error.field
  }

  const apply = (patch: Partial<Draft>) => {
    setIssue(null)
    onChange({ ...draft, ...patch })
  }
  const report = (message: string) => setIssue({ draft, message })
  const props = { draft, apply, report, invalid }
  const quadratic = draft.op === 'spline_quadratic'
  return (
    <div className="pps-inputs">
      {data !== 'none' && <PointTable {...props} nodesOnly={data === 'nodes'} />}
      {issue?.draft === draft && (
        <p className="import-error" role="alert">
          {issue.message}
        </p>
      )}
      {fields.length > 0 && (
        <div className="input-params">
          {fields
            .filter((key) => !quadratic || key === 'x')
            .map((field) => (
              <Field field={field} key={field} {...props} />
            ))}
          {quadratic && (
            <fieldset className="input-wide">
              <legend>
                <Typeset text="αS′(x₀) + βS′(xₙ) = γ" />
              </legend>
              <div className="input-boundary">
                {(['alpha', 'beta', 'gamma'] as const).map((field) => (
                  <Field field={field} key={field} {...props} />
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
    </div>
  )
}
