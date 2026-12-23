import * as THREE from 'three'
import { createSculptedPetalGeometry } from './petalGeometry'
import { createPetalTextureSet } from './petalTextures'
import {
  auraFragmentShader,
  auraVertexShader,
  particleFragmentShader,
  particleVertexShader
} from './shaders'

interface PetalState {
  mesh: THREE.Mesh
  layerNorm: number
  angle: number
  // Resting rose placement (relative to flower anchor)
  baseRadius: number
  baseZ: number
  baseTilt: number
  baseYaw: number
  // Initial bloom animation timing
  bloomDelay: number
  bloomDuration: number
  // Individual physics state (world space)
  pos: THREE.Vector3
  vel: THREE.Vector3
  quat: THREE.Quaternion
  targetPos: THREE.Vector3
  targetQuat: THREE.Quaternion
  // Dynamic scatter cloud state
  scatterOffset: THREE.Vector3
  scatterBaseQuat: THREE.Quaternion
  tumbleAxis: THREE.Vector3
  tumbleSpeed: number
  driftPhase: number
  driftAmp: number
  driftFreq: number
  // Fast organic responsiveness
  assembly: number
  stiffness: number
  damping: number
  flowWeight: number
  swirlSign: number
  baseScale: number
  seed: number
}

interface AmbientPetal {
  mesh: THREE.Mesh
  pos: THREE.Vector3
  vel: THREE.Vector3
  rotAxis: THREE.Vector3
  rotSpeed: number
  driftPhase: number
  driftSpeed: number
}

