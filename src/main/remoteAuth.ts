import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export type LoginResult = { ok: true; token: string; who: string | null } | { ok: false; reason: 'wrong' | 'locked'; retryAfterMs: number }

export interface AuthOptions {
  now?: () => number
  random?: (n: number) => Buffer
  tokenTtlMs?: number
  perClientFailures?: number // wrong PINs from one device before it is locked out
  perClientLockMs?: number
  globalFailures?: number // wrong PINs from anyone, within the window, before every device is locked out
  globalWindowMs?: number
  globalLockMs?: number
  maxTokens?: number
}

const sha = (s: string): Buffer => createHash('sha256').update(s).digest()

/** Compares in constant time (both sides are hashed first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha(a), sha(b))
}

/**
 * PIN login for phones and tablets on the network. A correct PIN returns a random token that must accompany every command.
 * Wrong guesses are throttled per device and overall, so a 4-digit PIN cannot simply be tried one number after another.
 */
export class RemoteAuth {
  private tokens = new Map<string, { exp: number; who: string | null }>() // token -> expiry and who signed in (null = the main PIN)
  private failures = new Map<string, { count: number; lockedUntil: number }>()
  private recent: number[] = []
  private globalLockedUntil = 0
  private o: Required<AuthOptions>

  constructor(options: AuthOptions = {}) {
    this.o = {
      now: Date.now, random: randomBytes, tokenTtlMs: 12 * 3600_000, perClientFailures: 5, perClientLockMs: 60_000,
      globalFailures: 30, globalWindowMs: 10 * 60_000, globalLockMs: 5 * 60_000, maxTokens: 50, ...options
    }
  }

  /**
   * Checks a PIN or a person's access code. `users` are the people with their own code; a match signs in as them. Wrong codes
   * count against the same limits, whichever one was being tried.
   */
  login(client: string, pin: string, expectedPin: string, users: readonly { id: string; code: string }[] = []): LoginResult {
    const v = this.verify(client, pin, expectedPin, users)
    return v.ok ? { ok: true, token: this.issue(this.o.now(), v.who), who: v.who } : v
  }

  /**
   * Round 154: checks a code like login, with the same limits on wrong guesses, but issues no token (the technician desk asks the
   * operator first, then calls issueFor).
   */
  verify(client: string, pin: string, expectedPin: string, users: readonly { id: string; code: string }[] = []): { ok: true; who: string | null } | { ok: false; reason: 'wrong' | 'locked'; retryAfterMs: number } {
    const now = this.o.now()
    if (now < this.globalLockedUntil) return { ok: false, reason: 'locked', retryAfterMs: this.globalLockedUntil - now }
    const f = this.failures.get(client)
    if (f && now < f.lockedUntil) return { ok: false, reason: 'locked', retryAfterMs: f.lockedUntil - now }

    // Every code is compared (no early exit), so the time taken does not tell which one was close.
    let who: string | null | undefined
    if (expectedPin !== '' && safeEqual(pin, expectedPin)) who = null
    for (const u of users) if (u.code !== '' && safeEqual(pin, u.code) && who === undefined) who = u.id
    if (who !== undefined) {
      this.failures.delete(client)
      return { ok: true, who }
    }

    const count = (f && now >= f.lockedUntil && f.lockedUntil > 0 ? 0 : f?.count ?? 0) + 1
    const locked = count >= this.o.perClientFailures
    this.failures.set(client, { count: locked ? 0 : count, lockedUntil: locked ? now + this.o.perClientLockMs : 0 })
    this.recent = [...this.recent.filter((t) => now - t < this.o.globalWindowMs), now]
    if (this.recent.length >= this.o.globalFailures) {
      this.globalLockedUntil = now + this.o.globalLockMs
      this.recent = []
    }
    if (this.failures.size > 500) this.failures.clear() // bounded memory
    return { ok: false, reason: locked ? 'locked' : 'wrong', retryAfterMs: locked ? this.o.perClientLockMs : 0 }
  }

  /** Round 154: a token for someone whose code was checked (and whose computer the operator allowed). */
  issueFor(who: string | null): string { return this.issue(this.o.now(), who) }
  /** Round 154: one sign-in ends (a desk computer removed by the operator). */
  revokeToken(token: string): void { this.tokens.delete(token) }

  private issue(now: number, who: string | null): string {
    for (const [t, v] of this.tokens) if (v.exp <= now) this.tokens.delete(t)
    while (this.tokens.size >= this.o.maxTokens) this.tokens.delete(this.tokens.keys().next().value as string) // drop the oldest
    const token = this.o.random(24).toString('hex')
    this.tokens.set(token, { exp: now + this.o.tokenTtlMs, who })
    return token
  }

  check(token: string | null | undefined): boolean { return this.who(token) !== undefined }

  /** Who a token belongs to: a person's id, null for the main PIN, undefined when it is not valid (any more). */
  who(token: string | null | undefined): string | null | undefined {
    if (!token) return undefined
    const t = this.tokens.get(token)
    if (t === undefined) return undefined
    if (t.exp <= this.o.now()) { this.tokens.delete(token); return undefined }
    return t.who
  }

  /** Signs out the phones of these people (their code changed, they were removed or turned off). */
  revokeWho(ids: ReadonlySet<string>): void { for (const [t, v] of this.tokens) if (v.who !== null && ids.has(v.who)) this.tokens.delete(t) }

  /** Called when the PIN changes or remote control is turned off: everyone has to log in again. */
  revokeAll(): void { this.tokens.clear() }
  get activeSessions(): number { return this.tokens.size }
}
