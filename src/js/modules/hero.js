import gsap from 'gsap'

// Intro played once on load when the page starts at the top (live: window "load" handler).
export function initHeroIntro() {
  if (innerWidth < 992) {
    gsap.from('.line--left, .line--right', { yPercent: 120, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.09 })
  } else {
    gsap.from('.line--left', { x: -90, opacity: 0, duration: 1.1, ease: 'power3.out' })
    gsap.from('.line--right', { x: 90, opacity: 0, duration: 1.1, ease: 'power3.out', delay: 0.08 })
  }
  gsap.from('.hero-copy', { y: 26, opacity: 0, duration: 1, ease: 'power3.out', delay: 0.35 })
}
