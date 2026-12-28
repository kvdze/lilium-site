import * as THREE from 'three';

const WING_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPosition;

  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mv.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const WING_FRAG = `
  precision highp float;
  uniform float uTime;
  uniform float uHind;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPosition;

  vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 uv = vUv;
    float span = uv.x;
    float chord = uv.y;
    float iridescence = 0.5 + 0.5 * sin(span * 11.0 - chord * 8.0 + uTime * 0.38);
    float softSweep = pow(max(0.0, 0.5 + 0.5 * sin(uTime * 0.72 - span * 7.0 + chord * 2.4)), 5.0);

    vec3 mint = toLinear(vec3(0.42, 0.92, 0.74));
    vec3 rose = toLinear(vec3(0.93, 0.30, 0.60));
    vec3 lilacPearl = toLinear(vec3(0.76, 0.52, 0.76));
    vec3 deepRose = toLinear(vec3(0.20, 0.045, 0.16));
    vec3 col = mix(mint, rose, smoothstep(0.10, 0.88, span) * 0.68);
    col = mix(col, lilacPearl, iridescence * 0.20 + uHind * 0.08);

    float midribPath = 0.5 + 0.025 * sin(span * 4.0);
    float veinField = exp(-pow((chord - midribPath) / 0.009, 2.0)) * smoothstep(0.03, 0.24, span);
    for (int i = 0; i < 6; i++) {
      float index = float(i);
      float endChord = 0.08 + index * 0.165;
      float path = mix(0.5, endChord, smoothstep(0.08, 0.94, span));
      float vein = exp(-pow((chord - path) / 0.007, 2.0))
        * smoothstep(0.07, 0.22, span) * (1.0 - smoothstep(0.84, 0.98, span));
      veinField = max(veinField, vein);
    }
    float crossVeins = pow(max(0.0, 0.5 + 0.5 * sin(chord * 49.0 + span * 17.0)), 15.0);
    float scaleGrain = hash21(floor(uv * vec2(74.0, 104.0)));
    col *= 0.94 + scaleGrain * 0.10;
    col += toLinear(vec3(0.92, 0.98, 0.95)) * veinField * 0.34;
    col += toLinear(vec3(0.58, 0.94, 0.81)) * crossVeins * 0.045;
    col += toLinear(vec3(1.0, 0.91, 0.98)) * softSweep * 0.09;

    float edge = max(smoothstep(0.89, 0.99, span), max(1.0 - smoothstep(0.0, 0.045, chord), smoothstep(0.955, 1.0, chord)));
    col = mix(col, deepRose, edge * 0.62);

    vec2 eyeOffset = (uv - vec2(0.78, 0.50)) * vec2(1.0, 1.35);
    float eyeRadius = length(eyeOffset);
    float eyeRing = exp(-pow((eyeRadius - 0.105) / 0.026, 2.0)) * uHind;
    float eyeCore = exp(-pow(eyeRadius / 0.055, 2.0)) * uHind;
    col = mix(col, toLinear(vec3(0.94, 0.89, 0.96)), eyeRing * 0.52);
    col = mix(col, toLinear(vec3(0.13, 0.025, 0.10)), eyeCore * 0.46);

    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPosition);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    col += toLinear(vec3(0.88, 0.98, 0.92)) * rim * 0.25;
    gl_FragColor = vec4(col, 0.98);
  }
`;