interface LayerSpec {
  count: number
  baseRadius: number
  radiusSpan: number
  length: number
  width: number
  thickness: number
  tiltDeg: number
  tiltJitter: number
  baseZ: number
  zSpan: number
  cupDepth: number
  archDepth: number
  lipCurl: number
  ruffleAmp: number
  ruffleFreq: number
  yawDeg: number
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Dreamy variegated pink palette inspired by the ruffled double-flower reference:
// lush raspberry/rose/blush/pastel pink interior brushed into creamy blush-white frilled edges
const LAYER_PALETTES = [
  // Layer 0 — rich romantic rose-pink inner ruffles
  {
    variants: [
      { base: 0x9b1f52, mid: 0xd9437d, tip: 0xffdfe8, rim: 0xfff0f5, sheen: 0xffcce0 },
      { base: 0xa6265c, mid: 0xe04f88, tip: 0xffe4df, rim: 0xfff2ee, sheen: 0xffd2d6 },
      { base: 0x922458, mid: 0xcf4686, tip: 0xfadbf0, rim: 0xfdeeff, sheen: 0xf0c6fa }
    ]
  },
  // Layer 1 — lush rose-blush & soft peach-cream ruffled borders
  {
    variants: [
      { base: 0xb02c60, mid: 0xe4578c, tip: 0xffe6ee, rim: 0xfff4f8, sheen: 0xffd6e6 },
      { base: 0xb8365c, mid: 0xe66284, tip: 0xffe8de, rim: 0xfff5ec, sheen: 0xffdcda },
      { base: 0xa4346c, mid: 0xd95a9a, tip: 0xfbe2f4, rim: 0xfeebff, sheen: 0xf0ccff }
    ]
  },
  // Layer 2 — velvety rose-pink, blush pink & creamy pearl edges
  {
    variants: [
      { base: 0xbf3d70, mid: 0xea6d9c, tip: 0xffecf2, rim: 0xfff6fa, sheen: 0xffdeec },
      { base: 0xc4486e, mid: 0xec7894, tip: 0xffede4, rim: 0xfff7f0, sheen: 0xffe4de },
      { base: 0xb04882, mid: 0xdf6da8, tip: 0xfce6f6, rim: 0xfef2ff, sheen: 0xf2d4ff }
    ]
  },
  // Layer 3 — airy pastel rose & soft peach-pink outer ruffles
  {
    variants: [
      { base: 0xc84e7e, mid: 0xee82ab, tip: 0xfff0f5, rim: 0xfff8fb, sheen: 0xffe6f0 },
      { base: 0xcc5678, mid: 0xf08ca4, tip: 0xfff2e8, rim: 0xfff8f2, sheen: 0xffebe4 },
      { base: 0xbb568e, mid: 0xe480b8, tip: 0xfdebf8, rim: 0xfef5ff, sheen: 0xf4dcff }
    ]
  },
  // Layer 4 — broad splayed rosy-pink fan petals with bright creamy pearl edges
  {
    variants: [
      { base: 0xc24878, mid: 0xea7ba6, tip: 0xfff3f0, rim: 0xfffaf6, sheen: 0xffeef4 },
      { base: 0xc8527a, mid: 0xee86a4, tip: 0xfff4ea, rim: 0xfffaf2, sheen: 0xfff0ea },
      { base: 0xb44e86, mid: 0xdf7cb4, tip: 0xfef0fa, rim: 0xfff7ff, sheen: 0xf6e2ff }
    ]
  }
]

// 5 organic ruffled overlapping layers = 8 + 10 + 12 + 12 + 14 = 56 ruffled fan petals
const LAYER_SPECS: LayerSpec[] = [
  {
    count: 8,
    baseRadius: 0.08,
    radiusSpan: 0.06,
    length: 0.68,
    width: 0.72,
    thickness: 0.026,
    tiltDeg: 58,
    tiltJitter: 10.0,
    baseZ: 0.42,
    zSpan: 0.12,
    cupDepth: 0.22,
    archDepth: 0.16,
    lipCurl: 0.16,
    ruffleAmp: 0.16,
    ruffleFreq: 3.0,
    yawDeg: 28
  },
  {
    count: 10,
    baseRadius: 0.22,
    radiusSpan: 0.09,
    length: 0.96,
    width: 1.02,
    thickness: 0.030,
    tiltDeg: 46,
    tiltJitter: 9.5,
    baseZ: 0.24,
    zSpan: 0.12,
    cupDepth: 0.24,
    archDepth: 0.18,
    lipCurl: 0.22,
    ruffleAmp: 0.20,
    ruffleFreq: 3.2,
    yawDeg: 24
  },
  {
    count: 12,
    baseRadius: 0.36,
    radiusSpan: 0.10,
    length: 1.24,
    width: 1.34,
    thickness: 0.034,
    tiltDeg: 33,
    tiltJitter: 9.0,
    baseZ: 0.06,
    zSpan: 0.12,
    cupDepth: 0.22,
    archDepth: 0.18,
    lipCurl: 0.24,
    ruffleAmp: 0.22,
    ruffleFreq: 3.4,
    yawDeg: 18
  },
  {
    count: 12,
    baseRadius: 0.50,
    radiusSpan: 0.12,
    length: 1.54,
    width: 1.66,
    thickness: 0.036,
    tiltDeg: 21,
    tiltJitter: 8.5,
    baseZ: -0.12,
    zSpan: 0.12,
    cupDepth: 0.18,
    archDepth: 0.16,
    lipCurl: 0.26,
    ruffleAmp: 0.23,
    ruffleFreq: 3.5,
    yawDeg: 14
  },
  {
    count: 14,
    baseRadius: 0.64,
    radiusSpan: 0.14,
    length: 1.82,
    width: 1.92,
    thickness: 0.038,
    tiltDeg: 9,
    tiltJitter: 8.0,
    baseZ: -0.30,
    zSpan: 0.12,
    cupDepth: 0.14,
    archDepth: 0.14,
    lipCurl: 0.24,
    ruffleAmp: 0.22,
    ruffleFreq: 3.6,
    yawDeg: 11
  }
]

const DEG2RAD = Math.PI / 180
const GOLDEN_ANGLE = 2.399963229728653

export class DreamyRose {
  public readonly group = new THREE.Group()
  public readonly petalCount: number

  private readonly petals: PetalState[] = []
  private readonly petalMaterials: THREE.MeshPhysicalMaterial[] = []
  private readonly ambientPetals: AmbientPetal[] = []
  private readonly anchor = new THREE.Vector3(0, 0, 0)
  private readonly auraMesh: THREE.Mesh
  private readonly auraMat: THREE.ShaderMaterial
  private readonly heartGlowMesh: THREE.Mesh
  private readonly heartGlowMat: THREE.ShaderMaterial
  private readonly particles: THREE.Points
  private readonly particleMat: THREE.ShaderMaterial
  private readonly particleBasePositions: Float32Array
  private readonly particlePhases: Float32Array
  private readonly particleCurrentPositions: Float32Array

