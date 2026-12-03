const tablet = matchMedia('(max-width: 991px)')

export function initNav() {
  const wrapper = document.querySelector('[data-nav-status]')
  const inner = document.querySelector('.nav_inner')
  const dropdowns = [...document.querySelectorAll('[data-dropdown]')]
  const isOpen = () => dropdowns.some((d) => d.classList.contains('is-open'))

  // Glass bar after 1% of the page is scrolled; dropped while a dropdown is open (live behaviour)
  let max = 0   // page scroll range, measured on load/resize (not per scroll frame)
  const measure = () => (max = document.documentElement.scrollHeight - innerHeight)
  addEventListener('resize', measure)
  addEventListener('load', measure)
  new ResizeObserver(measure).observe(document.body)
  measure()
  const checkScroll = () => {
    inner.classList.toggle('is-scroll', max > 0 && scrollY / max > 0.01 && !isOpen())
  }
  addEventListener('scroll', checkScroll, { passive: true })
  checkScroll()

  // Dropdowns: hover on desktop (200ms close delay like Webflow's data-delay), click everywhere
  dropdowns.forEach((dd) => {
    const toggle = dd.querySelector('.dropdown-toggle')
    let timer
    const set = (open) => {
      clearTimeout(timer)
      dropdowns.forEach((other) => other !== dd && open && setOpen(other, false))
      setOpen(dd, open)
      inner.style.transition = open ? '0s' : 'all .3s ease'
      checkScroll()
    }
    dd.addEventListener('mouseenter', () => !tablet.matches && set(true))
    dd.addEventListener('mouseleave', () => {
      if (!tablet.matches) timer = setTimeout(() => set(false), 200)
    })
    toggle.addEventListener('click', () => set(!dd.classList.contains('is-open')))
  })

  // Mobile menu
  const setMenu = (open) => {
    wrapper.dataset.navStatus = open ? 'open' : 'close'
    document.body.classList.toggle('nav-open', open)
  }
  document.querySelector('[data-nav-button="toggle"]').addEventListener('click', () => setMenu(wrapper.dataset.navStatus !== 'open'))
  document.querySelectorAll('[data-nav-link]').forEach((link) => link.addEventListener('click', () => setMenu(false)))
  addEventListener('keydown', (e) => e.key === 'Escape' && (setMenu(false), dropdowns.forEach((d) => setOpen(d, false))))
  tablet.addEventListener('change', () => setMenu(false))

  // Staggered entrance for the mobile menu items
  document.querySelectorAll('[data-nav-link], .navbar_menu-dropdown').forEach((el, i) => (el.style.transitionDelay = `${i * 0.05}s`))
}

function setOpen(dd, open) {
  dd.classList.toggle('is-open', open)
  dd.querySelector('.dropdown-toggle').setAttribute('aria-expanded', open)
}
