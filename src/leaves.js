import * as THREE from 'three';

const STEM_PARTICLE_VERT = `
  attribute vec3 aNormal;
  attribute vec3 aColor;
  attribute float aAlong;
  attribute float aSize;
  attribute float aSeed;
  attribute float aFlare;
  attribute float aScatter;

  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;
  uniform vec3 uKeyLightPos;
  uniform vec3 uRimLightPos;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vWave;
  varying float vFlare;

  void main() {
    // Growth and three soft solar-plasma wavefronts travel from the root to the flower.
    // Keep every botanical point completely hidden until its reveal actually starts.
    if (uGrowth <= 0.0001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vColor = vec3(0.0);
      vAlpha = 0.0;
      vSeed = aSeed;
      vWave = 0.0;
      vFlare = aFlare;
      return;
    }

    float frontDistance = uGrowth - aAlong;
    float ahead = max(-frontDistance, 0.0);

    // No pre-drawn silhouette: only a hairline of grains may lead the growth front.
    if (ahead > 0.018) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vColor = vec3(0.0);
      vAlpha = 0.0;
      vSeed = aSeed;
      vWave = 0.0;
      vFlare = aFlare;
      return;
    }

    vec3 n = normalize(aNormal);
    vec3 p = position;

    float settled = smoothstep(-0.025, 0.12, frontDistance);
    float assemblyBand = exp(-pow((frontDistance - 0.008) / 0.060, 2.0));
    float precursor = exp(-pow((frontDistance + 0.012) / 0.065, 2.0));
    float gatherHalo = exp(-pow((frontDistance + 0.018) / 0.085, 2.0));

    // Broad luminous front with two soft echoes, rather than a thin scanning line.
    float leadingWave = exp(-pow((frontDistance - 0.004) / 0.052, 2.0));
    float echoWaveA = 0.42 * exp(-pow((frontDistance - 0.155) / 0.050, 2.0));
    float echoWaveB = 0.19 * exp(-pow((frontDistance - 0.305) / 0.062, 2.0));

    float theta = atan(n.z, n.x);
    float rayField = 0.5 + 0.5 * cos(theta * 9.0 + aSeed * 5.2 - uTime * 0.42);
    float sharpRays = pow(max(rayField, 0.0), 11.0);
    float flowingArc = 0.5 + 0.5 * sin(theta * 2.0 + aAlong * 17.0 - uTime * 1.15 + aSeed * 4.0);
    float wave = clamp((leadingWave + echoWaveA + echoWaveB) * (0.76 + 0.24 * flowingArc), 0.0, 1.0);
    // These two quiet travelling fields remain active after the assembly front
    // has passed: soft luminous waves glide along each leaf and stem surface.
    float liveWaveA = pow(max(0.0, 0.5 + 0.5 * sin(uTime * 0.78 - aAlong * 12.5 + theta * 0.85 + aSeed * 0.22)), 8.0);
    float liveWaveB = pow(max(0.0, 0.5 + 0.5 * sin(uTime * 0.49 - aAlong * 7.0 - theta * 0.55 + aSeed * 0.13)), 10.0);
    float liveWave = liveWaveA * 0.12 + liveWaveB * 0.075;
    float flarePower = clamp(wave * (0.34 + 0.62 * sharpRays + 0.16 * flowingArc)
      + liveWave * 0.42 + gatherHalo * step(0.5, aFlare) * 0.08, 0.0, 1.0);
    // Permanent but restrained micro-flashes travel over the point-built stem/leaves.
    float idleSpark = pow(max(0.0, sin(uTime * 3.0 + aSeed * 26.0 + aAlong * 17.0)), 20.0);
    float idleSweep = exp(-pow((aAlong - fract(uTime * 0.105 + aSeed * 0.006)) / 0.055, 2.0));
    float surfaceFlash = clamp(idleSpark * 0.28 + idleSweep * 0.22 + liveWave * 0.62, 0.0, 0.48);

    // A wide mint-white grain cloud spirals in and locks onto the growth path.
    float settling = smoothstep(-0.025, 0.12, frontDistance);
    float assembly = exp(-pow((frontDistance + 0.012) / 0.090, 2.0));
    float orbit = uTime * 1.18 + aSeed * 18.0;
    vec3 microDrift = vec3(
      sin(orbit),
      0.34 * cos(orbit * 0.81),
      cos(orbit * 1.09)
    );
    float flareParticle = step(0.5, aFlare);
    p -= n * aScatter * settling;
    float gatherLift = assemblyBand * 0.115 + precursor * 0.065;
    float plasmaLift = wave * (0.022 + flareParticle * (0.035 + 0.045 * sharpRays + 0.020 * flowingArc));
    p += n * (assembly * (0.052 + gatherLift) + plasmaLift);
    p += microDrift * assembly * (0.028 + precursor * 0.052);

    // Fine particle curls gather around each growth front, then settle onto the surface.
    vec3 around = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + vec3(0.0001, 0.0, 0.0));
    float curl = sin(theta * 2.1 + aSeed * 12.0 + uTime * 1.75 + aAlong * 8.0);
    float gatherCurl = sin(orbit * 0.82 + theta * 1.7 + aAlong * 5.0);
    p += around * (curl * wave * flareParticle * (0.012 + 0.018 * sharpRays)
      + gatherCurl * assembly * (0.024 + aScatter * 0.16));

    float spiral = sin(aAlong * 22.0 - uTime * 1.35 + theta * 2.0 + aSeed * 3.0);
    p += n * spiral * (assemblyBand * 0.010 + assembly * aScatter * 0.08);

    float sway = pow(aAlong, 1.65);
    p.x += sin(uTime * 0.46 + aSeed * 2.0) * 0.007 * sway;
    p.z += cos(uTime * 0.37 + aSeed * 1.7) * 0.005 * sway;

    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vec3 N = normalize(mat3(modelMatrix) * n);
    vec3 V = normalize(cameraPosition - worldPos.xyz);
    vec3 Lkey = normalize(uKeyLightPos - worldPos.xyz);
    vec3 Lrim = normalize(uRimLightPos - worldPos.xyz);

    float diffuse = max(dot(N, Lkey), 0.0);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    float sideLight = max(dot(N, Lrim), 0.0);

    vec3 lit = aColor * (0.56 + diffuse * 0.68 + sideLight * 0.18);
    lit += vec3(0.010, 0.038, 0.014) * rim;

    // Keep the existing botanical green/mint/pearl-white palette. No yellow or gold.
    vec3 mintFlare = vec3(0.30, 0.88, 0.52);
    vec3 pearlFlare = vec3(0.82, 1.00, 0.90);
    lit = mix(lit, mintFlare, clamp(wave * (0.34 + flareParticle * 0.22) + surfaceFlash * 0.22, 0.0, 1.0));
    lit = mix(lit, pearlFlare, clamp(wave * wave * (0.18 + flareParticle * 0.25) + surfaceFlash * 0.42, 0.0, 1.0));
    lit += mintFlare * flarePower * flareParticle * 0.12;
    lit += pearlFlare * surfaceFlash * 0.16;
    lit += vec3(0.018, 0.075, 0.030) * assemblyBand;

    float glowPulse = 0.92 + 0.16 * (0.5 + 0.5 * sin(uTime * 1.35 + aSeed * 0.09));
    lit *= glowPulse;
    vColor = lit;
    float settledAlpha = clamp(0.22 + 0.76 * settled + 0.18 * precursor, 0.0, 1.0);
    float flareAlpha = flarePower * (0.28 + 0.66 * sharpRays);
    vAlpha = mix(settledAlpha + surfaceFlash * 0.13, flareAlpha + surfaceFlash * 0.10, flareParticle) * glowPulse;
    vSeed = aSeed;
    vWave = clamp(wave + liveWave * 0.55, 0.0, 1.0);
    vFlare = flareParticle;

    vec4 mvPos = viewMatrix * worldPos;
    float depthScale = 16.0 / max(1.0, -mvPos.z);
    float flareSize = 1.0 + flareParticle * (0.18 + sharpRays * 0.30) + surfaceFlash * 0.16;
    gl_PointSize = clamp(aSize * depthScale * uPixelRatio * (1.0 + wave * 0.42 + surfaceFlash * 0.12) * flareSize, 1.0, 5.6);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STEM_PARTICLE_FRAG = `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vWave;
  varying float vFlare;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = 1.0 - smoothstep(0.08, 0.36, d);
    float halo = exp(-d * d * 17.0) * 0.30;
    float flareHalo = exp(-d * d * 8.0) * vWave * vFlare * 0.92;
    float grain = 0.90 + 0.10 * sin(vSeed * 91.0);
    float sparkle = 0.82 + 0.18 * sin(vSeed * 147.0 + vWave * 8.0);

    vec3 color = vColor * grain * sparkle * (0.82 + halo * 0.42);
    color += vec3(0.14, 0.34, 0.22) * flareHalo;
    float alpha = (core * 0.73 + halo * 0.30 + flareHalo * 0.78) * vAlpha;
    gl_FragColor = vec4(color, alpha);
  }
