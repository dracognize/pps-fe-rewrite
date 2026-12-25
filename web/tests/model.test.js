import { readResponse, requestSchema } from '../src/contracts.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {operations, sampleDraft, makeRequest, parseGrid, pasteGrid, filePatch} from '../src/model.ts'

function solve(request) {
  const cli = process.env.PPS_CLI || '../build/pps-cli'
  return JSON.parse(execFileSync(cli, {input:JSON.stringify(request)+'\n'}))
}
function checkSolution({steps, tables}) {
  assert.ok(Array.isArray(steps) && steps.length >= 2, 'Expected an ordered derivation')
  assert.ok(Array.isArray(tables))
  const shown = new Set()
  for (const {title, text, table} of steps) {
    assert.ok(typeof title === 'string' && title.trim(), 'Missing step title')
    assert.ok(typeof text === 'string' && text.trim(), 'Missing step explanation')
    if (table == null) continue
    assert.ok(Number.isInteger(table) && table >= 0 && table < tables.length, 'Invalid table reference')
    shown.add(table)
    const {columns, rows, highlights, highlightLabel} = tables[table]
    if (highlights.length) assert.ok(highlightLabel.trim())
    for (const [r,c] of highlights) assert.ok(Number.isFinite(rows[r]?.[c]))
    assert.ok(columns.length && rows.every(row => row.length === columns.length))
  }
  assert.equal(shown.size, tables.length, 'A calculation table is missing from the solution')
  return steps.filter(step => step.table != null).map(step => tables[step.table])
}
test('all PPS methods are represented', () => {
  assert.equal(new Set(operations.map(op => op.id)).size, 27)
})
for (const op of operations) test(op.id, () => {
  const request = makeRequest(sampleDraft(op.id))
  checkSolution(readResponse(request, solve(request)))
})
test('Newton backward aligns each difference with its last node and moves the highlights', () => {
  const request = {op:'newton_backward', nodes:[0,2,5], values:[1,5,26], x:3}
  const {tables} = readResponse(request, solve(request))
  assert.deepEqual(tables[0].rows, [[0,1,null,null],[2,5,2,null],[5,26,7,1]])
  assert.deepEqual(tables[0].highlights, [[2,1],[2,2],[2,3]])
})
test('the grid tolerance handles rounding at an endpoint without accepting a smaller grid', () => {
  const draft = sampleDraft('spline_linear')
  draft.points = [['0', '0'], ['0.3', '1']]
  draft.x = String(0.1 + 0.2)
  assert.equal(makeRequest(draft).x, 0.3)
  draft.points = [['0','0'], ['1e-14','1']]
  draft.x = '2e-14'
  assert.throws(() => makeRequest(draft), /Chọn x/)
})
test('Horner shows the starting coefficients and a separate remainder for each division', () => {
  const request = {op:'derivative', a:[1,-2,3,-4], x:2, order:2}
  const result = readResponse(request, solve(request))
  const history = result.tables[0]
  assert.deepEqual(history.rows[0], [0,-4,3,-2,1,null])
  assert.deepEqual(history.rows[1], [1,null,-4,-5,-12,-23])
  const zero = {...request, a:[0,0,1], x:0}
  assert.deepEqual(readResponse(zero, solve(zero)).tables[0].rows[1], [1,null,1,0,0])
  assert.equal(history.columns.at(-1), 'R')
  assert.deepEqual(history.highlights.map(([i,j]) => history.rows[i][j]), [-23,-38,-21])
  assert.equal(result.value, -42)
})
test('Newton derives coefficients from the difference table in the selected direction', () => {
  for (const [op, order] of [['newton_forward', [0, 2, 5]], ['newton_backward', [5, 2, 0]]]) {
    const result = solve({op, nodes:[0,2,5], values:[1,5,26], x:3}).result
    const tables = checkSolution(result)
    const differences = tables.findIndex(table => table.title.includes('tỷ sai phân'))
    const terms = tables.findIndex(table => table.title.includes('ghép mốc'))
    assert.ok(differences >= 0 && terms > differences)
    assert.deepEqual(tables[differences].rows[0], [0,1,2,1])
    assert.deepEqual(tables[terms].rows.map(row => row[1]), order)
    assert.equal(result.value, 10)
  }
})
const forwardPath = [[0],[0],[0],[0],[0]]
const backwardPath = [[4],[3],[2],[1],[0]]
// Each entry gives the row(s) read at one difference order, beginning with y.
const coefficientPaths = {
  newton_forward: forwardPath,
  newton_backward: backwardPath,
  newton_equal_forward: forwardPath,
  newton_equal_backward: backwardPath,
  gauss1: [[2],[2],[1],[1],[0]],
  gauss2: [[2],[1],[1],[0],[0]],
  stirling: [[2],[1,2],[1],[0,1],[0]],
  bessel: [[2,3],[2],[1,2],[1],[0,1],[0]],
}
for (const [op, path] of Object.entries(coefficientPaths)) test(op + ' highlights the coefficient path', () => {
  const nodes = path.map((_, i) => 2 * i)
  const values = [2,7,-3,1,5,4].slice(0,nodes.length)
  const [differences, terms] = checkSolution(solve({op, nodes, values, x:3}).result)
  const expected = path.flatMap((rows, k) => rows.map(row => [row,k+1]))
  assert.deepEqual(differences.highlights, expected)
  for (const [k, rows] of path.entries()) {
    const cells = rows.map(row => differences.rows[row][k+1])
    assert.ok(cells.every(Number.isFinite))
    const coefficient = cells.reduce((sum, value) => sum + value, 0) / cells.length
    assert.equal(terms.rows[k][2], coefficient)
  }
})
test('point selection respects the boundary convention of each PPS method', () => {
  const data = {nodes:[0,1,2,3,4], values:[0,1,4,9,16], x:2, count:3}
  assert.deepEqual(solve({...data, op:'select'}).result.nodes, [0,1,2])
  assert.deepEqual(solve({...data, op:'select_equal'}).result.nodes, [1,2,3])
})
test('linear fit shows data, normal equations and coefficients before residuals', () => {
  const result = solve({op:'fit_linear', nodes:[0,1,2], values:[1,3,5], x:1.5}).result
  const [phi, normal, solution, errors] = checkSolution(result)
  assert.deepEqual(phi.rows, [[0,1,1],[1,1,3],[2,1,5]])
  assert.deepEqual(normal.rows, [[5,3,13],[3,3,9]])
  assert.ok(Math.abs(solution.rows[0][0] - 2) < 1e-12)
  assert.ok(Math.abs(solution.rows[0][1] - 1) < 1e-12)
  assert.ok(errors.rows.every(row => Math.abs(row[3]) < 1e-12))
})
test('cubic spline presents the system and its solution before local polynomials', () => {
  const request = makeRequest(sampleDraft('spline_cubic'))
  const [widths, system, knots, pieces] = checkSolution(solve(request).result)
  assert.deepEqual(widths.rows.map(row => row[2]), [1,1,1,1])
  assert.equal(system.rows.length, request.nodes.length)
  for (const row of system.rows) {
    const sum = knots.rows.reduce((s, [, m], i) => s + m * row[i], 0)
    assert.ok(Math.abs(sum - row.at(-1)) < 1e-10)
  }
  assert.deepEqual(pieces.rows.map(row => row[2]), request.values.slice(0,-1))
})
for (const [op, degree] of [['spline_linear', 1], ['spline_quadratic', 2], ['spline_cubic', 3]]) {
  test(op + ' joins all knots and evaluates the highlighted piece', () => {
    const nodes = [-3,-1,0,2,5]
    const values = [7,2,-1,-4,0]
    const request = {...makeRequest(sampleDraft(op)), nodes, values}
    const at = ([left, , ...coeffs], x) =>
      coeffs.reduce((sum, c, k) => sum + c * (x - left) ** k, 0)
    // Interior knots select the right-hand piece. The final endpoint stays on the last piece.
    for (const [x, branch] of [[-3,0],[-1,1],[1.5,2],[5,3]]) {
      const {result, error} = solve({...request, x})
      assert.ok(result, error)
      assert.deepEqual(result.steps.slice(-2).map(step => step.kind), ['splinePieces','splineEvaluation'])
      const {rows, columns, highlights} = result.tables[0]
      assert.equal(rows.length, nodes.length - 1)
      assert.equal(columns.length, degree + 3)
      assert.deepEqual(highlights, columns.map((_, col) => [branch, col]))
      for (const [i, row] of rows.entries()) {
        assert.deepEqual(row.slice(0,2), nodes.slice(i,i+2))
        const expanded = result.splineExpansion[i]
        assert.equal(expanded.length, degree + 1)
        for (const x of [nodes[i], (nodes[i] + nodes[i+1])/2, nodes[i+1]]) {
          const global = expanded.reduceRight((y,c) => y*x+c, 0)
          assert.ok(Math.abs(global - at(row, x)) < 1e-10)
        }
        assert.ok(Math.abs(at(row, nodes[i]) - values[i]) < 1e-10)
        assert.ok(Math.abs(at(row, nodes[i+1]) - values[i+1]) < 1e-10)
      }
      assert.ok(Math.abs(at(rows[branch], x) - result.value) < 1e-10)
      assert.ok(result.steps.at(-1).text.includes('S' + branch + '(' + (x - nodes[branch]) + ')'))
    }
  })
}
test('inverse interpolation explains both exact hits and missing roots', () => {
  for (const [target, roots] of [[1, [0, 2]], [3, []]]) {
    const result = solve({op:'inverse', nodes:[0,1,2], values:[1,0,1], target, count:2, method:'lagrange'}).result
    checkSolution(result)
    assert.deepEqual(result.roots, roots)
  }
})
test('spreadsheet and PPS files', () => {
  assert.deepEqual(parseGrid('0\t1\n1\t2'), [['0','1'],['1','2']])
  assert.deepEqual(filePatch([{name:'nodes.txt',text:'0\n1'},{name:'values.txt',text:'1\n2'}],'points').points,[['0','1'],['1','2']])
})
test('numerical edge cases', () => {
  assert.ok(solve({op:'inverse',nodes:[0,1,2],values:[0,1,10],target:5,count:3,method:'forward'}).error)
  assert.ok(solve({op:'chebyshev',lower:1,upper:1+Number.EPSILON,count:4}).error)
  assert.equal(solve({op:'lagrange',nodes:[0,1,2],values:[0,1,4],x:1e10}).result.value,1e20)
  assert.ok(Math.abs(solve({op:'fit',nodes:[-1,1],values:[-1,1],basis:['1/x'],x:1}).result.value-1)<1e-12)
  const nodes = Array.from({length:41},(_,i)=>i)
  assert.equal(solve({op:'newton_forward',nodes,values:nodes.map(i=>(-1)**i),x:40}).result.value,1)
})
test('pasting a shorter table replaces the sample, pasting one column patches it', () => {
  const rows = [['1','2'],['2','3'],['3','4']]
  assert.deepEqual(pasteGrid(rows, '0\t5\n1\t8', 0, 0), [['0','5'],['1','8']])
  assert.deepEqual(pasteGrid(rows, '5\n8', 0, 1), [['1','5'],['2','8'],['3','4']])
})
test('node polynomial keeps the selected variable throughout the derivation', () => {
  const request = {op:'node_polynomial',nodes:[2,3],variable:'t',power:2}
  const reply = solve(request)
  const result = reply.result
  const table = readResponse(request, reply).tables[0]
  assert.deepEqual(table.columns, ['i','Mốc t','t^4','t^2','t^0'])
  assert.deepEqual(table.rows, [[null,null,null,null,1],[0,2,null,1,-2],[1,3,1,-5,6]])
  assert.deepEqual(result.tables[0].columns.slice(1), ['t^0','t^2','t^4'])
  assert.match(result.steps.at(-1).text, /t\^4/)
})
test('each inverse branch contains its own interpolation tables', () => {
  const result = solve({op:'inverse',nodes:[0,1,2],values:[1,0,1],target:0.5,count:2,method:'forward'}).result
  const tables = checkSolution(result)
  assert.equal(tables.filter(t => t.title.includes('tỷ sai phân')).length, 2)
  assert.deepEqual(result.roots, [0.5,1.5])
})

test('the bridge rejects incomplete or mismatched commands and responses', () => {
  const request = makeRequest(sampleDraft('derivative'))
  assert.equal(requestSchema.safeParse({ ...request, order: undefined }).success, false)
  assert.equal(requestSchema.safeParse({ ...request, target: 1 }).success, false)
  const spline = makeRequest(sampleDraft('spline_cubic'))
  const reply = solve(spline)
  assert.throws(() => readResponse(request, reply), /Cấu trúc/)
  const pieces = reply.result.tables[0]
  pieces.rows[0][2] = null
  assert.throws(() => readResponse(spline, reply), /Cấu trúc/)
  pieces.rows[0][2] = 0
  pieces.highlights = []
  assert.throws(() => readResponse(spline, reply), /Cấu trúc/)
  assert.throws(() => readResponse(request, { error: 'Lỗi từ PPS' }), /Lỗi từ PPS/)
})
