import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { keyframe, keyframeVec } from '../utils/math.js'
import { patchErosion, dissolveVertex, dissolveFragment, wireVertex, wireFragment, TRAIL_N } from './shaders.js'
import { TabPlanes } from './tab-planes.js'

const ACCENT = 0x5338fa   // --c-accent

// ---- Act-1 choreography (all keyed on act-1 progress 0..1, values from the live bundle) ----
const CAMERA = [
  { at: 0, pos: [0, 1.12, 4.4], tgt: [0, 1, 0] },
  { at: .14, pos: [0, 1.12, 4.4], tgt: [0, 1, 0] },
  { at: .26, pos: [0, 1.12, 4.3], tgt: [0, 1.02, 0] },
  { at: .36, pos: [0, 1.14, 4.75], tgt: [0, 1.08, 0] },
  { at: .58, pos: [0, 1.14, 4.75], tgt: [0, 1.08, 0] },
  { at: .66, pos: [0, 1.2, 4.5], tgt: [0, 1.12, 0] },
  { at: 1, pos: [0, 1.2, 4.5], tgt: [0, 1.12, 0] }
]
const SPIN = [{ at: 0, v: .36 }, { at: .14, v: .36 }, { at: .24, v: 0 }, { at: .32, v: 0 }, { at: .4, v: .15 }, { at: 1, v: .15 }]
const CENTER = [{ at: 0, v: 0 }, { at: .14, v: 0 }, { at: .24, v: 1 }, { at: 1, v: 1 }]   // hero pose → centred pose
const DRINK = [{ at: 0, v: 0 }, { at: .32, v: 0 }, { at: .42, v: 1 }, { at: 1, v: 1 }]    // arm animation scrub
const DISSOLVE = [{ at: 0, v: 0 }, { at: .52, v: 0 }, { at: .64, v: 1 }, { at: 1, v: 1 }]
const HEAD_LOOK = [{ at: 0, v: 0 }, { at: .18, v: 0 }, { at: .23, v: 1 }, { at: .3, v: 1 }, { at: .32, v: 0 }, { at: 1, v: 0 }]

const HERO_SCALE = .05   // statue is 5% larger in the hero pose
const CENTER_Y = -.24, HERO_Y = -.15, HERO_X = -.55
const FIT_HEIGHT = 2.72, MODEL_Y = .85
const UP = new THREE.Vector3(0, 1, 0)

const isMobile = () => innerWidth < 992
const maxPixelRatio = () => (isMobile() ? Math.min(devicePixelRatio, 1.5) : Math.min(Math.max(devicePixelRatio, 1.5), 2))

