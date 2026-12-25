import { useEffect } from 'react'
import { Minus, Square, X } from 'lucide-react'

const host = window.saucer
export const desktop = typeof host?.startDrag === 'function'

// Saucer handles dragging on mousedown. Explicit buttons also work via keyboard.
export function DragRegion() {
  return (
    <div className="drag-region" data-webview-drag="" data-webview-maximize="double" aria-hidden />
  )
}

export function WindowControls() {
  useEffect(() => {
    if (!desktop || !host) return
    const handleKey = async (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return
      if (event.key === 'F11') {
        event.preventDefault()
        await host.exposed.setFullscreen(!(await host.exposed.isFullscreen()))
      } else if (
        event.key === 'Escape' &&
        !document.querySelector('[role="dialog"],[role="menu"],[role="listbox"],dialog[open]')
      ) {
        if (await host.exposed.isFullscreen()) await host.exposed.setFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])
  if (!desktop || !host) return null
  const restoreOrMaximize = async () => {
    if (await host.exposed.isFullscreen()) return host.exposed.setFullscreen(false)
    return host.maximize(!(await host.maximized()))
  }
  return (
    <div className="window-controls">
      <button aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => host.minimize(true)}>
        <Minus size={15} />
      </button>
      <button
        aria-label="Phóng to hoặc khôi phục"
        title="Phóng to hoặc khôi phục"
        onClick={restoreOrMaximize}
      >
        <Square size={11} />
      </button>
      <button aria-label="Đóng cửa sổ" title="Đóng cửa sổ" onClick={() => host.close()}>
        <X size={15} />
      </button>
    </div>
  )
}
