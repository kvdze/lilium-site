/**
 * Choreographs a cinematic three-flower opening sequence.
 * Each lily gets an offset timeline so the composition blooms in waves.
 */

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export const TOTAL_BLOOM_DURATION = 8.2;
export const FLOWER_START_OFFSETS = [0.0, 0.62, 1.24];

/** Returns the same organic growth curves at an arbitrary local time. */
export function getBloomStateAtTime(time, idleTime = time) {
  const t = Math.max(0, time);
  // The reveal is intentionally more theatrical than a slow botanical scale-up:
  // one bright current climbs the stem, leaves fan out in staggered waves,
  // then the flower particles spiral in and lock onto the opening tepals.
  const stemProgress = smooth(0.72, 3.82, t);
  const leafProgress = smooth(1.32, 4.28, t);
  const bloomProgress = smooth(3.35, 6.85, t);
  const stamenProgress = smooth(4.18, 5.78, t);
  const pollenProgress = smooth(4.86, 6.52, t);

  let phase = 1;
  if (t >= 5.78) phase = 4;
  else if (t >= 3.98) phase = 3;
  else if (t >= 1.32) phase = 2;

  return {
    seqTime: t,
    idleTime,
    phase,
    isComplete: t >= 7.2,
    stemProgress,
    leafProgress,
    bloomProgress,
    stamenProgress,
    pollenProgress,
  };
}

export function createBloomTimeline() {
  let seqTime = 0;
  let idleTime = 0;
  let paused = false;

  function computeState() {
    const base = getBloomStateAtTime(seqTime, idleTime);
    return {
      ...base,
      isComplete: seqTime >= TOTAL_BLOOM_DURATION,
    };
  }

  return {
    step(dt) {
      const safeDt = Math.min(dt, 0.05);
      if (!paused) {
        seqTime += safeDt;
        idleTime += safeDt;
      }
      return computeState();
    },
    getState() {
      return computeState();
    },
    replay() {
      seqTime = 0;
      paused = false;
    },
    setPaused(value) {
      paused = Boolean(value);
    },
    togglePause() {
      paused = !paused;
      return paused;
    },
    isPaused() {
      return paused;
    },
  };
}
