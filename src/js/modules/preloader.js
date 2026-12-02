import gsap from 'gsap'

// Same timings as the live bundle:
//  - each progress event tweens the counter to min(p, 92) over .5s power1.out
//  - on ready it tweens to 100 over .4s power2.out, then .is-done slides it up (CSS .85s)
//  - node removed after 950ms; 12s fallback if ready never fires
export function initPreloader({ onDone } = {}) {
  const el = document.getElementById('preloader')
  const num = document.getElementById('plNum')
  const bar = document.getElementById('plBar')
  const state = { v: 0 }
  let done = false

  const render = () => {
    num.textContent = Math.round(state.v)
    bar.style.transform = `scaleX(${(state.v / 100).toFixed(3)})`
  }

  const progress = (p) => {
    if (done) return
    gsap.to(state, { v: Math.min(p * 100, 92), duration: 0.5, ease: 'power1.out', overwrite: true, onUpdate: render })
  }

  const ready = () => {
    if (done) return
    done = true
    gsap.to(state, {
      v: 100,
      duration: 0.4,
      ease: 'power2.out',
      overwrite: true,   // kill any running progress tween, or it drags the count back to 92 after 100
      onUpdate: render,
      onComplete: () => {
        el.classList.add('is-done')
        onDone?.()
        setTimeout(() => el.remove(), 950)
      }
    })
  }

  // Resolves once the counter has stopped moving, so heavy work (GLB parse) never freezes it mid-count
  const idle = () => new Promise((resolve) => {
    const check = () => (gsap.isTweening(state) ? requestAnimationFrame(check) : resolve())
    check()
  })

  setTimeout(ready, 12000)
  return { progress, ready, idle }
}
