import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createLilyFlower } from './flower.js';
import { createAtmosphericParticles } from './particles.js';
import { createMorphoButterfly } from './butterfly.js';
import { FLOWER_START_OFFSETS, getBloomStateAtTime } from './animation.js';

const AURA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAG = `
  precision highp float;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - vec2(0.50, 0.55)) * vec2(1.15, 1.0);
    float d = length(p);
    float glow = exp(-d * d * 11.5) * 0.040;
    float halo = exp(-d * d * 4.0) * 0.013;
    vec3 col = vec3(0.42, 0.015, 0.16) * glow
             + vec3(0.12, 0.006, 0.08) * halo;
    gl_FragColor = vec4(col * uIntensity, 1.0);
  }
`;

// This edition is deliberately ULTRA-only: full-resolution geometry, fibres,
// 36k surface particles per tepal (648k across all three flowers), and the highest render scale are always active.
const ULTRA_PROFILE = {
  // Keep the dense point and bloom passes stable on high-DPI integrated GPUs.
  maxDpr: 1.5,
  bloomStrength: 0.46,
  bloomRadius: 0.72,
  bloomThreshold: 0.48,
};

// Three blooms grow from a tight shared base and face outward at 120-degree
// intervals. Their backs meet toward the bouquet centre, so an orbit always
// brings a flower's face toward the viewer instead of presenting one flat wall.
const FLOWER_LAYOUT = [
  { name: 'Center Lily', x: 0.00, y: 0.06, z: 0.34, scale: 0.86, yaw: 0.00, roll: -0.018, delay: FLOWER_START_OFFSETS[0] },
  { name: 'Left Lily',   x: -0.30, y: -0.10, z: -0.17, scale: 0.78, yaw: -2.0943951, roll: -0.048, delay: FLOWER_START_OFFSETS[1] },
  { name: 'Right Lily',  x: 0.30, y: -0.08, z: -0.17, scale: 0.79, yaw: 2.0943951, roll: 0.045, delay: FLOWER_START_OFFSETS[2] },
];

function createFloralArrangement(lights) {
  const root = new THREE.Group();
  root.name = 'LiliumBouquetOrbitRig';

  const flowers = FLOWER_LAYOUT.map((spec, index) => {
    const flower = createLilyFlower(lights, index);
    flower.root.name = spec.name.replaceAll(' ', '');
    flower.root.position.set(spec.x, spec.y, spec.z);
    flower.root.scale.setScalar(spec.scale);
    flower.root.rotation.set(0, spec.yaw, spec.roll);
    root.add(flower.root);
    return { flower, delay: spec.delay, index };
  });

  const butterfly = createMorphoButterfly();
  root.add(butterfly.group);

  return {
    root,
    flowers,
    butterfly,
    totalFibres: flowers.reduce((sum, item) => sum + item.flower.totalFibres, 0),
    totalParticles: flowers.reduce((sum, item) => sum + item.flower.totalParticles, 0),
    totalStemParticles: flowers.reduce((sum, item) => sum + item.flower.totalStemParticles, 0),
    update(elapsedTime, state) {
      for (const item of flowers) {
        const localTime = Math.max(0, state.seqTime - item.delay);
        const localState = getBloomStateAtTime(localTime, state.idleTime);
        item.flower.update(elapsedTime + item.index * 0.37, localState);
      }
      butterfly.update(elapsedTime, state.bloomProgress);
    },
    dispose() {
      for (const item of flowers) item.flower.dispose();
      butterfly.dispose();
    },
  };
}

/**
 * Three.js stage: three separately blooming lilies, slow 360-degree bouquet orbit,
 * Morpho butterfly, atmospheric pollen, pointer parallax and soft cinematic bloom.
 */
