/* Colours for the message editor: JSON with {{ values }} and {% blocks %} in it. */

export type Kind = 'text' | 'string' | 'number' | 'word' | 'value' | 'block'
export interface Piece { kind: Kind, text: string }

const TAG = /\{\{.*?(?:\}\}|$)|\{%.*?(?:%\}|$)/y
const NUMBER = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y
const WORD = /\b(?:true|false|null)\b/y

/** The template cut into coloured pieces. Joined, they are the template again. */
export function highlight(template: string): Piece[] {
  const pieces: Piece[] = []
  const add = (kind: Kind, text: string) => {
    const last = pieces.at(-1)
    if (last?.kind === kind && kind !== 'value' && kind !== 'block') last.text += text
    else pieces.push({ kind, text })
  }
  const take = (pattern: RegExp, at: number) => {
    pattern.lastIndex = at
    return pattern.exec(template)?.[0]
  }
  let inString = false
  for (let at = 0; at < template.length;) {
    const tag = take(TAG, at)
    const plain = tag || inString ? undefined : take(NUMBER, at) ?? take(WORD, at)
    if (tag) add(tag.startsWith('{{') ? 'value' : 'block', tag)
    else if (plain) add(/[tfn]/.test(plain[0]!) ? 'word' : 'number', plain)
    else {
      const char = template[at]!
      const text = inString && char === '\\' ? template.slice(at, at + 2) : char
      add(inString || char === '"' ? 'string' : 'text', text)
      // a line break ends a string that was never closed, so one mistake does not colour everything after it
      if (text === '"') inString = !inString
      else if (char === '\n') inString = false
      at += text.length
      continue
    }
    at += (tag ?? plain)!.length
  }
  return pieces
}

export interface Variable { name: string, insert: string, now: string }

/** What can be put into a message, from the sample the API sends. A list goes in as a loop, a group part by part. */
export function variables(sample: Record<string, unknown>): Variable[] {
  return Object.entries(sample).flatMap(([name, value]): Variable[] => {
    if (Array.isArray(value)) {
      return [{ name, insert: `{% for f in ${name} %}{{ f.level }} {{ f.place }}{% if not loop.last %}, {% endif %}{% endfor %}`, now: value.length ? `list of ${value.length}` : 'empty list' }]
    }
    // a quake alone has none, so each part goes in with its question
    if (name === 'tsunami' && value) {
      return Object.entries(value).map(([part, now]) => ({ name: `tsunami.${part}`, insert: `{% if tsunami %}{{ tsunami.${part} }}{% endif %}`, now: now === null ? 'nothing yet' : String(now) }))
    }
    if (value && typeof value === 'object') return variables(value as Record<string, unknown>).map(v => ({ name: `${name}.${v.name}`, insert: `{{ ${name}.${v.name} }}`, now: v.now }))
    if (name === 'tsunami') return [{ name, insert: '{% if tsunami %}{{ tsunami.headline }}{% endif %}', now: 'only with a tsunami message' }]
    return [{ name, insert: `{{ ${name} }}`, now: value === null ? 'nothing' : String(value) }]
  })
}
