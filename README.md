# LILIUM — Three Particle Lilies

> **A little universe made of flowers.**  
> *A personal derivative build based on an original generative flower project by **Ishan***

![Lilium Preview](./assets/preview.png)

**Lilium** is a real-time generative botanical scene built with **Three.js**, **WebGL2**, and custom GLSL shaders. Three Stargazer lilies face outward in a radial arrangement and open in a staggered sequence. Their stems and leaves use dense point clouds, while loose particles spiral onto each petal and settle into its surface. Pink, pearl-white, and mint light moves across the petals, stamens, leaves, and stems. The scene starts black, then reveals the stems from their bases upward. The camera rises toward the blossoms, moves closer, and makes a quicker orbit that eases down over time; Replay restarts the flower and camera choreography. The supplied soundtrack starts at 0:50 when browser autoplay is allowed, or on the first scene click otherwise.

The transparent live source trace follows the flower reveal along the bottom of the full-screen scene. **Replay** and **R** restart the sequence.

🌐 **Original author demo:** https://ishan142005.github.io/BLOOM/ (the downloaded local edition contains the three-lily modifications described below).

---

## How to Run on Your PC / Laptop

### Requirements
- **[Node.js](https://nodejs.org/)** (v18 or newer — download the **LTS** version if you don't have it installed)
- Any modern browser with WebGL2 support (Chrome, Edge, Firefox, Safari)

### Option 1: Using Git (Recommended)

Open Terminal / Command Prompt / PowerShell and run:

```bash
# 1. Clone this repository
git clone https://github.com/kvdze/lilium-site.git

# 2. Go into the project folder
cd lilium-site

# 3. Install dependencies
npm install

# 4. Open Lilium in your browser
npm run dev
```

### Option 2: Without Git (Download ZIP)

1. Click the green **`<> Code`** button at the top of this page and choose **Download ZIP**.
2. Extract the ZIP folder anywhere on your PC/laptop.
3. Open a terminal inside the extracted `BLOOM-main` folder.
4. Run:
   ```bash
   npm.cmd install
   npm.cmd run dev
   ```
5. Open the local link printed in the terminal (usually `http://127.0.0.1:5173/`).

> **Windows PowerShell Tip:** If PowerShell says `running scripts is disabled on this system` when running `npm`, use `npm.cmd` instead:
> ```powershell
> npm.cmd install
> npm.cmd run dev
> ```

---

## Controls & Keyboard Shortcuts

Subtle controls sit in the top-right corner of the flower pane (hover to brighten):

| Button | Shortcut | Action |
| --- | --- | --- |
| **REPLAY** | `R` | Restarts the three-flower reveal and live source trace |


- **Automatic Camera:** The camera tracks from the stem bases to the flowers, eases closer, and makes a quicker orbit that settles over time.
- **Live Code:** A single transparent source stream scrolls through the running flower, shader, and particle code along the bottom of the scene.

---

## Build for Production

```bash
npm run build
npm run preview
```

---

## Project Structure

```text
BLOOM/
├── index.html                   # Full-screen scene and replay control
├── package.json                 # Three.js + Vite dependencies
├── vite.config.js               # Vite local dev & GitHub Pages build config
├── assets/
│   └── preview.png              # Preview screenshot
├── .github/workflows/
│   └── deploy.yml               # Automatic GitHub Pages deployment
└── src/
    ├── main.js                  # Entry point, controls, keyboard shortcuts, FPS loop
    ├── style.css                # Dark botanical IDE & stage styling
    ├── scene.js                 # WebGLRenderer, studio lighting, UnrealBloomPass, parallax
    ├── animation.js             # Staggered three-flower bloom choreography & idle loop
    ├── butterfly.js             # Iridescent procedural Morpho butterfly and wing animation
    ├── flower.js                # Floral center: pistil, tri-lobed stigma, 6 stamens & anthers
    ├── petals.js                # 6 alternating tepals, point-cloud assembly, surface shaders and velvet edge filaments
    ├── leaves.js                # Particle-only S-curved stems and 5 point-cloud leaves per flower, plus a lily bud
    ├── particles.js             # Floating rose-pearl pollen and mint sparkles
    ├── surface particles        # 648,000 GPU points across the three flowers at fixed ULTRA quality
    ├── editor.js                # Live JS/GLSL syntax highlighter & synchronized terminal
    └── shaders/
        ├── petalCommon.glsl     # Shared arc-length-preserving petal curvature & wind math
        ├── petal.vert           # Procedural 3D tepal displacement + finite-difference normals
        ├── petal.frag           # Linear-space velvet, crimson papillae, veins, sheen & SSS
        ├── fibre.vert           # GPU-locked marginal hair fibres moving with each petal
        └── fibre.frag           # Gossamer pink-to-blush fibre shading
```

---

## Tech Stack

- **Three.js** & **WebGL2**
- **Custom GLSL Shaders** (procedural displacement, finite-difference normals, velvet grazing sheen, subsurface scattering, procedural Stargazer crimson speckles, GPU particle bokeh)
- **Vite** (fast local dev & zero-CDN production bundling)
- **Vanilla HTML5 / CSS3 / JavaScript**

---

## License

This project is open-source under the [MIT License](./LICENSE).  
If you enjoyed this project from the reel, consider dropping a ⭐ on the repository!

— **Original project by Ishan. This Three Lilies Edition is a modified derivative; see LICENSE.**


## Particle-cloud edition

This derivative adds a dense GPU point layer sampled from the same parametric lily petal surface. The three flower heads are arranged back-to-back at 120-degree intervals and face outward. During bloom, particles drift from a loose pollen cloud and converge onto each petal; the underlying mesh fades to a faint substrate so the fully opened flowers read primarily as luminous points. The project remains based on the original BLOOM source by Ishan and retains the MIT license.


## Stem particle pass

The stems and leaves are rendered as dense GPU point clouds rather than solid tube/leaf meshes. Each stem grows from the base upward; grains gather only at a narrow moving front and settle into spiral epidermal rows. The scene begins with no visible plant geometry. Each leaf is a curved grid of 12,312 particles with its own travelling assembly wave. During the opening, the camera tracks upward from the lower stem toward the blossoms while moving closer, then keeps the closer framing as it makes a faster orbit that eases down.


## Black start + narrow growth front

- Stem and leaf particles stay hidden until their reveal starts. A narrow mint-and-pearl wavefront moves upward from the base; there is no broad pre-drawn green cloud or silhouette.
- Stems appear after a brief black opening and grow from the base to the flower over about three seconds; each lily starts slightly after the previous one.
- The camera dollies toward the bouquet while tracking upward from the stem base toward the flower heads.
- It keeps the closer framing and continues a faster orbit that gradually eases down after the flowers open. Replay restarts the reveal and camera movement.


## Solar flare + particle leaves + dolly update

- Stem emergence now emits soft radial solar-plasma filaments in the existing green/mint/pearl palette. No yellow or gold tint is introduced.
- Leaves are no longer solid shader meshes: every leaf is a dense, curved point cloud using the same particle shader as the stems.
- The camera begins a quicker orbit and gradually eases its angular speed down for a calmer finished turn.
- The camera physically dollies and rises through the composition from stems to blossoms, then keeps a closer view.
- The source trace runs transparently along the bottom of the full-screen 3D flower stage. Leaves are point clouds, not solid meshes. The three flowers contain about 291,360 stem-and-leaf particles in total, before counting the 648,000 petal particles.
