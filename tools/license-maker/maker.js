// LeurCast Licence Maker page. Talks to main only through window.maker (preload.cjs).
'use strict'
const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const PLAN = { pro: 'LeurCast Pro', studio: 'LeurCast Studio' }
let plan = 'pro'
let last = null // the licence just made
let licences = []

function toast(text) {
  const t = $('toast'); t.textContent = text; t.hidden = false
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true }, 2600)
}
async function call(name, ...a) {
  const r = await window.maker[name](...a)
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const copyText = (text, what) => navigator.clipboard.writeText(text).then(() => toast(`${what} copied`), () => toast('Could not copy; select the text and copy it.'))

// Tabs
for (const b of document.querySelectorAll('[role=tab]')) {
  b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('[role=tab]')) x.setAttribute('aria-selected', String(x === b))
    for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== b.dataset.tab
    if (b.dataset.tab === 'issued') void loadList()
  })
}

// Key status in the header
function showState(s) {
  const k = s.key
  const mine = k.keyId ? ` <code>${esc(k.keyId)}</code>` : ''
  const pill = !k.hasKey ? '<span class="pill bad">No signing key in this folder</span>'
    : k.broken ? '<span class="pill bad">The key file cannot be read</span>'
    : k.matchesApp === true ? `<span class="pill good" title="The key in this folder is the one LeurCast is built with">Key${mine} matches LeurCast</span>`
    : k.matchesApp === false ? `<span class="pill bad" title="Licences made now will be refused by LeurCast">Key${mine} is NOT LeurCast’s (${esc(k.appKeyId)})</span>`
    : `<span class="pill warn">Key${mine} found (LeurCast’s key not found to compare)</span>`
  $('keybox').innerHTML = `${pill}<span class="path" title="${esc(s.dir)}">${esc(s.dir)}</span><button id="chooseDir">Change folder…</button>${k.hasKey || !s.canKeygen ? '' : '<button id="keygen">Make a new key…</button>'}`
  $('chooseDir').onclick = async () => { try { showState(await call('chooseDir')) } catch (e) { toast(e.message) } }
  if ($('keygen')) $('keygen').onclick = async () => { try { showState(await call('keygen')) } catch (e) { toast(e.message) } }
  if (!$('major').value) $('major').value = s.major
  $('count').textContent = s.issued || ''
  $('make').disabled = !k.hasKey || k.broken || k.matchesApp === false
  $('make').title = $('make').disabled ? 'Choose the folder that holds license-private.pem for LeurCast' : ''
}

// Request code: show which computer it is for, and take the name from it
let reqTimer = 0
$('req').addEventListener('input', () => {
  clearTimeout(reqTimer)
  reqTimer = setTimeout(async () => {
    const v = $('req').value.trim()
    if (!v) { $('reqInfo').textContent = ''; return }
    try {
      const r = await call('parseRequest', v)
      $('reqInfo').innerHTML = `Computer <b>${esc(r.device)}</b>${r.version ? ` · LeurCast ${esc(r.version)}` : ''}${r.name ? ` · “${esc(r.name)}”` : ''}`
      if (r.name && !$('name').value.trim()) $('name').value = r.name
      const major = parseInt(r.version, 10)
      if (major >= 1) $('major').value = major
    } catch (e) { $('reqInfo').innerHTML = `<span class="err">${esc(e.message)}</span>` }
  }, 150)
})

// Plan
for (const b of document.querySelectorAll('.plan')) {
  b.addEventListener('click', () => {
    plan = b.dataset.plan
    for (const x of document.querySelectorAll('.plan')) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)) }
  })
}
const selectPlan = (p) => document.querySelector(`.plan[data-plan="${p}"]`)?.click()

// Existing licence: use its plan and name
$('lid').addEventListener('change', () => {
  const l = licences.find((x) => x.lid === $('lid').value)
  for (const id of ['name', 'seats', 'major', 'expires']) $(id).disabled = !!l
  if (l) { selectPlan(l.plan); $('name').value = l.name; $('seats').value = l.seats; $('major').value = l.major; $('expires').value = l.expiresAt ? l.expiresAt.slice(0, 10) : '' }
})

$('make').addEventListener('click', async () => {
  $('makeErr').textContent = ''
  const lid = $('lid').value
  const email = $('email').value.trim()
  const note = [$('note').value.trim(), email && `e-mail: ${email}`].filter(Boolean).join(' · ')
  try {
    const r = await call('issue', {
      request: $('req').value.trim(), plan, name: $('name').value, lid: lid || undefined,
      seats: lid ? undefined : $('seats').value, major: lid ? undefined : $('major').value, expires: lid ? undefined : $('expires').value || undefined,
      note: note || undefined
    })
    last = { ...r, email }
    $('resSummary').textContent = r.summary
    $('resText').value = r.text
    $('result').hidden = false; $('howto').hidden = true
    toast('Licence made')
    showState(await call('state')); void loadList()
  } catch (e) { $('makeErr').textContent = e.message }
})
$('copy').addEventListener('click', () => last && copyText(last.text, 'Licence'))
$('save').addEventListener('click', async () => {
  if (!last) return
  try { const p = await call('saveAs', last.text, `LeurCast-${last.payload.plan}-${last.payload.name}.cdlic`); if (p) toast('Saved') } catch (e) { toast(e.message) }
})
$('mail').addEventListener('click', async () => {
  if (!last) return
  const p = last.payload
  const body = [
    `Hello,`, ``, `Thank you for your order! Here is your ${PLAN[p.plan]} licence for ${p.name}.`, ``,
    `In LeurCast: Settings › Licence, paste it in step 3 and press Activate.`, ``,
    last.text, ``,
    `It is for this computer: ${p.device}. It covers every LeurCast ${p.major}.x update${p.expiresAt ? ` until ${p.expiresAt.slice(0, 10)}` : ''}.`,
    `To move it to another computer later, choose “Remove from this computer” and send me the release code.`, ``, `God bless,`, `Ruel`
  ].join('\n')
  try { await call('mail', last.email, `Your ${PLAN[p.plan]} licence (${p.lid})`, body) } catch (e) { toast(e.message) }
})
for (const id of ['folder', 'folder2']) $(id).addEventListener('click', async () => { try { await call('openFolder') } catch (e) { toast(e.message) } })

