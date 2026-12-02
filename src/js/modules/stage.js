import gsap from 'gsap'
import { clamp, smoothstep, smootherstep } from '../utils/math.js'

// Scroll → stage progress, and every DOM effect of Act 1 (timings from the live bundle).
//   stage progress s: 0..1 across .stage-scroll
//   desktop: act 1 = s 0→.375, statement = .375→.505, act 2 (tabs) = .505→1
//   tablet/phone: act 1 is the whole stage; statement + tabs are normal sections after it
export const DESKTOP = 992
export const ACT1_END = .375
export const ACT2_START = .505
const isDesktop = () => innerWidth >= DESKTOP

// End-text lines: when each slides in, fills white, un-fills, and leaves (in act-1 progress)
const END_LINES = [
  { inS: .58, inE: .66, fillS: .66, fillE: .7, leaveS: .71, leaveE: .75, rmS: .95, rmE: .975 },
  { inS: .6, inE: .68, fillS: .76, fillE: .8, leaveS: .81, leaveE: .85, rmS: .96, rmE: .985 },
  { inS: .62, inE: .7, fillS: .86, fillE: .9, leaveS: null, leaveE: null, rmS: .97, rmE: 1 }
]

const stageFor = (p) => (p < .3 ? 'hero' : p < .52 ? 'stats' : p < .64 ? 'dissolve' : 'endtext')

export function initStage({ onProgress } = {}) {
  const wrap = document.querySelector('.stage-scroll')
  const lineL = document.querySelector('.line--left')
  const lineR = document.querySelector('.line--right')
  const heroCopy = document.getElementById('heroCopy')
  const grid = document.querySelector('.grid-bg')
  const items = [...document.querySelectorAll('.stage__item')]
  const inners = [...document.querySelectorAll('.endtext__inner')]
  const fills = [...document.querySelectorAll('.endtext__fill')]
  const tile = document.querySelector('.endtext__tile')

  let top = 0, range = 1, current = 'hero', tabP = 0
  const measure = () => {
    top = wrap.getBoundingClientRect().top + scrollY
    range = Math.max(1, wrap.offsetHeight - innerHeight)
  }

  const countStats = () => {
    document.querySelectorAll('[data-stage="stats"] .num').forEach((el) => {
      const to = parseFloat(el.dataset.to), suffix = el.dataset.suffix || '', n = { v: 0 }
      el.textContent = '0' + suffix
      gsap.to(n, { v: to, duration: .98, ease: 'power3.out', onUpdate: () => (el.textContent = Math.round(n.v) + suffix) })
    })
  }

  const setStage = (name) => {
    if (name === current) return
    current = name
    items.forEach((el) => el.classList.toggle('is-active', el.dataset.stage === name))
    if (name === 'stats') countStats()
  }

  const endText = (p) => {
    inners.forEach((inner, i) => {
      const k = END_LINES[i]
      const y = (1 - smoothstep(k.inS, k.inE, p)) * 120 - smoothstep(k.rmS, k.rmE, p) * 120
      inner.style.transform = `translateY(${y.toFixed(2)}%)`
      const fill = smootherstep(k.fillS, k.fillE, p)
      const leave = k.leaveS != null ? smootherstep(k.leaveS, k.leaveE, p) : 0
      fills[i].style.clipPath = `inset(0 ${((1 - fill) * 100).toFixed(2)}% 0 ${(leave * 100).toFixed(2)}%)`
    })
    if (tile) {
      const s = END_LINES[2].fillE, t = smootherstep(s, s + .04, p)
      tile.style.clipPath = `inset(0 ${((1 - t) * 100).toFixed(2)}% 0 0)`
    }
  }

  const actOne = (p) => {
    const out = smoothstep(0, .18, p), dist = innerWidth < 1024 ? 115 : 52
    lineL.style.transform = `translateX(${out * dist}vw)`
    lineR.style.transform = `translateX(${-out * dist}vw)`
    heroCopy.style.opacity = String(1 - smoothstep(0, .12, p))
    document.body.classList.toggle('show-logos', p < .56)

    // grid floor wipes away from the bottom as the statue dissolves
    const g = smoothstep(.52, .64, p)
    const a = g * 118, b = Math.min(100, a + 12)
    grid.style.maskImage = grid.style.webkitMaskImage = g > 0 ? `linear-gradient(to top, transparent ${a.toFixed(1)}%, #000 ${b.toFixed(1)}%)` : ''

    endText(p)
    setStage(stageFor(p))
  }

  const update = () => {
    const s = clamp((scrollY - top) / range, 0, 1)
    const p = clamp(s / (isDesktop() ? ACT1_END : 1), 0, 1)
    tabP = isDesktop() ? clamp((s - ACT2_START) / (1 - ACT2_START), 0, 1) : 0
    actOne(p)
    document.body.classList.toggle('stage-ended', s >= 1)
    onProgress?.(p, s, tabP)
  }

  measure()
  update()
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', () => (measure(), update()))
  return {
    update,
    tabProgress: () => tabP,
    // scroll position for an act-2 progress value (used by tab clicks)
    scrollForTab: (q) => top + (ACT2_START + q * (1 - ACT2_START)) * range
  }
}
