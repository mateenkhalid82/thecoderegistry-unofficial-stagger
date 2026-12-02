// Tablet/phone accordions: one item open at a time, height animated by CSS.
// prefix: 'tabs' | 'why' (class prefix of the item's parts).
// scrollOffset: on open, scroll so the clicked header sits this far below the top
// (accounting for the item closing above it); null = don't scroll.
export function initAccordion({ selector = '[data-tabs-accordion]', prefix = 'tabs', scrollOffset = 120 } = {}) {
  const items = [...document.querySelectorAll(selector)]

  const setHeight = (item, open) => {
    const wrap = item.querySelector(`.${prefix}_paragraph-wrap`)
    if (open) {
      wrap.style.height = 'auto'
      const full = wrap.scrollHeight
      wrap.style.height = '0px'
      wrap.offsetHeight   // force reflow so the transition starts from 0
      wrap.style.height = full + 'px'
      wrap.addEventListener('transitionend', (e) => {
        if (e.propertyName === 'height' && item.classList.contains('is-active')) wrap.style.height = 'auto'
      }, { once: true })
    } else {
      wrap.style.height = wrap.scrollHeight + 'px'
      wrap.offsetHeight
      wrap.style.height = '0px'
    }
  }

  const toggle = (item, open) => {
    item.classList.toggle('is-active', open)
    item.querySelector(`.${prefix}_content-top`).setAttribute('aria-expanded', open)
    setHeight(item, open)
  }

  items.forEach((item) => {
    const trigger = item.querySelector(`.${prefix}_content-top`)
    trigger.addEventListener('click', () => {
      const wasOpen = item.classList.contains('is-active')
      const triggerTop = trigger.getBoundingClientRect().top
      let above = 0
      items.forEach((other) => {
        if (other === item || !other.classList.contains('is-active')) return
        if (other.querySelector(`.${prefix}_content-top`).getBoundingClientRect().top < triggerTop) {
          above += other.querySelector(`.${prefix}_paragraph-wrap`).scrollHeight
        }
      })
      items.forEach((other) => other.classList.contains('is-active') && toggle(other, false))
      if (!wasOpen) {
        toggle(item, true)
        if (scrollOffset != null) scrollTo({ top: scrollY + triggerTop - above - scrollOffset, behavior: 'smooth' })
      }
    })
  })
}