  // Reusable math temporaries
  private readonly tmpQ1 = new THREE.Quaternion()
  private readonly tmpQ2 = new THREE.Quaternion()
  private readonly tmpQ3 = new THREE.Quaternion()
  private readonly tmpAxisX = new THREE.Vector3(1, 0, 0)
  private readonly tmpAxisY = new THREE.Vector3(0, 1, 0)
  private readonly tmpAxisZ = new THREE.Vector3(0, 0, 1)
  private readonly tmpDesired = new THREE.Vector3()
  private readonly tmpSwirl = new THREE.Vector3()
  private readonly tmpTumbleQ = new THREE.Quaternion()

  private flowerRotation = 0
  private meanAssembly = 1
  private elapsed = 0

  constructor(scene: THREE.Scene) {
    const rand = mulberry32(20261223)
    scene.add(this.group)

    // --- Subtle atmospheric rose-violet aura behind the flower ---
    this.auraMat = new THREE.ShaderMaterial({
      vertexShader: auraVertexShader,
      fragmentShader: auraFragmentShader,
      uniforms: {
        uColorInner: { value: new THREE.Color(0xc95a94) },
        uColorOuter: { value: new THREE.Color(0x462075) },
        uIntensity: { value: 0.24 },
        uTime: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    this.auraMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.4), this.auraMat)
    this.auraMesh.position.set(0, 0, -1.0)
    scene.add(this.auraMesh)

    // --- Subtle warm peach-gold heart peeking inside the ruffled inner petals ---
    this.heartGlowMat = new THREE.ShaderMaterial({
      vertexShader: auraVertexShader,
      fragmentShader: auraFragmentShader,
      uniforms: {
        uColorInner: { value: new THREE.Color(0xffdca6) },
        uColorOuter: { value: new THREE.Color(0xd85886) },
        uIntensity: { value: 0.26 },
        uTime: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    this.heartGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), this.heartGlowMat)
    this.heartGlowMesh.position.set(0, 0, 0.32)
    scene.add(this.heartGlowMesh)

    // --- Build 56 ruffled fan 3D petals sharing 15 silky PBR materials ---
    let totalPetals = 0
    let runningAngleOffset = 0

    for (let layerIdx = 0; layerIdx < LAYER_SPECS.length; layerIdx++) {
      const spec = LAYER_SPECS[layerIdx]
      const palette = LAYER_PALETTES[layerIdx]
      const layerNorm = layerIdx / (LAYER_SPECS.length - 1)

      // 3 shared variegated silky PBR materials per layer
      const layerMaterials = palette.variants.map((v, vIdx) => {
        const tex = createPetalTextureSet(v.base, v.mid, v.tip, v.rim, layerIdx * 1.7 + vIdx * 2.3)
        const mat = new THREE.MeshPhysicalMaterial({
          map: tex.albedoMap,
          roughnessMap: tex.roughnessMap,
          roughness: 0.92,
          metalness: 0.02,
          sheen: 0.72,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(v.sheen),
          emissive: new THREE.Color(v.rim),
          emissiveMap: tex.emissiveMap,
          emissiveIntensity: 0.58,
          side: THREE.DoubleSide,
          shadowSide: THREE.DoubleSide
        })
        this.petalMaterials.push(mat)
        return mat
      })

      // 3 distinct ruffled geometry variants per layer so folds never look stamped identically
      const geometries = [0, 1, 2].map((vIdx) =>
        createSculptedPetalGeometry({
          width: spec.width * (0.94 + vIdx * 0.07),
          length: spec.length * (0.95 + (vIdx % 2) * 0.09),
          thickness: spec.thickness,
          cupDepth: spec.cupDepth * (0.9 + vIdx * 0.12),
          archDepth: spec.archDepth,
          lipCurl: spec.lipCurl * (0.85 + vIdx * 0.15),
          ruffleAmp: spec.ruffleAmp * (0.88 + vIdx * 0.16),
          ruffleFreq: spec.ruffleFreq + (vIdx - 1) * 0.35,
          scallopAmp: 0.068 + vIdx * 0.014,
          twist: (vIdx - 1) * 0.18 + (layerIdx < 2 ? 0.14 : 0.04),
          asymmetry: (vIdx - 1) * 0.42,
          phase: layerIdx * 2.1 + vIdx * 2.4,
          segU: layerIdx >= 3 ? 22 : 18,
          segV: layerIdx >= 3 ? 10 : 8
        })
      )

      for (let i = 0; i < spec.count; i++) {
        const seed = rand()
        const frac = i / spec.count

        // Organic alternating reach so splayed outer scalloped fans break out naturally
        const jitter = (rand() - 0.5) * (0.42 / spec.count) * Math.PI * 2
        const angle = runningAngleOffset + frac * Math.PI * 2 + jitter
        const altReach = (i % 2 === 0 ? 0.11 : -0.08) * (0.4 + layerNorm * 0.9)

        const baseRadius =
          spec.baseRadius + frac * spec.radiusSpan + altReach + (rand() - 0.5) * 0.06
        const baseZ = spec.baseZ + frac * spec.zSpan + (rand() - 0.5) * 0.04
        const baseTilt = (spec.tiltDeg + (rand() - 0.5) * spec.tiltJitter * 2) * DEG2RAD
        const baseYaw = (spec.yawDeg + (rand() - 0.5) * 18.0) * DEG2RAD

        const material = layerMaterials[(i + layerIdx) % layerMaterials.length]
        const geometry = geometries[(i + layerIdx) % geometries.length]

        const mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = true
        mesh.receiveShadow = true

        // Wide swirling 3D scatter cloud destinations
        const scatterAngle = angle + (rand() - 0.5) * 1.05 + (layerIdx - 2) * 0.22
        const scatterRad = 2.6 + layerNorm * 2.0 + rand() * 2.2
        const scatterOffset = new THREE.Vector3(
          Math.cos(scatterAngle) * scatterRad * 1.28,
          Math.sin(scatterAngle) * scatterRad * 0.84,
          (rand() - 0.45) * 2.4
        )

        const scatterBaseQuat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            (rand() - 0.5) * Math.PI * 1.2,
            (rand() - 0.5) * Math.PI * 1.2,
            rand() * Math.PI * 2
          )
        )

        const tumbleAxis = new THREE.Vector3(
          rand() - 0.5,
          rand() - 0.5,
          rand() - 0.5
        ).normalize()

        // Snappy cascading initial bloom (~1.5s total, inner bud first)
        const bloomDelay = layerIdx * 0.14 + frac * 0.10
        const bloomDuration = 0.68 + layerNorm * 0.26

        const petal: PetalState = {
          mesh,
          layerNorm,
          angle,
          baseRadius,
          baseZ,
          baseTilt,
          baseYaw,
          bloomDelay,
          bloomDuration,
          pos: new THREE.Vector3(0, 0, baseZ),
          vel: new THREE.Vector3(),
          quat: new THREE.Quaternion(),
          targetPos: new THREE.Vector3(),
          targetQuat: new THREE.Quaternion(),
          scatterOffset,
          scatterBaseQuat,
          tumbleAxis,
          tumbleSpeed: 0.45 + rand() * 0.65,
          driftPhase: rand() * Math.PI * 2,
          driftAmp: 0.14 + rand() * 0.22,
          driftFreq: 0.65 + rand() * 0.65,
          assembly: 1,
          // Fast, responsive, critically-damped silk springs
          stiffness: 82 + (1 - layerNorm) * 44 + (rand() - 0.5) * 14,
          damping: 12.6 + (1 - layerNorm) * 2.6 + (rand() - 0.5) * 1.2,
          flowWeight: 0.72 + layerNorm * 0.68 + rand() * 0.28,
          swirlSign: layerIdx % 2 === 0 ? 1 : -1,
          baseScale: 0.96 + rand() * 0.08,
          seed
        }

        mesh.scale.setScalar(0.001)
        this.group.add(mesh)
        this.petals.push(petal)
        totalPetals++
      }

      runningAngleOffset += GOLDEN_ANGLE
    }

    this.petalCount = totalPetals

    // --- Twinkling ambient stardust particles (lightweight 130 points) ---
    const dustCount = 130
    this.particleBasePositions = new Float32Array(dustCount * 3)
    this.particleCurrentPositions = new Float32Array(dustCount * 3)
    this.particlePhases = new Float32Array(dustCount)
    const particleSizes = new Float32Array(dustCount)
    const particleColors = new Float32Array(dustCount * 3)

    const dustPalette = [
      new THREE.Color(0xffb4d8),
      new THREE.Color(0xffeaf4),
      new THREE.Color(0xd2b8ff),
      new THREE.Color(0xffcce2)
    ]

    for (let i = 0; i < dustCount; i++) {
      const a = rand() * Math.PI * 2
      const r = 1.6 + Math.pow(rand(), 0.72) * 6.2
      const x = Math.cos(a) * r * 1.32
      const y = Math.sin(a) * r * 0.9
      const z = -1.8 + rand() * 3.6

      this.particleBasePositions[i * 3] = x
      this.particleBasePositions[i * 3 + 1] = y
      this.particleBasePositions[i * 3 + 2] = z

      this.particleCurrentPositions[i * 3] = x
      this.particleCurrentPositions[i * 3 + 1] = y
      this.particleCurrentPositions[i * 3 + 2] = z

      this.particlePhases[i] = rand()
      particleSizes[i] = 1.8 + Math.pow(rand(), 2.2) * 4.2

      const col = dustPalette[Math.floor(rand() * dustPalette.length)]
      particleColors[i * 3] = col.r
      particleColors[i * 3 + 1] = col.g
      particleColors[i * 3 + 2] = col.b
    }

    const particleGeo = new THREE.BufferGeometry()
    particleGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particleCurrentPositions, 3)
    )
    particleGeo.setAttribute('aSize', new THREE.BufferAttribute(particleSizes, 1))
    particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.particlePhases, 1))
    particleGeo.setAttribute('aColor', new THREE.BufferAttribute(particleColors, 3))

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 1.5) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })

    this.particles = new THREE.Points(particleGeo, this.particleMat)
    scene.add(this.particles)

    // --- Distant tiny drifting pink mini-petals (12 lightweight ruffled fans) ---
    const miniGeo = createSculptedPetalGeometry({
      width: 0.42,
      length: 0.38,
      thickness: 0.015,
      cupDepth: 0.07,
      archDepth: 0.05,
      lipCurl: 0.06,
      ruffleAmp: 0.06,
      ruffleFreq: 2.8,
      scallopAmp: 0.05,
      twist: 0.08,
      asymmetry: 0.25,
      phase: 0.6,
      segU: 12,
      segV: 6
    })

    const miniTexPink = createPetalTextureSet(0xb03064, 0xe86498, 0xffeef2, 0xfff8fb, 0.4)
    const miniTexLav = createPetalTextureSet(0x94489c, 0xd87cd0, 0xfeecfa, 0xfff6ff, 1.8)
    const miniMats = [
      new THREE.MeshStandardMaterial({
        map: miniTexPink.albedoMap,
        emissive: new THREE.Color(0xffd0e6),
        emissiveMap: miniTexPink.emissiveMap,
        emissiveIntensity: 0.55,
        roughness: 0.6,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide
      }),
      new THREE.MeshStandardMaterial({
        map: miniTexLav.albedoMap,
        emissive: new THREE.Color(0xead2ff),
        emissiveMap: miniTexLav.emissiveMap,
        emissiveIntensity: 0.55,
        roughness: 0.6,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide
      })
    ]

    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(miniGeo, miniMats[i % miniMats.length])
      const a = rand() * Math.PI * 2
      const r = 3.6 + rand() * 4.2
      const pos = new THREE.Vector3(
        Math.cos(a) * r * 1.32,
        Math.sin(a) * r * 0.9,
        -1.5 + rand() * 2.2
      )
      mesh.position.copy(pos)
      mesh.scale.setScalar(0.55 + rand() * 0.55)
      scene.add(mesh)

      this.ambientPetals.push({
        mesh,
        pos,
        vel: new THREE.Vector3((rand() - 0.5) * 0.16, -0.06 - rand() * 0.08, 0),
        rotAxis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
        rotSpeed: 0.35 + rand() * 0.55,
        driftPhase: rand() * Math.PI * 2,
        driftSpeed: 0.5 + rand() * 0.5
      })
    }
  }

  public getAssembly(): number {
    return this.meanAssembly
  }

  public getAnchor(): THREE.Vector3 {
    return this.anchor
  }

  public setPixelRatio(ratio: number): void {
    this.particleMat.uniforms.uPixelRatio.value = ratio
  }

  public update(
    dt: number,
    targetAnchorX: number,
    targetAnchorY: number,
    targetAssembly: number,
    handVelX: number,
    handVelY: number
  ): void {
    const safeDt = Math.min(dt, 0.05)
    this.elapsed += safeDt
    const t = this.elapsed

    // Crisp, immediate anchor response to hand movement
    const anchorLerp = 1 - Math.exp(-14.5 * safeDt)
    this.anchor.x += (targetAnchorX - this.anchor.x) * anchorLerp
    this.anchor.y += (targetAnchorY - this.anchor.y) * anchorLerp

    // Gentle living rotation of the formed rose
    this.flowerRotation += safeDt * (0.045 + 0.03 * this.meanAssembly)

    let assemblySum = 0

    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i]

      // 1) Fast cascading initial bloom (inner bud opens first)
      const rawBloom = THREE.MathUtils.clamp((t - p.bloomDelay) / p.bloomDuration, 0, 1)
      const bloomEase = 1 - Math.pow(1 - rawBloom, 3.5)

      // 2) Fast immediate per-petal assembly/scatter transition:
      //    Assembling -> inner layers snap in first; Scattering -> outer layers burst out first
      const isAssembling = targetAssembly > p.assembly
      const speedFactor = isAssembling
        ? 8.0 + (1 - p.layerNorm) * 4.0
        : 7.2 + p.layerNorm * 3.8
      const assemblyLerp = 1 - Math.exp(-speedFactor * safeDt)
      p.assembly += (targetAssembly - p.assembly) * assemblyLerp
      assemblySum += p.assembly

      const a = THREE.MathUtils.smoothstep(p.assembly, 0.0, 1.0)

      // 3) Assembled rose pose (tightly layered rounded petals casting real shadows)
      const rotAngle = p.angle + this.flowerRotation
      const breathe = Math.sin(t * 1.3 - p.layerNorm * 1.4 + p.seed * 2.0) * 0.018
      const unfoldTiltOffset = (1 - bloomEase) * (0.42 - p.layerNorm * 0.12)
      const arrivalSwirl = (1 - a) * 0.72 * p.swirlSign
      const activeAngle = rotAngle + arrivalSwirl

      const assembledR = p.baseRadius * (0.5 + 0.5 * bloomEase) + breathe * (0.4 + p.layerNorm)
      const assembledZ = p.baseZ + Math.sin(t * 0.95 + p.seed * 6.0) * 0.012 * a

      const ax = this.anchor.x + Math.cos(activeAngle) * assembledR
      const ay = this.anchor.y + Math.sin(activeAngle) * assembledR

      const tilt = p.baseTilt + unfoldTiltOffset - breathe * 1.1
      this.tmpQ1.setFromAxisAngle(this.tmpAxisZ, activeAngle - Math.PI * 0.5)
      this.tmpQ2.setFromAxisAngle(this.tmpAxisX, tilt)
      this.tmpQ3.setFromAxisAngle(this.tmpAxisY, p.baseYaw + (1 - bloomEase) * 0.12)
      const assembledQuat = this.tmpQ1.multiply(this.tmpQ2).multiply(this.tmpQ3)

      // 4) Scattered floating cloud pose
      const driftX = Math.sin(t * p.driftFreq + p.driftPhase) * p.driftAmp
      const driftY = Math.cos(t * p.driftFreq * 0.85 + p.driftPhase * 1.3) * p.driftAmp
      const driftZ = Math.sin(t * p.driftFreq * 0.6 + p.seed * 5.0) * (p.driftAmp * 0.8)

      const sx = this.anchor.x * 0.65 + p.scatterOffset.x + driftX
      const sy = this.anchor.y * 0.65 + p.scatterOffset.y + driftY
      const sz = p.scatterOffset.z + driftZ

      p.targetPos.set(
        THREE.MathUtils.lerp(sx, ax, a),
        THREE.MathUtils.lerp(sy, ay, a),
        THREE.MathUtils.lerp(sz, assembledZ, a)
      )

      // 5) Fast critically-damped spring physics + fluid vortex swirl + hand breeze
      this.tmpDesired.subVectors(p.targetPos, p.pos)
      const dist = this.tmpDesired.length()

      const transitionEnergy = Math.abs(targetAssembly - p.assembly)
      if (transitionEnergy > 0.03 && dist > 0.05) {
        this.tmpSwirl
          .set(-this.tmpDesired.y, this.tmpDesired.x, 0)
          .normalize()
          .multiplyScalar(
            transitionEnergy * (isAssembling ? 6.2 : 4.8) * p.swirlSign * (0.6 + p.layerNorm * 0.5)
          )
        p.vel.addScaledVector(this.tmpSwirl, safeDt)
      }

      p.vel.addScaledVector(this.tmpDesired, p.stiffness * safeDt)

      const handFlowScale = p.flowWeight * (isAssembling ? 1.1 : 1.45) * (1.2 - a * 0.55)
      p.vel.x += handVelX * handFlowScale * safeDt * 2.4
      p.vel.y += handVelY * handFlowScale * safeDt * 2.4

      p.vel.multiplyScalar(Math.exp(-p.damping * safeDt))
      p.pos.addScaledVector(p.vel, safeDt)
      p.mesh.position.copy(p.pos)

      // 6) Fast rotational alignment + gentle floating tumble when scattered
      this.tmpTumbleQ.setFromAxisAngle(p.tumbleAxis, t * p.tumbleSpeed)
      p.targetQuat.copy(p.scatterBaseQuat).premultiply(this.tmpTumbleQ)
      p.targetQuat.slerp(assembledQuat, a)

      const rotLerp = 1 - Math.exp(-(13.5 + (1 - p.layerNorm) * 4.0) * safeDt)
      p.quat.slerp(p.targetQuat, rotLerp)
      p.mesh.quaternion.copy(p.quat)

      // 7) Organic scale
      const petalScale =
        p.baseScale *
        Math.max(0.001, bloomEase) *
        THREE.MathUtils.lerp(0.86, 1.0, a)
      p.mesh.scale.setScalar(petalScale)
    }

    this.meanAssembly = assemblySum / Math.max(1, this.petals.length)

    // Delicate glowing border shimmer: deep shadows when formed, brighter edge sparkle when scattered
    const targetEmissive = THREE.MathUtils.lerp(0.95, 0.56, this.meanAssembly)
    for (let i = 0; i < this.petalMaterials.length; i++) {
      this.petalMaterials[i].emissiveIntensity = targetEmissive
    }

    // Soft background aura & warm inner core glow (restrained so shadows stay deep!)
    this.auraMesh.position.set(this.anchor.x, this.anchor.y, -1.0)
    this.auraMat.uniforms.uTime.value = t
    this.auraMat.uniforms.uIntensity.value = THREE.MathUtils.lerp(0.14, 0.28, this.meanAssembly)
    this.auraMesh.scale.setScalar(THREE.MathUtils.lerp(1.25, 1.0, this.meanAssembly))

    const heartBloom = THREE.MathUtils.clamp(t / 1.0, 0, 1)
    this.heartGlowMesh.position.set(this.anchor.x, this.anchor.y, 0.28)
    this.heartGlowMat.uniforms.uTime.value = t
    this.heartGlowMat.uniforms.uIntensity.value =
      heartBloom * THREE.MathUtils.lerp(0.06, 0.22, this.meanAssembly)

    // Twinkling stardust drift
    this.particleMat.uniforms.uTime.value = t
    const posAttr = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute
    const count = this.particlePhases.length
    for (let i = 0; i < count; i++) {
      const ph = this.particlePhases[i]
      const bx = this.particleBasePositions[i * 3]
      const by = this.particleBasePositions[i * 3 + 1]
      const bz = this.particleBasePositions[i * 3 + 2]

      this.particleCurrentPositions[i * 3] =
        bx + Math.sin(t * 0.3 + ph * 6.283) * 0.3 + this.anchor.x * (0.16 + (i % 4) * 0.04)
      this.particleCurrentPositions[i * 3 + 1] =
        by + Math.cos(t * 0.26 + ph * 4.71) * 0.28 + this.anchor.y * (0.16 + (i % 4) * 0.04)
      this.particleCurrentPositions[i * 3 + 2] =
        bz + Math.sin(t * 0.22 + ph * 5.2) * 0.2
    }
    posAttr.needsUpdate = true

    // Ambient distant mini-petals
    for (let i = 0; i < this.ambientPetals.length; i++) {
      const ap = this.ambientPetals[i]
      ap.pos.x += (ap.vel.x + Math.sin(t * ap.driftSpeed + ap.driftPhase) * 0.08 + handVelX * 0.05) * safeDt
      ap.pos.y += (ap.vel.y + Math.cos(t * ap.driftSpeed * 0.7 + ap.driftPhase) * 0.06 + handVelY * 0.05) * safeDt

      if (ap.pos.y < -5.2) ap.pos.y = 5.2
      if (ap.pos.y > 5.2) ap.pos.y = -5.2
      if (ap.pos.x < -8.2) ap.pos.x = 8.2
      if (ap.pos.x > 8.2) ap.pos.x = -8.2

      ap.mesh.position.copy(ap.pos)
      ap.mesh.rotateOnAxis(ap.rotAxis, ap.rotSpeed * safeDt)
    }
  }
}
