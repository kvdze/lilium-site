import * as THREE from 'three';
import petalCommon from './shaders/petalCommon.glsl?raw';
import petalVertSrc from './shaders/petal.vert?raw';
import petalFragSrc from './shaders/petal.frag?raw';
import fibreVertSrc from './shaders/fibre.vert?raw';
import fibreFragSrc from './shaders/fibre.frag?raw';

const PETAL_VERT = `${petalCommon}\n${petalVertSrc}`;
const FIBRE_VERT = `${petalCommon}\n${fibreVertSrc}`;

// Dense point-cloud layer that follows the exact same parametric petal surface.
// This is the visual bridge between a sculpted mesh and the particle-built look
// of the original reference video.
const SURFACE_PARTICLE_VERT = `${petalCommon}
attribute float aParticleSize;
attribute float aReveal;
attribute float aPhase;
attribute float aTwinkle;

uniform float uPixelRatio;
uniform float uParticleOpacity;

varying vec2 vParticleUv;
varying vec3 vParticleColor;
varying vec3 vParticleNormal;
varying vec3 vParticleWorldPos;
varying float vParticleAlpha;
varying float vParticleTwinkle;
varying float vParticlePhase;
varying float vRevealFlash;

void main() {
  float u = position.x;
  float v = position.y;
  PetalSample petalSample = evalPetalSample(u, v);

  // Reveal runs as a spiral current instead of a plain dissolve. Each fleck
  // starts in a loose petal-sized cloud, corkscrews inward, then seats on the
  // exact parametric surface in a staggered sequence.
  float revealStart = aReveal * 0.56;
  float revealEnd = revealStart + 0.34;
  float assemble = smoothstep(revealStart, revealEnd, uBloom);
  float arrive = exp(-pow((uBloom - (revealStart + 0.17)) / 0.060, 2.0));
  float angle = aPhase * 6.28318530718;
  float spread = mix(0.62, 1.92, aReveal);
  float spin = angle + uTime * (1.15 + aTwinkle * 0.8) + (1.0 - assemble) * 5.6;
  vec3 source = vec3(cos(angle) * spread, 0.08 + aReveal * 0.92,
                     sin(angle) * spread * 0.82);
  vec3 target = petalSample.position + petalSample.spineNormal * 0.014;
  vec3 swirl = vec3(cos(spin) * (0.24 + aReveal * 0.14),
                    sin(spin * 0.72 + angle) * 0.12,
                    sin(spin) * (0.20 + aReveal * 0.12));
  vec3 localPos = mix(source, target, assemble) + swirl * (1.0 - assemble);

  // A tiny emergence recoil creates a pearl flash as the particle locks in.
  localPos += petalSample.spineNormal * (0.0045 * assemble + arrive * (0.025 + aTwinkle * 0.025));
  localPos += vec3(cos(spin), 0.25 * sin(spin * 1.4), sin(spin)) * arrive * 0.018;
  localPos += petalSample.spineNormal * sin(uTime * 0.72 + aPhase * 18.0) * 0.0032 * assemble;

  vec4 mvPosition = modelViewMatrix * vec4(localPos, 1.0);
  vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = 300.0 / max(1.0, -mvPosition.z);
  gl_PointSize = clamp(aParticleSize * depthScale * uPixelRatio * (1.0 + arrive * 1.20), 1.15, 4.0);

  vParticleUv = vec2(u, v);
  vParticleWorldPos = worldPosition.xyz;
  vParticleNormal = normalize(mat3(modelMatrix) * petalSample.spineNormal);

  float lifecycle = smoothstep(0.003, 0.10, uBloom);
  float twinkle = 0.91 + 0.09 * sin(uTime * (1.0 + aTwinkle * 1.4) + aPhase * 31.0);
  vParticleTwinkle = twinkle;
  vParticlePhase = aPhase;
  vRevealFlash = arrive;
  vParticleAlpha = uParticleOpacity * lifecycle * mix(0.28, 1.0, assemble) * twinkle * (0.82 + arrive * 0.32);

  // Per-point color seed makes the surface read as thousands of tiny flecks.
  float edge = smoothstep(0.56, 1.0, abs(u));
  float throat = exp(-u * u * 7.5) * (1.0 - smoothstep(0.12, 0.62, v));
  vec3 rose = mix(vec3(0.95, 0.16, 0.48), vec3(1.0, 0.45, 0.69), 0.30 + 0.25 * sin(aPhase * 47.0));
  vec3 blush = vec3(1.0, 0.73, 0.85);
  vec3 deep = vec3(0.44, 0.018, 0.13);
  vParticleColor = mix(rose, blush, edge * 0.82);
  vParticleColor = mix(vParticleColor, deep, throat * 0.66);
  vParticleColor = mix(vParticleColor, vec3(1.0, 0.82, 0.95), arrive * 0.72);
}
`;

