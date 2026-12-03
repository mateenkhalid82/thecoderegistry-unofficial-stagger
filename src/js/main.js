import gsap from 'gsap'
import Lenis from 'lenis'
import { initPreloader } from './modules/preloader.js'
import { initNav } from './modules/nav.js'
import { initButtons } from './modules/button066.js'
import { initHeroIntro } from './modules/hero.js'
import { initStage } from './modules/stage.js'
import { initMarquee } from './modules/marquee.js'
import { initStatementDesktop, initStatementMobile } from './modules/statement.js'
import { initTabs } from './modules/tabs.js'
import { initAccordion } from './modules/accordion.js'
import { initTestimonials } from './modules/testimonials.js'
import { initWhy } from './modules/why.js'
import { initFooter } from './modules/footer.js'
import { tintVideo } from './modules/video-tint.js'
import { World } from './webgl/world.js'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

initNav()
// Links are placeholders (href="#"): stop them jumping the page to the top
document.addEventListener('click', (e) => e.target.closest('a[href="#"]') && e.preventDefault())
document.fonts.ready.then(() => {
  initButtons()
  document.querySelector('.page-wrapper').classList.add('is-ready')
})
initMarquee(document.querySelector('.marquee__track'))
initStatementMobile()
initAccordion()
initAccordion({ selector: '[data-why-accordion]', prefix: 'why', scrollOffset: null })
initWhy()
initFooter()
tintVideo(document.querySelector('.video-transparent'))   // gold laptop light -> light purple
initTestimonials()

// Smooth scroll, locked until the preloader leaves (live: Lenis lerp .15)
// Butter glide: each frame closes 9% of the gap to the target (was .15); wheel only, touch stays native
const lenis = new Lenis({ lerp: .09, smoothWheel: true, wheelMultiplier: .9, syncTouch: false })
gsap.ticker.add((t) => lenis.raf(t * 1000))
gsap.ticker.lagSmoothing(33, 16)   // while booting, any frame over 33ms counts as 16ms so tweens never jump
lenis.stop()

// Preloader follows the statue download; 12s fallback lives in the preloader
// Keep GSAP lag smoothing on while booting: a long frame (GLB parse, shader compile) would
// otherwise make the counter jump. Turn it off once scrolling starts, to keep Lenis in sync.
const preloader = initPreloader({
  onDone: () => {
    gsap.ticker.lagSmoothing(0)
    lenis.start()
    setTimeout(() => world.allowTabs(), 900)   // after the .85s slide-up
  }
})
const world = new World(document.getElementById('webgl'), {
  reduceMotion,
  onProgress: (p) => preloader.progress(p),
  onReady: () => preloader.ready(),
  beforeParse: () => preloader.idle()
})
if (import.meta.env.DEV) Object.assign(window, { __world: world, __lenis: lenis, gsap })

const statement = initStatementDesktop()
let tabs = null
let last = 0
const stage = initStage({
  onProgress: (p, s, tabP) => {
    if (Math.abs(p - last) > .15) world.resetParallax()   // big jumps (Home/End) shouldn't swing the statue
    last = p
    world.setProgress(p, tabP)
    statement(s)
    tabs?.update(tabP)
  }
})
tabs = initTabs({
  world,
  act2Range: { current: stage.tabProgress },
  scrollTo: (q) => lenis.scrollTo(stage.scrollForTab(q), { immediate: true })
})
stage.update()

// Render loop: statue + grid parallax follow the eased pointer
const grid = document.querySelector('.grid-bg')
gsap.ticker.add((time, deltaMs) => {
  world.update(time, Math.min(deltaMs / 1000, .05))
  if (!reduceMotion) grid.style.transform = `scale(1.06) translateX(${(-world.mx * 2).toFixed(2)}%)`
})

addEventListener('load', () => {
  stage.update()
  if (scrollY < 2 && !reduceMotion) initHeroIntro()
})