function createWingShape(isHind = false) {
  const shape = new THREE.Shape();
  if (!isHind) {
    shape.moveTo(0.0, 0.0);
    shape.bezierCurveTo(0.18, 0.26, 0.58, 0.62, 1.06, 0.55);
    shape.bezierCurveTo(1.02, 0.41, 1.02, 0.26, 0.87, 0.10);
    shape.bezierCurveTo(0.68, -0.04, 0.34, -0.08, 0.09, -0.025);
    shape.quadraticCurveTo(0.015, -0.008, 0.0, 0.0);
  } else {
    shape.moveTo(0.0, 0.0);
    shape.bezierCurveTo(0.20, 0.12, 0.58, 0.17, 0.77, -0.05);
    shape.quadraticCurveTo(0.88, -0.16, 0.79, -0.28);
    shape.quadraticCurveTo(0.73, -0.36, 0.86, -0.45);
    shape.quadraticCurveTo(0.69, -0.62, 0.53, -0.56);
    shape.quadraticCurveTo(0.37, -0.51, 0.24, -0.31);
    shape.quadraticCurveTo(0.08, -0.13, 0.0, 0.0);
  }
  shape.closePath();

  const geometry = new THREE.ShapeGeometry(shape, 48);
  geometry.computeBoundingBox();
  const position = geometry.attributes.position;
  const bounds = geometry.boundingBox;
  const width = Math.max(bounds.max.x - bounds.min.x, 0.001);
  const height = Math.max(bounds.max.y - bounds.min.y, 0.001);
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) - bounds.min.x) / width;
    uv[i * 2 + 1] = (position.getY(i) - bounds.min.y) / height;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function createWingMaterial(isHind = false) {
  return new THREE.ShaderMaterial({
    vertexShader: WING_VERT,
    fragmentShader: WING_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uHind: { value: isHind ? 1 : 0 },
    },
  });
}

