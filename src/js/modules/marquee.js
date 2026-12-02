// Endless logo strip: clone the set twice and slide by one set width per `duration` seconds.
const COPIES = 3

export function initMarquee(track, duration = 26) {
  const originals = [...track.children]
  for (let c = 1; c < COPIES; c++) originals.forEach((el) => track.appendChild(el.cloneNode(true)))
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  let setW = 0, offset = 0, last = 0
  const measure = () => (setW = track.scrollWidth / COPIES)

  const frame = (now) => {
    requestAnimationFrame(frame)
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
    last = now
    if (setW <= 0) return measure()
    offset = (offset + (setW / duration) * dt) % setW
    track.style.transform = `translate3d(${(-offset).toFixed(2)}px,0,0)`
  }

  addEventListener('load', measure)
  addEventListener('resize', measure)
  document.fonts.ready.then(measure)
  measure()
  requestAnimationFrame(frame)
}
