// Recolours the CTA video's gold laptop light to light purple. The video is drawn through a small
// WebGL shader that remaps only yellow tones (strong red+green over blue), so the marble keeps its
// colour; a CSS hue-rotate would turn the whole statue blue. If WebGL is unavailable the plain
// video stays visible.
const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }`

const FRAG = `
precision mediump float;
uniform sampler2D tex;
varying vec2 uv;
void main() {
  vec4 c = texture2D(tex, uv);
  float yel = smoothstep(.12, .4, min(c.r, c.g) - c.b);        // gold light only; marble is near-neutral
  vec3 lilac = vec3(.66, .58, 1.) * (.35 + .75 * max(c.r, c.g)); // light purple, keeping the glow's brightness
  gl_FragColor = vec4(mix(c.rgb, lilac, yel), c.a);
}`

export function tintVideo(video) {
  if (!video) return
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true })
  if (!gl) return

  const shader = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
  gl.useProgram(prog)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
    gl.texParameteri(gl.TEXTURE_2D, k, v)
  }

  let failed = false
  const draw = () => {
    if (failed || video.readyState < 2 || !video.videoWidth) return
    if (canvas.width !== video.videoWidth) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
    } catch {
      // cross-origin or codec refusal: fall back to the untinted video
      failed = true
      canvas.remove()
      video.classList.remove('is-tint-source')
      return
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  canvas.className = 'video-transparent video-tinted'
  canvas.setAttribute('aria-hidden', 'true')
  video.classList.add('is-tint-source')
  video.after(canvas)

  // redraw on every decoded frame while playing, and on load/seek for the still frame
  if ('requestVideoFrameCallback' in video) {
    const onFrame = () => { draw(); video.requestVideoFrameCallback(onFrame) }
    video.requestVideoFrameCallback(onFrame)
  } else {
    let raf = 0
    const loop = () => { draw(); raf = video.paused ? 0 : requestAnimationFrame(loop) }
    video.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(loop) })
  }
  video.addEventListener('loadeddata', draw)
  video.addEventListener('seeked', draw)
  draw()
}
