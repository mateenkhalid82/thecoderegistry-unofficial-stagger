import gsap from 'gsap'
import { clamp } from '../utils/math.js'

// CTA + footer, driven by progress f (0..1) through the sticky track's scroll range.
// Live uses Webflow IX3 for this; these timings were measured on the live site:
//  - scrubbed: big logo slides down, grid drifts down
//  - triggered: each step plays forward when f passes `at`, and reverses when scrolling back above it
// Mirrors --c-accent / --c-ink / --c-paper: the CTA band and footer are both brand purple;
// the big wordmark starts ink and turns paper as the footer settles
const ACCENT = '#5338fa', DARK = '#5338fa', LOGO = '#040035', LOGO_END = '#f4f2ef'

const CONFIG = {
  desktop: {
    logoY: '60svh', gridY: 18, gridEnd: .4, video: .9,
    steps: (el) => [
      { at: .17, tweens: [[el.content, { opacity: 0, duration: .3 }], [el.logo, { opacity: 1, duration: .3 }]] },
      { at: .2, tweens: [[el.image, { x: -240, duration: 1.5, ease: 'power2.in' }]] },
      { at: .38, tweens: [[el.grid, { opacity: 0, duration: .4 }]] },
      { at: .4, tweens: [[el.section, { backgroundColor: DARK, duration: 1, ease: 'none' }], [el.logos, { color: LOGO_END, duration: 1, ease: 'none' }]] },
      { at: .48, tweens: [[el.reveal, { opacity: 1, duration: .6, ease: 'none', stagger: .25 }]] },
      { at: .62, tweens: [[el.above, { opacity: 1, duration: 2, ease: 'none' }]] }
    ]
  },
  // tablet + phone (live: logo slides 75svh, no sideways video slide, everything later)
  mobile: {
    logoY: '75svh', gridY: 10, gridEnd: .5, video: .9,
    steps: (el) => [
      { at: .24, tweens: [[el.content, { opacity: 0, duration: .4 }], [el.logos, { opacity: 1, duration: .4 }]] },
      { at: .55, tweens: [[el.grid, { opacity: 0, duration: .5 }]] },
      { at: .58, tweens: [[el.section, { backgroundColor: DARK, duration: .75, ease: 'none' }], [el.logos, { color: LOGO_END, duration: .75, ease: 'none' }]] },
      { at: .74, tweens: [[el.reveal, { opacity: 1, duration: .8, ease: 'none', stagger: .25 }]] }
    ]
  }
}

export function initFooter() {
  const q = (s) => document.querySelector(s)
  const el = {
    section: q('.section_cta-2'),
    sticky: q('.cta-sticky'),
    content: q('.cta-content-2'),
    image: q('.cta-image_wrapper-2'),
    grid: q('.cta-2_lines-bg-wrap'),
    logo: q('.footer_logo-wrap-2:not(.is-above)'),
    above: q('.footer_logo-wrap-2.is-above'),
    logos: document.querySelectorAll('.footer_logo-wrap-2'),
    reveal: ['.footer_certificate-wrap', '.footer_links-wrapper', '.footer_legal-wrap'].map(q)
  }
  const video = q('.video-transparent')
  let cfg, steps

  const build = () => {
    steps?.forEach((s) => s.tl.progress(0).kill())
    cfg = innerWidth >= 992 ? CONFIG.desktop : CONFIG.mobile
    gsap.set(el.section, { backgroundColor: ACCENT })
    gsap.set(el.logos, { color: LOGO, opacity: 0 })
    gsap.set([el.content, el.grid], { opacity: 1 })
    gsap.set(el.image, { x: 0 })
    gsap.set(el.reveal, { opacity: 0 })
    steps = cfg.steps(el).map(({ at, tweens }) => {
      const tl = gsap.timeline({ paused: true })
      tweens.forEach(([target, vars]) => tl.to(target, vars, 0))
      return { at, tl, on: false }
    })
  }

  // Layout is measured once (load/resize), never inside the scroll handler: reading layout
  // there after other handlers wrote styles forced a reflow every frame (scroll jank)
  let stickyTop = 0, range = 1, lastF = -1
  const measure = () => {
    stickyTop = el.sticky.getBoundingClientRect().top + scrollY
    range = Math.max(1, el.sticky.offsetHeight - innerHeight)
    lastF = -1
  }

  const update = () => {
    const f = clamp((scrollY - stickyTop) / range, 0, 1)
    if (f === lastF) return
    lastF = f

    // scrubbed (live: ScrollTrigger scrub from "top top" to "bottom bottom")
    gsap.set(el.logos, { y: f * (parseFloat(cfg.logoY) / 100) * innerHeight })
    gsap.set(el.grid, { y: Math.min(f / cfg.gridEnd, 1) * cfg.gridY })

    steps.forEach((s) => {
      const on = f >= s.at
      if (on !== s.on) { s.on = on; on ? s.tl.play() : s.tl.reverse() }
    })
    if (f >= cfg.video && video?.paused) video.play().catch(() => {})   // autoplay may be blocked; it's decorative
  }

  build()
  measure()
  update()
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', () => (measure(), update()))
  addEventListener('load', () => (measure(), update()))
  new ResizeObserver(() => (measure(), update())).observe(document.body)   // accordions etc. move the footer
  matchMedia('(min-width: 992px)').addEventListener('change', () => (build(), measure(), update()))
}