const SURFACE_PARTICLE_FRAG = `
precision highp float;

uniform vec3 uKeyLightPos;
uniform vec3 uRimLightPos;
uniform vec3 uFillLightPos;
uniform float uTime;

varying vec2 vParticleUv;
varying vec3 vParticleColor;
varying vec3 vParticleNormal;
varying vec3 vParticleWorldPos;
varying float vParticleAlpha;
varying float vParticleTwinkle;
varying float vParticlePhase;
varying float vRevealFlash;

vec3 toLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 pointUv = gl_PointCoord - 0.5;
  float radius = length(pointUv);
  if (radius > 0.5) discard;

  float disc = 1.0 - smoothstep(0.30, 0.49, radius);
  float halo = exp(-radius * radius * 28.0) * 0.20;

  float u = vParticleUv.x;
  float v = vParticleUv.y;
  float absU = abs(u);
  float speckleZone = smoothstep(0.10, 0.24, v)
                    * (1.0 - smoothstep(0.54, 0.78, v))
                    * (1.0 - smoothstep(0.38, 0.72, absU));
  float speckle = step(0.84, hash21(floor(vec2(u * 46.0, v * 58.0)))) * speckleZone;

  vec3 color = vParticleColor;
  color = mix(color, toLinear(vec3(0.30, 0.008, 0.085)), speckle * 0.82);

  // Delicate solar glints travel over the petal skin itself. They stay attached
  // to the point cloud: no giant orbiting tubes or detached geometric hoops.
  float phase = vParticlePhase * 6.2831853;
  float sweepPos = fract(uTime * 0.105 + phase * 0.012);
  float travellingFlash = exp(-pow((v - sweepPos) / 0.047, 2.0));
  float edgeFlow = 0.5 + 0.5 * sin(uTime * 1.25 - v * 8.0 + absU * 5.0 + phase * 0.35);
  float edgeFlash = exp(-pow((absU - (0.78 + 0.11 * edgeFlow)) / 0.055, 2.0))
                  * smoothstep(0.12, 0.42, v);
  float microSpark = pow(max(0.0, sin(uTime * 3.2 + phase * 13.0 + u * 8.0 + v * 11.0)), 22.0);
  // Permanent, restrained travelling waves. Several slow fields overlap so
  // energy is always moving, but the flower never strobes or fully goes dark.
  float waveA = 0.5 + 0.5 * sin(uTime * 0.74 - v * 8.4 + u * 2.1 + phase * 0.18);
  float waveB = 0.5 + 0.5 * sin(uTime * 0.46 - v * 5.2 - absU * 3.8 + phase * 0.11);
  float waveRidge = pow(max(0.0, waveA), 7.0) * 0.10
                  + pow(max(0.0, waveB), 9.0) * 0.055;
  float flash = clamp(travellingFlash * 0.30 + edgeFlash * 0.10 + microSpark * 0.28
                      + waveRidge + vRevealFlash * 0.88, 0.0, 1.0);
  vec3 pearlFlash = toLinear(vec3(1.0, 0.93, 0.99));
  vec3 roseFlash = toLinear(vec3(1.0, 0.48, 0.78));
  color = mix(color, pearlFlash, flash * 0.52);
  color += roseFlash * flash * 0.22;
  color += toLinear(vec3(1.0, 0.86, 0.95)) * halo * (0.24 + flash * 0.38);
  color *= 0.965 + 0.035 * (waveA * 0.58 + waveB * 0.42);

  vec3 V = normalize(cameraPosition - vParticleWorldPos);
  vec3 N = normalize(vParticleNormal);
  // Surface particles remain softly lit from either side during the orbit.
  if (dot(N, V) < 0.0) N = -N;
  vec3 Lkey = normalize(uKeyLightPos - vParticleWorldPos);
  vec3 Lrim = normalize(uRimLightPos - vParticleWorldPos);
  vec3 Lfill = normalize(uFillLightPos - vParticleWorldPos);

  float key = clamp((dot(N, Lkey) + 0.32) / 1.32, 0.0, 1.0);
  float rim = pow(max(dot(N, Lrim), 0.0), 1.5);
  float fill = clamp((dot(N, Lfill) + 0.40) / 1.40, 0.0, 1.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

  color = toLinear(color) * (0.28 + 0.78 * key + 0.22 * fill);
  color += toLinear(vec3(1.0, 0.36, 0.70)) * rim * 0.26;
  color += toLinear(vec3(1.0, 0.78, 0.90)) * fresnel * 0.18;
  color *= 0.88 + 0.30 * vParticleTwinkle;

  float glowPulse = 0.90 + 0.18 * (0.5 + 0.5 * sin(uTime * 1.35));
  color *= glowPulse;
  float alpha = clamp((disc + halo) * vParticleAlpha * (0.84 + 0.16 * vParticleTwinkle)
    * (1.0 + flash * 0.32) * glowPulse, 0.0, 0.94);
  gl_FragColor = vec4(color, alpha);
}
`;

