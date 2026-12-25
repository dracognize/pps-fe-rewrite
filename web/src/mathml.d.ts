import type { Attributes, HTMLAttributes } from 'react'

type MathAttributes = Attributes & HTMLAttributes<MathMLElement>

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      math: MathAttributes
      mi: MathAttributes & { mathvariant?: 'normal' }
      mo: MathAttributes & { rspace?: string }
      mn: MathAttributes
      mrow: MathAttributes
      msub: MathAttributes
      msup: MathAttributes
    }
  }
}
