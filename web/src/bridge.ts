import { readResponse, type SolveRequest, type SolveResult } from './contracts'

export async function solve(request: SolveRequest): Promise<SolveResult> {
  const body = JSON.stringify(request)
  let response: unknown
  if (window.saucer?.exposed) {
    response = JSON.parse(await window.saucer.exposed.solve(body))
  } else if (import.meta.env.DEV) {
    const result = await fetch('/api/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    response = await result.json()
  } else {
    throw new Error('Hãy mở ứng dụng PPS để kết nối với bộ tính C++.')
  }
  return readResponse(request, response)
}
