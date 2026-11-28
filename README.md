# ThinkSmart Systems (`thinksmart.systems`)

Minimal v1 website for **ThinkSmart Systems**, centered around a real-time **WebGL2 / GLSL 3D Mirror-Polished Grade 5 Titanium** sculpture of the Dual Profile emblem.

## Architecture

- **Pure Euclidean Circle-Grid Geometry (`src/brand.ts`)**: Reconstructs Dual Profile using 6 $C^1$-tangent circles and 6 tangent line segments (synchronized from [`thinksmart-systems/.github/brand/mark-mono-light.svg`](https://github.com/thinksmart-systems/.github/blob/main/brand/mark-mono-light.svg)), ensuring exact concentric parallel spacing across both profiles.
- **Infinite-Resolution Analytic GLSL SDF (`src/shaders/titanium.glsl.ts`)**: Evaluates exact `float32` signed distance and surface normals directly from circular arcs and segments in the fragment shader — zero bitmap rasterization, zero JFA texture hops, and zero side-wall quantization ripples.
- **Optical Mirror Grade 5 Titanium Material**: Extrudes a `C¹` rounded chamfer slab (`HALF_DEPTH = 0.078`, `BEVEL_R = 0.019`) with Apple-studio softbox + horizon negative-fill lighting, 1-bounce internal cutout self-reflection, 5-step AO, ACES Filmic tone mapping, and screen-space dithering.
- **Tactile Controls & Power Efficiency (`src/renderer.ts`)**: Poised 3/4 resting pose, pointer hover tilt, 360° inertial orbit drag, double-click reset, `prefers-reduced-motion` support, and automatic render pausing via `contentvisibilityautostatechange` / `visibilitychange`.

## Development & Deployment

```bash
pnpm install
pnpm dev       # Vite dev server
pnpm typecheck # tsc --noEmit
pnpm build     # typecheck + production bundle
pnpm preview   # local Worker preview
pnpm deploy    # build & deploy to Cloudflare Workers (thinksmart.systems)
```
