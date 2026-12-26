/* A product states the fact: no text names who made it or who reads it, or tells what happens by itself (docs/PRODUCT.md,
   Text). The words that give such a text away, looked for in every string of the site. */
import ts from 'typescript'
import { expect, it } from 'vitest'
import { compileTemplate, parse } from 'vue/compiler-sfc'

/** Without "I", which is also the lowest level of shaking. */
const WORDS = ['we', 'our', 'ours', 'us', 'my', 'me', 'you', 'your', 'yours', 'this app', 'this page', 'this site', 'this will', 'automatically', 'because', 'trying', 'please']
/** All in capitals they are codes, as the country US. Beside a hyphen they are classes, as "my-3". */
const NAMED = new RegExp(`(?<![\\w-])(${WORDS.flatMap(word => [word, word[0]!.toUpperCase() + word.slice(1)]).join('|')})(?![\\w-])`)

const files = import.meta.glob<string>(['../app/**/*.{vue,ts,html}', '../functions/**/*.ts', '../public/llms.txt'], { query: '?raw', import: 'default', eager: true })

/** Everything between quotes or backticks. */
function strings(code: string): string[] {
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text)
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile('', code, ts.ScriptTarget.Latest))
  return found
}

function textsOf(name: string, source: string): string[] {
  if (!name.endsWith('.vue')) return name.endsWith('.ts') ? strings(source) : source.split('\n')
  const { template, script, scriptSetup } = parse(source).descriptor
  // in the code that Vue makes of a template, its words, labels and other attributes are strings too
  const { code, errors } = compileTemplate({ source: template!.content, filename: name, id: name, compilerOptions: { comments: false, expressionPlugins: ['typescript'] } })
  expect(errors, name).toEqual([])
  return strings([script?.content, scriptSetup?.content, code].join('\n'))
}

it('names neither its maker nor its reader, and does not tell what happens by itself', () => {
  expect(Object.keys(files).length).toBeGreaterThan(100)
  const wrong = Object.entries(files).flatMap(([name, source]) => textsOf(name, source).filter(text => NAMED.test(text)).map(text => `${name.slice(3)}: ${text.trim()}`))
  expect(wrong).toEqual([])
})
