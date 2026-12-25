// A controlled variant of Motion Primitives' Text Loop for method changes.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

export function TextLoop({ children }: { children: string }) {
  const reduced = useReducedMotion()
  if (reduced) return children
  return (
    <span className="text-loop">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={children}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
