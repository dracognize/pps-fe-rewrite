// Motion Primitives InView pattern. Keep the layout box intact while revealing
// a step so keyboard jumps never depend on animation state.
import { motion, useReducedMotion } from 'motion/react'

type InViewProps = {
  as?: 'li' | 'div'
  delay?: number
  children: React.ReactNode
  'aria-current'?: React.AriaAttributes['aria-current']
}
export function InView({ as = 'div', delay = 0, ...props }: InViewProps) {
  const reduced = useReducedMotion()
  if (reduced) {
    const Tag = as
    return <Tag {...props} />
  }
  const Tag = motion[as]
  return (
    <Tag
      {...props}
      initial={{ opacity: 0.82, y: 3 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '60px 0px' }}
      transition={{ duration: 0.14, delay, ease: [0.22, 1, 0.36, 1] }}
    />
  )
}