// Deterministic seeded PRNG so every flower bloom looks curated and organic
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds parametric grid BufferGeometry for a lily tepal:
 * x encodes u in [-1, 1], y encodes v in [0, 1].
 */
function createPetalPlaneGeometry(uSegments, vSegments) {
  const cols = uSegments + 1;
  const rows = vSegments + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  let pIdx = 0;
  let uvIdx = 0;
  for (let iy = 0; iy < rows; iy++) {
    // Slightly concentrate vertices near base & tip for smooth curvature
    const rawV = iy / vSegments;
    const v = rawV;
    for (let ix = 0; ix < cols; ix++) {
      const rawU = (ix / uSegments) * 2 - 1;
      // Slightly higher density near edges for crisp margin ruffling
      const u = Math.sign(rawU) * Math.pow(Math.abs(rawU), 0.92);
      positions[pIdx++] = u;
      positions[pIdx++] = v;
      positions[pIdx++] = 0;
      uvs[uvIdx++] = (u + 1) * 0.5;
      uvs[uvIdx++] = v;
    }
  }

  for (let iy = 0; iy < vSegments; iy++) {
    for (let ix = 0; ix < uSegments; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      // Counter-clockwise winding when viewed from the upper/inner flower face (+spineNormal)
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  // Generous bounding sphere so frustum culling never clips vertex-displaced petals
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0.8), 3.6);
  return geo;
}

/**
 * Builds thousands of fine hair-like velvet fibres along a petal's ruffled edges
 * and upper velvet margin in a single batched BufferGeometry (zero draw-call bloat).
 */
