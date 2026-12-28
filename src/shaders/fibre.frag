// Fragment shader for thousands of delicate silky hair-like petal cilia / fibres
// True Linear-Space rendering so fibres glow luminous hot-pink/rose without blowing out to white.

precision highp float;

uniform float uTime;
uniform float uBloom;

varying float vT;
varying float vSide;
varying float vEdgeFactor;
varying float vPhase;
varying float vViewRim;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

void main() {
  float across = 1.0 - abs(vSide);
  float softCore = smoothstep(0.0, 0.72, across);

  // Sumptuous hot-pink root -> rose mid -> luminous soft blush-pink gossamer tip
  vec3 rootPink = toLinear(vec3(0.88, 0.08, 0.44));
  vec3 midRose  = toLinear(vec3(0.98, 0.32, 0.68));
  vec3 tipBlush = toLinear(vec3(1.00, 0.76, 0.90));

  vec3 col = mix(rootPink, midRose, smoothstep(0.0, 0.55, vT));
  col = mix(col, tipBlush, smoothstep(0.48, 1.0, vT));

  // Gentle organic shimmer plus a narrow travelling energy glint.
  float glint = 0.91 + 0.09 * sin(uTime * 0.72 + vPhase * 1.6);
  float filamentFlash = pow(max(0.0, sin(uTime * 1.9 + vPhase * 2.8 - vT * 4.4)), 14.0);
  float filamentSweep = exp(-pow((vT - fract(uTime * 0.095 + vPhase * 0.015)) / 0.13, 2.0));
  float softWaveA = pow(max(0.0, sin(uTime * 0.72 - vT * 5.7 + vPhase * 0.35)), 5.0);
  float softWaveB = pow(max(0.0, sin(uTime * 0.46 - vT * 3.9 + vPhase * 0.21)), 7.0);
  float fibrePulse = clamp(filamentFlash * 0.15 + filamentSweep * 0.22 + softWaveA * 0.08 + softWaveB * 0.045, 0.0, 0.34);
  col = mix(col, toLinear(vec3(1.0, 0.91, 0.98)), fibrePulse);
  col *= (0.72 + 0.42 * vViewRim) * glint;

  // Whisper-soft taper at root and gossamer tip
  float tipFade = 1.0 - smoothstep(0.55, 1.0, vT);
  float rootFade = smoothstep(0.0, 0.16, vT);
  float alpha = softCore * tipFade * rootFade * mix(0.18, 0.46, vEdgeFactor) * smoothstep(0.26, 0.86, uBloom) * (1.0 + fibrePulse * 0.24);

  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col, alpha);
}
