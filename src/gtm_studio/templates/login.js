// Sign-in page. Everything here is an extra: without it the form still posts and works.
// This file is included by a Jinja template, so never write two opening braces side by side.
'use strict'
const $ = (id) => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const form = $('form'), user = $('username'), pass = $('password'), go = $('go'), card = $('card')
const store = { get: () => { try { return localStorage.getItem('mf.user') } catch { return null } }, set: (v) => { try { v ? localStorage.setItem('mf.user', v) : localStorage.removeItem('mf.user') } catch { /* private mode */ } } }

// ---- The 3D sunrise ---------------------------------------------------------------------------
// A wireframe sun with rays that pulse like a ringing phone, drawn on a 2D canvas with a small projection.
const scene = (() => {
  const canvas = $('scene'), ctx = canvas.getContext('2d')
  const RINGS = 15, SIDES = 26, RAYS = 60
  const mouse = { x: 0, y: 0, px: -999, py: -999 }
  const now = { tiltX: 0, tiltY: 0, speed: 1, heat: 0, rise: -1.6, quiet: 0, jolt: 0 }
  const goal = { speed: 1, heat: 0, rise: 0, quiet: 0 }
  let w = 0, h = 0, scale = 1, cx = 0, cy = 0, phase = 0, spin = 0, last = 0, ring = 0, tone = [255, 207, 58]
  const toneNow = [255, 207, 58], waves = []
  const dust = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, dx: 0, dy: 0 }))
  // Each point is [x, y, z, t]: t runs from 0 at the top of the sun to 1 at the bottom.
  const body = Array.from({ length: RINGS }, (_, r) => {
    const t = (r + 0.5) / RINGS, a = t * Math.PI
    return Array.from({ length: SIDES }, (_, s) => { const b = (s / SIDES) * Math.PI * 2; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b), t] })
  })

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    w = innerWidth; h = innerHeight
    canvas.width = w * dpr; canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    // The sun comes up in front of the poster lettering, wherever the layout puts it.
    const r = document.querySelector('.poster').getBoundingClientRect(), wide = Math.min(r.width, r.height * 1.3)
    cx = r.left + wide * 0.62; cy = r.top + scrollY + r.height * 0.47; scale = wide * 0.27
  }
  const mix = (a, b, k) => a + (b - a) * k
  const place = (x, y, flip) => [cx + x + now.jolt, flip ? cy + scale * 2.35 - y * 0.55 : cy + y - now.rise * scale]
  function project(p, flip) {
    const yaw = spin + now.tiltX, pitch = 0.32 + now.tiltY
    const x = p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw), z = p[2] * Math.cos(yaw) - p[0] * Math.sin(yaw)
    const y = p[1] * Math.cos(pitch) - z * Math.sin(pitch), depth = p[1] * Math.sin(pitch) + z * Math.cos(pitch)
    const near = 4 / (4 - depth), size = scale * (1 + 0.015 * Math.sin(phase))
    return [...place(x * size * near, -y * size * near, flip), depth]
  }
  function paint(t, depth, alpha) {
    // The top takes the stage colour, the bottom is scarlet, and a wrong password turns the whole sun red.
    const k = Math.min(1, t * 0.95 + now.heat), shade = alpha * (0.22 + 0.78 * Math.min(1, Math.max(0, (depth + 1) / 1.8)))
    return `rgba(${mix(toneNow[0], 255, k) | 0},${mix(toneNow[1], 58, k) | 0},${mix(toneNow[2], 46, k) | 0},${shade.toFixed(3)})`
  }
  function sun(flip, alpha) {
    const pts = body.map((line) => line.map((p) => project(p, flip)))
    ctx.lineWidth = 1.1
    for (let r = 0; r < RINGS; r++) {
      for (let s = 0; s < SIDES; s++) {
        const a = pts[r][s], b = pts[r][(s + 1) % SIDES], c = pts[r + 1] && pts[r + 1][s]
        ctx.strokeStyle = paint(body[r][0][3], a[2], alpha)
        ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); if (c) ctx.lineTo(c[0], c[1]); ctx.stroke()
      }
    }
    ctx.lineWidth = 2
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2 + phase * 0.03
      // Two waves of different length, so the rays move like a voice.
      const beat = 0.5 + 0.5 * Math.sin(i * 0.9 + phase * 2) * Math.sin(i * 0.37 - phase * 1.3)
      const from = scale * 1.14, to = scale * (1.2 + (i % 2 ? 0.1 : 0.2) + 0.28 * beat * (1 - now.quiet * 0.9) + now.heat * 0.12)
      const p = place(Math.cos(a) * from, Math.sin(a) * from, flip), q = place(Math.cos(a) * to, Math.sin(a) * to, flip)
      ctx.strokeStyle = paint((Math.sin(a) + 1) / 2, 1, alpha * (1 - now.quiet * 0.45))
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke()
    }
  }
  function frame(time) {
    const dt = Math.min(50, time - last || 16) / 1000; last = time
    const ease = 1 - Math.exp(-dt * 4)
    phase += dt * 1.6 * now.speed; spin += dt * 0.3 * now.speed
    now.tiltX = mix(now.tiltX, mouse.x * 0.6, ease); now.tiltY = mix(now.tiltY, mouse.y * 0.4, ease)
    for (const key of ['speed', 'heat', 'quiet']) now[key] = mix(now[key], goal[key], ease)
    now.rise = mix(now.rise, goal.rise, ease * 0.4)
    now.jolt = goal.heat > 0.3 ? Math.sin(time / 28) * 9 * now.heat * Math.max(0, goal.heat - 0.2) : 0
    goal.heat = Math.max(0, goal.heat - dt * 0.9)
    for (let i = 0; i < 3; i++) toneNow[i] = mix(toneNow[i], tone[i], ease)

    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    for (const d of dust) {
      d.y -= dt * 0.012 * d.z * now.speed; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random() }
      const x = d.x * w + d.dx, y = d.y * h + d.dy, ox = x - mouse.px, oy = y - mouse.py, far = Math.hypot(ox, oy)
      if (far < 110 && far > 0) { d.dx += (ox / far) * (110 - far) * dt * 4; d.dy += (oy / far) * (110 - far) * dt * 4 }
      d.dx *= 1 - dt * 1.6; d.dy *= 1 - dt * 1.6
      ctx.fillStyle = `rgba(245,225,200,${0.12 + d.z * 0.3})`; ctx.beginPath(); ctx.arc(x, y, d.z * 1.5, 0, 7); ctx.fill()
    }
    sun(true, 0.12); sun(false, 0.9)
    // A soft ring goes out every few seconds, like a call.
    ring += dt; if (ring > 3.2 && !now.quiet.toFixed(1).startsWith('1')) { ring = 0; waves.push({ x: cx, y: cy - now.rise * scale, age: 0, from: scale * 1.3, soft: 0.5 }) }
    for (let i = waves.length - 1; i >= 0; i--) {
      const v = waves[i]; v.age += dt; if (v.age > 1.4) { waves.splice(i, 1); continue }
      ctx.strokeStyle = `rgba(${toneNow.map((n) => n | 0).join(',')},${((1 - v.age / 1.4) * 0.5 * (v.soft || 1)).toFixed(3)})`; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(v.x, v.y, (v.from || 0) + v.age * 130, 0, 7); ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
    if (!calm) requestAnimationFrame(frame)
  }
  if (!ctx) return { look() {}, react() {}, colour() {}, win() {} }
  size()
  addEventListener('resize', () => { size(); if (calm) frame(0) })
  if (calm) now.rise = 0
  else {
    addEventListener('pointermove', (e) => { mouse.px = e.clientX; mouse.py = e.clientY; mouse.x = (e.clientX / w) * 2 - 1; mouse.y = (e.clientY / h) * 2 - 1 })
    addEventListener('pointerdown', (e) => { waves.push({ x: e.clientX, y: e.clientY, age: 0 }) })
  }
  requestAnimationFrame(frame)
  return {
    look: (mode) => { goal.quiet = mode === 'secret' ? 1 : 0 }, // the rays go quiet while you type a password
    react: (kind) => { if (kind === 'type') now.speed = Math.min(3.5, now.speed + 0.6); else goal.heat = 1 },
    colour: (rgb) => { tone = rgb; if (calm) { rgb.forEach((v, i) => { toneNow[i] = v }); frame(0) } },
    win: () => { goal.rise = 1.1; goal.speed = 6; goal.quiet = 0 },
  }
})()