/** A detailed procedural Morpho-style butterfly with scaled, veined wings. */
export function createMorphoButterfly() {
  const group = new THREE.Group();
  group.name = 'MorphoButterfly';

  const foreWingGeo = createWingShape(false);
  const hindWingGeo = createWingShape(true);
  const foreWingMat = createWingMaterial(false);
  const hindWingMat = createWingMaterial(true);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#281928'),
    roughness: 0.48,
    metalness: 0.04,
  });
  const thoraxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#493047'),
    roughness: 0.62,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#100c12'),
    roughness: 0.24,
  });
  const antennaMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d7f0e5'),
    roughness: 0.45,
  });
  const detailGeos = [];
  const wingPivots = [];

  for (const sign of [-1, 1]) {
    const forePivot = new THREE.Group();
    forePivot.position.set(sign * 0.022, 0.105, 0.012);
    forePivot.scale.x = sign;
    const foreWing = new THREE.Mesh(foreWingGeo, foreWingMat);
    foreWing.renderOrder = 2;
    forePivot.add(foreWing);
    group.add(forePivot);

    const hindPivot = new THREE.Group();
    hindPivot.position.set(sign * 0.020, 0.015, -0.010);
    hindPivot.scale.x = sign;
    const hindWing = new THREE.Mesh(hindWingGeo, hindWingMat);
    hindWing.renderOrder = 1;
    hindPivot.add(hindWing);
    group.add(hindPivot);

    wingPivots.push({ forePivot, hindPivot, sign });
  }

  const abdomenGeo = new THREE.CapsuleGeometry(0.021, 0.22, 6, 10);
  const abdomen = new THREE.Mesh(abdomenGeo, bodyMat);
  abdomen.position.set(0, -0.105, 0.035);
  abdomen.scale.set(0.78, 1.0, 0.82);
  group.add(abdomen);

  const thoraxGeo = new THREE.SphereGeometry(0.052, 16, 12);
  const thorax = new THREE.Mesh(thoraxGeo, thoraxMat);
  thorax.position.set(0, 0.03, 0.03);
  thorax.scale.set(0.9, 1.28, 1.0);
  group.add(thorax);

  const headGeo = new THREE.SphereGeometry(0.042, 16, 12);
  const head = new THREE.Mesh(headGeo, thoraxMat);
  head.position.set(0, 0.175, 0.045);
  group.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.012, 10, 8);
  detailGeos.push(eyeGeo);
  for (const sign of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(sign * 0.034, 0.184, 0.078);
    group.add(eye);
  }

  const segmentGeo = new THREE.TorusGeometry(0.018, 0.0025, 5, 14);
  segmentGeo.rotateX(Math.PI * 0.5);
  detailGeos.push(segmentGeo);
  for (const y of [-0.06, -0.12, -0.18, -0.24]) {
    const segment = new THREE.Mesh(segmentGeo, thoraxMat);
    segment.position.set(0, y, 0.035);
    group.add(segment);
  }

  const antennaGeos = [];
  const clubGeo = new THREE.SphereGeometry(0.009, 10, 8);
  detailGeos.push(clubGeo);
  for (const sign of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.018, 0.195, 0.07),
      new THREE.Vector3(sign * 0.030, 0.275, 0.08),
      new THREE.Vector3(sign * 0.065, 0.355, 0.09),
    ]);
    const antennaGeo = new THREE.TubeGeometry(curve, 16, 0.0032, 6, false);
    antennaGeos.push(antennaGeo);
    group.add(new THREE.Mesh(antennaGeo, antennaMat));

    const club = new THREE.Mesh(clubGeo, antennaMat);
    club.position.set(sign * 0.065, 0.355, 0.09);
    club.scale.set(0.8, 1.4, 0.8);
    group.add(club);
  }

  const legGeos = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const startY = 0.035 - i * 0.042;
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.028, startY, 0.025),
        new THREE.Vector3(sign * (0.055 + i * 0.008), startY - 0.045, 0.045),
        new THREE.Vector3(sign * (0.085 + i * 0.006), startY - 0.105, 0.065),
      ]);
      const legGeo = new THREE.TubeGeometry(legCurve, 8, 0.0025, 5, false);
      legGeos.push(legGeo);
      group.add(new THREE.Mesh(legGeo, antennaMat));
    }
  }

  const proboscisCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.145, 0.082),
    new THREE.Vector3(0, 0.105, 0.13),
    new THREE.Vector3(0.012, 0.075, 0.14),
    new THREE.Vector3(0.018, 0.105, 0.135),
  ]);
  const proboscisGeo = new THREE.TubeGeometry(proboscisCurve, 14, 0.003, 5, false);
  detailGeos.push(proboscisGeo);
  group.add(new THREE.Mesh(proboscisGeo, antennaMat));

  group.scale.setScalar(0.50);
  group.position.set(2.02, 1.42, 0.82);

  return {
    group,
    update(elapsedTime, bloomProgress) {
      const visibility = THREE.MathUtils.clamp((bloomProgress - 0.48) / 0.46, 0, 1);
      group.visible = visibility > 0.005;
      group.scale.setScalar(0.50 * (0.001 + 0.999 * visibility));

      const wingBeat = Math.sin(elapsedTime * 12.6);
      for (const wing of wingPivots) {
        wing.forePivot.rotation.y = wing.sign * (0.30 + wingBeat * 0.56);
        wing.hindPivot.rotation.y = wing.sign * (0.20 + Math.sin(elapsedTime * 12.6 + 0.28) * 0.46);
        wing.forePivot.rotation.z = wing.sign * (0.025 + Math.sin(elapsedTime * 5.4) * 0.018);
        wing.hindPivot.rotation.z = wing.sign * (-0.045 + Math.sin(elapsedTime * 5.1 + 0.5) * 0.024);
      }

      const flight = elapsedTime * 0.43;
      group.position.set(
        2.02 + Math.sin(flight) * 0.48,
        1.38 + Math.sin(flight * 1.55 + 0.6) * 0.30 + bloomProgress * 0.08,
        0.82 + Math.cos(flight * 1.18) * 0.34,
      );
      group.rotation.set(
        0.12 + Math.sin(flight * 0.9) * 0.12,
        0.34 + Math.sin(flight * 0.7) * 0.42,
        Math.sin(flight * 1.3) * 0.13,
      );
      foreWingMat.uniforms.uTime.value = elapsedTime;
      hindWingMat.uniforms.uTime.value = elapsedTime;
    },
    dispose() {
      foreWingGeo.dispose();
      hindWingGeo.dispose();
      abdomenGeo.dispose();
      thoraxGeo.dispose();
      headGeo.dispose();
      for (const geo of antennaGeos) geo.dispose();
      for (const geo of legGeos) geo.dispose();
      for (const geo of detailGeos) geo.dispose();
      foreWingMat.dispose();
      hindWingMat.dispose();
      bodyMat.dispose();
      thoraxMat.dispose();
      eyeMat.dispose();
      antennaMat.dispose();
    },
  };
}
