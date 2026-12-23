import { createHash, randomBytes } from 'node:crypto'
import { DESK_PAIR_TTL_MS, MAX_DESK_DEVICES, MAX_DESK_PENDING, type DeskDevice, type DeskPairRequest } from '@shared/desk'

/**
 * Round 154: pairing for the technician desk (see shared/desk.ts). Keeps the computers waiting for the operator's answer and
 * which sign-in belongs to which paired computer, so removing a computer, or turning the desk off, signs it out at once.
 */
export interface DeskPairingDeps {
  devices(): DeskDevice[]
  saveDevices(list: DeskDevice[]): void
  /** A sign-in token for this person (the code was checked before). */
  issue(who: string | null): string
  revoke(token: string): void
  /** Asks the operator (the operator window shows it); answer() comes back later. */
  ask(r: DeskPairRequest): void
  /** The operator's question is no longer needed (answered, timed out, or replaced). */
  withdraw(id: string): void
  now?: () => number
  random?: (n: number) => Buffer
}

interface Pending { req: DeskPairRequest; who: string | null; keyHash: string; answer: 'waiting' | 'allowed' | 'denied'; token?: string; deviceId?: string }

export const keyHashOf = (secret: string): string => createHash('sha256').update(`leurcast-desk:${secret}`).digest('hex')

export type DeskLogin = { kind: 'token'; token: string; device: DeskDevice } | { kind: 'pending'; id: string } | { kind: 'busy' }
export type DeskPoll = { kind: 'waiting' } | { kind: 'token'; token: string; device: DeskDevice } | { kind: 'denied' } | { kind: 'gone' }

export class DeskPairing {
  private pending = new Map<string, Pending>()
  private tokens = new Map<string, string>() // token -> device id
  private now: () => number
  private random: (n: number) => Buffer

  constructor(private d: DeskPairingDeps) {
    this.now = d.now ?? Date.now
    this.random = d.random ?? randomBytes
  }

  /**
   * A computer whose code was right asks to sign in. A computer already paired for this person (its secret matches) signs in at
   * once; so does any computer when the operator switched approval off (it is paired then too). Otherwise the operator is asked.
   */
  login(secret: string, name: string, who: string | null, address: string, approval: boolean): DeskLogin {
    this.expire()
    const keyHash = keyHashOf(secret)
    const known = this.d.devices().find((x) => x.keyHash === keyHash)
    if (known && known.who === who) return this.signIn(known)
    if (!approval) return this.signIn(this.remember(keyHash, name, who, known))
    // The same computer asking again replaces its earlier question rather than asking twice.
    for (const [id, p] of this.pending) if (p.keyHash === keyHash) { this.pending.delete(id); this.d.withdraw(id) }
    if (this.pending.size >= MAX_DESK_PENDING) return { kind: 'busy' }
    const id = this.random(9).toString('hex')
    const req: DeskPairRequest = { id, name, person: '', address, at: this.now() }
    this.pending.set(id, { req, who, keyHash, answer: 'waiting' })
    this.d.ask(req)
    return { kind: 'pending', id }
  }

  /** The person's name for the operator's question (set by the server, which knows the people). */
  describe(id: string, person: string): DeskPairRequest | null {
    const p = this.pending.get(id)
    if (!p) return null
    p.req = { ...p.req, person }
    return p.req
  }

  /** The waiting computer asks whether the operator answered. Its secret must match the one it asked with. */
  poll(id: string, secret: string): DeskPoll {
    this.expire()
    const p = this.pending.get(id)
    if (!p || p.keyHash !== keyHashOf(secret)) return { kind: 'gone' }
    if (p.answer === 'waiting') return { kind: 'waiting' }
    this.pending.delete(id)
    if (p.answer === 'denied') return { kind: 'denied' }
    const dev = this.d.devices().find((x) => x.id === p.deviceId)
    if (!dev || !p.token) return { kind: 'gone' }
    return { kind: 'token', token: p.token, device: dev }
  }

  /** The operator's answer. Allowing pairs the computer and makes its sign-in ready for its next poll. */
  answer(id: string, allow: boolean): boolean {
    this.expire()
    const p = this.pending.get(id)
    if (!p || p.answer !== 'waiting') return false
    this.d.withdraw(id)
    if (!allow) { p.answer = 'denied'; return true }
    const known = this.d.devices().find((x) => x.keyHash === p.keyHash)
    const dev = this.remember(p.keyHash, p.req.name, p.who, known)
    const t = this.signIn(dev)
    p.answer = 'allowed'
    p.token = t.token
    p.deviceId = dev.id
    return true
  }

  /** Questions still waiting for the operator (the operator window shows them after a reload). */
  waiting(): DeskPairRequest[] { this.expire(); return [...this.pending.values()].filter((p) => p.answer === 'waiting').map((p) => p.req) }

  /** The paired computer behind a sign-in token, or null when the token is not a desk's. */
  deviceOf(token: string | null | undefined): DeskDevice | null {
    if (!token) return null
    const id = this.tokens.get(token)
    if (!id) return null
    const dev = this.d.devices().find((x) => x.id === id)
    if (!dev) { this.tokens.delete(token); return null }
    return dev
  }
  isDeskToken(token: string | null | undefined): boolean { return !!token && this.tokens.has(token) }

  /** The operator removes a computer: it is signed out and must be allowed again. */
  remove(deviceId: string): void {
    this.d.saveDevices(this.d.devices().filter((x) => x.id !== deviceId))
    for (const [t, id] of this.tokens) if (id === deviceId) { this.tokens.delete(t); this.d.revoke(t) }
  }

  /** The desk was turned off (or the phone remote): every desk signs out and every question is withdrawn. */
  signOutAll(): void {
    for (const t of this.tokens.keys()) this.d.revoke(t)
    this.tokens.clear()
    for (const id of this.pending.keys()) this.d.withdraw(id)
    this.pending.clear()
  }

  /** Paired computers signed in now. */
  get connected(): number { return new Set(this.tokens.values()).size }
  /** Forgets tokens the sign-in no longer knows (expired, PIN changed); `valid` says which still work. */
  prune(valid: (token: string) => boolean): void { for (const t of [...this.tokens.keys()]) if (!valid(t)) this.tokens.delete(t) }

  private signIn(dev: DeskDevice): { kind: 'token'; token: string; device: DeskDevice } {
    const token = this.d.issue(dev.who)
    this.tokens.set(token, dev.id)
    return { kind: 'token', token, device: dev }
  }

  /** Saves the computer (a new one, or a known one now used by another person), oldest dropped beyond the limit. */
  private remember(keyHash: string, name: string, who: string | null, known: DeskDevice | undefined): DeskDevice {
    const list = this.d.devices().filter((x) => x.keyHash !== keyHash)
    const dev: DeskDevice = { id: known?.id ?? `d${this.random(6).toString('hex')}`, name: name || known?.name || 'Technician desk', keyHash, who, addedAt: this.now() }
    const next = [...list, dev]
    while (next.length > MAX_DESK_DEVICES) {
      const old = next.shift()!
      for (const [t, id] of this.tokens) if (id === old.id) { this.tokens.delete(t); this.d.revoke(t) }
    }
    this.d.saveDevices(next)
    return dev
  }

  private expire(): void {
    const now = this.now()
    for (const [id, p] of this.pending) if (now - p.req.at > DESK_PAIR_TTL_MS) { this.pending.delete(id); if (p.answer === 'waiting') this.d.withdraw(id) }
  }
}