// ---- Stages: what the product does -----------------------------------------------------------
const STAGES = [
  ['Plan', [255, 207, 58], 'Describe your ideal customer, size the market and find companies like your best ones.'],
  ['Target', [255, 120, 100], 'See fresh buying signals, and who at the company is likely to decide.'],
  ['Engage', [240, 130, 150], 'Get a one-page brief before the call and a first message in your tone.'],
  ['Execute', [255, 159, 67], 'Turn a signal into a playbook, a campaign and an ad audience.'],
  ['Measure', [143, 214, 160], 'Check the health of your CRM and see what your won deals share.'],
]
let stage = -1, held = calm
function show(i) {
  stage = i
  ;[...$('stages').children].forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)))
  const about = $('about')
  about.textContent = STAGES[i][2]; about.classList.remove('swap'); void about.offsetWidth; about.classList.add('swap')
  scene.colour(STAGES[i][1])
}
STAGES.forEach(([name, rgb], i) => {
  const b = document.createElement('button')
  b.type = 'button'; b.textContent = name; b.style.setProperty('--tone', `rgb(${rgb.join(',')})`)
  b.addEventListener('click', () => { held = true; show(i) })
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { held = true; show(i) } })
  $('stages').append(b)
})
show(0)
setInterval(() => { if (!held && !document.hidden) show((stage + 1) % STAGES.length) }, 4500)

