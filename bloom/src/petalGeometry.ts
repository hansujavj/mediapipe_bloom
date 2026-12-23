import * as THREE from 'three'

export interface PetalGeometryOptions {
  /** Total petal width at broadest fanned edge */
  width: number
  /** Total petal length from base claw to ruffled rim */
  length: number
  /** Base thickness near the center claw (tapers smoothly toward edges) */
  thickness: number
  /** Transverse concavity cupping inward toward +Z */
  cupDepth: number
  /** Longitudinal arch curving gently inward toward +Z in the middle */
  archDepth: number
  /** Outward lip curl at the outer ruffled margin (-Z) */
  lipCurl: number
  /** Multi-frequency pleated ruffle wave amplitude along Z */
  ruffleAmp: number
  /** Primary ruffle wave frequency across petal width */
  ruffleFreq: number
  /** Scalloped lobe indentation amplitude along outer margin */
  scallopAmp: number
  /** Organic twist along petal length (radians) */
  twist: number
  /** Slight left/right asymmetry (-1..1) */
  asymmetry: number
  /** Phase offset for organic ruffle & scallop variation */
  phase: number
  /** Grid resolution across width (kept higher for crisp ruffles) */
  segU?: number
  /** Grid resolution along length */
  segV?: number
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Evaluates a point on the mid-surface of a broad, fanned, deeply ruffled
 * double-hibiscus / peony-rose style petal:
 * - Narrow base claw flaring generously wide like a pleated silk fan
 * - Multi-lobed scalloped outer margin (no pointy triangles, no rigid circle)
 * - Deep radial pleated waves creating bold light-and-shadow folds across every petal
 */
function sampleMidSurface(
  u: number,
  v: number,
  opts: PetalGeometryOptions,
  target: THREE.Vector3
): THREE.Vector3 {
  const absU = Math.abs(u)

  // Generous open-fan width profile: narrow claw (0.14) -> flares wide all the way to outer margin
  const flare = Math.pow(clamp(v, 0, 1), 0.72)
  const softCorner = 1.0 - 0.08 * Math.pow(smoothstep(0.86, 1.0, v), 2.0)
  // Slight organic crinkle along outer side margins
  const edgeCrinkle =
    1.0 + 0.045 * smoothstep(0.35, 1.0, v) * Math.sin(v * Math.PI * 3.5 + opts.phase)
  const widthFactor = (0.14 + 0.90 * flare) * softCorner * edgeCrinkle

  // Subtle left-right asymmetry for organic hand-grown variety
  const asymScale = 1 + opts.asymmetry * 0.09 * u * smoothstep(0.0, 0.85, v)
  const x = u * (opts.width * 0.5) * widthFactor * asymScale

  // Soft wide fan outer arc + multi-lobed scalloped silhouette along the outer edge
  const fanArc = 1.0 - 0.17 * Math.pow(absU, 2.5)
  const scallopWave =
    0.55 * Math.sin(u * Math.PI * (opts.ruffleFreq * 0.95) + opts.phase) +
    0.30 * Math.sin(u * Math.PI * (opts.ruffleFreq * 1.9) - opts.phase * 1.3) +
    0.15 * Math.cos(u * Math.PI * (opts.ruffleFreq * 2.9) + opts.phase * 0.7)
  const scallop = opts.scallopAmp * scallopWave * smoothstep(0.38, 1.0, v)

  const y = v * opts.length * (fanArc + scallop)

  // --- Sculpted 3D Pleats & Ruffles ---
  // 1) Deep radial crepe folds fanning from base outward to the frilled rim
  const pleatGrow = Math.pow(smoothstep(0.10, 1.0, v), 1.25)
  const pleatPrimary = Math.sin(u * Math.PI * opts.ruffleFreq + opts.phase) * 0.58
  const pleatSecondary =
    Math.sin(u * Math.PI * (opts.ruffleFreq * 2.15) - opts.phase * 1.25 + v * 1.6) * 0.30
  const pleatFrill =
    Math.sin(u * Math.PI * (opts.ruffleFreq * 3.35) + opts.phase * 0.85 - v * 2.2) *
    0.18 *
    smoothstep(0.55, 1.0, v)
  const ruffleZ = opts.ruffleAmp * pleatGrow * (pleatPrimary + pleatSecondary + pleatFrill)

  // 2) Gentle concave bowl cupping (+Z lifts left/right wings so inner layers nest organically)
  const cupProfile = Math.pow(absU, 1.6) * (0.24 + 0.76 * Math.sin(v * Math.PI * 0.9))
  const cupZ = opts.cupDepth * cupProfile

  // 3) Graceful arched belly rising from the claw
  const archZ = opts.archDepth * Math.sin(Math.pow(v, 0.82) * Math.PI) * (1.0 - 0.14 * absU * absU)

  // 4) Soft outward curl along the ruffled outer margin
  const lipStart = smoothstep(0.58, 1.0, v)
  const lipZ = -opts.lipCurl * Math.pow(lipStart, 1.6) * (0.65 + 0.35 * Math.cos(u * Math.PI * 0.5))

  // 5) Organic roll twist along petal length
  const twistAngle = opts.twist * smoothstep(0.0, 1.0, v)
  const cosT = Math.cos(twistAngle)
  const sinT = Math.sin(twistAngle)

  const localZ = cupZ + archZ + lipZ + ruffleZ
  const rx = x * cosT + localZ * sinT
  const rz = -x * sinT + localZ * cosT

  target.set(rx, y, rz)
  return target
}

/**
 * Generates a watertight, closed 3D ruffled fan petal BufferGeometry with
 * tapered real 3D thickness, softly rounded perimeter edges, and accurate UVs.
 */
export function createSculptedPetalGeometry(
  opts: PetalGeometryOptions
): THREE.BufferGeometry {
  const segU = opts.segU ?? 22
  const segV = opts.segV ?? 10
  const cols = segU + 1
  const rows = segV + 1
  const sideVertCount = cols * rows

  const totalVerts = sideVertCount * 2
  const positions = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)

