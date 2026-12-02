import { clamp, smoothstep, smootherstep } from '../utils/math.js'

// Desktop Act 2: five tabs, each owning 1/5 of the act-2 scroll range.
// Scroll scrubs titles, copy, nav bars and the 3D image planes; clicking a nav item
// plays a 700ms transition, then jumps the scroll to that tab.
const COUNT = 5
const SLOT = 1 / COUNT
const T = { appearS: -.03, appearE: .05, inS: 0, inE: .06, outS: .15, outE: .195, erodeS: .17, erodeE: .25 }

// flash: 0 at rest, 1 mid-transition (ramps in over the first/last 10%)
const flash = (x) => Math.min(smoothstep(0, .1, x), 1 - smoothstep(.9, 1, x))

function timing(i) {
  const s0 = i * SLOT, first = i === 0, last = i === COUNT - 1
  return {
    s0, last,
    appearS: first ? s0 : s0 + T.appearS, appearE: first ? s0 + .08 : s0 + T.appearE,
    inS: s0 + T.inS, inE: s0 + T.inE, outS: s0 + T.outS, outE: s0 + T.outE,
    erodeS: s0 + T.erodeS, erodeE: s0 + T.erodeE
  }
}

export function initTabs({ world, scrollTo, act2Range }) {
  const contents = [...document.querySelectorAll('.tab-content')].map((el) => ({
    el,
    titles: [...el.querySelectorAll('.tab-title__inner')],
    copy: el.querySelector('.tab-copy')
  }))
  const navs = [...document.querySelectorAll('.tab-nav__item')]
  const fills = navs.map((n) => n.querySelector('.tab-nav__fill'))
  const planes = () => world.tabs
  let anim = null   // click transition in progress

  const setTitle = (c, fn) => c.titles.forEach((t, i) => (t.style.transform = `translateY(${fn(i).toFixed(2)}%)`))
  const setCopy = (c, opacity, y) => {
    c.copy.style.opacity = opacity.toFixed(3)
    c.copy.style.transform = `translateY(${y.toFixed(1)}px)`
  }

  // Scroll-driven state (q = act-2 progress 0..1)
  const update = (q) => {
    if (anim) return
    for (let i = 0; i < COUNT; i++) {
      const t = timing(i), c = contents[i]
      const appear = smootherstep(t.appearS, t.appearE, q)
      const erode = t.last ? 0 : smootherstep(t.erodeS, t.erodeE, q)
      planes()?.setState(i, appear, erode, Math.max(flash(appear), flash(erode)))

      setTitle(c, (h) => {
        const inn = smootherstep(t.inS + h * .02, t.inE + h * .02, q)
        const out = t.last ? 0 : smootherstep(t.outS + h * .012, t.outE + h * .012, q)
        return (1 - inn) * 130 - out * 130
      })
      const inn = smootherstep(t.inS + .02, t.inE + .03, q)
      const out = t.last ? 0 : smootherstep(t.outS, t.outE, q)
      setCopy(c, inn * (1 - out), (1 - inn) * 26 - out * 26)

      const local = (q - t.s0) / SLOT
      const active = local >= 0 && local < (t.last ? 1.0001 : 1)
      fills[i].style.transform = `scaleX(${(active ? clamp(local, 0, 1) : 0).toFixed(3)})`
      navs[i].classList.toggle('is-active', active)
      c.el.classList.toggle('in-progress', active && q > 1e-4)
    }
    const t = timing(4)
    planes()?.setLight(smootherstep(t.inS + .02, t.inE + .06, q), 1 - smootherstep(t.erodeS, t.erodeE, q))
    document.body.classList.toggle('act2', q > 1e-4)
  }

  // Click transition: outgoing titles slide up/out, incoming slide in, planes swap with the glow seam
  const enter = (c, e) => {
    const n = c.titles.length, span = 1 - .14 * (n - 1)
    setTitle(c, (r) => (1 - smootherstep(r * .14, r * .14 + span, e)) * 130)
    setCopy(c, e, (1 - e) * 26)
  }
  const leave = (c, e) => {
    const n = c.titles.length, span = 1 - .1 * (n - 1)
    setTitle(c, (r) => smootherstep(r * .1, r * .1 + span, e) * -130)
    setCopy(c, 1 - e, e * -26)
  }
  const reset = (c) => {
    setTitle(c, () => 130)
    setCopy(c, 0, 26)
  }

  const frame = () => {
    const { from, to, start, target } = anim
    const k = clamp((performance.now() - start) / 700, 0, 1)
    const n = smootherstep(0, 1, k), f = flash(n)
    const fillTo = clamp((target - to * SLOT) / SLOT, 0, 1)
    for (let i = 0; i < COUNT; i++) {
      if (i === from) { planes()?.setState(i, 1, n, f); leave(contents[i], smootherstep(0, .62, k)) }
      else if (i === to) { planes()?.setState(i, n, 0, f); enter(contents[i], smootherstep(.38, 1, k)) }
      else { planes()?.setState(i, 0, 0, 0); reset(contents[i]) }
      navs[i].classList.toggle('is-active', i === to)
      contents[i].el.classList.toggle('in-progress', i === to)
      fills[i].style.transform = `scaleX(${(i === to ? n * fillTo : 0).toFixed(3)})`
    }
    if (to === 4) planes()?.setLight(smootherstep(.53, 1, k), 1)
    else if (from === 4) planes()?.setLight(1, 1 - n)
    else planes()?.setLight(0, 0)

    if (k < 1) return requestAnimationFrame(frame)
    anim = null
    update(target)
  }

  navs.forEach((nav, to) => nav.addEventListener('click', () => {
    const q = act2Range.current()
    if (anim || q <= .001) return
    const from = clamp(Math.floor(q / SLOT), 0, COUNT - 1)
    if (to === from) return
    const target = to * SLOT + .12   // land 12% into the clicked tab's slot
    document.body.classList.add('act2')
    anim = { from, to, start: performance.now(), target }
    scrollTo(target)
    requestAnimationFrame(frame)
  }))

  return { update, reset: () => contents.forEach(reset) }
}