// ---- Card: light follows the pointer, and it leans a little until you start typing ------------
if (!calm && matchMedia('(hover: hover)').matches) {
  addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect()
    card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`)
    const near = e.clientX > r.left - 140 && e.clientX < r.right + 140 && e.clientY > r.top - 140 && e.clientY < r.bottom + 140
    card.style.setProperty('--lit', near ? '1' : '0')
    const lean = near && !card.contains(document.activeElement)
    card.style.transform = lean ? `perspective(1100px) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 5}deg) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 4}deg)` : ''
  })
}

// ---- Validation ---------------------------------------------------------------------------------
const touched = new Set()
let caps = false
function check(el, final) {
  const isName = el === user, v = el.value, empty = isName ? !v.trim() : !v
  let text = '', toneName = 'bad', state = empty ? '' : 'ok'
  if (empty && (final || touched.has(el))) { text = isName ? 'Enter your username.' : 'Enter your password.'; state = 'bad' }
  else if (v.length >= el.maxLength) { text = `This field holds up to ${el.maxLength} characters.`; toneName = 'warn' }
  else if (!isName && caps && document.activeElement === el) { text = 'Caps Lock is on.'; toneName = 'warn' }
  else if (!isName && v && v !== v.trim()) { text = 'Your password starts or ends with a space. Is that right?'; toneName = 'warn' }
  el.parentElement.dataset.state = state
  el.setAttribute('aria-invalid', String(state === 'bad'))
  const hint = $(`${el.id}-hint`)
  hint.dataset.tone = toneName
  if (hint.textContent !== text) hint.textContent = text
  return !empty
}
for (const el of [user, pass]) {
  el.addEventListener('input', () => { touched.add(el); check(el); if (!lockTimer) say(''); scene.react('type') })
  el.addEventListener('focus', () => { card.style.transform = ''; scene.look(el === user ? 'name' : 'secret') })
  el.addEventListener('blur', () => { if (el.value) touched.add(el); check(el); scene.look('idle') })
  for (const type of ['keydown', 'keyup']) el.addEventListener(type, (e) => { if (e.getModifierState) { caps = e.getModifierState('CapsLock'); check(el) } })
}
const eye = $('eye')
eye.addEventListener('click', () => {
  const visible = pass.type === 'password'
  pass.type = visible ? 'text' : 'password'
  eye.setAttribute('aria-pressed', String(visible)); eye.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
  pass.focus()
})

// ---- Dialogs --------------------------------------------------------------------------------------
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => $(b.dataset.open).showModal()))
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
  const r = d.getBoundingClientRect()
  const outside = e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  if (outside || e.target.closest('[data-close]')) d.close()
}))

// ---- Signing in --------------------------------------------------------------------------------------
const LIMIT = 5
let lockTimer = 0
function say(text) { $('alert').textContent = text; $('alert').hidden = !text }
function button(state, text) { go.dataset.state = state; go.disabled = state !== 'ready'; go.firstElementChild.textContent = text }
function shake() { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake') }
card.addEventListener('animationend', (e) => { if (e.animationName === 'shake') card.classList.remove('shake') })
function tries(left) {
  const bar = $('tries')
  bar.hidden = left === undefined || left === null
  bar.replaceChildren(...Array.from({ length: LIMIT }, (_, i) => { const s = document.createElement('i'); if (i >= left) s.className = 'used'; return s }))
}
function lock(seconds) {
  const end = Date.now() + seconds * 1000
  const tick = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
    $('clock').textContent = clock; $('arc').style.strokeDashoffset = String(276.5 * (1 - left / seconds))
    button('locked', `Try again in ${clock}`)
    if (left) return
    clearInterval(lockTimer); lockTimer = 0
    if ($('locked').open) $('locked').close()
    say(''); tries(); button('ready', 'Sign in'); pass.focus()
  }
  clearInterval(lockTimer)
  lockTimer = setInterval(tick, 1000); tick()
  if (!$('locked').open) $('locked').showModal()
}
async function send(retry) {
  const res = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)), headers: { Accept: 'application/json' }, credentials: 'same-origin' })
  const data = await res.json()
  if (data.csrf) form.elements.csrf_token.value = data.csrf
  // The page was open so long that its token expired. It now has a fresh one, so try once more.
  return data.code === 'expired' && retry ? send(false) : data
}
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (go.disabled) return
  const okUser = check(user, true), okPass = check(pass, true)
  if (!okUser || !okPass) { shake(); (okUser ? pass : user).focus(); return }
  button('busy', 'Signing in'); say('')
  let data
  try { data = await send(true) } catch { data = { message: 'Could not reach the server. Check your connection and try again.' } }
  if (data.ok) {
    store.set($('remember').checked ? user.value.trim() : '')
    button('done', 'Signed in'); tries(); pass.blur(); user.blur()
    $('title').textContent = `Welcome, ${user.value.trim()}`; $('lead').textContent = 'Opening your workspace.'
    scene.win()
    setTimeout(() => location.assign('/'), calm ? 0 : 900)
    return
  }
  button('ready', 'Sign in'); say(data.message || 'Something went wrong. Try again.'); tries(data.attempts_left); shake(); scene.react('wrong')
  if (data.code === 'wrong' || data.code === 'locked') { pass.value = ''; touched.delete(pass); check(pass) }
  if (data.retry_after) lock(data.retry_after)
  else pass.focus()
})
// Coming back with the Back button must not show a finished or locked button.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload() })

// ---- Start ------------------------------------------------------------------------------------------------
form.noValidate = true
eye.hidden = $('options').hidden = $('foot').hidden = false
const known = store.get()
if (known) { user.value = known; $('remember').checked = true; check(user); pass.focus() }
fetch('/health').then((r) => r.json()).then((d) => { $('status').dataset.state = 'on'; $('status').lastElementChild.textContent = d.data_source === 'demo' ? 'Server online, demo data' : 'Server online' })
  .catch(() => { $('status').dataset.state = 'off'; $('status').lastElementChild.textContent = 'Server not reachable' })
