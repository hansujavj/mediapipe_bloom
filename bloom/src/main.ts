import './style.css'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { startHandTracking, type HandPoint } from './handTracking'
import { DreamyRose } from './flower'
import { backdropFragmentShader, backdropVertexShader } from './shaders'

// SCENE
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x060410)

// STRICT 90-DEGREE TOP-DOWN CAMERA
const CAMERA_Z = 9.2
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
)
camera.position.set(0, 0, CAMERA_Z)
camera.up.set(0, 1, 0)
camera.lookAt(0, 0, 0)

// RENDERER — real soft shadows enabled, pixelRatio capped for smooth 60 FPS
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
})
const initialPixelRatio = Math.min(window.devicePixelRatio, 1.5)
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(initialPixelRatio)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.96
document.body.appendChild(renderer.domElement)

// POSTPROCESSING — half-resolution bloom for silky glow & 4x faster rendering
const composer = new EffectComposer(renderer)
composer.setPixelRatio(initialPixelRatio)
composer.setSize(window.innerWidth, window.innerHeight)

const renderPass = new RenderPass(scene, camera)
composer.addPass(renderPass)

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(
    Math.max(1, Math.floor(window.innerWidth * 0.5)),
    Math.max(1, Math.floor(window.innerHeight * 0.5))
  ),
  0.24, // delicate luminous halo on petal borders ONLY (no white blowout!)
  0.55, // soft smooth falloff
  0.88  // high threshold so pink petal interiors & shadows stay crisp
)
composer.addPass(bloomPass)

const outputPass = new OutputPass()
composer.addPass(outputPass)

// DREAMY MIDNIGHT PURPLE / NAVY / BLACK BACKDROP
const BACKDROP_Z = -4.0
const backdropMat = new THREE.ShaderMaterial({
  vertexShader: backdropVertexShader,
  fragmentShader: backdropFragmentShader,
  uniforms: {
    uTime: { value: 0 },
    uAspect: { value: window.innerWidth / window.innerHeight },
    uFlowerUv: { value: new THREE.Vector2(0.5, 0.5) },
    uAssembly: { value: 1.0 },
    uAbyssColor: { value: new THREE.Color(0x04030a) },
    uNavyColor: { value: new THREE.Color(0x0b081c) },
    uPlumColor: { value: new THREE.Color(0x210e36) },
    uRoseMistColor: { value: new THREE.Color(0x46153c) }
  },
  depthWrite: false
})
const backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backdropMat)
backdropMesh.position.set(0, 0, BACKDROP_Z)
scene.add(backdropMesh)

function fitBackdropToCamera() {
  const dist = CAMERA_Z - BACKDROP_Z
  const vFov = THREE.MathUtils.degToRad(camera.fov)
  const height = 2 * Math.tan(vFov / 2) * dist * 1.04
  const width = height * camera.aspect
  backdropMesh.scale.set(width, height, 1)
  backdropMat.uniforms.uAspect.value = camera.aspect
}
fitBackdropToCamera()

// LIGHTING — raking key light casts real soft overlapping shadows across all 56 petals!
const hemiLight = new THREE.HemisphereLight(0xffd8ec, 0x2c1038, 0.58)
scene.add(hemiLight)

const keyLight = new THREE.DirectionalLight(0xfff0f6, 2.35)
keyLight.position.set(2.9, 3.2, 6.8)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(1024, 1024)
keyLight.shadow.camera.near = 1.0
keyLight.shadow.camera.far = 16.0
const shadowExtent = 4.6
keyLight.shadow.camera.left = -shadowExtent
keyLight.shadow.camera.right = shadowExtent
keyLight.shadow.camera.top = shadowExtent
keyLight.shadow.camera.bottom = -shadowExtent
keyLight.shadow.bias = -0.0005
keyLight.shadow.normalBias = 0.025
keyLight.shadow.radius = 3.5
scene.add(keyLight)
scene.add(keyLight.target)

// Soft opposing fill lights (gentle pink + lavender so shadowed folds stay velvety plum-rose)
const pinkFill = new THREE.DirectionalLight(0xff8ec4, 0.65)
pinkFill.position.set(-4.0, -2.5, 4.2)
scene.add(pinkFill)

const lavenderRim = new THREE.DirectionalLight(0xae8eff, 0.52)
lavenderRim.position.set(0.2, -3.8, 3.0)
scene.add(lavenderRim)

// CREATE THE 56-PETAL RUFFLED 3D FLOWER
const rose = new DreamyRose(scene)

// INTERACTION & GESTURE STATE
let targetAssembly = 1.0
let targetX = 0
let targetY = 0

let filteredHandX = 0
let filteredHandY = 0
let prevFilteredHandX = 0
let prevFilteredHandY = 0
let handVelX = 0
let handVelY = 0

let handsCurrentlyVisible = false
let lastHandSeenTime = -10
let lastPinchState = false

let manualPreviewActive = false
let manualAssemblyTarget = 1.0