`;

const BUD_FRAG = `
  precision highp float;

  uniform vec3 uKeyLightPos;
  uniform vec3 uRimLightPos;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  vec3 toLinear(vec3 srgb) {
    return pow(max(srgb, vec3(0.0)), vec3(2.2));
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 Lkey = normalize(uKeyLightPos - vWorldPos);
    vec3 Lrim = normalize(uRimLightPos - vWorldPos);

    float v = vUv.y;
    // Sculpted unopened lily bud: rich green base -> dusty rose -> vibrant hot-magenta tip
    vec3 budGreen = toLinear(vec3(0.18, 0.48, 0.14));
    vec3 budBlush = toLinear(vec3(0.84, 0.32, 0.58));
    vec3 budPink  = toLinear(vec3(0.95, 0.10, 0.48));

    vec3 col = mix(budGreen, budBlush, smoothstep(0.12, 0.52, v));
    col = mix(col, budPink, smoothstep(0.42, 0.92, v));

    float rib = 0.5 + 0.5 * cos(vUv.x * 6.283185 * 3.0);
    col = mix(col * 0.78, col * 1.12, smoothstep(0.18, 0.85, rib));

    float diffKey = clamp((dot(N, Lkey) + 0.32) / 1.32, 0.0, 1.0);
    float diffRim = clamp((dot(N, Lrim) + 0.22) / 1.22, 0.0, 1.0);
    vec3 H = normalize(Lkey + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0) * 0.18;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    vec3 lit = col * (vec3(0.07, 0.04, 0.06) + vec3(1.15, 1.08, 1.10) * diffKey + toLinear(vec3(1.0, 0.38, 0.74)) * diffRim * 0.45);
    lit += toLinear(vec3(1.0, 0.78, 0.92)) * spec;
    lit += toLinear(vec3(1.0, 0.40, 0.72)) * fresnel * 0.28;

    gl_FragColor = vec4(lit, 1.0);
  }
