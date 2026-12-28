import * as THREE from 'three';

const PARTICLE_VERT = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aKind;    // 0.0 = rose-pearl pollen mote, 1.0 = mint sparkle

  uniform float uTime;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  void main() {
    vec3 pos = position;

    // Gentle rising thermal drift & sinusoidal breeze turbulence
    float drift = mod(uTime * aSpeed + aPhase * 3.5, 6.2);
    pos.y += drift * 0.48 - 1.25;
    pos.x += sin(uTime * (0.42 + aSpeed * 0.35) + aPhase * 6.28) * 0.38;
    pos.z += cos(uTime * (0.36 + aSpeed * 0.28) + aPhase * 4.71) * 0.32;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Subtle twinkle shimmer without flashy distraction
    float twinkle = 0.58 + 0.42 * sin(uTime * (1.8 + aSpeed * 2.4) + aPhase * 12.0);
    // Smooth lifecycle fade-in and fade-out at top/bottom of drift path
    float lifeFade = sin((drift / 6.2) * 3.14159265);

    vKind = aKind;
    vTwinkle = twinkle;
    vAlpha = uOpacity * lifeFade * twinkle * mix(0.88, 0.62, aKind);

    // Distance-attenuated bokeh point size
    float depthScale = 22.0 / max(1.5, -mvPos.z);
    gl_PointSize = clamp(aSize * depthScale * uPixelRatio, 1.5, 22.0);
  }
`;

const PARTICLE_FRAG = `
  precision highp float;

  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;

  vec3 toLinear(vec3 srgb) {
    return pow(max(srgb, vec3(0.0)), vec3(2.2));
  }

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft Gaussian bokeh disc with a crisp pearl-white center.
    float core = exp(-d * d * 26.0);
    float halo = exp(-d * d * 8.0) * 0.38;
    float mask = core + halo;

    vec3 roseSparkle = mix(toLinear(vec3(0.88, 0.18, 0.48)), toLinear(vec3(1.0, 0.88, 0.97)), core);
    vec3 mintSparkle = mix(toLinear(vec3(0.34, 0.78, 0.58)), toLinear(vec3(0.90, 1.0, 0.95)), core);
    vec3 col = mix(roseSparkle, mintSparkle, vKind);

    col *= (0.95 + 0.35 * vTwinkle);
    gl_FragColor = vec4(col, mask * vAlpha * 0.85);
  }
`;

/**
 * Generates restrained rose-pearl and mint micro-sparkles around the bouquet.
 * Pure procedural GPU particles with soft depth-of-field bokeh falloff.
 */
export function createAtmosphericParticles() {
  const count = 2350;

  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const kinds = new Float32Array(count);

  // Deterministic PRNG for clean balanced composition
  let seed = 42019;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const isSparkle = i > count * 0.58 ? 1.0 : 0.0;
    const angle = rng() * Math.PI * 2;
    const radius = isSparkle ? (0.85 + rng() * 3.0) : (0.15 + Math.pow(rng(), 0.72) * 2.10);

    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = (rng() - 0.35) * 3.4 + 0.5;
    positions[i * 3 + 2] = Math.sin(angle) * radius * 0.75 + 0.35;

    sizes[i] = isSparkle ? (0.82 + rng() * 1.12) : (0.90 + rng() * 1.25);
    phases[i] = rng();
    speeds[i] = isSparkle ? (0.16 + rng() * 0.24) : (0.24 + rng() * 0.32);
    kinds[i] = isSparkle;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;

  return {
    points,
    update(elapsedTime, pollenProgress, pixelRatio) {
      uniforms.uTime.value = elapsedTime;
      uniforms.uOpacity.value = THREE.MathUtils.clamp(pollenProgress, 0, 1);
      uniforms.uPixelRatio.value = pixelRatio;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
