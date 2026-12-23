// Custom GLSL shaders for the midnight-purple backdrop, floral aura, and twinkling stardust.

export const backdropVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const backdropFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uFlowerUv;
  uniform float uAssembly;
  uniform vec3 uAbyssColor;
  uniform vec3 uNavyColor;
  uniform vec3 uPlumColor;
  uniform vec3 uRoseMistColor;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = vUv - 0.5;
    p.x *= uAspect;

    vec2 fp = vUv - uFlowerUv;
    fp.x *= uAspect;
    float dFlower = length(fp);

    // Rich midnight navy -> deep dark purple -> soft velvety obsidian edges (linear color uniforms)
    float rad = length(p);
    vec3 bg = mix(uNavyColor, uAbyssColor, smoothstep(0.18, 1.05, rad));

    // Gentle moving dreamy nebula wisps
    float n1 = noise(p * 2.1 + vec2(uTime * 0.025, -uTime * 0.018));
    float n2 = noise(p * 4.0 - vec2(uTime * 0.015, uTime * 0.022));
    float nebula = (n1 * 0.65 + n2 * 0.35);

    bg = mix(bg, uPlumColor, smoothstep(0.25, 0.9, nebula) * (1.0 - smoothstep(0.2, 1.15, rad)) * 0.62);

    // Soft glowing rose-violet aura gently tracking the flower center
    float breathe = 0.92 + 0.08 * sin(uTime * 0.9);
    float haloWide = exp(-dFlower * dFlower * 2.6) * (0.34 + 0.28 * uAssembly) * breathe;
    float haloTight = exp(-dFlower * dFlower * 9.5) * (0.24 + 0.36 * uAssembly) * breathe;

    bg += uPlumColor * haloWide * 0.85;
    bg += uRoseMistColor * haloTight * 0.72;

    // Subtle filmic vignette
    bg *= smoothstep(1.38, 0.30, rad);

    gl_FragColor = vec4(bg, 1.0);
  }
`

export const auraVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const auraFragmentShader = /* glsl */ `
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform float uIntensity;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float d = length(p) * 2.0;
    float pulse = 0.94 + 0.06 * sin(uTime * 1.15);

    float core = exp(-d * d * 4.2);
    float halo = exp(-d * d * 1.9);
    float alpha = (core * 0.55 + halo * 0.45) * smoothstep(1.0, 0.12, d) * uIntensity * pulse;

    vec3 col = mix(uColorOuter, uColorInner, core);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`

export const particleVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vTwinkle = 0.42 + 0.58 * (0.5 + 0.5 * sin(uTime * (1.2 + fract(aPhase) * 1.6) + aPhase * 6.2831));

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mvPos.z, 1.0)) * (0.75 + 0.35 * vTwinkle);
    gl_Position = projectionMatrix * mvPos;
  }
`

export const particleFragmentShader = /* glsl */ `
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    float soft = pow(1.0 - d, 2.2);
    float core = exp(-d * d * 8.0);
    vec3 col = mix(vColor, vec3(1.0, 0.96, 0.99), core * 0.65);
    float alpha = (soft * 0.55 + core * 0.75) * vTwinkle;

    gl_FragColor = vec4(col * alpha, alpha);
  }
`
