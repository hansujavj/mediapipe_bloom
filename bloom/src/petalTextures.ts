import * as THREE from 'three'

export interface PetalTextureSet {
  albedoMap: THREE.CanvasTexture
  emissiveMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Creates a variegated ruffled petal texture set inspired by double-hibiscus / peony petals:
 * - albedoMap: rich pink/rose interior with fanning crepe striations brushing organically into
 *   a creamy blush-white feathered ruffled border along the outer rim & upper side edges
 * - emissiveMap: dark interior so shadows inside pleated folds stay deep & crisp, with a
 *   delicate luminous pink-white glow hugging the ruffled outer edge
 * - roughnessMap: soft velvety creases & slightly silkier upper ruffled edge
 */
export function createPetalTextureSet(
  baseHex: number,
  midHex: number,
  tipHex: number,
  rimHex: number,
  seed = 0
): PetalTextureSet {
  const size = 256

  const albedoCanvas = document.createElement('canvas')
  albedoCanvas.width = size
  albedoCanvas.height = size
  const albedoCtx = albedoCanvas.getContext('2d')!
  const albedoData = albedoCtx.createImageData(size, size)

  const emissiveCanvas = document.createElement('canvas')
  emissiveCanvas.width = size
  emissiveCanvas.height = size
  const emissiveCtx = emissiveCanvas.getContext('2d')!
  const emissiveData = emissiveCtx.createImageData(size, size)

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = size
  roughCanvas.height = size
  const roughCtx = roughCanvas.getContext('2d')!
  const roughData = roughCtx.createImageData(size, size)

  const base = hexToRgb(baseHex)
  const mid = hexToRgb(midHex)
  const tip = hexToRgb(tipHex) // creamy blush-white variegated border
  const rim = hexToRgb(rimHex) // delicate luminous edge glow

  for (let py = 0; py < size; py++) {
    const v = 1 - py / (size - 1) // 0 = base claw, 1 = ruffled outer edge

    for (let px = 0; px < size; px++) {
      const uNorm = px / (size - 1)
      const u = uNorm * 2 - 1 // -1..1
      const absU = Math.abs(u)
      const idx = (py * size + px) * 4

      // Fanning angle from base claw for natural brushed watercolor streaks
      const fanAngle = Math.atan2(u * 0.92, v + 0.22)
      const streakBroad = Math.sin(fanAngle * 14 + seed * 4.1) * 0.5 + 0.5
      const streakFine = Math.sin(fanAngle * 36 - seed * 2.7) * 0.5 + 0.5
      const streakMicro = Math.sin(fanAngle * 68 + seed * 1.3) * 0.5 + 0.5
      const brushVar = streakBroad * 0.52 + streakFine * 0.34 + streakMicro * 0.14

      // Rich pink interior base -> vibrant blush-rose mid-body
      const tMid = smoothstep(0.0, 0.52, v)
      let r = lerp(base[0], mid[0], tMid)
      let g = lerp(base[1], mid[1], tMid)
      let b = lerp(base[2], mid[2], tMid)

      // Delicate radiating crepe-petal streaks inside the pink body
      const streakMask = smoothstep(0.05, 0.35, v) * (1 - smoothstep(0.86, 1.0, v))
      const veinMul = 1 + (brushVar - 0.5) * 0.16 * streakMask
      const baseDepth = 0.58 + 0.42 * smoothstep(0.0, 0.34, v)
      r *= baseDepth * veinMul
      g *= baseDepth * veinMul
      b *= baseDepth * veinMul

      // --- Iconic feathered variegated creamy-white border around ruffled edges ---
      const borderShift = (brushVar - 0.5) * 0.16
      const topBorder = smoothstep(0.68 + borderShift, 0.90 + borderShift * 0.4, v)
      const sideBorder =
        smoothstep(0.76 + borderShift * 0.6, 0.96, absU) *
        smoothstep(0.14, 0.45, v)
      const varBorder = clamp01(Math.max(topBorder, sideBorder * 0.92))

      // Subtle warm peach-blush bleed right inside the transition zone
      const bleedMask = varBorder * (1 - varBorder) * 4
      r = lerp(r, tip[0], varBorder) + bleedMask * 6
      g = lerp(g, tip[1], varBorder) + bleedMask * 2
      b = lerp(b, tip[2], varBorder) + bleedMask * 3

      albedoData.data[idx] = clamp01(r / 255) * 255
      albedoData.data[idx + 1] = clamp01(g / 255) * 255
      albedoData.data[idx + 2] = clamp01(b / 255) * 255
      albedoData.data[idx + 3] = 255

      // --- Delicate luminous border ONLY along the very outer frilled rim ---
      const outerTipRim = smoothstep(0.88, 0.996, v)
      const outerSideRim = smoothstep(0.90, 0.996, absU) * smoothstep(0.18, 0.52, v)
      const outerSpark = smoothstep(0.955, 1.0, Math.max(v, absU * smoothstep(0.22, 0.55, v)))
      const rimGlow = clamp01(Math.max(outerTipRim, outerSideRim * 0.85) * 0.72 + outerSpark * 0.42)

      emissiveData.data[idx] = rim[0] * rimGlow
      emissiveData.data[idx + 1] = rim[1] * rimGlow
      emissiveData.data[idx + 2] = rim[2] * rimGlow
      emissiveData.data[idx + 3] = 255

      // --- Velvety creases (0.76) -> silky luminous ruffled edge (0.38) ---
      const rough = lerp(0.76, 0.38, smoothstep(0.25, 0.95, v)) * (0.94 + 0.1 * streakFine)
      const roughByte = Math.round(clamp01(rough) * 255)
      roughData.data[idx] = roughByte
      roughData.data[idx + 1] = roughByte
      roughData.data[idx + 2] = roughByte
      roughData.data[idx + 3] = 255
    }
  }

  albedoCtx.putImageData(albedoData, 0, 0)
  emissiveCtx.putImageData(emissiveData, 0, 0)
  roughCtx.putImageData(roughData, 0, 0)

  const albedoMap = new THREE.CanvasTexture(albedoCanvas)
  albedoMap.colorSpace = THREE.SRGBColorSpace
  albedoMap.anisotropy = 4

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas)
  emissiveMap.colorSpace = THREE.SRGBColorSpace

  const roughnessMap = new THREE.CanvasTexture(roughCanvas)

  return { albedoMap, emissiveMap, roughnessMap }
}