let pointerX = 0
let pointerY = 0
let pointerActive = false
let lastPointerMove = -10

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1
  const ny = -(e.clientY / window.innerHeight) * 2 + 1
  pointerX = nx * 1.8
  pointerY = ny * 1.25
  pointerActive = true
  lastPointerMove = performance.now() * 0.001
})

window.addEventListener('pointerleave', () => {
  pointerActive = false
})

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !handsCurrentlyVisible) {
    e.preventDefault()
    manualPreviewActive = true
    manualAssemblyTarget = manualAssemblyTarget > 0.5 ? 0.0 : 1.0
    targetAssembly = manualAssemblyTarget
  }
})

// GESTURE STATUS UI
const gestureStatus = document.createElement('div')
gestureStatus.id = 'gesture-status'
gestureStatus.innerHTML = `
  <div class="status-label">BLOOM INTERACTION</div>
  <div id="gesture-name">BLOOMING</div>
  <div id="hand-count">Show your hands to begin</div>
  <div class="bloom-meter">
    <div id="bloom-bar-fill"></div>
  </div>
`
document.body.appendChild(gestureStatus)

const gestureName = document.getElementById('gesture-name')!
const handCount = document.getElementById('hand-count')!
const bloomBarFill = document.getElementById('bloom-bar-fill')!

const gestureHint = document.createElement('div')
gestureHint.id = 'gesture-hint'
gestureHint.innerHTML = `
  <span><strong>Pinch</strong> Assemble</span>
  <span class="sep">·</span>
  <span><strong>Open Hand</strong> Scatter</span>
  <span class="sep">·</span>
  <span><strong>2 Hands</strong> Span</span>
`
document.body.appendChild(gestureHint)

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function palmCenter(landmarks: HandPoint[]) {
  const wrist = landmarks[0]
  const middleBase = landmarks[9]
  return {
    x: (wrist.x + middleBase.x) * 0.5,
    y: (wrist.y + middleBase.y) * 0.5
  }
}

// Responsive pinch detection with gentle hysteresis
function detectGesture(landmarks: HandPoint[], currentlyPinching: boolean) {
  const thumbTip = landmarks[4]
  const indexTip = landmarks[8]
  const wrist = landmarks[0]
  const middleBase = landmarks[9]

  const pinchDistance = distance(thumbTip, indexTip)
  const handSize = Math.max(distance(wrist, middleBase), 0.001)
  const ratio = pinchDistance / handSize

  if (currentlyPinching) {
    return ratio < 0.41 ? 'PINCH' : 'OPEN'
  }
  return ratio < 0.36 ? 'PINCH' : 'OPEN'
}

function mapHandToScene(normX: number, normY: number) {
  const vFov = THREE.MathUtils.degToRad(camera.fov)
  const visHeight = 2 * Math.tan(vFov / 2) * CAMERA_Z
  const visWidth = visHeight * camera.aspect

  return {
    x: (0.5 - normX) * visWidth * 0.72,
    y: (0.5 - normY) * visHeight * 0.72
  }
}

// RECEIVE HAND TRACKING DATA — fast immediate response
startHandTracking((hands) => {
  const nowSec = performance.now() * 0.001

  if (hands.length === 0) {
    handsCurrentlyVisible = false
    return
  }

  handsCurrentlyVisible = true
  lastHandSeenTime = nowSec
  manualPreviewActive = false

  if (hands.length >= 2) {
    const palmA = palmCenter(hands[0])
    const palmB = palmCenter(hands[1])

    const midX = (palmA.x + palmB.x) * 0.5
    const midY = (palmA.y + palmB.y) * 0.5
    const mapped = mapHandToScene(midX, midY)

    filteredHandX += (mapped.x - filteredHandX) * 0.62
    filteredHandY += (mapped.y - filteredHandY) * 0.62
    targetX = filteredHandX
    targetY = filteredHandY

    const span = distance(palmA, palmB)
    const normalizedSpan = THREE.MathUtils.clamp((span - 0.17) / (0.54 - 0.17), 0, 1)
    let spanAssembly = 1 - THREE.MathUtils.smoothstep(normalizedSpan, 0, 1)

    const g0 = detectGesture(hands[0], lastPinchState)
    const g1 = detectGesture(hands[1], lastPinchState)
    if (g0 === 'PINCH' && g1 === 'PINCH') {
      spanAssembly = Math.max(spanAssembly, 0.98)
    }

    targetAssembly = spanAssembly
    lastPinchState = g0 === 'PINCH' || g1 === 'PINCH'

    if (spanAssembly > 0.72) {
      gestureName.textContent = 'TWO HANDS · FORMING'
      gestureName.style.color = '#ffb0d6'
    } else if (spanAssembly < 0.28) {
      gestureName.textContent = 'TWO HANDS · SCATTERING'
      gestureName.style.color = '#d3b8ff'
    } else {
      gestureName.textContent = 'TWO HANDS · SHAPING'
      gestureName.style.color = '#f5d0ff'
    }

    handCount.textContent = `${hands.length} hands detected`
    return
  }

  const hand = hands[0]
  const palm = palmCenter(hand)
  const mapped = mapHandToScene(palm.x, palm.y)

  filteredHandX += (mapped.x - filteredHandX) * 0.62
  filteredHandY += (mapped.y - filteredHandY) * 0.62
  targetX = filteredHandX
  targetY = filteredHandY

  const gesture = detectGesture(hand, lastPinchState)
  const isPinching = gesture === 'PINCH'
  lastPinchState = isPinching

  if (isPinching) {
    gestureName.textContent = 'PINCH · ASSEMBLING'
    gestureName.style.color = '#ff98cb'
    targetAssembly = 1.0
  } else {
    gestureName.textContent = 'OPEN HAND · SCATTERING'
    gestureName.style.color = '#cbb2ff'
    targetAssembly = 0.0
  }

  handCount.textContent = '1 hand detected'
})

