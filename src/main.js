import './style.css';
import { createBloomScene } from './scene.js';
import { createBloomTimeline } from './animation.js';
import { createCodeEditor } from './editor.js';

function bootstrap() {
  const canvasHost = document.getElementById('canvas-host');
  const codeBodyEl = document.getElementById('code-viewport');
  const statusPillEl = document.getElementById('status-pill');
  const statusTextEl = document.getElementById('status-text');

  const btnReplay = document.getElementById('btn-replay');
  const visualPane = document.querySelector('.visual-pane');
  const fxLayer = document.getElementById('interaction-fx');

  const bloomScene = createBloomScene(canvasHost);
  const timeline = createBloomTimeline();

  const music = new Audio(new URL('../assets/ultraviolence.flac', import.meta.url));
  music.preload = 'metadata';
  music.volume = 0.17;
  music.load();

  let musicStarted = false;
  let musicPending = false;
  let experienceStarted = false;

  function playMusicFromCue() {
    if (musicStarted || musicPending) return;
    musicPending = true;

    const beginPlayback = () => {
      if (musicStarted) {
        musicPending = false;
        return;
      }

      music.currentTime = Math.min(50, Math.max(0, music.duration - 0.25));

      const request = music.play();
      if (request && typeof request.then === 'function') {
        request.then(() => {
          musicStarted = true;
          musicPending = false;
        }).catch(() => {
          musicPending = false;
        });
      } else {
        musicStarted = true;
        musicPending = false;
      }
    };

    if (music.readyState >= HTMLMediaElement.HAVE_METADATA) {
      beginPlayback();
    } else {
      music.addEventListener('loadedmetadata', beginPlayback, { once: true });
      music.load();
    }
  }

  function beginExperience() {
    if (!experienceStarted) {
      experienceStarted = true;
      timeline.replay();
      editor.reset();
    }
    playMusicFromCue();
  }

  music.addEventListener('ended', () => {
    musicStarted = false;
    music.currentTime = Math.min(50, Math.max(0, music.duration - 0.25));
    playMusicFromCue();
  });

  function makeClickSparkles(event) {
    if (!fxLayer) return;
    const rect = fxLayer.getBoundingClientRect();
    const colors = ['#d9ffe9', '#a8ffd0', '#f3d9ff', '#ffffff'];
    const count = 11;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.34;
      const distance = 18 + Math.random() * 38;
      const sparkle = document.createElement('span');
      sparkle.className = 'click-spark';
      sparkle.style.setProperty('--origin-x', `${event.clientX - rect.left}px`);
      sparkle.style.setProperty('--origin-y', `${event.clientY - rect.top}px`);
      sparkle.style.setProperty('--spark-x', `${Math.cos(angle) * distance}px`);
      sparkle.style.setProperty('--spark-y', `${Math.sin(angle) * distance}px`);
      sparkle.style.setProperty('--spark-size', `${3 + Math.random() * 4}px`);
      sparkle.style.setProperty('--spark-color', colors[Math.floor(Math.random() * colors.length)]);
      sparkle.style.animationDelay = `${Math.random() * 65}ms`;
      fxLayer.appendChild(sparkle);
      window.setTimeout(() => sparkle.remove(), 850);
    }
  }

  const editor = createCodeEditor({
    codeBodyEl,
    statusPillEl,
    statusTextEl,
  });

  btnReplay.addEventListener('click', () => {
    experienceStarted = true;
    timeline.replay();
    editor.reset();
    playMusicFromCue();
  });

  // Try autoplay; if the browser blocks audio, the first scene click or replay starts it.
  playMusicFromCue();

  visualPane.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.ctrl-btn')) return;
    makeClickSparkles(event);
    beginExperience();
  });

  // R restarts the full bloom sequence; the other camera movements remain cinematic and automatic.
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'BUTTON' || e.target.isContentEditable)) return;
    if (e.key === 'r' || e.key === 'R') {
      btnReplay.click();
    }
  });

  // Responsive resize observer
  const onResize = () => bloomScene.resize();
  window.addEventListener('resize', onResize);

  // Main animation loop with lightweight FPS meter
  let rafId = 0;
  let lastTime = performance.now();

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    const state = timeline.step(dt);
    bloomScene.render(state.idleTime, state);
    editor.update(state);
  }

  rafId = requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    bloomScene.dispose();
    music.pause();
  });
}

bootstrap();
