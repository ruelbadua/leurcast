import dgram from 'node:dgram'

/**
 * Round 85: the address this computer uses to reach its router (the adapter of its default route), so the phone remote's QR code
 * names the Wi-Fi or Ethernet address rather than a virtual adapter. A UDP socket is "connected" to an address in a range kept
 * for documentation (192.0.2.0/24): the system picks the outgoing adapter for it, and nothing is ever sent. null when there is no
 * route (no network at all) or it takes longer than a second.
 */
export function routeAddress(timeoutMs = 1000, target = '192.0.2.1'): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false
    const s = dgram.createSocket('udp4')
    const end = (v: string | null): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      try { s.close() } catch { /* already closed */ }
      resolve(v)
    }
    const timer = setTimeout(() => end(null), timeoutMs)
    s.on('error', () => end(null))
    try {
      s.connect(9, target, () => {
        try { const a = s.address().address; end(a && a !== '0.0.0.0' ? a : null) } catch { end(null) }
      })
    } catch { end(null) }
  })
}