function createPetalFibresGeometry(fibreCount, seed) {
  const rng = createRng(Math.floor(seed * 9973) + 17);
  const segsPerHair = 3;
  const vertsPerHair = (segsPerHair + 1) * 2;
  const trisPerHair = segsPerHair * 2;

  const totalVerts = fibreCount * vertsPerHair;
  const positions = new Float32Array(totalVerts * 3);
  const rootUv = new Float32Array(totalVerts * 2);
  const hairLen = new Float32Array(totalVerts);
  const hairWidth = new Float32Array(totalVerts);
  const outAngle = new Float32Array(totalVerts);
  const curl = new Float32Array(totalVerts);
  const phase = new Float32Array(totalVerts);
  const segCoord = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(fibreCount * trisPerHair * 3);

  let vOffset = 0;
  let iOffset = 0;

  for (let h = 0; h < fibreCount; h++) {
    const isMarginHair = rng() < 0.78;
    const sideSign = rng() < 0.5 ? -1 : 1;

    // Marginal cilia densely line both ruffled edges; remaining hairs add soft surface fuzz
    let u;
    let v;
    let len;
    let width;

    if (isMarginHair) {
      u = sideSign * (0.91 + rng() * 0.09);
      // Concentrate along visible mid-to-upper petal margin
      v = 0.09 + Math.pow(rng(), 0.92) * 0.89;
      len = 0.075 + rng() * 0.125;
      width = 0.0028 + rng() * 0.0030;
    } else {
      u = sideSign * (0.48 + rng() * 0.44);
      v = 0.14 + rng() * 0.80;
      len = 0.042 + rng() * 0.065;
      width = 0.0022 + rng() * 0.0022;
    }

    const angleBias = (rng() - 0.5) * 1.4;
    const hairCurl = (rng() - 0.35) * 0.55;
    const hairPhase = rng() * Math.PI * 2;

    const baseVertex = vOffset;
    for (let s = 0; s <= segsPerHair; s++) {
      const t = s / segsPerHair;
      for (let side = -1; side <= 1; side += 2) {
        const idx3 = vOffset * 3;
        positions[idx3] = 0;
        positions[idx3 + 1] = 0;
        positions[idx3 + 2] = 0;

        const idx2 = vOffset * 2;
        rootUv[idx2] = u;
        rootUv[idx2 + 1] = v;

        hairLen[vOffset] = len;
        hairWidth[vOffset] = width;
        outAngle[vOffset] = angleBias;
        curl[vOffset] = hairCurl;
        phase[vOffset] = hairPhase;

        segCoord[idx2] = side;
        segCoord[idx2 + 1] = t;
        vOffset++;
      }
    }

    for (let s = 0; s < segsPerHair; s++) {
      const r0 = baseVertex + s * 2;
      const r1 = r0 + 1;
      const r2 = r0 + 2;
      const r3 = r0 + 3;
      indices[iOffset++] = r0;
      indices[iOffset++] = r1;
      indices[iOffset++] = r3;
      indices[iOffset++] = r0;
      indices[iOffset++] = r3;
      indices[iOffset++] = r2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aRootUv', new THREE.BufferAttribute(rootUv, 2));
  geo.setAttribute('aHairLen', new THREE.BufferAttribute(hairLen, 1));
  geo.setAttribute('aHairWidth', new THREE.BufferAttribute(hairWidth, 1));
  geo.setAttribute('aOutAngle', new THREE.BufferAttribute(outAngle, 1));
  geo.setAttribute('aCurl', new THREE.BufferAttribute(curl, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSegCoord', new THREE.BufferAttribute(segCoord, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0.8), 3.8);
  return geo;
}

function createSurfaceParticleGeometry(count, seed) {
  const rng = createRng(Math.floor(seed * 15491) + 903);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const reveal = new Float32Array(count);
  const phases = new Float32Array(count);
  const twinkles = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Slightly denser points near the petal margins and lower throat.
    let u = rng() * 2.0 - 1.0;
    if (rng() < 0.30) {
      const sign = rng() < 0.5 ? -1.0 : 1.0;
      u = sign * (0.72 + rng() * 0.27);
    }
    const v = 0.018 + Math.pow(rng(), 0.82) * 0.965;

    positions[i * 3] = u;
    positions[i * 3 + 1] = v;
    positions[i * 3 + 2] = 0.0;

    sizes[i] = 0.036 + rng() * 0.045;
    // Low-discrepancy reveal sequence avoids clumps and makes the bloom read as a flowing wave.
    phases[i] = rng();
    reveal[i] = (i * 0.61803398875 + phases[i] * 0.19) % 1.0;
    twinkles[i] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aParticleSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aReveal', new THREE.BufferAttribute(reveal, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.65, 0.7), 4.2);
  return geo;
}

const ULTRA_CONFIG = {
  uSegs: 72,
  vSegs: 104,
  fibresPerPetal: 920,
  particlesPerPetal: 36000,
  detailLevel: 1.28,
};

/**
 * Generates the 6 procedural tepals (3 inner petals + 3 outer sepals)
 * of a Stargazer pink lily, complete with velvet shaders and marginal fibres.
 */
export function createLilyPetals(lights, flowerVariation = 0) {
  const cfg = ULTRA_CONFIG;
  const group = new THREE.Group();
  group.name = 'LilyPetals';

  const sharedPlaneGeo = createPetalPlaneGeometry(cfg.uSegs, cfg.vSegs);
  const petals = [];
  const disposableGeos = [sharedPlaneGeo];
  const disposableMats = [];

  // Six tepals in two alternating botanical whorls of 3 (60 deg apart)
  // Oriented so a grand star-shaped lily opens cleanly toward the camera.
  const petalSpecs = [
    // Inner whorl (0°, 120°, 240° shifted by 30° for optimal sculptural composition)
    { angle: Math.PI * (30 / 180),  whorl: 0, len: 2.38, wid: 1.26, ruffle: 1.12, arch: 0.98, delay: 0.14, seed: 1.17 },
    { angle: Math.PI * (150 / 180), whorl: 0, len: 2.32, wid: 1.24, ruffle: 1.05, arch: 1.01, delay: 0.22, seed: 2.41 },
    { angle: Math.PI * (270 / 180), whorl: 0, len: 2.42, wid: 1.28, ruffle: 1.15, arch: 0.96, delay: 0.08, seed: 3.73 },
    // Outer whorl (90°, 210°, 330° — slightly narrower, more gracefully recurved)
    { angle: Math.PI * (90 / 180),  whorl: 1, len: 2.34, wid: 1.08, ruffle: 0.92, arch: 1.06, delay: 0.00, seed: 4.59 },
    { angle: Math.PI * (210 / 180), whorl: 1, len: 2.30, wid: 1.06, ruffle: 0.96, arch: 1.04, delay: 0.05, seed: 5.83 },
    { angle: Math.PI * (330 / 180), whorl: 1, len: 2.36, wid: 1.09, ruffle: 0.88, arch: 1.07, delay: 0.11, seed: 6.91 },
  ];

  for (let i = 0; i < petalSpecs.length; i++) {
    const spec = petalSpecs[i];
    const variationPhase = flowerVariation * 2.39996;
    const localJitter = Math.sin(variationPhase + i * 1.73);
    const angle = spec.angle + 0.026 * Math.sin(variationPhase * 0.7 + i * 1.19);
    const len = spec.len * (1.0 + 0.028 * localJitter);
    const wid = spec.wid * (1.0 + 0.042 * Math.cos(variationPhase + i * 1.31));
    const ruffle = spec.ruffle * (1.0 + 0.075 * localJitter);
    const arch = spec.arch * (1.0 + 0.022 * Math.cos(variationPhase + i * 0.91));
    const seed = spec.seed + flowerVariation * 5.713;
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;
    pivot.rotation.z = 0.012 * Math.sin(variationPhase + i * 2.2);
    // Outer whorl sits slightly lower on the receptacle to avoid z-fighting & add depth
    pivot.position.y = spec.whorl === 1 ? -0.045 : 0.01;

    const sharedUniforms = {
      uTime: { value: 0 },
      uBloom: { value: 0 },
      uLength: { value: len },
      uWidth: { value: wid },
      uWhorl: { value: spec.whorl },
      uSeed: { value: seed },
      uWindPhase: { value: i * 1.18 + seed * 0.4 },
      uRuffleAmp: { value: ruffle },
      uArchScale: { value: arch },
      uSurfaceOpacity: { value: 0.92 },
      uParticleOpacity: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    };

    const petalMat = new THREE.ShaderMaterial({
      vertexShader: PETAL_VERT,
      fragmentShader: petalFragSrc,
      side: THREE.DoubleSide,
      transparent: true,
      // Transparent surfaces must not write invisible/low-alpha depth that can black out other petals.
      depthWrite: false,
      uniforms: {
        ...sharedUniforms,
        uDetailLevel: { value: cfg.detailLevel },
        uKeyLightPos: { value: lights.keyPos },
        uRimLightPos: { value: lights.rimPos },
        uFillLightPos: { value: lights.fillPos },
      },
    });
    disposableMats.push(petalMat);

    const petalMesh = new THREE.Mesh(sharedPlaneGeo, petalMat);
    petalMesh.frustumCulled = false;
    petalMesh.renderOrder = 1;
    pivot.add(petalMesh);

    // Dense luminous point cloud sampled directly over the exact animated petal.
    // On bloom, loose points converge onto the sculpted surface and remain visible.
    const particleGeo = createSurfaceParticleGeometry(cfg.particlesPerPetal, seed + 0.31);
    disposableGeos.push(particleGeo);

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_PARTICLE_VERT,
      fragmentShader: SURFACE_PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        ...sharedUniforms,
        uKeyLightPos: { value: lights.keyPos },
        uRimLightPos: { value: lights.rimPos },
        uFillLightPos: { value: lights.fillPos },
      },
    });
    disposableMats.push(particleMat);

    const surfacePoints = new THREE.Points(particleGeo, particleMat);
    surfacePoints.frustumCulled = false;
    surfacePoints.renderOrder = 2;
    pivot.add(surfacePoints);

    // Fine hair-like fibres locked to the exact same petal shader uniforms
    const fibreGeo = createPetalFibresGeometry(cfg.fibresPerPetal, seed);
    disposableGeos.push(fibreGeo);

    const fibreMat = new THREE.ShaderMaterial({
      vertexShader: FIBRE_VERT,
      fragmentShader: fibreFragSrc,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: sharedUniforms,
    });
    disposableMats.push(fibreMat);

    const fibreMesh = new THREE.Mesh(fibreGeo, fibreMat);
    fibreMesh.frustumCulled = false;
    fibreMesh.renderOrder = 3;
    pivot.add(fibreMesh);

    group.add(pivot);
    petals.push({
      pivot,
      uniforms: sharedUniforms,
      delay: spec.delay,
      whorl: spec.whorl,
    });
  }

  return {
    group,
    totalFibres: cfg.fibresPerPetal * petalSpecs.length,
    totalParticles: cfg.particlesPerPetal * petalSpecs.length,
    update(elapsedTime, bloomProgress) {
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.uniforms.uTime.value = elapsedTime;
        // Staggered organic opening per petal (outer tepals lead slightly)
        const span = 1.0 - p.delay;
        const localRaw = THREE.MathUtils.clamp((bloomProgress - p.delay) / span, 0, 1);
        // Ease the petal tips open with a confident unfurl, then settle softly.
        const eased = 1 - Math.pow(1 - localRaw, 2.15);
        p.uniforms.uBloom.value = eased;
        // Keep the folded petal texture hidden until the head really starts opening.
        // Then let the velvet substrate yield to the bright surface particles.
        const surfaceReveal = THREE.MathUtils.smoothstep(eased, 0.10, 0.34);
        const particleTakeover = THREE.MathUtils.smoothstep(eased, 0.40, 0.82);
        p.uniforms.uSurfaceOpacity.value = 0.96 * surfaceReveal * (1.0 - particleTakeover)
          + 0.035 * particleTakeover;
        p.uniforms.uParticleOpacity.value = THREE.MathUtils.lerp(0.08, 1.04, THREE.MathUtils.smoothstep(eased, 0.02, 0.72));
        p.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 1.5);
      }
    },
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
