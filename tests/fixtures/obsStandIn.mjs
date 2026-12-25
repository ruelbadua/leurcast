// A stand-in for OBS's WebSocket server (obs-websocket 5), for tests: Hello with an optional password challenge, Identify, and
// the requests LeurCast sends, kept in memory. It follows obs-websocket's documented protocol; it is not OBS.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'

const b64sha = (s) => createHash('sha256').update(s, 'utf8').digest('base64')

function frame(text) {
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  const head = len < 126 ? Buffer.from([0x81, len]) : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); return h })()
  return Buffer.concat([head, payload])
}
const closeFrame = (code) => { const b = Buffer.alloc(4); b[0] = 0x88; b[1] = 2; b.writeUInt16BE(code, 2); return b }

/** Starts the stand-in. Options: password (string or ''), scenes (top first), studioMode. Returns { port, obs, seen, close }. */
export async function startObsStandIn({ password = '', scenes = ['Camera', 'Slides', 'Walk-in'], studioMode = false } = {}) {
  const obs = {
    // OBS's own order: index 0 is the bottom scene
    scenes: [...scenes].reverse().map((name) => ({ name, items: [] })),
    program: scenes[0], preview: scenes[1] ?? scenes[0], studioMode, streaming: false, recording: false,
    inputs: [{ inputName: 'Mic/Aux', inputKind: 'wasapi_input_capture' }], nextItemId: 10, created: []
  }
  const seen = []
  const reads = { n: 0 }
  // Round 60: events, sent to every client that asked for their group (obs-websocket 5 EventSubscription bits).
  const INTENT = { CurrentProgramSceneChanged: 4, CurrentPreviewSceneChanged: 4, SceneListChanged: 4, SceneCreated: 4, StudioModeStateChanged: 1024, StreamStateChanged: 64, RecordStateChanged: 64, SceneItemEnableStateChanged: 128, SceneItemCreated: 128, InputCreated: 8 }
  const clients = new Set()
  const event = (eventType, eventData = {}) => { const intent = INTENT[eventType] ?? 1; for (const c of clients) if (c.subs & intent) c.send({ op: 5, d: { eventType, eventIntent: intent, eventData } }) }
  const changed = (type, d) => {
    switch (type) {
      case 'SetCurrentProgramScene': case 'TriggerStudioModeTransition': event('CurrentProgramSceneChanged', { sceneName: obs.program }); if (type === 'TriggerStudioModeTransition') event('CurrentPreviewSceneChanged', { sceneName: obs.preview }); break
      case 'SetCurrentPreviewScene': event('CurrentPreviewSceneChanged', { sceneName: obs.preview }); break
      case 'SetSceneItemEnabled': event('SceneItemEnableStateChanged', { sceneName: d.sceneName, sceneItemId: d.sceneItemId, sceneItemEnabled: d.sceneItemEnabled }); break
      case 'StartStream': case 'StopStream': event('StreamStateChanged', { outputActive: obs.streaming }); break
      case 'StartRecord': case 'StopRecord': event('RecordStateChanged', { outputActive: obs.recording }); break
      case 'CreateInput': event('InputCreated', { inputName: d.inputName }); event('SceneItemCreated', { sceneName: d.sceneName }); break
      case 'CreateSceneItem': event('SceneItemCreated', { sceneName: d.sceneName }); break
    }
  }
  const scene = (n) => obs.scenes.find((s) => s.name === n)
  const ok = (data) => ({ status: { result: true, code: 100 }, data })
  const fail = (code, comment) => ({ status: { result: false, code, comment } })
  const handle = (type, d = {}) => {
    switch (type) {
      case 'GetVersion': return ok({ obsVersion: '31.0.2', obsWebSocketVersion: '5.5.4', rpcVersion: 1 })
      case 'GetSceneList': return ok({ currentProgramSceneName: obs.program, currentPreviewSceneName: obs.studioMode ? obs.preview : null, scenes: obs.scenes.map((s, i) => ({ sceneName: s.name, sceneIndex: i })) })
      case 'GetStudioModeEnabled': return ok({ studioModeEnabled: obs.studioMode })
      case 'GetStreamStatus': return ok({ outputActive: obs.streaming })
      case 'GetStats': return ok(obs.stats ?? {})
      case 'GetRecordStatus': return ok({ outputActive: obs.recording })
      case 'GetInputList': return ok({ inputs: obs.inputs.map((i) => ({ ...i })) })
      case 'GetSceneItemId': { const s = scene(d.sceneName); const it = s?.items.find((i) => i.source === d.sourceName); return it ? ok({ sceneItemId: it.id }) : fail(600, 'No scene items were found in the specified scene by that name or offset.') }
      case 'GetSceneItemEnabled': { const it = scene(d.sceneName)?.items.find((i) => i.id === d.sceneItemId); return it ? ok({ sceneItemEnabled: it.enabled }) : fail(600, 'not found') }
      case 'SetSceneItemEnabled': { const it = scene(d.sceneName)?.items.find((i) => i.id === d.sceneItemId); if (!it) return fail(600, 'not found'); it.enabled = d.sceneItemEnabled === true; return ok() }
      case 'SetCurrentProgramScene': if (!scene(d.sceneName)) return fail(600, 'No source was found by the name'); obs.program = d.sceneName; return ok()
      case 'SetCurrentPreviewScene': if (!obs.studioMode) return fail(506, 'Studio mode is not active.'); if (!scene(d.sceneName)) return fail(600, 'not found'); obs.preview = d.sceneName; return ok()
      case 'TriggerStudioModeTransition': if (!obs.studioMode) return fail(506, 'Studio mode is not active.'); [obs.program, obs.preview] = [obs.preview, obs.program]; return ok()
      case 'StartStream': if (obs.streaming) return fail(500, 'already active'); obs.streaming = true; return ok()
      case 'StopStream': if (!obs.streaming) return fail(501, 'not active'); obs.streaming = false; return ok()
      case 'StartRecord': if (obs.recording) return fail(500, 'already active'); obs.recording = true; return ok()
      case 'StopRecord': if (!obs.recording) return fail(501, 'not active'); obs.recording = false; return ok()
      case 'CreateInput': {
        const s = scene(d.sceneName); if (!s) return fail(600, 'not found')
        if (obs.inputs.some((i) => i.inputName === d.inputName)) return fail(601, 'A source already exists by that input name.')
        obs.inputs.push({ inputName: d.inputName, inputKind: d.inputKind }); obs.created.push({ ...d })
        const id = obs.nextItemId++; s.items.push({ id, source: d.inputName, enabled: d.sceneItemEnabled !== false }); return ok({ sceneItemId: id })
      }
      case 'SetInputName': { // Round 136
        const it = obs.inputs.find((i) => i.inputName === d.inputName)
        if (!it) return fail(600, 'No source was found by the name')
        if (obs.inputs.some((i) => i.inputName === d.newInputName)) return fail(601, 'A source already exists by that new input name.')
        it.inputName = d.newInputName
        for (const sc of obs.scenes) for (const x of sc.items) if (x.source === d.inputName) x.source = d.newInputName
        return ok()
      }
      case 'CreateSceneItem': { const s = scene(d.sceneName); if (!s || !obs.inputs.some((i) => i.inputName === d.sourceName)) return fail(600, 'not found'); const id = obs.nextItemId++; s.items.push({ id, source: d.sourceName, enabled: d.sceneItemEnabled !== false }); return ok({ sceneItemId: id }) }
      default: return fail(204, `Unknown request type ${type}`)
    }
  }

  const sockets = new Set()
  const server = createServer((_req, res) => { res.writeHead(426); res.end() })
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key']
    if (!key) { socket.destroy(); return }
    const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    socket.on('error', () => undefined)
    const salt = randomBytes(16).toString('base64'), challenge = randomBytes(16).toString('base64')
    let identified = false
    const send = (o) => { if (!socket.destroyed) socket.write(frame(JSON.stringify(o))) }
    const client = { subs: 0, send }
    socket.on('close', () => clients.delete(client))
    send({ op: 0, d: { obsWebSocketVersion: '5.5.4', rpcVersion: 1, ...(password ? { authentication: { challenge, salt } } : {}) } })
    let buf = Buffer.alloc(0)
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      for (;;) {
        if (buf.length < 2) return
        const opcode = buf[0] & 15, masked = (buf[1] & 128) !== 0
        let len = buf[1] & 127, off = 2
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4 } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10 }
        const mask = masked ? buf.subarray(off, off + 4) : null
        if (masked) off += 4
        if (buf.length < off + len) return
        const data = Buffer.from(buf.subarray(off, off + len))
        if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4]
        buf = buf.subarray(off + len)
        if (opcode === 8) { socket.end(closeFrame(1000)); return }
        if (opcode !== 1) continue
        let m
        try { m = JSON.parse(data.toString('utf8')) } catch { continue }
        if (m.op === 1) {
          if (password && m.d.authentication !== b64sha(b64sha(password + salt) + challenge)) { seen.push('Identify (wrong password)'); socket.end(closeFrame(4009)); return }
          identified = true; seen.push('Identify'); client.subs = Number(m.d.eventSubscriptions ?? 0x7ff); clients.add(client); send({ op: 2, d: { negotiatedRpcVersion: 1 } })
        } else if (m.op === 6 && identified) {
          if (m.d.requestType === 'GetSceneList') reads.n++
          const r = handle(m.d.requestType, m.d.requestData)
          if (!/^Get/.test(m.d.requestType)) seen.push(`${m.d.requestType}${m.d.requestData ? ' ' + JSON.stringify(m.d.requestData) : ''}`)
          send({ op: 7, d: { requestType: m.d.requestType, requestId: m.d.requestId, requestStatus: r.status, ...(r.data ? { responseData: r.data } : {}) } })
          if (r.status.result) changed(m.d.requestType, m.d.requestData ?? {})
        }
      }
    })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return {
    port: server.address().port, obs, seen,
    /** Sends an event, as OBS does when someone changes something in OBS itself. */
    event,
    /** The event groups each connected client asked for. */
    subscriptions: () => [...clients].map((c) => c.subs),
    /** How many times OBS has been read (GetSceneList requests). */
    reads: () => reads.n,
    /** Drops every connection, as when OBS is closed. */
    drop: () => { for (const s of sockets) s.destroy() },
    close: () => new Promise((r) => { for (const s of sockets) s.destroy(); server.close(() => r()) })
  }
}
