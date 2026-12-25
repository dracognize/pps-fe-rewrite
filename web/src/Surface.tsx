import { useEffect, useRef } from 'react'

import { motion, useReducedMotion } from 'motion/react'
import { methodScene, type Piece, type Point } from './methodScene'

function draw(canvas: HTMLCanvasElement, geometry: Piece[], yaw: number, pitch: number) {
  const ctx = canvas.getContext('2d')
  if (!ctx || !canvas.width || !canvas.height) return
  const { width, height } = canvas
  ctx.resetTransform()
  ctx.clearRect(0, 0, width, height)
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw)
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  function project([x, y, z]: Point): Point {
    const depth = cy * z - sy * x
    const distance = depth * cp + y * sp
    const perspective = 900 / (900 - distance)
    const px = (cy * x + sy * z) * perspective
    const py = (depth * sp - y * cp) * perspective - 0.12 * px
    left = Math.min(left, px)
    right = Math.max(right, px)
    top = Math.min(top, py)
    bottom = Math.max(bottom, py)
    return [px, py, distance]
  }
  const mesh = geometry.map((piece) => {
    const points = piece.points.map(project)
    return { piece, points, depth: points[Math.floor(points.length / 2)]?.[2] ?? 0 }
  })
  mesh.sort((a, b) => a.depth - b.depth)
  ctx.translate(width / 2, height / 2)
  const scale = Math.min(width / (right - left + 38), height / (bottom - top + 38))
  ctx.scale(scale, scale)
  ctx.translate(-(left + right) / 2, -(top + bottom) / 2)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const { piece, points, depth } of mesh) {
    const { color } = piece
    if (piece.kind === 'bead') {
      const { radius } = piece
      if (!points[0]) continue
      const [x, y] = points[0]
      const r = (radius * 900) / (900 - depth)
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2)
      glow.addColorStop(0, color + 'aa')
      glow.addColorStop(1, color + '00')
      ctx.globalAlpha = 1
      ctx.fillStyle = glow
      ctx.fillRect(x - 2 * r, y - 2 * r, r * 4, r * 4)
      const glass = ctx.createRadialGradient(x - 0.34 * r, y - 0.4 * r, 0, x, y, r)
      glass.addColorStop(0, '#ffffff')
      glass.addColorStop(0.22, color)
      glass.addColorStop(0.76, '#272439')
      glass.addColorStop(1, color)
      ctx.fillStyle = glass
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.stroke()
    } else {
      const { width: stroke, alpha } = piece
      ctx.beginPath()
      for (const [px, py] of points) ctx.lineTo(px, py)
      ctx.strokeStyle = color
      ctx.globalAlpha = alpha * 0.19
      ctx.lineWidth = stroke * 3
      ctx.stroke()
      ctx.globalAlpha = alpha * Math.min(1, 0.86 + depth / 360)
      ctx.lineWidth = stroke
      ctx.stroke()
    }
  }
}

export default function Surface({ method = '' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const geometry = methodScene(method)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame: number | undefined,
      x = 0,
      y = 0,
      targetX = 0,
      targetY = 0
    const paint = () => {
      frame = undefined
      x += 0.36 * (targetX - x)
      y += 0.36 * (targetY - y)
      draw(canvas, geometry, 0.38 + 0.34 * x, 0.38 + 0.24 * y)
      if (Math.hypot(targetX - x, targetY - y) > 0.006) frame = requestAnimationFrame(paint)
    }
    const tilt = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (reduced.matches) return
      const reset = event.type === 'pointerleave'
      targetX = reset ? 0 : (2 * (event.clientX - rect.left)) / rect.width - 1
      targetY = reset ? 0 : (2 * (event.clientY - rect.top)) / rect.height - 1
      frame ??= requestAnimationFrame(paint)
    }
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { contentRect } = entry
      const ratio = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
      canvas.width = Math.round(contentRect.width * ratio)
      canvas.height = Math.round(contentRect.height * ratio)
      if (frame !== undefined) cancelAnimationFrame(frame)
      paint()
    })
    observer.observe(canvas)
    canvas.addEventListener('pointermove', tilt)
    canvas.addEventListener('pointerleave', tilt)
    return () => {
      observer.disconnect()
      if (frame !== undefined) cancelAnimationFrame(frame)
      canvas.removeEventListener('pointermove', tilt)
      canvas.removeEventListener('pointerleave', tilt)
    }
  }, [method])
  return (
    <motion.canvas
      key={method}
      ref={ref}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.82, rotate: -9 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden="true"
      style={{ display: 'block', width: '100%', height: '100%' }}
    />
  )
}
