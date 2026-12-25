// Keep prose intact, lowering and raising complete runs, including multi-digit
// indices. Leave chained powers in input notation to avoid changing their meaning.
const low = '₀₁₂₃₄₅₆₇₈₉₊₋ᵢⱼₖₙₚₘₓ'
const high = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁱʲᵏⁿ'
function decode(run: string, alphabet: string) {
  return Array.from(run, (char) => '0123456789+−ijknpmx'[alphabet.indexOf(char)]).join('')
}
const script =
  /([₀-₉₊₋ᵢⱼₖₙₚₘₓ]+|[⁰¹²³⁴-⁹⁺⁻ⁱʲᵏⁿ]+|\bS\d+(?=\()|\b[Pw]_\d+|\b[abm]\d+\b|y\[[n0-9k−+]+\]|y_q|a_\(\d+k +\+ +r\)|\^(?:\([k0-9]+\)|j|[+−-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?))/gu

// Keep mathematical identifiers and their scripts together in native MathML.
// In the difference table Δ3 means an order, while δ₃ indexes a slope.
const greek = /((?:[Δ∇]\d+|[Α-Ωα-ωϕ∇∑∏][₀-₉₊₋ᵢⱼₖₙₚₘₓ⁰¹²³⁴-⁹⁺⁻ⁱʲᵏⁿᵀ]*))/gu

function Greek({ token }: { token: string }) {
  const [letter = '', ...suffix] = Array.from(token)
  const base = '∑∏'.includes(letter) ? (
    <mo>{letter}</mo>
  ) : (
    <mi mathvariant={letter === letter.toUpperCase() ? 'normal' : undefined}>{letter}</mi>
  )
  let content = base
  if (suffix.length) {
    const sub = low.includes(suffix[0]!)
    const value = /^[Δ∇]\d/.test(token)
      ? token.slice(1)
      : suffix[0] === 'ᵀ'
        ? 'T'
        : decode(suffix.join(''), sub ? low : high)
    const index = (
      <mrow>
        {Array.from(value, (c, i) =>
          /\d/.test(c) ? (
            <mn key={i}>{c}</mn>
          ) : /[+−]/.test(c) ? (
            <mo key={i}>{c}</mo>
          ) : (
            <mi key={i}>{c}</mi>
          ),
        )}
      </mrow>
    )
    content = sub ? (
      <msub>
        {base}
        {index}
      </msub>
    ) : (
      <msup>
        {base}
        {index}
      </msup>
    )
  }
  return <math className="greek">{content}</math>
}

export default function Typeset({ text }: { text: string }) {
  return text
    .split(greek)
    .map((part, i) => (i % 2 ? <Greek key={i} token={part} /> : <Prose key={i} text={part} />))
}

function Prose({ text }: { text: string }) {
  const chained = /\^\s*(?:\([^()]+\)|[+−-]?[\w.]+)\s*\^/.test(text)
  return text.split(script).map((part, index) => {
    if (index % 2 === 0) return part
    if (low.includes(part.charAt(0))) return <sub key={index}>{decode(part, low)}</sub>
    if (high.includes(part.charAt(0))) return <sup key={index}>{decode(part, high)}</sup>
    if (part.startsWith('^')) return chained ? part : <sup key={index}>{part.slice(1)}</sup>
    return (
      <span key={index}>
        {part[0]}
        <sub>{part.slice(1).replace(/[[\]_]/g, '')}</sub>
      </span>
    )
  })
}
