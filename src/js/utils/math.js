export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const lerp = (a, b, t) => a + (b - a) * t

// cubic smoothstep: progress of t between a and b, eased
export function smoothstep(a, b, t) {
  const n = clamp((t - a) / (b - a), 0, 1)
  return n * n * (3 - 2 * n)
}

// quintic smootherstep (the live site uses this for most scrubbed values)
export function smootherstep(a, b, t) {
  const n = clamp((t - a) / (b - a), 0, 1)
  return n * n * n * (n * (n * 6 - 15) + 10)
}

// Keyframes: [{ at, v }] → value at t, smoothstep-eased between keys
export function keyframe(keys, t) {
  if (t <= keys[0].at) return keys[0].v
  const last = keys[keys.length - 1]
  if (t >= last.at) return last.v
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]
    if (t >= a.at && t <= b.at) return lerp(a.v, b.v, smoothstep(a.at, b.at, t))
  }
  return last.v
}

// Same, for vector keys ([{ at, pos: [x,y,z] }]) into a THREE.Vector3
export function keyframeVec(keys, t, prop, out, tmpA, tmpB) {
  if (t <= keys[0].at) return out.fromArray(keys[0][prop])
  const last = keys[keys.length - 1]
  if (t >= last.at) return out.fromArray(last[prop])
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]
    if (t >= a.at && t <= b.at) {
      return out.copy(tmpA.fromArray(a[prop])).lerp(tmpB.fromArray(b[prop]), smoothstep(a.at, b.at, t))
    }
  }
  return out.fromArray(last[prop])
}