// Move
$('release').addEventListener('click', async () => {
  $('relErr').textContent = ''; $('relOk').textContent = ''
  try {
    const r = await call('release', $('rel').value.trim())
    $('relOk').textContent = `${r.summary} Now make a licence for the new computer with “Add to an existing licence” → ${r.lid}.`
    $('rel').value = ''; void loadList()
  } catch (e) { $('relErr').textContent = e.message }
})

// Check
async function runCheck(text) {
  $('chkErr').textContent = ''; $('chkOut').innerHTML = ''
  try {
    const r = await call('check', text)
    const { payload: p, genuine } = r
    const app = r.appKeyId ? ` (${esc(r.appKeyId)})` : ''
    const verdict = genuine === true ? `<span class="pill good">Genuine: LeurCast${app} accepts it</span>` : genuine === false ? `<span class="pill bad">Not accepted by LeurCast${app}</span>` : '<span class="pill warn">LeurCast’s key was not found, so it could not be checked</span>'
    const rows = [['Signing key', p.kid ?? 'not recorded (made before key IDs)'], ['Plan', PLAN[p.plan] ?? p.plan], ['Licensed to', p.name], ['Licence', p.lid], ['Computer', p.device], ['Seats', p.seats], ['Covers', `${p.major}.x`], ['Made', String(p.issuedAt).slice(0, 10)], ['Ends', p.expiresAt ? String(p.expiresAt).slice(0, 10) : 'Never']]
    $('chkOut').innerHTML = `<div class="verdict">${verdict}</div>` + rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')
  } catch (e) { $('chkErr').textContent = e.message }
}
$('check').addEventListener('click', () => void runCheck($('chk').value))
$('openLic').addEventListener('click', async () => {
  try { const t = await call('openFile'); if (t) { $('chk').value = t.trim(); void runCheck(t) } } catch (e) { $('chkErr').textContent = e.message }
})

// Issued
async function loadList() {
  try { licences = await call('list') } catch (e) { toast(e.message); return }
  const keep = $('lid').value
  $('lid').innerHTML = '<option value="">A new licence</option>' + licences.map((l) => `<option value="${esc(l.lid)}">${esc(l.lid)} · ${esc(PLAN[l.plan])} · ${esc(l.name)} (${l.inUse}/${l.seats})</option>`).join('')
  $('lid').value = licences.some((l) => l.lid === keep) ? keep : ''
  renderRows()
}
function renderRows() {
  const q = $('filter').value.trim().toLowerCase()
  const shown = licences.filter((l) => !q || [l.lid, l.name, l.note, ...l.devices.map((d) => d.device)].join(' ').toLowerCase().includes(q))
  $('noRows').hidden = shown.length > 0
  $('rows').innerHTML = shown.map((l) => `<tr>
    <td><code>${esc(l.lid)}</code></td>
    <td><span class="tag ${esc(l.plan)}">${esc(PLAN[l.plan] ?? l.plan)}</span></td>
    <td>${esc(l.name)}</td>
    <td>${l.inUse}/${l.seats}${l.devices.map((d) => `<span class="dev${d.releasedAt ? ' gone' : ''}" title="${d.releasedAt ? 'Released ' + esc(d.releasedAt.slice(0, 10)) : 'Made ' + esc(String(d.issuedAt).slice(0, 10))}">${esc(d.device)}</span>`).join('')}</td>
    <td>${esc(l.major)}.x${l.expiresAt ? `<br><small>until ${esc(l.expiresAt.slice(0, 10))}</small>` : ''}</td>
    <td>${esc(l.note)}</td>
    <td>${l.devices.filter((d) => !d.releasedAt).map((d) => `<button data-copy="${esc(l.lid)}|${esc(d.device)}">Copy</button>`).join(' ')}</td></tr>`).join('')
}
$('filter').addEventListener('input', renderRows)
$('rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-copy]'); if (!b) return
  const [lid, device] = b.dataset.copy.split('|')
  try { const t = await call('issuedText', lid, device); if (t) copyText(t, 'Licence'); else toast('That licence file is no longer in the issued folder.') } catch (err) { toast(err.message) }
})

void (async () => { try { showState(await call('state')); await loadList() } catch (e) { toast(e.message) } })()
