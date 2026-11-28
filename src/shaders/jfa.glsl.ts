/**
 * Extension-free 16-bit GPU Jump Flooding Algorithm (JFA) shaders.
 * Computes a high-precision, C2-smooth Signed Distance Field entirely in
 * standard RGBA8 textures so WebGL2 runs reliably on every desktop & mobile GPU.
 */

export const FULLSCREEN_VERT = /* glsl */ `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  // Fullscreen triangle covering clip space with 3 vertices and zero VBO bindings
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

export const JFA_SEED_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uMask;
uniform int uSeedInside; // 0 = seed foreground (computes outside dist), 1 = seed background (computes inside dist)

out vec4 fragColor;

vec4 encodeCoord(ivec2 c) {
  int xhi = (c.x >> 8) & 255;
  int xlo = c.x & 255;
  int yhi = (c.y >> 8) & 255;
  int ylo = c.y & 255;
  return vec4(float(xhi), float(xlo), float(yhi), float(ylo)) / 255.0;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  float alpha = texelFetch(uMask, px, 0).a;
  bool isSeed = (uSeedInside == 0) ? (alpha > 0.5) : (alpha <= 0.5);
  fragColor = isSeed ? encodeCoord(px) : vec4(1.0);
}
`;

export const JFA_STEP_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uSrc;
uniform int uStep;
uniform int uTexRes;

out vec4 fragColor;

ivec2 decodeCoord(vec4 t) {
  ivec4 q = ivec4(t * 255.0 + 0.5);
  return ivec2((q.r << 8) | q.g, (q.b << 8) | q.a);
}

vec4 encodeCoord(ivec2 c) {
  int xhi = (c.x >> 8) & 255;
  int xlo = c.x & 255;
  int yhi = (c.y >> 8) & 255;
  int ylo = c.y & 255;
  return vec4(float(xhi), float(xlo), float(yhi), float(ylo)) / 255.0;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 fpx = vec2(px);
  int maxCoord = uTexRes - 1;

  ivec2 bestCoord = ivec2(65535);
  float bestDistSq = 1e20;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      ivec2 samplePos = clamp(px + ivec2(dx, dy) * uStep, ivec2(0), ivec2(maxCoord));
      ivec2 seed = decodeCoord(texelFetch(uSrc, samplePos, 0));
      if (seed.x < 65535) {
        vec2 diff = fpx - vec2(seed);
        float d2 = dot(diff, diff);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestCoord = seed;
        }
      }
    }
  }

  fragColor = (bestCoord.x < 65535) ? encodeCoord(bestCoord) : vec4(1.0);
}
`;

export const JFA_COMBINE_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uDistOut;
uniform sampler2D uDistIn;
uniform sampler2D uMask;
uniform int uTexRes;

out vec4 fragColor;

ivec2 decodeCoord(vec4 t) {
  ivec4 q = ivec4(t * 255.0 + 0.5);
  return ivec2((q.r << 8) | q.g, (q.b << 8) | q.a);
}

vec4 packSD16(float sd) {
  // Map signed distance [-0.25, +0.25] into 16-bit unsigned RG channels
  float norm = clamp((sd + 0.25) / 0.5, 0.0, 1.0);
  int q = int(norm * 65535.0 + 0.5);
  int hi = (q >> 8) & 255;
  int lo = q & 255;
  return vec4(float(hi) / 255.0, float(lo) / 255.0, 0.0, 1.0);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 fpx = vec2(px);

  ivec2 sOut = decodeCoord(texelFetch(uDistOut, px, 0));
  ivec2 sIn = decodeCoord(texelFetch(uDistIn, px, 0));
  float alpha = texelFetch(uMask, px, 0).a;

  float dOut = (sOut.x < 65535) ? length(fpx - vec2(sOut)) : float(uTexRes);
  float dIn = (sIn.x < 65535) ? length(fpx - vec2(sIn)) : float(uTexRes);

  // Subtract 0.5px boundary offset so gradient across alpha=0.5 zero-crossing is exact |grad|=1
  float sdPx;
  if (dOut > 0.0) {
    sdPx = dOut - 0.5;
  } else {
    sdPx = -(dIn - 0.5);
  }
  // Sub-pixel edge polish from antialiased 2D raster alpha right on the 1px boundary band
  if (abs(sdPx) < 0.9) {
    sdPx = mix(sdPx, 0.5 - alpha, 0.55);
  }

  fragColor = packSD16(sdPx / float(uTexRes));
}
`;

export const SDF_SMOOTH_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uSdf;
uniform int uTexRes;

out vec4 fragColor;

float unpackSD16(vec4 t) {
  ivec4 q = ivec4(t * 255.0 + 0.5);
  int val = (q.r << 8) | q.g;
  return (float(val) / 65535.0) * 0.5 - 0.25;
}

vec4 packSD16(float sd) {
  float norm = clamp((sd + 0.25) / 0.5, 0.0, 1.0);
  int q = int(norm * 65535.0 + 0.5);
  return vec4(float((q >> 8) & 255) / 255.0, float(q & 255) / 255.0, 0.0, 1.0);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int maxC = uTexRes - 1;

  // Light 3x3 binomial kernel smooths Voronoi ridge quantization for mirror-clean highlights
  float acc = 0.0;
  acc += 1.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2(-1, -1), ivec2(0), ivec2(maxC)), 0));
  acc += 2.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2( 0, -1), ivec2(0), ivec2(maxC)), 0));
  acc += 1.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2( 1, -1), ivec2(0), ivec2(maxC)), 0));
  acc += 2.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2(-1,  0), ivec2(0), ivec2(maxC)), 0));
  acc += 4.0 * unpackSD16(texelFetch(uSdf, px, 0));
  acc += 2.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2( 1,  0), ivec2(0), ivec2(maxC)), 0));
  acc += 1.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2(-1,  1), ivec2(0), ivec2(maxC)), 0));
  acc += 2.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2( 0,  1), ivec2(0), ivec2(maxC)), 0));
  acc += 1.0 * unpackSD16(texelFetch(uSdf, clamp(px + ivec2( 1,  1), ivec2(0), ivec2(maxC)), 0));

  fragColor = packSD16(acc / 16.0);
}
`;
