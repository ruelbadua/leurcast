/**
 * Round 203: an error as the operator should read it. Electron puts "Error invoking remote method 'songs:save': Error: " in front of
 * every message of the main process, and SQLite and the system have words of their own for a full drive. All of them pass here once
 * (src/preload), so no page has to clean its own.
 */
const KNOWN: [RegExp, string][] = [
  [/database or disk is full|ENOSPC/, 'There is no space left on the drive. Free some space, then try again.'],
  [/database is locked|SQLITE_BUSY/, 'Another program is using the library file. Try again in a moment.'],
  [/database disk image is malformed|file is not a database/, 'The library file is damaged. Close LeurCast and start it again to repair it from a backup.'],
  [/attempt to write a readonly database|EROFS/, 'LeurCast may not write to its library. Check that the drive and folder are not read-only.']
]
export function plainMessage(message: string): string {
  const m = message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '')
  return KNOWN.find(([re]) => re.test(m))?.[1] ?? m
}
