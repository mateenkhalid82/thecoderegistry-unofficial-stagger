// GLSL used by the statue scene. Values and behaviour mirror the live site.

// ---- Erosion: patched into the statue's own MeshStandardMaterials ----
// Fragments below a rising world-Y front are discarded with a noisy, grainy edge.
export function patchErosion(material, uniforms) {
  if (!material || material.userData.erosion) return
  material.userData.erosion = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDissFront = uniforms.uDissFront
    shader.uniforms.uDissBand = uniforms.uDissBand
    shader.vertexShader = 'varying vec3 vDissPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vDissPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    )
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', /* glsl */ `
      uniform float uDissFront; uniform float uDissBand; varying vec3 vDissPos;
      float _hashD(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float _vnoise(vec3 p){
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = _hashD(i),                b = _hashD(i + vec3(1.0,0.0,0.0));
        float c = _hashD(i + vec3(0.0,1.0,0.0)), d = _hashD(i + vec3(1.0,1.0,0.0));
        float e = _hashD(i + vec3(0.0,0.0,1.0)), g = _hashD(i + vec3(1.0,0.0,1.0));
        float h = _hashD(i + vec3(0.0,1.0,1.0)), k = _hashD(i + vec3(1.0,1.0,1.0));
        return mix(mix(mix(a,b,f.x), mix(c,d,f.x), f.y), mix(mix(e,g,f.x), mix(h,k,f.x), f.y), f.z);
      }
      void main() {
        float _edge = (_vnoise(vDissPos * 10.0) - 0.6) * 0.09;
        float _t = (vDissPos.y + _edge - uDissFront) / 0.08;   // keep-probability ramps over 0.08 above the front
        if (_t < _hashD(vDissPos * 331.7)) discard;`)
  }
  material.needsUpdate = true
}

// ---- Glow band: additive white flash on the low-poly "fake" shell at the dissolve front ----
export const dissolveVertex = /* glsl */ `
  uniform float uDissFront;
  uniform float uDissBand;
  uniform float uDissAmp;
  uniform float uDissUp;
  uniform float uDissDn;
  varying float vBand;
  varying float vWY;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWY = wp.y;
    float d = wp.y - uDissFront;
    float w = uDissBand * (d > 0.0 ? uDissUp : uDissDn);   // narrow above the front, softer trail below
    float band = max(0.0, 1.0 - abs(d) / max(w, 1e-4));
    vBand = band;
    vec3 displaced = position + normal * (uDissAmp * band * band);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`

export const dissolveFragment = /* glsl */ `
  precision highp float;
  uniform float uDissFront;
  uniform float uDissBand;
  uniform float uDissSoft;
  varying float vBand;
  varying float vWY;
  void main() {
    float d = vWY - uDissFront;
    if (d < -uDissBand || d > uDissBand) discard;
    float b = pow(clamp(vBand, 0.0, 1.0), 0.55);
    gl_FragColor = vec4(vec3(1.0), b * uDissSoft);
  }
`

// ---- Hover: wireframe grid revealed around a fading trail of cursor hits ----
export const TRAIL_N = 28

export const wireVertex = /* glsl */ `
  attribute vec3 aBary;
  uniform vec3 uPointer;
  uniform float uRadius;
  uniform float uAmp;
  uniform float uBulge;
  uniform float uActive;
  varying vec3 vBary;
  varying vec3 vWpos;
  void main() {
    vBary = aBary;
    vec3 wpos = (modelMatrix * vec4(position, 1.0)).xyz;
    vWpos = wpos;
    float prox = 1.0 - smoothstep(0.0, uRadius, distance(wpos, uPointer));
    float lift = uAmp + uBulge * prox * prox * uActive;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * lift, 1.0);
  }
`

export const wireFragment = /* glsl */ `
  precision highp float;
  #define TRAIL_N ${TRAIL_N}
  uniform float uRadius;
  uniform float uWobble;
  uniform vec3 uTrail[TRAIL_N];
  uniform float uTrailStr[TRAIL_N];
  uniform float uDissFront;
  varying vec3 vBary;
  varying vec3 vWpos;
  void main() {
    if (vWpos.y < uDissFront) discard;
    float w = sin(vWpos.x * 9.0 + vWpos.y * 4.0)
            + sin(vWpos.y * 7.0 - vWpos.z * 5.0) * 0.7
            + sin(vWpos.z * 13.0 + vWpos.x * 3.0) * 0.5
            + sin(vWpos.x * 23.0 - vWpos.y * 17.0) * 0.3;
    float warp = (w * 0.40) * uWobble;
    float aa = length(fwidth(vWpos)) * 1.5;
    float reveal = 0.0;
    for (int i = 0; i < TRAIL_N; i++) {
      float s = uTrailStr[i];
      if (s <= 0.001) continue;
      float dd = distance(vWpos, uTrail[i]) + warp;
      reveal = max(reveal, (1.0 - smoothstep(uRadius - aa, uRadius, dd)) * s);
    }
    if (reveal <= 0.01) discard;
    vec3 a = smoothstep(vec3(0.0), fwidth(vBary) * 0.75, vBary);
    float line = 1.0 - min(min(a.x, a.y), a.z);
    vec3 col = mix(vec3(0.016, 0.0, 0.208), vec3(0.55, 0.48, 1.0), line);    // ink #040035 fill, light purple grid lines
    gl_FragColor = vec4(col, mix(0.95, 1.0, line) * reveal);
  }
`

// ---- Tab image planes (desktop Act 2) ----
export const tabPlaneVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

// Seam wipe between tabs with a burning glow riding the seam
export const tabPlaneFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uAppear;
  uniform float uErode;
  uniform float uFlash;
  uniform float uEdge;
  uniform float uDerez;
  uniform float uDerezBand;
  uniform float uDerezCell;
  uniform float uShineW;
  uniform float uShineStr;
  uniform float uShineBlur;
  uniform float uShineWarm;
  varying vec2 vUv;

  float bayer2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
  float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }

  void main() {
    vec4 tex = texture2D(uTex, vUv);
    // Theme: turn the images' yellow props into The Code Registry purple (#5338FA), keeping their shading
    float texYel = smoothstep(0.12, 0.4, min(tex.r, tex.g) - tex.b);
    tex.rgb = mix(tex.rgb, vec3(0.33, 0.22, 0.98) * (0.3 + 0.95 * max(tex.r, tex.g)), texYel);
    if (tex.a < 0.02) discard;
    float f   = uErode > 0.0001 ? uErode : uAppear;   // seam position
    float dir = uErode > 0.0001 ? 1.0 : -1.0;         // outgoing shows above the seam, incoming below
    float s   = (vUv.y - f) * dir;
    float dl  = abs(vUv.y - f);

    float crisp = smoothstep(-uEdge, uEdge, s);
    float fillv = clamp((s + uDerezBand) / (2.0 * uDerezBand), 0.0, 1.0);
    float dith  = step(bayer4(vUv * uDerezCell), fillv * 0.94);
    float mask  = mix(crisp, dith, clamp(uDerez, 0.0, 1.0));

    float d    = dl / max(uShineW, 0.001);
    float t    = clamp(1.0 - d, 0.0, 1.0);
    float bl   = clamp(uShineBlur, 0.0, 1.0);
    float core = pow(t, mix(5.0, 1.4, bl));
    float halo = pow(t, mix(2.2, 0.5, bl));
    float act  = clamp(uFlash, 0.0, 1.0) * uShineStr;
    vec3 burn  = (vec3(1.0, 0.97, 0.88) * core + vec3(0.55, 0.48, 1.0) * halo * (0.55 * uShineWarm)) * act;

    float outA = max(tex.a * mask, (core + halo * 0.5) * act);
    if (outA < 0.003) discard;
    gl_FragColor = vec4(tex.rgb + burn, outA);
  }
`

// Torch light beams: circle reveal growing from the torch tip
export const lightFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uReveal;
  uniform float uOpacity;
  uniform vec2 uOrigin;
  uniform float uAspect;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uTex, vUv);
    // Theme: turn the images' yellow props into The Code Registry purple (#5338FA), keeping their shading
    float tYel = smoothstep(0.12, 0.4, min(t.r, t.g) - t.b);
    t.rgb = mix(t.rgb, vec3(0.33, 0.22, 0.98) * (0.3 + 0.95 * max(t.r, t.g)), tYel);
    vec2 d = (vUv - uOrigin) * vec2(uAspect, 1.0);
    float m = 1.0 - smoothstep(uReveal, uReveal + 0.05, length(d));
    float a = t.a * m * uOpacity;
    if (a < 0.003) discard;
    gl_FragColor = vec4(t.rgb, a);
  }
`
