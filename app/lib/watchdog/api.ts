/* The owner's part of the API. Every call carries the key. */

import type { Area } from '~/lib/area'
import { API_BASE } from '~/lib/api'

export type WatchEvent = 'quake' | 'tsunami'
export interface Sent { at: string, ok: boolean, note: string }
/** `address` is only its host and end: the API never gives the whole one back. */
export interface Hook { id: string, address: string, template: string, last: Sent | null }
export interface Watch { id: string, name: string, area: Area, minMag: number, on: boolean, hooks: Hook[] }
export interface Preset { name: string, text: string }
/** `early`: how far below an alert's minimum BMKG's first value of a quake counts. */
export interface Overview { alerts: Watch[], presets: Preset[], sample: Record<string, unknown>, early?: number }
export type Preview = { ok: true, message: string } | { ok: false, line: number | null, message: string }

/** Without an address, the API keeps the one it has. */
export interface WantedHook { id: string, address?: string, template: string }
export type WantedWatch = Omit<Watch, 'id' | 'hooks'> & { hooks: WantedHook[] }

export class WatchdogError extends Error {
  /** `key`: it is wrong. `off`: this API has no watchdog. */
  constructor(readonly kind: 'key' | 'off' | 'refused' | 'unreachable', message: string) {
    super(message)
  }
}

export async function askWatchdog<T>(key: string, method: string, path = '', body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/v1/watchdog${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(40e3),
    })
  } catch {
    throw new WatchdogError('unreachable', 'The service did not answer. Try again.')
  }
  if (res.ok) return await res.json() as T
  const said = (await res.json().catch(() => null))?.error?.message as string | undefined
  if (res.status === 401) throw new WatchdogError('key', 'This code is not right.')
  if (res.status === 404) throw new WatchdogError('off', 'The service has no secret code yet. Set WATCHDOG_KEY in its settings.')
  throw new WatchdogError('refused', said ?? `The service answered ${res.status}.`)
}

/** Letters and digits, as the API asks for. */
export const newId = () => crypto.randomUUID().replaceAll('-', '')

/** The preset made for this address. */
export function presetFor(address: string, presets: Preset[]): Preset | undefined {
  const host = /^https:\/\/([^/]+)/.exec(address)?.[1] ?? ''
  const name = /(^|\.)discord(app)?\.com$/.test(host) ? 'Discord' : host === 'hooks.slack.com' ? 'Slack' : host === 'api.telegram.org' ? 'Telegram' : null
  return presets.find(p => p.name === name)
}
