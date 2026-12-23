# Bloom — Interactive 3D Hand-Gesture Flower

A dreamy 3D ruffled pink flower that you control in real time with your hands through your webcam — all inside your browser.

- **Pinch** to gather floating petals into a blooming flower.
- **Open your hand** to scatter the petals into the air.
- **Move your hand** to make the petals flow across the screen.
- **Use two hands** to pull the flower apart or bring it back together.

---

## 1. Requirements

Before running this project, you need:

1. **Node.js (v18 or newer)** and **npm** (comes bundled with Node.js)
2. **A webcam** (built-in or USB)
3. **A modern browser** (Chrome, Edge, or Firefox with WebGL enabled)
4. **An internet connection** on startup (so MediaPipe can download its hand-tracking model)

### Check if Node.js & npm are already installed

Open a terminal (PowerShell on Windows, Terminal on Mac/Linux) and run:

```powershell
node -v
npm -v
```

If both commands print version numbers (for example `v20.x.x` and `10.x.x`), you are ready to go!

### If Node.js is NOT installed

- **Windows (easy way):** Download the **LTS** installer from [https://nodejs.org/](https://nodejs.org/), run it with the default options, then close and reopen your terminal.
- **Windows (using winget):**
  ```powershell
  winget install OpenJS.NodeJS.LTS
  ```
- **macOS (using Homebrew):**
  ```bash
  brew install node
  ```
- **Linux (Ubuntu/Debian):**
  ```bash
  sudo apt update && sudo apt install -y nodejs npm
  ```

After installing, run `node -v` and `npm -v` again to confirm they work.

---

## 2. How to Start This Project

### Step 1: Install project packages (only needed once, or if `node_modules` is missing)

This project keeps `three` and `@mediapipe/tasks-vision` in the parent folder (`flower`) and `vite` and `typescript` in the `bloom` folder — so run `npm install` in **both**.

From inside the `flower` folder, run:

```bash
# 1. Install dependencies in the parent folder (flower)
npm install

# 2. Move into bloom and install its dependencies
cd bloom
npm install
```

### Step 2: Run the app

From inside the `bloom` folder, run:

```bash
npm run dev
```

### Step 3: Open it in your browser

1. Look at the terminal output for the local link — usually **http://localhost:5173**
2. Open that link in your browser.
3. Click **Allow** when the browser asks for webcam permission.
4. Show your hand(s) to the camera and play with the flower!

### Optional: Build & Preview Production Version

From inside the `bloom` folder:

```bash
npm run build
npm run preview
```

---

## 3. Controls

| What you do | What happens |
| --- | --- |
| **Pinch (thumb + index finger together)** | Petals swirl together and form the full flower |
| **Open your hand** | Flower breaks apart into floating petals |
| **Move your hand** | Petals gently flow and follow your movement |
| **Two hands close together** | Petals come together between both hands |
| **Two hands far apart** | Petals spread outward smoothly |
| **Press `Space`** *(when no hands are visible)* | Toggles between the formed flower and scattered petals |

---

## 4. Tech Stack

| Technology | What it does in this project |
| --- | --- |
| **Vite (`^8.4.5`)** | Runs the fast local dev server and bundles the app for production |
| **TypeScript (`~7.1.2`)** | Adds type safety to keep the code clean and bug-free |
| **Three.js (`^0.188.0`)** | Renders the 3D flower, lighting, real soft shadows, glow bloom, and particles |
| **MediaPipe Tasks Vision (`^1.5.0`)** | Tracks up to 2 hands and 21 hand landmarks per hand right inside the browser |
| **GLSL Shaders** | Draws the dreamy dark purple/navy nebula background, soft aura glow, and twinkling stardust |
| **HTML5 Canvas API** | Generates the variegated pink-to-cream petal textures and draws the hand skeleton preview |

---

## 5. How It Was Made

1. **No pre-made 3D model:** Every one of the **56 ruffled petals** is built using math in `src/petalGeometry.ts` — giving each petal a scalloped fan shape, real thickness, rounded edges, and deep wavy folds.
2. **Generated petal colors:** `src/petalTextures.ts` paints pink-to-creamy-white watercolor textures directly on an offscreen canvas, keeping petal interiors velvety for clear shadows while lighting up only the outer ruffled rim.
3. **5-layer flower with real shadows:** `src/flower.ts` arranges the petals into 5 overlapping layers (`8 + 10 + 12 + 12 + 14`) sharing 15 PBR materials for smooth performance, lit by an overhead shadow-casting light plus soft pink and lavender fill lights.
4. **Top-down camera & atmosphere:** `src/main.ts` points the camera straight down at the flower, adds a half-resolution bloom glow (`UnrealBloomPass`), a nebula backdrop (`src/shaders.ts`), 130 twinkling stardust dots, and 12 drifting mini-petals.
5. **Fast hand-driven physics:** `src/handTracking.ts` detects hand landmarks on every new webcam frame and draws the skeleton and pinch line on the enlarged preview box. Each petal has its own spring-damper physics and swirl motion, so gestures move the flower immediately and naturally.

---

## 6. Project Structure

```text
flower/
├── README.md              # This guide
├── package.json           # Root dependencies (three, @mediapipe/tasks-vision)
├── package-lock.json
└── bloom/
    ├── index.html         # Entry page
    ├── package.json       # App scripts & dev dependencies (vite, typescript)
    ├── package-lock.json
    ├── tsconfig.json      # TypeScript config
    ├── public/
    │   └── favicon.svg
    └── src/
        ├── main.ts            # Scene, camera, lights, shadows, bloom & gesture controls
        ├── flower.ts          # 56-petal flower, physics & floating particles
        ├── petalGeometry.ts   # Procedural 3D ruffled petal shape generator
        ├── petalTextures.ts   # Procedural pink-to-cream petal textures
        ├── shaders.ts         # Background nebula, aura & stardust shaders
        ├── handTracking.ts    # Webcam & MediaPipe hand tracking preview
        └── style.css          # Status panel, gesture hints & preview box styling
```

---

## 7. Troubleshooting

- **Camera not working?** Make sure you opened `http://localhost:5173` (not the HTML file directly), allowed camera access, and closed any other app using your webcam.
- **Hand tracking stuck loading?** Check your internet connection — MediaPipe downloads its tracking files from CDN on startup.
- **"Port already in use" message?** Press `Ctrl + C` in the terminal running the old server, or open the new port Vite shows in the terminal.
- **Module not found error?** Make sure you ran `npm install` in **both** the parent `flower` folder and the `bloom` folder.