export function createBloomScene(container) {
  const profile = ULTRA_PROFILE;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#000000');

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  function computeCameraZ(w, h) {
    const aspect = w / Math.max(h, 1);
    // Extra horizontal breathing room for the three-flower arrangement.
    return Math.max(12.0, 9.8 / Math.max(aspect, 0.44));
  }

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
  const baseCamPos = new THREE.Vector3(0.0, -3.78, computeCameraZ(width, height));
  // The lower camera origin lets the opening rise through the stems toward the flowers.
  const baseLookAt = new THREE.Vector3(0.0, -0.78, 0.0);
  camera.position.copy(baseCamPos);
  camera.lookAt(baseLookAt);
  // Add camera to the scene so its rear-mounted aura backdrop follows the full orbit.
  scene.add(camera);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.99;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    profile.bloomStrength,
    profile.bloomRadius,
    profile.bloomThreshold,
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  const lights = {
    keyPos: new THREE.Vector3(3.6, 4.4, 6.2),
    rimPos: new THREE.Vector3(-4.2, 3.2, -4.6),
    fillPos: new THREE.Vector3(-2.6, -2.2, 4.2),
  };

  scene.add(new THREE.AmbientLight('#2d1426', 0.72));

  const keyLight = new THREE.DirectionalLight('#fff3f6', 2.25);
  keyLight.position.copy(lights.keyPos);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight('#ff73bd', 3.35, 22, 1.45);
  rimLight.position.copy(lights.rimPos);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight('#9e477d', 1.28, 17, 1.55);
  fillLight.position.copy(lights.fillPos);
  scene.add(fillLight);

  const pearlAccent = new THREE.PointLight('#d8fff0', 0.82, 14, 1.65);
  pearlAccent.position.set(2.2, 2.1, 4.2);
  scene.add(pearlAccent);

  const auraGeo = new THREE.PlaneGeometry(24, 24);
  const auraUniforms = { uIntensity: { value: 0 } };
  const auraMat = new THREE.ShaderMaterial({
    vertexShader: AURA_VERT,
    fragmentShader: AURA_FRAG,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: auraUniforms,
  });
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  // Keep the subtle rose halo behind the camera so it never blocks the flowers from the rear.
  auraMesh.position.set(0, 0, -20);
  camera.add(auraMesh);

  let arrangement = createFloralArrangement(lights);
  let particles = createAtmosphericParticles();
  scene.add(arrangement.root);
  scene.add(particles.points);

  const pointerTarget = { x: 0, y: 0 };
  const pointerCurrent = { x: 0, y: 0 };
  let orbitAngle = -0.12;
  let lastElapsedTime = 0;

  const onPointerMove = (e) => {
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerTarget.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerTarget.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
  };
  const onPointerLeave = () => {
    pointerTarget.x = 0;
    pointerTarget.y = 0;
  };
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerleave', onPointerLeave);

  function resize() {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    pixelRatio = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
    camera.aspect = w / h;
    baseCamPos.z = computeCameraZ(w, h);
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  }

  function render(elapsedTime, state) {
    const dt = Math.min(0.05, Math.max(0, elapsedTime - lastElapsedTime));
    lastElapsedTime = elapsedTime;

    pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.045;
    pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.045;

    // Begin with a confident cinematic orbit, then ease the camera speed down
    // continuously so the finished bouquet settles into a slow, graceful turn.
    const orbitSlowdown = THREE.MathUtils.smoothstep(elapsedTime, 2.0, 18.0);
    const orbitRate = THREE.MathUtils.lerp(1.025, 0.36, orbitSlowdown);
    orbitAngle += dt * orbitRate;

    // Keep the radial three-flower formation intact while allowing a very soft botanical sway.
    arrangement.root.rotation.y = pointerCurrent.x * 0.014;
    arrangement.root.rotation.z = Math.sin(elapsedTime * 0.16) * 0.009;
    arrangement.root.rotation.x = Math.sin(elapsedTime * 0.13) * 0.012;

    // Dolly forward while rising from the lower stem to the flower heads, then hold
    // that closer framing while the slow orbit keeps the bouquet moving.
    const dollyPhase = state.seqTime;
    const dollyIn = THREE.MathUtils.smoothstep(dollyPhase, 0.08, 6.4);
    const dollyEnvelope = THREE.MathUtils.clamp(dollyIn, 0.0, 1.0);
    const riseIn = THREE.MathUtils.smoothstep(dollyPhase, 0.18, 7.3);
    const cameraRise = riseIn;
    const targetLift = -2.0 * (1.0 - riseIn) + 0.85 * cameraRise;
    const slowBreath = Math.sin(elapsedTime * 0.28) * 0.003;
    const pushPull = Math.cos(elapsedTime * 0.88);
    // Repeat a pronounced optical-axis push, then a smaller ease back.
    const zoomFactor = THREE.MathUtils.clamp(
      0.78 - 0.12 * dollyEnvelope + pushPull * 0.10 + slowBreath,
      0.54,
      0.90,
    );

    const slowSideTrack = Math.sin(elapsedTime * 0.12) * 0.11;
    const slowVerticalTrack = Math.sin(elapsedTime * 0.095 + 0.8) * 0.055;
    const lookTarget = new THREE.Vector3(
      baseLookAt.x + pointerCurrent.x * 0.012 + slowSideTrack,
      baseLookAt.y + targetLift + pointerCurrent.y * 0.045 + slowVerticalTrack,
      baseLookAt.z,
    );

    // Scale the camera's full 3D offset from a moving botanical target: this is
    // a physical dolly with a deliberate low-to-high camera track, not a FOV zoom.
    const baseOffset = new THREE.Vector3(
      baseCamPos.x - baseLookAt.x,
      baseCamPos.y - baseLookAt.y,
      baseCamPos.z - baseLookAt.z,
    );
    baseOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitAngle);
    camera.position.copy(lookTarget).addScaledVector(baseOffset, zoomFactor);
    camera.lookAt(lookTarget);

    // A restrained global pearl flare lands as each of the three heads reaches
    // its opening moment. It is a light pulse, not a geometric ring or a strobe.
    const pulseAt = (center, width) => Math.exp(-Math.pow((state.seqTime - center) / width, 2.0));
    const openingBurst = Math.max(
      ...FLOWER_START_OFFSETS.map((delay) => pulseAt(delay + 3.35, 0.34)),
    );
    const glowPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 1.35);
    bloomPass.strength = 0.36 + glowPulse * 0.18 + openingBurst * 0.18;
    rimLight.intensity = 2.85 + glowPulse * 0.85 + openingBurst * 1.05;
    fillLight.intensity = 1.00 + glowPulse * 0.32 + openingBurst * 0.38;
    pearlAccent.intensity = 0.48 + glowPulse * 0.44;
    auraUniforms.uIntensity.value = 0.78 * state.bloomProgress * (0.90 + glowPulse * 0.10)
      + openingBurst * 0.16;

    arrangement.update(elapsedTime, state);
    // Fine drifting motes appear during the stem/leaf build, then mature into
    // the full pollen field as the blossoms finish opening.
    const atmosphereReveal = Math.max(
      state.pollenProgress,
      state.stemProgress * 0.46,
      state.leafProgress * 0.24,
    );
    particles.update(elapsedTime, atmosphereReveal, pixelRatio);

    composer.render();
  }

  function dispose() {
    container.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('pointerleave', onPointerLeave);
    arrangement.dispose();
    particles.dispose();
    camera.remove(auraMesh);
    scene.remove(camera);
    auraGeo.dispose();
    auraMat.dispose();
    composer.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    render,
    resize,
    getFibreCount: () => arrangement.totalFibres,
    getParticleCount: () => arrangement.totalParticles,
    getStemParticleCount: () => arrangement.totalStemParticles,
    getFlowerCount: () => arrangement.flowers.length,
    dispose,
  };
}
