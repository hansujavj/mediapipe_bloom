import {
  FilesetResolver,
  HandLandmarker
} from '@mediapipe/tasks-vision'

export type HandPoint = {
  x: number
  y: number
  z: number
}

// Standard MediaPipe 21-landmark hand skeleton connections
const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
]

export async function startHandTracking(
  onHandsUpdate: (hands: HandPoint[][]) => void = () => {}
) {
  // Create webcam preview container
  const container = document.createElement('div')
  container.id = 'hand-preview'

  // Create video element
  const video = document.createElement('video')
  video.autoplay = true
  video.playsInline = true
  video.muted = true

  // Create canvas for drawing hand landmarks
  const canvas = document.createElement('canvas')
  const maybeCtx = canvas.getContext('2d')

  if (!maybeCtx) {
    throw new Error('Could not create canvas context')
  }
  const ctx: CanvasRenderingContext2D = maybeCtx

  const status = document.createElement('div')
  status.id = 'hand-status'
  status.textContent = 'Loading hand tracking...'

  container.appendChild(video)
  container.appendChild(canvas)
  container.appendChild(status)
  document.body.appendChild(container)

  try {
    // Load MediaPipe vision files
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
    )

    // Initialize hand detector
    const handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU'
      },
      runningMode: 'VIDEO',
      numHands: 2
    })

    // Request webcam access
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: 480,
        height: 360,
        frameRate: { ideal: 30 }
      },
      audio: false
    })

    video.srcObject = stream
    await video.play()

    canvas.width = video.videoWidth || 480
    canvas.height = video.videoHeight || 360

    status.textContent = 'Show your hands to the camera'

    // Detect hands continuously as fast as video delivers new frames
    let lastVideoTime = -1
    let previousStatus = ''

    function detectHands() {
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime
        const now = performance.now()

        try {
          const results = handLandmarker.detectForVideo(video, now)

          ctx.clearRect(0, 0, canvas.width, canvas.height)

          const hands: HandPoint[][] = results.landmarks ?? []

          // Update status only when it changes
          const currentStatus =
            hands.length > 0
              ? `${hands.length} hand${hands.length > 1 ? 's' : ''} detected`
              : 'No hands detected'

          if (currentStatus !== previousStatus) {
            status.textContent = currentStatus
            previousStatus = currentStatus
          }

          onHandsUpdate(hands)

          // If two hands are visible, draw a soft energy line between both palms
          if (hands.length >= 2) {
            const p0 = hands[0][9]
            const p1 = hands[1][9]
            ctx.beginPath()
            ctx.moveTo(p0.x * canvas.width, p0.y * canvas.height)
            ctx.lineTo(p1.x * canvas.width, p1.y * canvas.height)
            ctx.strokeStyle = 'rgba(214, 174, 255, 0.72)'
            ctx.lineWidth = 2
            ctx.setLineDash([5, 5])
            ctx.stroke()
            ctx.setLineDash([])
          }

          // Draw hand skeletons, pinch guide, and glowing landmarks
          for (const landmarks of hands) {
            // Skeleton lines
            ctx.beginPath()
            for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
              const a = landmarks[startIdx]
              const b = landmarks[endIdx]
              ctx.moveTo(a.x * canvas.width, a.y * canvas.height)
              ctx.lineTo(b.x * canvas.width, b.y * canvas.height)
            }
            ctx.strokeStyle = 'rgba(255, 168, 214, 0.55)'
            ctx.lineWidth = 1.6
            ctx.stroke()

            // Pinch line between thumb tip (4) and index tip (8)
            const thumb = landmarks[4]
            const index = landmarks[8]
            const wrist = landmarks[0]
            const middleBase = landmarks[9]
            const handSize = Math.max(
              Math.hypot(wrist.x - middleBase.x, wrist.y - middleBase.y),
              0.001
            )
            const pinchRatio =
              Math.hypot(thumb.x - index.x, thumb.y - index.y) / handSize
            const isPinching = pinchRatio < 0.35

            ctx.beginPath()
            ctx.moveTo(thumb.x * canvas.width, thumb.y * canvas.height)
            ctx.lineTo(index.x * canvas.width, index.y * canvas.height)
            ctx.strokeStyle = isPinching
              ? 'rgba(255, 240, 248, 0.95)'
              : 'rgba(196, 164, 255, 0.45)'
            ctx.lineWidth = isPinching ? 2.8 : 1.3
            ctx.stroke()

            // Landmarks
            for (let i = 0; i < landmarks.length; i++) {
              const point = landmarks[i]
              const isTip = i === 4 || i === 8
              const radius = isTip ? (isPinching ? 6.5 : 5.2) : 3.5

              ctx.beginPath()
              ctx.arc(
                point.x * canvas.width,
                point.y * canvas.height,
                radius,
                0,
                Math.PI * 2
              )

              ctx.fillStyle = isTip && isPinching ? '#fff0f7' : '#ff85c2'
              ctx.fill()

              ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
              ctx.lineWidth = isTip ? 1.8 : 1.1
              ctx.stroke()
            }
          }
        } catch (frameError) {
          console.warn('Skipped hand tracking frame:', frameError)
        }
      }

      requestAnimationFrame(detectHands)
    }

    detectHands()
  } catch (error) {
    console.error('Hand tracking error:', error)
    status.textContent = 'Camera or hand tracking unavailable'
  }
}