`;

const BUD_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

/**
 * Builds a realistic fluted, pointed unopened lily bud (3 folded tepal ribs).
 */
function createLilyBudGeometry(length = 1.05, maxRadius = 0.21) {
  const radialSegs = 30;
  const heightSegs = 28;
  const geo = new THREE.CylinderGeometry(0.002, 0.042, length, radialSegs, heightSegs, false);
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const v = THREE.MathUtils.clamp(y / length, 0, 1);
    const angle = Math.atan2(z, x);

    // Swollen pointed tear-drop lily bud profile
    const profile = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.76);
    // Three subtle triangular ribs matching the 3 outer folded sepals
    const rib = 1.0 + 0.11 * Math.cos(angle * 3.0) * Math.sin(v * Math.PI);
    const r = (0.032 * (1 - v) + maxRadius * profile) * rib;

    // Graceful slight botanical curve toward tip
    const curveX = 0.09 * v * v;
    pos.setXYZ(i, Math.cos(angle) * r + curveX, y, Math.sin(angle) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Samples the stem surface as a dense, deterministic 3D point cloud.
 * The tube is not rendered as a solid mesh: its visible skin is made of grains.
 */
function createStemParticleGeometry(curve, variation = 0) {
  const rows = 320;
  const around = 88;
  const surfaceCount = rows * around;
  const helixCount = 1800;
  const flareCount = 1900;
  const count = surfaceCount + helixCount + flareCount;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const scatter = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const along = new Float32Array(count);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const flareFlags = new Float32Array(count);

  // Pre-sample the spline so thousands of particles can reuse its frames.
  const lookupCount = 900;
  const centers = [];
  const tangents = [];
  for (let i = 0; i <= lookupCount; i++) {
    const t = i / lookupCount;
    centers.push(curve.getPointAt(t));
    tangents.push(curve.getTangentAt(t).normalize());
  }

  let seed = 0x4c494c59 + Math.round(variation * 7919);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const zAxis = new THREE.Vector3(0, 0, 1);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const temp = new THREE.Vector3();

  function writeParticle(index, t, theta, radialJitter, size, particleSeed, isRidge = false, isFlare = false) {
    const f = t * lookupCount;
    const i0 = Math.min(lookupCount - 1, Math.floor(f));
    const mix = f - i0;
    const center = centers[i0].clone().lerp(centers[i0 + 1], mix);
    const tangent = tangents[i0].clone().lerp(tangents[i0 + 1], mix).normalize();
    const reference = Math.abs(tangent.dot(zAxis)) > 0.90 ? xAxis : zAxis;
    const side = temp.crossVectors(tangent, reference).normalize().clone();
    const up = new THREE.Vector3().crossVectors(tangent, side).normalize();
    const radial = side.multiplyScalar(Math.cos(theta)).add(up.multiplyScalar(Math.sin(theta))).normalize();

    const taper = THREE.MathUtils.lerp(1.08, 0.54, t);
    const targetRadius = 0.050 * taper;
    const radius = targetRadius * radialJitter;
    const jitter = isRidge ? 0.0012 : 0.0026;
    const px = center.x + radial.x * radius + (rand() - 0.5) * jitter;
    const py = center.y + radial.y * radius + (rand() - 0.5) * jitter;
    const pz = center.z + radial.z * radius + (rand() - 0.5) * jitter;

    positions[index * 3] = px;
    positions[index * 3 + 1] = py;
    positions[index * 3 + 2] = pz;
    normals[index * 3] = radial.x;
    normals[index * 3 + 1] = radial.y;
    normals[index * 3 + 2] = radial.z;

    // Irregular chlorophyll tones: deep forest, laurel green, and sparse fresh flecks.
    const pattern = 0.5 + 0.5 * Math.sin(theta * 3.0 + t * 9.0 + variation * 2.1);
    const noise = rand();
    let r = 0.025 + 0.030 * pattern + 0.010 * noise;
    let g = 0.105 + 0.105 * pattern + 0.055 * noise;
    let b = 0.040 + 0.040 * pattern + 0.020 * noise;
    if (isRidge || noise > 0.91) {
      r += 0.025;
      g += 0.095;
      b += 0.018;
    }
    if (isFlare) {
      r += 0.018;
      g += 0.070;
      b += 0.040;
    }
    // Keep direct linear shader values; the point shader uses these as the lit grain pigment.
    colors[index * 3] = r;
    colors[index * 3 + 1] = g;
    colors[index * 3 + 2] = b;

    along[index] = t;
    sizes[index] = size;
    seeds[index] = particleSeed;
    flareFlags[index] = isFlare ? 1.0 : 0.0;
    scatter[index] = isFlare ? Math.max(0.0, radius - targetRadius) : 0.0;
  }

  // Ordered rings with organic jitter keep the stem dense, but visibly particulate.
  for (let row = 0; row < rows; row++) {
    const baseT = row / (rows - 1);
    for (let col = 0; col < around; col++) {
      const index = row * around + col;
      const t = THREE.MathUtils.clamp(baseT + (rand() - 0.5) * (0.42 / rows), 0, 1);
      const theta = (col / around) * Math.PI * 2 + (rand() - 0.5) * 0.12 + t * 2.8;
      const radialJitter = 0.89 + rand() * 0.16;
      writeParticle(index, t, theta, radialJitter, 0.82 + rand() * 0.82, rand());
    }
  }

  // Fine spiral epidermal ridges add natural botanical grain, not a smooth plastic tube.
  for (let i = 0; i < helixCount; i++) {
    const index = surfaceCount + i;
    const t = (i + rand()) / helixCount;
    const strand = i % 4;
    const theta = t * Math.PI * 2 * (5.5 + strand * 0.42) + strand * Math.PI * 0.5;
    writeParticle(index, t, theta, 1.015 + rand() * 0.025, 0.68 + rand() * 0.65, rand(), true);
  }

  // Free halo grains form three soft, radial plasma arcs around the moving growth front.
  for (let i = 0; i < flareCount; i++) {
    const index = surfaceCount + helixCount + i;
    const t = (i + rand()) / flareCount;
    const theta = rand() * Math.PI * 2;
    const radialJitter = 1.40 + rand() * 2.60;
    writeParticle(index, t, theta, radialJitter, 0.60 + rand() * 0.72, rand(), true, true);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aFlare', new THREE.BufferAttribute(flareFlags, 1));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds each lanceolate leaf as a dense emerald point cloud, using the same
 * shader and travelling reveal as the particle stems.
 */
function createLeafParticleGeometry(spec, variation = 0) {
  const rows = 228;
  const columns = 54;
  const count = rows * columns;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const along = new Float32Array(count);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const flareFlags = new Float32Array(count);
  const scatter = new Float32Array(count);

  let seed = 0x51f15e + Math.round(variation * 104729);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function evalLeaf(u, v) {
    const vc = THREE.MathUtils.clamp(v, 0, 1);
    const absU = Math.abs(u);
    const widthProfile = Math.pow(
      Math.sin(Math.pow(vc, 0.76) * Math.PI),
      0.72,
    ) * THREE.MathUtils.lerp(0.24, 1.0, THREE.MathUtils.smoothstep(vc, 0.0, 0.14));

    const x = u * spec.wid * 0.5 * widthProfile;
    const s = vc * spec.len;
    const z = s * Math.cos(spec.arch * 0.42 * vc);
    const y = s * Math.sin(0.62 - spec.arch * 0.88 * Math.pow(vc, 1.12))
      - 0.18 * spec.arch * vc * vc;
    const cup = (0.085 * absU - 0.045 * Math.exp(-u * u * 30.0))
      * Math.sin(vc * Math.PI);

    const twist = spec.twist * vc;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    return new THREE.Vector3(
      x * ct - (y + cup) * st,
      x * st + (y + cup) * ct,
      z,
    );
  }

  const du = 0.012;
  const dv = 0.006;

  for (let row = 0; row < rows; row++) {
    const v = row / (rows - 1);
    for (let col = 0; col < columns; col++) {
      const index = row * columns + col;
      const u = (col / (columns - 1)) * 2.0 - 1.0;

      const p = evalLeaf(u, v);
      const pu0 = evalLeaf(Math.max(-1.0, u - du), v);
      const pu1 = evalLeaf(Math.min(1.0, u + du), v);
      const pv0 = evalLeaf(u, Math.max(0.0, v - dv));
      const pv1 = evalLeaf(u, Math.min(1.0, v + dv));
      const n = new THREE.Vector3()
        .crossVectors(pu1.sub(pu0), pv1.sub(pv0))
        .normalize();
      if (n.y < 0) n.negate();

      // Break the perfect grid with tiny natural grain jitter.
      const jitter = 0.0015;
      p.x += (rand() - 0.5) * jitter;
      p.y += (rand() - 0.5) * jitter;
      p.z += (rand() - 0.5) * jitter;

      const gatherParticle = (index + Math.round(variation * 13)) % 9 === 0;
      const scatterDistance = gatherParticle ? 0.075 + rand() * 0.16 : 0.0;
      p.addScaledVector(n, scatterDistance);

      positions[index * 3] = p.x;
      positions[index * 3 + 1] = p.y;
      positions[index * 3 + 2] = p.z;
      normals[index * 3] = n.x;
      normals[index * 3 + 1] = n.y;
      normals[index * 3 + 2] = n.z;

      const absU = Math.abs(u);
      const midrib = Math.exp(-u * u * 58.0);
      const vein = 0.5 + 0.5 * Math.cos(absU * 31.0 - v * 3.5);
      const edge = THREE.MathUtils.smoothstep(absU, 0.72, 1.0);
      const noise = rand();
      const r = 0.018 + 0.035 * midrib + 0.012 * edge + 0.008 * noise;
      const g = 0.13 + 0.105 * (1.0 - edge) + 0.075 * midrib + 0.025 * vein + 0.025 * noise;
      const b = 0.045 + 0.045 * (1.0 - edge) + 0.022 * midrib + 0.014 * noise;

      colors[index * 3] = r;
      colors[index * 3 + 1] = g;
      colors[index * 3 + 2] = b;
      along[index] = v;
      sizes[index] = 0.82 + rand() * 0.94 + midrib * 0.20;
      seeds[index] = rand();
      flareFlags[index] = gatherParticle ? 1.0 : 0.0;
      scatter[index] = scatterDistance;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aFlare', new THREE.BufferAttribute(flareFlags, 1));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Creates the stem, spiral lanceolate leaves, and two unopened pink-tinged lily buds.
 */
export function createBotanicalStructure(lights, flowerVariation = 0) {
  const group = new THREE.Group();
  group.name = 'BotanicalStructure';

  const disposableGeos = [];
  const disposableMats = [];

  // Graceful S-curved stem rising from bottom-left into the upper-center flower head
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, -3.95, -0.10),
    new THREE.Vector3(-0.115, -2.55, -0.085),
    new THREE.Vector3(-0.075, -1.18, -0.045),
    new THREE.Vector3(-0.025, -0.15, -0.015),
    new THREE.Vector3(0.02, 0.58, 0.0),
  ]);

  const stemGeo = createStemParticleGeometry(stemCurve, flowerVariation);
  disposableGeos.push(stemGeo);

  const stemUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uKeyLightPos: { value: lights.keyPos },
    uRimLightPos: { value: lights.rimPos },
  };

  const stemMat = new THREE.ShaderMaterial({
    vertexShader: STEM_PARTICLE_VERT,
    fragmentShader: STEM_PARTICLE_FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: stemUniforms,
  });
  disposableMats.push(stemMat);

  const stemMesh = new THREE.Points(stemGeo, stemMat);
  stemMesh.name = 'StemParticleSkin';
  stemMesh.frustumCulled = false;
  stemMesh.renderOrder = 2;
  group.add(stemMesh);

  // Five lanceolate leaves are sampled as fine emerald point clouds, matching the stem grain.
  const leafSpecs = [
    { t: 0.24, rotY: -1.22, tiltX: 0.16, len: 1.72, wid: 0.39, arch: 0.84, twist:  0.18 },
    { t: 0.37, rotY:  1.46, tiltX: 0.12, len: 1.62, wid: 0.36, arch: 0.78, twist: -0.18 },
    { t: 0.51, rotY: -2.18, tiltX: 0.16, len: 1.54, wid: 0.34, arch: 0.76, twist:  0.15 },
    { t: 0.64, rotY:  0.72, tiltX: 0.09, len: 1.43, wid: 0.32, arch: 0.72, twist: -0.14 },
    { t: 0.75, rotY:  2.30, tiltX: 0.12, len: 1.24, wid: 0.29, arch: 0.68, twist:  0.12 },
  ];

  const leaves = [];
  for (let i = 0; i < leafSpecs.length; i++) {
    const spec = leafSpecs[i];
    const nodePos = stemCurve.getPointAt(spec.t);
    const pivot = new THREE.Group();
    pivot.position.copy(nodePos);
    pivot.rotation.set(spec.tiltX, spec.rotY, 0);

    const leafGeo = createLeafParticleGeometry(spec, flowerVariation * 7 + i + 1);
    disposableGeos.push(leafGeo);

    const uniforms = {
      uTime: { value: 0 },
      uGrowth: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      uKeyLightPos: { value: lights.keyPos },
      uRimLightPos: { value: lights.rimPos },
    };

    const leafMat = new THREE.ShaderMaterial({
      vertexShader: STEM_PARTICLE_VERT,
      fragmentShader: STEM_PARTICLE_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
    });
    disposableMats.push(leafMat);

    const points = new THREE.Points(leafGeo, leafMat);
    points.name = `LeafParticleCloud_${i + 1}`;
    points.frustumCulled = false;
    points.renderOrder = 3;
    pivot.add(points);
    group.add(pivot);

    leaves.push({
      pivot,
      basePos: nodePos.clone(),
      t: spec.t,
      uniforms,
      particleCount: leafGeo.attributes.position.count,
    });
  }

  // Two sculpted unopened pink-blushed lily buds branching from upper stem
  const budMat = new THREE.ShaderMaterial({
    vertexShader: BUD_VERT,
    fragmentShader: BUD_FRAG,
    uniforms: {
      uKeyLightPos: { value: lights.keyPos },
      uRimLightPos: { value: lights.rimPos },
    },
  });
  disposableMats.push(budMat);

  const pedicelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#244b2c'),
    roughness: 0.72,
    metalness: 0.0,
  });
  disposableMats.push(pedicelMat);

  const budSpecs = [
    // One understated companion bud keeps the bouquet botanical without cluttering the stems.
    { t: 0.70, offset: new THREE.Vector3(-0.62, 0.61, -0.22), rot: new THREE.Euler(0.12, 0.28, 0.66), len: 0.84, rad: 0.16 },
  ];

  const buds = [];
  for (let i = 0; i < budSpecs.length; i++) {
    const spec = budSpecs[i];
    const attach = stemCurve.getPointAt(spec.t);
    const budPivot = new THREE.Group();
    budPivot.position.copy(attach);

    // Delicate curved pedicel stalk connecting stem to bud
    const mid = spec.offset.clone().multiplyScalar(0.55);
    mid.y += 0.14;
    const pedicelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      mid,
      spec.offset.clone(),
    ]);
    const pedGeo = new THREE.TubeGeometry(pedicelCurve, 24, 0.019, 8, false);
    disposableGeos.push(pedGeo);
    budPivot.add(new THREE.Mesh(pedGeo, pedicelMat));

    const budGeo = createLilyBudGeometry(spec.len, spec.rad);
    disposableGeos.push(budGeo);
    const budMesh = new THREE.Mesh(budGeo, budMat);
    budMesh.scale.setScalar(0.88);
    budMesh.position.copy(spec.offset);
    budMesh.rotation.copy(spec.rot);
    budPivot.add(budMesh);

    budPivot.scale.setScalar(0.001);
    group.add(budPivot);
    buds.push({ pivot: budPivot, basePos: attach.clone(), t: spec.t, phase: i * 2.1 + 0.7 });
  }

  const topPoint = stemCurve.getPointAt(1.0);

  return {
    group,
    stemTop: topPoint,
    stemParticleCount: stemGeo.attributes.position.count,
    leafParticleCount: leaves.reduce((sum, leaf) => sum + leaf.particleCount, 0),
    getAnimatedStemTop(elapsedTime, stemGrowth) {
      const swayX = Math.sin(elapsedTime * 0.52) * 0.042 * stemGrowth;
      const swayZ = Math.cos(elapsedTime * 0.41 + 0.9) * 0.028 * stemGrowth;
      return new THREE.Vector3(topPoint.x + swayX, topPoint.y, topPoint.z + swayZ);
    },
    update(elapsedTime, stemProgress, leafProgress) {
      stemUniforms.uTime.value = elapsedTime;
      stemUniforms.uGrowth.value = stemProgress;
      stemUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 1.5);

      for (let i = 0; i < leaves.length; i++) {
        const l = leaves[i];
        l.uniforms.uTime.value = elapsedTime;
        l.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 1.5);
        // The leaf's own particle front follows the stem node, then gently fans toward its tip.
        const swayX = Math.sin(elapsedTime * 0.52) * 0.042 * Math.pow(l.t, 1.8) * stemProgress;
        const swayZ = Math.cos(elapsedTime * 0.41 + 0.9) * 0.028 * Math.pow(l.t, 1.8) * stemProgress;
        l.pivot.position.set(l.basePos.x + swayX, l.basePos.y, l.basePos.z + swayZ);

        const trigger = l.t * 0.58;
        const raw = THREE.MathUtils.clamp((leafProgress - trigger) / 0.48, 0, 1);
        l.uniforms.uGrowth.value = 1 - Math.pow(1 - raw, 2.25);
      }

      for (let i = 0; i < buds.length; i++) {
        const b = buds[i];
        const swayX = Math.sin(elapsedTime * 0.52) * 0.042 * Math.pow(b.t, 1.8) * stemProgress;
        const swayZ = Math.cos(elapsedTime * 0.41 + 0.9) * 0.028 * Math.pow(b.t, 1.8) * stemProgress;
        b.pivot.position.set(b.basePos.x + swayX, b.basePos.y, b.basePos.z + swayZ);

        const trigger = b.t * 0.80;
        const raw = THREE.MathUtils.clamp((leafProgress - trigger) / 0.34, 0, 1);
        const eased = 1 - Math.pow(1 - raw, 2.5);
        b.pivot.scale.setScalar(Math.max(0.001, eased));
        // Gentle breeze bob on buds
        b.pivot.rotation.z = Math.sin(elapsedTime * 0.85 + b.phase) * 0.035 * eased;
      }
    },
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
