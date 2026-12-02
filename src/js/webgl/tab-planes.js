import * as THREE from 'three'
import { tabPlaneVertex, tabPlaneFragment, lightFragment } from './shaders.js'

// Act 2 (desktop): one camera-attached image plane per tab. Planes swap with a
// rising seam: the old one erodes upward with a burning glow, the new one appears below.
const CDN = 'https://cdn.prod.website-files.com/6a3e64ff64a92f2281e8e82a/'
const URLS = [
  '6a5f661950cc19d22212fd0f_aa12e68ac0cab56f317098da0caee08b_01-tab.webp',
  '6a5f66185c7ffd1ddc5e3077_5cc17d013b9a43ebbf81b8ad51b003e4_02-tab.webp',
  '6a5f6618402ace4b7699d533_488c1a99ae176f1d80b3ffd844e0a530_03-tab.webp',
  '6a5f6619392104d7740e59b9_04-tab-2.webp',
  '6a5f66195c7ffd1ddc5e30a2_4f643ed592e79cd87251c9bd88523ea4_05-tab.webp'
].map((f) => CDN + f)
const LIGHT_URL = CDN + '6a5f65ca2d827ccdef919d7f_05-tab-light.svg'   // torch beams over the last tab

// Per-plane placement as fractions of the visible frame (tab 4 is 1.5× larger)
const PLACE = [{ dx: -.05, dy: -.12, s: 1 }, { dx: -.05, dy: -.12, s: 1 }, { dx: -.05, dy: -.12, s: 1 }, { dx: -.05, dy: -.12, s: 1.5 }, { dx: -.05, dy: -.12, s: 1 }]
const DIST = 4

export class TabPlanes {
  constructor(camera, renderer) {
    this.camera = camera
    this.renderer = renderer
    this.group = new THREE.Group()
    this.group.visible = false
    camera.add(this.group)
    this.loaded = false
    this.w = innerWidth
    this.h = innerHeight
    this.lightOrigin = new THREE.Vector2(.451, .561)
    this.lightAspect = 3719 / 1587

    this.fx = {
      uEdge: { value: .002 }, uDerez: { value: 0 }, uDerezBand: { value: .005 }, uDerezCell: { value: 20 },
      uShineW: { value: .085 }, uShineStr: { value: .84 }, uShineBlur: { value: .66 }, uShineWarm: { value: 0 }
    }

    const geo = new THREE.PlaneGeometry(1, 1)
    const common = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }
    this.planes = URLS.map((_, i) => {
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        ...common,
        uniforms: { uTex: { value: null }, uAppear: { value: 0 }, uErode: { value: 0 }, uFlash: { value: 0 }, ...this.fx },
        vertexShader: tabPlaneVertex,
        fragmentShader: tabPlaneFragment
      }))
      mesh.frustumCulled = false
      mesh.renderOrder = 20 + i
      mesh.visible = false
      mesh.userData.aspect = .62
      this.group.add(mesh)
      return mesh
    })

    this.light = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      ...common,
      uniforms: { uTex: { value: null }, uReveal: { value: 0 }, uOpacity: { value: 0 }, uOrigin: { value: this.lightOrigin }, uAspect: { value: 1 } },
      vertexShader: tabPlaneVertex,
      fragmentShader: lightFragment
    }))
    this.light.frustumCulled = false
    this.light.renderOrder = 15
    this.light.visible = false
    this.group.add(this.light)
    this.layout(this.w, this.h)
  }

  load() {
    if (this.loaded) return
    this.loaded = true
    const loader = new THREE.TextureLoader()
    const aniso = this.renderer.capabilities.getMaxAnisotropy()
    URLS.forEach((url, i) => loader.load(url, (tex) => {
      tex.colorSpace = THREE.LinearSRGBColorSpace   // shader outputs raw texel colour (matches live)
      tex.anisotropy = aniso
      this.planes[i].material.uniforms.uTex.value = tex
      this.planes[i].userData.aspect = tex.image.width / tex.image.height
      this.layout(this.w, this.h)
    }))
    loader.load(LIGHT_URL, (tex) => {
      tex.colorSpace = THREE.LinearSRGBColorSpace
      this.light.material.uniforms.uTex.value = tex
      this.lightAspect = tex.image.width / tex.image.height
      this.layout(this.w, this.h)
    })
  }

  layout(w, h) {
    this.w = w
    this.h = h
    const viewH = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)
    const viewW = viewH * (w / h)
    const WIDTH = .4, MAX_H = .96, TALL = 1.6

    this.planes.forEach((plane, i) => {
      const k = PLACE[i]
      let pw = viewW * WIDTH * k.s, ph = pw / plane.userData.aspect
      if (ph > viewH * MAX_H) { const f = (viewH * MAX_H) / ph; ph *= f; pw *= f }
      // bottom anchored as if the plane were TALL× its width ratio, so all tabs share a baseline
      const ref = Math.min((viewH * TALL * WIDTH * k.s) / plane.userData.aspect, viewH * MAX_H)
      const bottom = viewH * k.dy - ref / 2
      plane.scale.set(pw, ph, 1)
      plane.position.set(viewW * k.dx, bottom + ph / 2, -DIST)
    })

    // torch light plane: its origin sits on the torch tip of the last tab's image
    const last = this.planes[4]
    const tipX = last.position.x - .22 * last.scale.x
    const tipY = last.position.y + (.86 - .5) * last.scale.y
    const lw = viewW * 2.6, lh = lw / this.lightAspect
    this.light.scale.set(lw, lh, 1)
    this.light.position.set(tipX - (this.lightOrigin.x - .5) * lw, tipY - (this.lightOrigin.y - .5) * lh, -DIST)
    this.light.material.uniforms.uAspect.value = lw / lh
  }

  // appear: 0→1 seam rising (incoming), erode: 0→1 seam rising (outgoing), flash: glow strength
  setState(i, appear, erode, flash) {
    const plane = this.planes[i]
    if (!plane) return
    const u = plane.material.uniforms
    u.uAppear.value = appear
    u.uErode.value = erode
    u.uFlash.value = flash
    plane.visible = appear > .001 && erode < .999
  }

  setLight(reveal, opacity) {
    const u = this.light.material.uniforms
    u.uReveal.value = reveal * 1.6
    u.uOpacity.value = opacity
    this.light.visible = opacity > .001 && reveal > .001
  }
}
