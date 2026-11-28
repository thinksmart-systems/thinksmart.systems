# ThinkSmart Systems (`thinksmart.systems`)

Minimal v1 website for **ThinkSmart Systems**, centered around a real-time **WebGL2 / GLSL 3D Mirror-Polished Grade 5 Titanium** sculpture of the Dual Profile emblem.

## Architecture

- **Exact Vector Mask (`src/brand.ts`)**: Synchronized from [`thinksmart-systems/.github/brand/mark-mono-light.svg`](https://github.com/thinksmart-systems/.github/blob/main/brand/mark-mono-light.svg) and rasterized to `1024×1024` at startup.
- **Extension-Free GPU Signed Distance Field (`src/shaders/jfa.glsl.ts`)**: Runs a 16-bit fixed-point Jump Flooding Algorithm (`RGBA8`) plus a `3×3` binomial smoothing pass for `C²` edge curvature across all WebGL2 GPUs without float-texture extension requirements.
- **3D Polished Titanium Raymarcher (`src/shaders/titanium.glsl.ts`)**: Extrudes a constant-radius `C¹` chamfered titanium slab with multi-softbox studio IBL, Grade 5 natural platinum-titanium Fresnel, 1-bounce cutout self-reflection, 5-step AO, ACES Filmic tone mapping, and screen-space dithering.
- **Tactile Controls & Power Efficiency (`src/renderer.ts`)**: Poised 3/4 resting view, pointer hover tilt, 360° inertial orbit drag, double-click reset, `prefers-reduced-motion` support, and automatic render pausing via `contentvisibilityautostatechange` / `visibilitychange`.

## Development & Deployment

```bash
pnpm install
pnpm dev       # Vite dev server
pnpm typecheck # tsc --noEmit
pnpm build     # typecheck + production bundle
pnpm preview   # local Worker preview
pnpm deploy    # build & deploy to Cloudflare Workers (thinksmart.systems)
```