// ANIMATION LOOP
const clock = new THREE.Clock()
let elapsed = 0

function animate() {
  requestAnimationFrame(animate)

  const dt = Math.min(clock.getDelta(), 0.05)
  elapsed += dt
  const nowSec = performance.now() * 0.001

  // Graceful handling when the camera temporarily loses sight of hands
  if (!handsCurrentlyVisible) {
    const timeSinceHand = nowSec - lastHandSeenTime

    if (manualPreviewActive) {
      gestureName.textContent =
        manualAssemblyTarget > 0.5 ? 'FORMING ROSE' : 'PETAL CLOUD'
      gestureName.style.color =
        manualAssemblyTarget > 0.5 ? '#ff98cb' : '#cbb2ff'
      handCount.textContent = 'Press Space to toggle preview'
    } else if (timeSinceHand > 0.45) {
      targetAssembly = 1.0
      gestureName.textContent = elapsed < 1.8 ? 'BLOOMING' : 'WAITING'
      gestureName.style.color = '#ffe8f4'
      handCount.textContent = 'Show your hands to begin'

      if (pointerActive && nowSec - lastPointerMove < 2.2) {
        filteredHandX += (pointerX * 0.32 - filteredHandX) * 0.08
        filteredHandY += (pointerY * 0.32 - filteredHandY) * 0.08
      } else {
        filteredHandX += (0 - filteredHandX) * 0.06
        filteredHandY += (0 - filteredHandY) * 0.06
      }
      targetX = filteredHandX
      targetY = filteredHandY
    }
  }

  // Hand velocity breeze
  const rawVelX = dt > 0.0001 ? (filteredHandX - prevFilteredHandX) / dt : 0
  const rawVelY = dt > 0.0001 ? (filteredHandY - prevFilteredHandY) / dt : 0
  prevFilteredHandX = filteredHandX
  prevFilteredHandY = filteredHandY

  const clampedVelX = THREE.MathUtils.clamp(rawVelX, -16, 16)
  const clampedVelY = THREE.MathUtils.clamp(rawVelY, -16, 16)
  handVelX += (clampedVelX - handVelX) * (1 - Math.exp(-12.0 * dt))
  handVelY += (clampedVelY - handVelY) * (1 - Math.exp(-12.0 * dt))

  // Update rose physics & animation
  rose.update(dt, targetX, targetY, targetAssembly, handVelX, handVelY)

  // Keep shadow frustum centered right on the rose wherever your hand moves it!
  const anchor = rose.getAnchor()
  keyLight.target.position.set(anchor.x, anchor.y, 0)
  keyLight.position.set(anchor.x + 2.9, anchor.y + 3.2, 6.8)

  // Sync backdrop glow with live flower anchor
  const vFov = THREE.MathUtils.degToRad(camera.fov)
  const visHeight = 2 * Math.tan(vFov / 2) * CAMERA_Z
  const visWidth = visHeight * camera.aspect
  backdropMat.uniforms.uTime.value = elapsed
  backdropMat.uniforms.uAssembly.value = rose.getAssembly()
  backdropMat.uniforms.uFlowerUv.value.set(
    THREE.MathUtils.clamp(0.5 + anchor.x / visWidth, 0.15, 0.85),
    THREE.MathUtils.clamp(0.5 + anchor.y / visHeight, 0.15, 0.85)
  )

  bloomBarFill.style.width = `${Math.round(rose.getAssembly() * 100)}%`

  composer.render()
}

animate()

// RESPONSIVE SCREEN HANDLING
window.addEventListener('resize', () => {
  const width = window.innerWidth
  const height = window.innerHeight
  const pixelRatio = Math.min(window.devicePixelRatio, 1.5)

  camera.aspect = width / height
  camera.updateProjectionMatrix()

  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height)

  composer.setPixelRatio(pixelRatio)
  composer.setSize(width, height)
  bloomPass.resolution.set(
    Math.max(1, Math.floor(width * 0.5)),
    Math.max(1, Math.floor(height * 0.5))
  )

  rose.setPixelRatio(pixelRatio)
  fitBackdropToCamera()
})
