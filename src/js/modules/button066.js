import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(SplitText)

// Splits each button label into chars; CSS reads --char (index) and the
// alternating ±1 direction to roll odd and even letters opposite ways.
export function initButtons() {
  document.querySelectorAll('[data-button-066-text]').forEach((text) => {
    const { chars } = new SplitText(text, { type: 'chars', tag: 'span', charsClass: 'button-066__split-char', propIndex: true })
    chars.forEach((char, i) => char.style.setProperty('--button-066-char-direction', i % 2 === 0 ? -1 : 1))
  })
}