export class World {
  constructor(canvas, { reduceMotion = false, onProgress, onReady, beforeParse } = {}) {
    this.canvas = canvas
    this.reduceMotion = reduceMotion
    this.onProgress = onProgress
    this.beforeParse = beforeParse
    this.onReady = onReady
    this.ready = false
    this.progress = 0
    this.tabP = 0

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile(), alpha: true })
    this.renderer.setClearColor(0, 0)
    this.renderer.setPixelRatio(maxPixelRatio())
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = .65
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(38, 1, .1, 100)
    this.camera.position.set(.7, 1.15, 4.4)
    this.scene.add(this.camera)
    this.camPos = new THREE.Vector3()
    this.camTgt = new THREE.Vector3()
    this._a = new THREE.Vector3()
    this._b = new THREE.Vector3()
    this._headQ = new THREE.Quaternion()

    // pointer: target (mtx/mty) and eased (mx/my), -1..1 across the canvas
    this.mtx = this.mty = this.mx = this.my = 0
    this.hoverEnabled = matchMedia('(hover: hover)').matches && !reduceMotion
    this.raycaster = new THREE.Raycaster()
    this.needRay = false
    this.hit = false
    this.hitPoint = new THREE.Vector3()

    // shared uniforms
    this.uDiss = {
      uDissFront: { value: -9999 }, uDissBand: { value: .26 }, uDissAmp: { value: 0 },
      uDissSoft: { value: .8 }, uDissUp: { value: .35 }, uDissDn: { value: .5 }
    }
    this.trail = Array.from({ length: TRAIL_N }, () => new THREE.Vector3(1e3, 1e3, 1e3))
    this.trailStr = new Float32Array(TRAIL_N)
    this.trailHead = 0
    this.trailDecay = .95
    this.uWire = {
      uPointer: { value: new THREE.Vector3(1e3, 1e3, 1e3) }, uRadius: { value: .37 }, uActive: { value: 0 },
      uAmp: { value: .001 }, uBulge: { value: 0 }, uWobble: { value: .2 },
      uTrail: { value: this.trail }, uTrailStr: { value: this.trailStr }, uDissFront: this.uDiss.uDissFront
    }
    this.wireOverlays = []

    this.initEnvironment()
    this.initLights()
    if (!isMobile()) this.tabs = new TabPlanes(this.camera, this.renderer)
    this.load()

    addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect()
      this.mtx = ((e.clientX - r.left) / (r.width || 1)) * 2 - 1
      this.mty = ((e.clientY - r.top) / (r.height || 1)) * 2 - 1
      this.needRay = true
    })
    addEventListener('resize', () => this.resize())
    // also catches the scrollbar appearing when scroll unlocks after the preloader
    new ResizeObserver(() => this.resize()).observe(canvas)
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true })
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.resize() })
    this.fps = { acc: 0, count: 0 }
    this.resize()
  }

  initEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    // three is pinned to r169 (the live site's version): later releases move this room and change
    // transmission rendering, which makes the marble and the yellow glasses look paler.
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
    this.scene.environmentIntensity = .8
  }

  initLights() {
    // Gallery lighting for a paper page: warm-white key, a faint brand-purple rim on the
    // shadow side, neutral fill (the original orange key read as off-brand on light paper)
    const key = new THREE.DirectionalLight(0xfff0e0, 1.25)
    key.position.set(2.5, 4, 3)
    const rim = new THREE.DirectionalLight(0x9d8cff, .7)
    rim.position.set(-3, 2, -2)
    const fill = new THREE.DirectionalLight(0xf4f2ef, .35)
    fill.position.set(-1, -1, 2)
    this.scene.add(key, rim, fill, new THREE.AmbientLight(0xf4f2ef, .22))
  }

  load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const url = isMobile() ? '/models/scene-mobile.glb' : '/models/scene.glb'
    // Download and parse are split so parsing (a long main-thread task) can wait for the
    // preloader counter to settle instead of freezing it mid-count
    new THREE.FileLoader().setResponseType('arraybuffer').load(
      url,
      async (buffer) => {
        await this.beforeParse?.()
        loader.parse(buffer, '/models/', (gltf) => this.onLoaded(gltf), (err) => console.error('GLB parse error', err))
      },
      (e) => e.total && this.onProgress?.(e.loaded / e.total),
      (err) => console.error('GLB load error', err)
    )
  }

  onLoaded(gltf) {
    const root = gltf.scene
    this.modelRoot = new THREE.Group()
    this.spinGroup = new THREE.Group()
    this.fitGroup = new THREE.Group()
    this.spinGroup.add(this.fitGroup)
    this.modelRoot.add(this.spinGroup)
    this.scene.add(this.modelRoot)

    // Sort meshes by material: marble parts, glasses frame, glass lenses, low-poly "fake" shells
    const parts = [], fakes = [], lenses = []
    let body = null, head = null, neck = null, upperArm = null, frame = null
    root.traverse((m) => {
      if (!m.isMesh) return
      const mat = m.material?.name || ''
      const name = `${m.name} ${m.parent?.name || ''}`
      if (mat.startsWith('GlassSimple')) lenses.push(m)
      else if (mat.startsWith('Glasses')) frame = m
      else if (mat.startsWith('Fake')) fakes.push(m)
      else {
        parts.push(m)
        if (/upper/i.test(name)) upperArm = m
        else if (/head/i.test(name)) head = m
        else if (/body/i.test(name)) body = m
        else if (/neck/i.test(name)) neck = m
      }
    })
    this.head = head
    this.parts = parts

    const aniso = this.renderer.capabilities.getMaxAnisotropy()
    root.updateWorldMatrix(true, true)
    for (const m of [...parts, frame, ...lenses].filter(Boolean)) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m.material[k]) m.material[k].anisotropy = aniso
    }

    const glass = new THREE.MeshStandardMaterial({
      color: 0xeaeaea, metalness: 0, roughness: .12, transparent: true, opacity: .16,
      depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6
    })
    lenses.forEach((m) => { m.material = glass; m.renderOrder = 3 })
    if (frame) {
      // Glasses in The Code Registry purple (the GLB texture is yellow, so swap it for a flat colour)
      frame.material.map = null
      frame.material.color = new THREE.Color(ACCENT)
      frame.material.emissive = new THREE.Color(ACCENT)
      frame.material.emissiveMap = null
      frame.material.emissiveIntensity = .35
      frame.material.needsUpdate = true
    }

    // Fit: scale so body+head are FIT_HEIGHT tall, centred on the neck in x/z
    this.fitGroup.attach(root)
    this.modelRoot.updateWorldMatrix(true, true)
    const box = new THREE.Box3()
    for (const m of [body, head].filter(Boolean)) {
      m.geometry.computeBoundingBox()
      box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld))
    }
    this.size = box.getSize(new THREE.Vector3())
    this.center = box.getCenter(new THREE.Vector3())
    if (neck) {
      neck.geometry.computeBoundingBox()
      const c = neck.geometry.boundingBox.clone().applyMatrix4(neck.matrixWorld).getCenter(new THREE.Vector3())
      this.center.x = c.x
      this.center.z = c.z
    }
    this.baseScale = FIT_HEIGHT / this.size.y
    this.fitGroup.scale.setScalar(this.baseScale)
    this.fitGroup.position.copy(this.center).multiplyScalar(-this.baseScale)
    this.spinGroup.position.set(0, MODEL_Y, 0)

    // Baked clips (arm raises the can) are scrubbed by scroll, not played
    this.mixer = new THREE.AnimationMixer(this.modelRoot)
    this.actions = []
    let start = Infinity, end = 0
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip)
      action.play()
      this.actions.push({ action, upper: /upper[-_ ]?arm/i.test(clip.name) })
      end = Math.max(end, clip.duration)
      for (const t of clip.tracks) if (t.times.length) start = Math.min(start, t.times[0])
    }
    this.clipStart = isFinite(start) ? start : 0
    this.clipEnd = end
    this.setDrink(0)

    this.headNode = head && frame && frame.parent === head.parent ? head.parent : head
    this.headRest = this.headNode?.quaternion.clone()

    // Dissolve: marble/glasses erode; fake shells draw the white glow band
    const glow = new THREE.ShaderMaterial({
      vertexShader: dissolveVertex, fragmentShader: dissolveFragment, uniforms: this.uDiss,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })
    for (const m of fakes) { m.material = glow; m.visible = true; m.frustumCulled = false }
    for (const m of [...parts, frame, ...lenses].filter(Boolean)) patchErosion(m.material, this.uDiss)

    this.hoverTargets = [...(fakes.length ? fakes : parts), frame, ...lenses].filter(Boolean)
    if (this.hoverEnabled) this.hoverTargets.forEach((m) => this.addWireOverlay(m))

    this.ready = true
    // Compile shaders and upload textures while the preloader still covers the page; doing it on
    // the first visible frame stalls the GPU and makes the preloader slide-up stutter.
    this.modelRoot.visible = true   // compile() skips hidden objects
    this.renderer.compileAsync(this.scene, this.camera).catch(() => {}).finally(() => {
      this.renderer.render(this.scene, this.camera)
      this.onReady?.()
    })
  }

  // Tab images wait until the preloader has gone, so their GPU upload cannot hitch the slide-up
  allowTabs() {
    this.tabsAllowed = true
    this.fps.acc = this.fps.count = 0   // start fps sampling fresh, after the preloader
    this.setProgress(this.progress, this.tabP)
  }

  addWireOverlay(mesh) {
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
    const n = geo.attributes.position.count
    const bary = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) bary[i * 3 + (i % 3)] = 1
    geo.setAttribute('aBary', new THREE.BufferAttribute(bary, 3))
    const overlay = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: wireVertex, fragmentShader: wireFragment, uniforms: this.uWire,
      transparent: true, depthWrite: false
    }))
    overlay.renderOrder = 10
    overlay.visible = false
    overlay.frustumCulled = false
    mesh.add(overlay)
    this.wireOverlays.push(overlay)
  }

  setDrink(t) {
    if (!this.actions?.length) return
    const span = this.clipEnd - this.clipStart
    for (const { action, upper } of this.actions) {
      action.paused = false
      action.time = this.clipStart + (upper ? t * .5 : t) * span   // upper arm moves at half range
    }
    this.mixer.update(0)
  }

  // p: act-1 progress, tabP: act-2 (tabs) progress
  setProgress(p, tabP = 0) {
    this.progress = p
    this.tabP = tabP
    if (this.tabsAllowed && (p > .5 || tabP > 0)) this.tabs?.load()   // fetch tab images only once the user gets close
  }
  resetParallax() { this.mtx = this.mty = 0 }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight
    this.w = w
    this.h = h
    this.mobile = isMobile()
    this.fitDistance = this.mobile && w / h < 1 ? 1.6 : 1   // pull the camera back on portrait phones
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.tabs?.layout(w, h)
  }

  update(time, dt) {
    if (this.lost) return
    const p = this.progress
    const tabsOn = this.tabP > .001
    if (this.tabs) this.tabs.group.visible = tabsOn
    if (this.modelRoot) this.modelRoot.visible = !tabsOn

    keyframeVec(CAMERA, p, 'pos', this.camPos, this._a, this._b)
    keyframeVec(CAMERA, p, 'tgt', this.camTgt, this._a, this._b)
    if (this.mobile) {
      this.camPos.y += 1.08; this.camTgt.y += 1.08
      this.camPos.x += .06; this.camTgt.x += .06
      this.camPos.sub(this.camTgt).multiplyScalar(this.fitDistance).add(this.camTgt)
    }
    this.camera.position.lerp(this.camPos, 1 - Math.pow(.001, dt))
    this.camera.lookAt(this.camTgt)

    if (this.ready) {
      const motion = this.reduceMotion ? 0 : 1
      this.mx += (this.mtx - this.mx) * .03
      this.my += (this.mty - this.my) * .03
      if (tabsOn && this.tabs) this.tabs.group.position.set(this.mx * .1 * motion, this.my * -.06 * motion, 0)
      this.spinGroup.rotation.y = .003 + keyframe(SPIN, p) + this.mx * .15 * motion

      const bob = this.reduceMotion ? 0 : Math.sin(time * .8) * .012
      const hero = 1 - keyframe(CENTER, p)
      this.fitGroup.scale.setScalar(this.baseScale * (1 + HERO_SCALE * hero))
      this.spinGroup.position.y = MODEL_Y + bob + CENTER_Y * (1 - hero) - FIT_HEIGHT * .5 * HERO_SCALE * hero + HERO_Y * hero
      this.spinGroup.position.x = HERO_X * hero
      this.setDrink(keyframe(DRINK, p))

      if (this.headNode && this.headRest) {
        const look = keyframe(HEAD_LOOK, p)
        if (look > 1e-4) {
          this._headQ.setFromAxisAngle(UP, this.mx * .25 * look * motion)
          this.headNode.quaternion.copy(this.headRest).premultiply(this._headQ)
        }
      }

      const d = keyframe(DISSOLVE, p)
      if (d > 0) {
        this.dissBounds ??= this.computeBounds()
        const pad = this.uDiss.uDissBand.value * 1.5
        const from = this.dissBounds.min - pad, to = this.dissBounds.max + pad
        this.uDiss.uDissFront.value = from + d * (to - from)
      } else {
        this.uDiss.uDissFront.value = -9999
        this.dissBounds = null
      }

      if (this.hoverEnabled && !tabsOn) this.updateHover()
    }

    this.adaptPixelRatio(dt)
    this.renderer.render(this.scene, this.camera)
  }

  updateHover() {
    if (this.needRay) {
      this.needRay = false
      this.raycaster.setFromCamera({ x: this.mtx, y: -this.mty }, this.camera)
      const hits = this.raycaster.intersectObjects(this.hoverTargets, false)
      this.hit = hits.length > 0
      if (this.hit) this.hitPoint.copy(hits[0].point)
    }
    if (this.hit) this.uWire.uPointer.value.lerp(this.hitPoint, .4)

    const s = this.trailStr
    for (let i = 0; i < s.length; i++) s[i] *= this.trailDecay
    if (this.hit) {
      this.trailHead = (this.trailHead + 1) % s.length
      this.trail[this.trailHead].copy(this.uWire.uPointer.value)
      s[this.trailHead] = 1
    }
    let max = 0
    for (let i = 0; i < s.length; i++) s[i] < .004 ? (s[i] = 0) : (max = Math.max(max, s[i]))
    this.uWire.uActive.value = max
    for (const o of this.wireOverlays) o.visible = max > .004
  }

  computeBounds() {
    const box = new THREE.Box3(), tmp = new THREE.Box3()
    for (const m of this.parts) {
      m.updateWorldMatrix(true, false)
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      box.union(tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld))
    }
    return { min: box.min.y, max: box.max.y }
  }

  // Drop resolution in .25 steps below 45fps, raise it again above 57fps
  adaptPixelRatio(dt) {
    if (!this.tabsAllowed) return   // loading stalls would read as low fps and resize the canvas mid slide-up
    this.fps.acc += dt
    this.fps.count++
    if (this.fps.acc < .5) return
    const fps = this.fps.count / this.fps.acc, cur = this.renderer.getPixelRatio()
    let next = cur
    if (fps < 45 && cur > 1) next = Math.max(1, cur - .25)
    else if (fps > 57 && cur < maxPixelRatio()) next = Math.min(maxPixelRatio(), cur + .25)
    if (next !== cur) {
      this.renderer.setPixelRatio(next)
      this.renderer.setSize(this.w, this.h, false)
    }
    this.fps.acc = this.fps.count = 0
  }
}