  const p = new THREE.Vector3()
  const pu = new THREE.Vector3()
  const pv = new THREE.Vector3()
  const tanU = new THREE.Vector3()
  const tanV = new THREE.Vector3()
  const norm = new THREE.Vector3()
  const eps = 0.008

  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segV
    for (let iu = 0; iu < cols; iu++) {
      const uNorm = iu / segU
      const u = uNorm * 2 - 1
      const absU = Math.abs(u)

      sampleMidSurface(u, v, opts, p)
      sampleMidSurface(clamp(u + eps, -1, 1), v, opts, pu)
      sampleMidSurface(u, clamp(v + eps, 0, 1), opts, pv)

      tanU.subVectors(pu, p)
      tanV.subVectors(pv, p)
      norm.crossVectors(tanU, tanV)
      if (norm.lengthSq() < 1e-10) {
        norm.set(0, 0, 1)
      } else {
        norm.normalize()
      }

      // Smooth rounded thickness taper: slightly plump near base, delicate crepe-thin ruffled edge
      const baseTaper = 1.0 - 0.58 * Math.pow(v, 0.8)
      const sideRound = Math.sqrt(clamp(1.0 - Math.pow(absU, 5.0), 0.02, 1.0))
      const tipRound = Math.sqrt(clamp(1.0 - Math.pow(v, 7.0), 0.02, 1.0))
      const baseRound = Math.sqrt(clamp(v / 0.1 + 0.1, 0.1, 1.0))
      const halfThick = opts.thickness * 0.5 * baseTaper * sideRound * tipRound * baseRound

      const fIdx = iv * cols + iu
      positions[fIdx * 3] = p.x + norm.x * halfThick
      positions[fIdx * 3 + 1] = p.y + norm.y * halfThick
      positions[fIdx * 3 + 2] = p.z + norm.z * halfThick
      uvs[fIdx * 2] = uNorm
      uvs[fIdx * 2 + 1] = v

      const bIdx = sideVertCount + fIdx
      positions[bIdx * 3] = p.x - norm.x * halfThick
      positions[bIdx * 3 + 1] = p.y - norm.y * halfThick
      positions[bIdx * 3 + 2] = p.z - norm.z * halfThick
      uvs[bIdx * 2] = uNorm
      uvs[bIdx * 2 + 1] = v
    }
  }

  const indices: number[] = []

  // Front face triangles (CCW facing +Z)
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu
      const b = a + 1
      const c = a + cols
      const d = c + 1
      indices.push(a, b, d, a, d, c)
    }
  }

  // Back face triangles (reversed winding facing -Z)
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = sideVertCount + iv * cols + iu
      const b = a + 1
      const c = a + cols
      const d = c + 1
      indices.push(a, d, b, a, c, d)
    }
  }

  // Stitch rounded outer perimeter
  for (let iv = 0; iv < segV; iv++) {
    const f0 = iv * cols
    const f1 = (iv + 1) * cols
    const b0 = sideVertCount + f0
    const b1 = sideVertCount + f1
    indices.push(f0, f1, b1, f0, b1, b0)
  }

  for (let iv = 0; iv < segV; iv++) {
    const f0 = iv * cols + segU
    const f1 = (iv + 1) * cols + segU
    const b0 = sideVertCount + f0
    const b1 = sideVertCount + f1
    indices.push(f0, b1, f1, f0, b0, b1)
  }

  for (let iu = 0; iu < segU; iu++) {
    const f0 = segV * cols + iu
    const f1 = f0 + 1
    const b0 = sideVertCount + f0
    const b1 = sideVertCount + f1
    indices.push(f0, b1, b0, f0, f1, b1)
  }

  for (let iu = 0; iu < segU; iu++) {
    const f0 = iu
    const f1 = iu + 1
    const b0 = sideVertCount + f0
    const b1 = sideVertCount + f1
    indices.push(f0, b0, b1, f0, b1, f1)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}
