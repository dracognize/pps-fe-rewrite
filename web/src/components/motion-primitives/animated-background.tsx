// Adapted from Motion Primitives · see docs/licenses
'use client'
import { cn } from '../../lib/utils'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { Children, cloneElement, useEffect, useState, useId } from 'react'
type Tab<T extends string> = React.ReactElement<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    'data-id': T
    'data-checked'?: string
  }
>
type BackgroundProps<T extends string> = {
  children: Tab<T> | Tab<T>[]
  defaultValue?: T
  className?: string
  transition?: Transition
} & (
  | { enableHover?: false; onValueChange?: (value: T) => void }
  | { enableHover: true; onValueChange?: (value: T | null) => void }
)
export function AnimatedBackground<T extends string>({
  children,
  defaultValue,
  onValueChange,
  className,
  transition,
  enableHover,
}: BackgroundProps<T>) {
  const [activeId, setActiveId] = useState<T | null>(null)
  const uniqueId = useId()
  const handleSetActiveId = (id: T) => {
    setActiveId(id)
    if (onValueChange) {
      onValueChange(id)
    }
  }
  useEffect(() => {
    if (defaultValue !== void 0) {
      setActiveId(defaultValue)
    }
  }, [defaultValue])
  return Children.map(children, (child, index) => {
    const id = child.props['data-id']
    const interactionProps = enableHover
      ? {
          onMouseEnter: () => handleSetActiveId(id),
          onMouseLeave: () => {
            setActiveId(null)
            onValueChange?.(null)
          },
        }
      : {
          onClick: () => handleSetActiveId(id),
        }
    return cloneElement(
      child,
      {
        key: index,
        className: cn('relative inline-flex', child.props.className),
        'data-checked': activeId === id ? 'true' : 'false',
        ...interactionProps,
      },
      <>
        <AnimatePresence initial={false}>
          {activeId === id && (
            <motion.div
              layoutId={`background-${uniqueId}`}
              className={cn('absolute inset-0', className)}
              transition={transition}
              initial={{ opacity: defaultValue ? 1 : 0 }}
              animate={{
                opacity: 1,
              }}
              exit={{
                opacity: 0,
              }}
            />
          )}
        </AnimatePresence>
        <div className="z-10">{child.props.children}</div>
      </>,
    )
  })
}
