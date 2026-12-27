import { protocol } from 'electron'
import { randomBytes } from 'node:crypto'
import { remotePage, type RemotePreview } from './web/pages'
import type { RemoteDesign } from '@shared/remoteDesign'

/**
 * remote-preview://phone/?screen=app|login — the real phone remote page, with the saved design and a snapshot of the real state,
 * for the designer's phone frame. It is served inside the app only (no network, no PIN), and its buttons do nothing.
 */
export function handleRemotePreview(d: { churchName: () => string; design: () => RemoteDesign; state: () => unknown; outline: () => unknown }): void {
  protocol.handle('remote-preview', (request) => {
    const u = new URL(request.url)
    const nonce = randomBytes(16).toString('base64')
    const preview: RemotePreview = { state: d.state(), outline: d.outline(), screen: u.searchParams.get('screen') === 'login' ? 'login' : 'app' }
    // The home-screen icon and manifest are the web server's; the preview has neither, and asking for them only filled the log with refusals.
    const html = remotePage(nonce, d.churchName(), d.design(), preview).replace('<link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/app-icon.png">', '')
    return new Response(html, {
      headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}' 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'`
      }
    })
  })
}
