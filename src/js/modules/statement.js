import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { clamp, smoothstep, smootherstep } from '../utils/math.js'

gsap.registerPlugin(SplitText)
import { ACT1_END, ACT2_START } from './stage.js'

// Wrap each word of el in a span so it can be faded on its own
function splitWords(el) {
  const words = el.textContent.trim().replace(/\s+/g, ' ').split(' ')
  el.textContent = ''
  return words.map((w) => {
    const span = document.createElement('span')
    span.className = 'stmt-word'
    span.textContent = w + ' '
    el.appendChild(span)
    return span
  })
}

// Desktop: statement fades in between act 1 and act 2 of the stage; title first, then words light up
export function initStatementDesktop() {
  const el = document.querySelector('.section_statement.is-homepage')
  const title = el.querySelector('.text-size-xlarge')
  const words = splitWords(el.querySelector('.heading_text'))
  const FADE = .02

  return (s) => {
    const vis = smoothstep(ACT1_END, ACT1_END + FADE, s) * (1 - smoothstep(ACT2_START - FADE, ACT2_START, s))
    el.style.opacity = vis.toFixed(3)
    el.style.pointerEvents = vis > .5 ? 'auto' : 'none'

    const t = clamp((s - ACT1_END) / (ACT2_START - ACT1_END), 0, 1)
    title.style.opacity = smootherstep(0, .09, t).toFixed(3)
    const step = .54 / words.length
    words.forEach((w, i) => {
      const start = .12 + step * i
      w.style.opacity = (.36 + .64 * smootherstep(start, start + step * 2.4, t)).toFixed(3)
    })
  }
}

// Tablet/phone: section fades in as its top rises from 65% to 35% of the viewport;
// words scrub from .3 to 1 while the heading crosses the middle of the screen (live: GSAP scrub, stagger .1, duration .4)
export function initStatementMobile() {
  const el = document.querySelector('.section_statement.show-tablet')
  const heading = el.querySelector('[data-scrub-words]')
  let words = [], total = 0

  // Same split as live (masked lines → words); re-splits on resize so line breaks stay right
  document.fonts.ready.then(() => SplitText.create(heading, {
    type: 'lines, words', linesClass: 'line', wordsClass: 'word', mask: 'lines', autoSplit: true,
    onSplit: (self) => {
      words = self.words
      total = .4 + .1 * (words.length - 1)
      measure()
      render()
    }
  }))

  // positions measured on load/resize/split only, so scrolling never forces a layout
  let elTop = 0, headTop = 0, headH = 1
  const measure = () => {
    elTop = el.getBoundingClientRect().top + scrollY
    const r = heading.getBoundingClientRect()
    headTop = r.top + scrollY
    headH = Math.max(1, r.height)
  }

  const render = () => {
    const vh = innerHeight
    const top = elTop - scrollY
    el.style.opacity = clamp((.65 * vh - top) / (.3 * vh), 0, 1).toFixed(3)

    const p = clamp((vh / 2 - (headTop - scrollY)) / headH, 0, 1) * total
    words.forEach((w, i) => (w.style.opacity = (.3 + .7 * clamp((p - i * .1) / .4, 0, 1)).toFixed(3)))
  }
  addEventListener('scroll', render, { passive: true })
  addEventListener('resize', () => (measure(), render()))
  addEventListener('load', () => (measure(), render()))
  new ResizeObserver(() => (measure(), render())).observe(document.body)
  measure()
  render()
}
