import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { newId, presetFor } from '~/lib/watchdog/api'
import { highlight, variables } from '~/lib/watchdog/highlight'

const kinds = (text: string) => highlight(text).filter(p => p.text.trim()).map(p => `${p.kind}:${p.text.trim()}`)

describe('the message editor', () => {
  it('never loses or adds a character', () => {
    for (const text of ['', '"', '{{', '{% if', '"a\\', '{ "a": "{{ mag }} \\" x", "b": -1.5e3 }\n{% for f in felt %}é😀{% endfor %}', '}}%}{{{%', '"open\n"next": true']) {
      expect(highlight(text).map(p => p.text).join('')).toBe(text)
    }
  })

  it('tells JSON, values and blocks apart', () => {
    expect(kinds('{ "a": {{ mag }} }')).toEqual(['text:{', 'string:"a"', 'text::', 'value:{{ mag }}', 'text:}'])
    expect(kinds('"M{{ mag }} 12"')).toEqual(['string:"M', 'value:{{ mag }}', 'string:12"'])
    expect(kinds('{% if a == "b" %}true{% endif %}')).toEqual(['block:{% if a == "b" %}', 'word:true', 'block:{% endif %}'])
  })

  it('is quick with the longest message', () => {
    const start = performance.now()
    highlight('{{ a }}"{%'.repeat(800))
    expect(performance.now() - start).toBeLessThan(100)
  })

  it('offers every value, with lists as loops', () => {
    const all = variables({ mag: 5.2, town: { name: 'Liwa', km: 12 }, felt: [], tsunami: null, depth: null })
    expect(all.map(v => v.name)).toEqual(['mag', 'town.name', 'town.km', 'felt', 'tsunami', 'depth'])
    expect(all[1]).toEqual({ name: 'town.name', insert: '{{ town.name }}', now: 'Liwa' })
    expect(all[3]!.insert).toContain('{% for f in felt %}')
    // a quake alone has no tsunami, so a bare value would be refused
    expect(variables({ tsunami: { news: 'Tsunami test', measured: null } })).toEqual([
      { name: 'tsunami.news', insert: '{% if tsunami %}{{ tsunami.news }}{% endif %}', now: 'Tsunami test' },
      { name: 'tsunami.measured', insert: '{% if tsunami %}{{ tsunami.measured }}{% endif %}', now: 'nothing yet' },
    ])
  })
})

describe('a webhook', () => {
  const presets = ['JSON', 'Discord', 'Slack', 'Telegram'].map(name => ({ name, text: name }))
  it('gets the message that fits its address', () => {
    const name = (address: string) => presetFor(address, presets)?.name
    expect(name('https://discord.com/api/webhooks/1/x')).toBe('Discord')
    expect(name('https://ptb.discord.com/api/webhooks/1/x')).toBe('Discord')
    expect(name('https://hooks.slack.com/services/x')).toBe('Slack')
    expect(name('https://api.telegram.org/botX/sendPhoto')).toBe('Telegram')
    expect(name('https://notdiscord.com/x')).toBeUndefined()
    expect(name('')).toBeUndefined()
  })
  it('has an id the API takes', () => expect(newId()).toMatch(/^[a-z0-9]{32}$/))
})

describe('the hidden page', () => {
  it('is named in nothing public', () => {
    for (const file of ['robots.txt', 'sitemap.xml', 'llms.txt']) expect(readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8')).not.toMatch(/watchdog/i)
  })
  it('is named nowhere else on the site, so nothing links to it', () => {
    const app = import.meta.glob<string>('../app/**/*.{vue,ts}', { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(app).length).toBeGreaterThan(100)
    expect(Object.keys(app).filter(file => !/watchdog/i.test(file) && /watchdog/i.test(app[file]!))).toEqual([])
  })
})
