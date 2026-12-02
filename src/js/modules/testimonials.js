import Swiper from 'swiper'
import { Navigation, Keyboard, Mousewheel } from 'swiper/modules'
import 'swiper/css'

// Desktop carousel: centred looping slides 200px apart; the centred one gets .is-active,
// which the CSS uses to wipe in the yellow card and straighten/enlarge its rock.
function initDesktop() {
  const component = document.querySelector('.team-slider_component')
  const wrap = component.querySelector('.swiper')
  wrap.classList.add('is-initializing')   // no transitions until the first layout is done

  // Rock tilt: random 20–30°, sign flips every two slides (+,+,-,-…), random starting sign
  const startSign = Math.random() < .5 ? 1 : -1
  wrap.querySelectorAll('.swiper-slide').forEach((slide, i) => {
    const sign = Math.floor(i / 2) % 2 === 0 ? startSign : -startSign
    slide.style.setProperty('--rock-rotate', `${(sign * (20 + Math.random() * 10)).toFixed(2)}deg`)
  })

  // Each rock floats out of phase: random start point, 6–8s period, random direction
  document.querySelectorAll('.testimonials_rock-wrapper').forEach((el) => {
    el.style.setProperty('--float-delay', `${-(Math.random() * 7).toFixed(2)}s`)
    el.style.setProperty('--float-duration', `${(6 + Math.random() * 2).toFixed(2)}s`)
    el.style.setProperty('--float-dir-x', Math.random() < .5 ? 1 : -1)
    el.style.setProperty('--float-dir-y', Math.random() < .5 ? 1 : -1)
  })

  return new Swiper(wrap, {
    modules: [Navigation, Keyboard, Mousewheel],
    slidesPerView: 'auto',
    centeredSlides: true,
    spaceBetween: 200,
    loop: true,
    speed: 900,
    slideActiveClass: 'is-active',
    mousewheel: { forceToAxis: true },
    keyboard: { enabled: true, onlyInViewport: true },
    navigation: {
      nextEl: component.querySelector('.testimonial_arrow.is-next'),
      prevEl: component.querySelector('.testimonial_arrow.is-prev')
    },
    on: {
      init: () => requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.remove('is-initializing')))
    }
  })
}

// Tablet/phone carousel: one card per view, swipe only
function initMobile() {
  return new Swiper(document.querySelector('.s_component .swiper'), {
    modules: [Keyboard, Mousewheel],
    slidesPerView: 'auto',
    centeredSlides: true,
    spaceBetween: 20,
    speed: 700,
    slideActiveClass: 'is-active',
    mousewheel: { forceToAxis: true },
    keyboard: { enabled: true, onlyInViewport: true }
  })
}

export function initTestimonials() {
  initDesktop()
  initMobile()
}
