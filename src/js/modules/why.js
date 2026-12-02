import gsap from 'gsap'
import { clamp } from '../utils/math.js'

// Desktop "Why Prime": while the text column is stuck, the scroll range is split into
// equal parts and the item for the current part is opened (live: .4s power2.out tweens).
// Mirrors --c-n100 / --c-accent-light / --c-n800
const ON = { heading: '#f4f2ef', number: '#8c7bff' }
const OFF = { heading: '#26234f', number: '#26234f' }
const TWEEN = { duration: .4, ease: 'power2.out' }

export function initWhy() {
  const wrapper = document.querySelector('.why_wrapper')
  const sticky = document.querySelector('.why_content-wrapper')
  const items = [...document.querySelectorAll('[data-why-scroll]')].map((el) => ({
    para: el.querySelector('.why_paragraph-wrap'),
    heading: el.querySelector('.why_content-heading'),
    number: el.querySelector('.why_content-number'),
    spacer: el.querySelector('.why_spacer')
  }))

  const apply = (index, animate) => items.forEach((it, i) => {
    const on = i === index, c = on ? ON : OFF
    const to = animate ? (el, v) => gsap.to(el, { ...v, ...TWEEN }) : gsap.set
    to(it.para, { height: on ? 'auto' : 0 })
    to(it.heading, { color: c.heading })
    to(it.number, { color: c.number })
    gsap.set(it.spacer, { display: on ? 'block' : 'none' })
  })

  let current = 0
  apply(0, false)

  const update = () => {
    const top = wrapper.getBoundingClientRect().top
    const range = wrapper.offsetHeight - sticky.offsetHeight
    // before the wrapper reaches the top, item 1 stays open (live: onLeaveBack)
    const index = top > 0 ? 0 : clamp(Math.floor((-top / range) * items.length), 0, items.length - 1)
    if (index !== current) apply((current = index), true)
  }
  addEventListener('scroll', update, { passive: true })
  update()
}
