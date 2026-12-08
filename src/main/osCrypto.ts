import { safeStorage } from 'electron'
import type { SecretCrypto } from './secrets'

/**
 * Whether the operating system really protects a saved secret. On Linux with no keyring (a kiosk or headless machine) Electron
 * falls back to "basic_text", which encrypts with a password built into Chromium: anyone with the file could read the key. That is
 * treated as "cannot protect", so stream and API keys are then kept in memory only (Round 53). Windows (DPAPI) and macOS
 * (Keychain) always protect.
 */
export async function osProtects(): Promise<boolean> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return false
  if (process.platform !== 'linux') return true
  const backend = safeStorage.getSelectedStorageBackend()
  return backend !== 'basic_text' && backend !== 'unknown'
}

/** A name for the store in use, for the report and the log. */
export function osStoreName(): string {
  if (process.platform === 'win32') return 'DPAPI'
  if (process.platform === 'darwin') return 'Keychain'
  try { return safeStorage.getSelectedStorageBackend() } catch { return 'unknown' }
}

/** Round 52: the operating system's protection, through Electron's asynchronous calls (the synchronous ones are deprecated). */
export const osCrypto: SecretCrypto = {
  available: osProtects,
  canRead: () => safeStorage.isAsyncEncryptionAvailable(),
  encrypt: (s) => safeStorage.encryptStringAsync(s),
  decrypt: (b) => safeStorage.decryptStringAsync(b)
}
