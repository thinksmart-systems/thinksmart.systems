/**
 * Real-time WebGL2 raymarcher for the ThinkSmart Systems Dual Profile sculpture
 * rendered in mirror-polished Grade 5 Titanium (inspired by the iPhone Air rail).
 */

export const TITANIUM_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uSdf;
uniform float uTexRes;
uniform vec2 uResolution;
uniform vec2 uRot;        // (yaw, pitch)
uniform vec2 uLightDrift; // calm idle sheen offset
uniform float uTime;
uniform float uReducedMotion;

out vec4 fragColor;

const float HALF_DEPTH = 0.078;
const float BEVEL_R = 0.020;
const vec3 BOX_HALF = vec3(0.92, 0.92, HALF_DEPTH + 0.01);

// Unpack 16-bit signed distance via exact 4-tap bilinear texelFetch
float unpackSD16(ivec2 ipx) {
  int maxC = int(uTexRes) - 1;
  ivec4 q = ivec4(texelFetch(uSdf, clamp(ipx, ivec2(0), ivec2(maxC)), 0) * 255.0 + 0.5);
  int val = (q.r << 8) | q.g;
  return (float(val) / 65535.0) * 0.5 - 0.25;
}

float sampleSD(vec2 uv) {
  vec2 p = clamp(uv, 0.0, 1.0) * uTexRes - 0.5;
  ivec2 i0 = ivec2(floor(p));
  vec2 f = fract(p);
  float a = unpackSD16(i0);
  float b = unpackSD16(i0 + ivec2(1, 0));
  float c = unpackSD16(i0 + ivec2(0, 1));
  float d = unpackSD16(i0 + ivec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
}

mat3 rotX(float a) {
  float c = cos(a), s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
}

// 3D rounded-bevel slab preserving the exact Dual Profile silhouette at z=0
float mapTitanium(vec3 p) {
  vec2 uv = p.xy * 0.5 + 0.5;
  vec2 clampUv = clamp(uv, 0.0, 1.0);
  vec2 outBounds = abs(uv - clampUv) * 2.0;
  float edgeDist = length(outBounds);

  float d2 = sampleSD(clampUv) * 2.0 + edgeDist;
  vec2 w = vec2(d2 + BEVEL_R, abs(p.z) - (HALF_DEPTH - BEVEL_R));
  return length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - BEVEL_R;
}

// Smooth tetrahedral gradient eliminates grid aliasing on glossy curved bevels
vec3 calcNormal(vec3 p) {
  const float e = 0.0034;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * mapTitanium(p + k.xyy * e) +
    k.yyx * mapTitanium(p + k.yyx * e) +
    k.yxy * mapTitanium(p + k.yxy * e) +
    k.xxx * mapTitanium(p + k.xxx * e)
  );
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float weight = 1.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.012 + 0.022 * float(i);
    float d = mapTitanium(p + n * h);
    occ += (h - d) * weight;
    weight *= 0.65;
  }
  return clamp(1.0 - 3.6 * occ, 0.18, 1.0);
}

vec2 intersectBox(vec3 ro, vec3 rd, vec3 halfSize) {
  vec3 inv = 1.0 / (rd + sign(rd) * 1e-6);
  vec3 t0 = (-halfSize - ro) * inv;
  vec3 t1 = ( halfSize - ro) * inv;
  vec3 tmin = min(t0, t1);
  vec3 tmax = max(t0, t1);
  float tNear = max(max(tmin.x, tmin.y), tmin.z);
  float tFar = min(min(tmax.x, tmax.y), tmax.z);
  return vec2(tNear, tFar);
}

// iPhone Air PVD Mirror-Polished Grade 5 Titanium studio environment:
// Signature crisp white sky/softbox bands separated by a clean dark studio horizon,
// warm platinum-champagne metal reflections, and sculpted negative-fill contrast.
vec3 sampleStudioEnv(vec3 dir, float rough) {
  vec3 R = normalize(dir);
  float sweep = (uReducedMotion > 0.5) ? 0.0 : sin(uTime * 0.40) * 0.32;

  // Deep studio obsidian floor & sky negative fill
  vec3 env = vec3(0.014, 0.014, 0.016);

  // Subtle architectural studio dome gradient above horizon
  float upperDome = smoothstep(-0.08, 0.58, R.y + sweep * 0.08);
  env += vec3(0.18, 0.175, 0.168) * upperDome;

  // Crisp Apple studio overhead softbox card (warm neutral platinum-white)
  vec3 box1Dir = normalize(vec3(-0.28 + uLightDrift.x * 0.42, 0.78, 0.52));
  float b1 = smoothstep(0.56 - rough * 0.25, 0.88, dot(R, box1Dir));
  env += vec3(3.40, 3.32, 3.18) * pow(max(b1, 1e-4), 1.35);

  // Signature crisp specular light ribbon (creates fluid chrome highlights across chamfers)
  vec3 ribNormal = normalize(vec3(-0.60, 0.50, 0.56 + sweep * 0.35));
  vec3 ribbonDir = normalize(vec3(0.45 + sweep + uLightDrift.x, 0.46 + uLightDrift.y * 0.45, 0.72));
  float ribBand = smoothstep(0.16 + rough * 0.30, 0.012, abs(dot(R, ribNormal)));
  env += vec3(4.60, 4.46, 4.25) * ribBand * smoothstep(-0.25, 0.48, dot(R, ribbonDir));

  // Crisp negative-fill horizon stripe right beneath the main studio card (real-metal signature)
  float horizonGap = exp(-pow((R.y + 0.04 - sweep * 0.12) * 14.0, 2.0));
  env *= mix(1.0, 0.18, horizonGap * smoothstep(-0.2, 0.6, R.z));

  // Secondary right-hand crisp rail highlight strip (illuminates the 3D side thickness)
  vec3 stripDir = normalize(vec3(0.92, -0.02, 0.38));
  float s2 = pow(max(1e-4, dot(R, stripDir)), mix(72.0, 12.0, rough));
  env += vec3(3.30, 3.22, 3.10) * s2;

  // Cool crisp rear rim kicker separating dark silhouette edges against #070708 backdrop
  vec3 rimDir = normalize(vec3(-0.82, 0.24, -0.52));
  float rim = smoothstep(0.55 - rough * 0.25, 0.90, dot(R, rimDir));
  env += vec3(2.35, 2.45, 2.62) * rim;

  // Warm lower titanium horizon bounce (gives chin/jaw/bottom rail natural Grade 5 warmth)
  float lowerBounce = smoothstep(0.05, -0.55, R.y) * smoothstep(-0.4, 0.7, R.z);
  env += vec3(0.32, 0.295, 0.265) * lowerBounce;

  return env;
}

float traceSecondary(vec3 ro, vec3 rd) {
  float t = 0.008;
  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * t;
    if (any(greaterThan(abs(p), BOX_HALF + 0.04))) return -1.0;
    float d = mapTitanium(p);
    if (d < 0.0012) return t;
    t += max(d * 0.9, 0.0025);
  }
  return -1.0;
}

vec3 shadeTitanium(vec3 p, vec3 V) {
  vec3 N = calcNormal(p);
  float ao = calcAO(p, N);

  // Subtle brushed lapped sheen on flat face vs pure jewel-mirror polish on curved bevels/rails
  float isFlatFace = smoothstep(0.86, 0.97, abs(N.z));
  float microGrain = (sin(p.y * 420.0) * 0.5 + sin(p.y * 910.0) * 0.5) * 0.0014 * isFlatFace;
  N = normalize(N + vec3(0.0, microGrain, 0.0));

  // iPhone Air Grade 5 Natural Titanium reflectance
  vec3 f0Bevel = vec3(0.90, 0.875, 0.835);
  vec3 f0Face = vec3(0.82, 0.79, 0.75);
  vec3 F0 = mix(f0Bevel, f0Face, isFlatFace);
  float rough = mix(0.015, 0.036, isFlatFace);

  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  vec3 F = F0 + (1.0 - F0) * pow(max(1.0 - NdotV, 1e-4), 5.0);

  vec3 R = reflect(-V, N);
  vec3 envColor = sampleStudioEnv(R, rough);

  // 1-bounce real metal-on-metal self-reflection inside cutouts
  float tHit2 = traceSecondary(p + N * 0.003, R);
  if (tHit2 > 0.0) {
    vec3 p2 = p + N * 0.003 + R * tHit2;
    vec3 N2 = calcNormal(p2);
    vec3 R2 = reflect(R, N2);
    vec3 env2 = sampleStudioEnv(R2, 0.04);
    vec3 F2 = F0 + (1.0 - F0) * pow(max(1.0 - clamp(dot(N2, -R), 0.0, 1.0), 1e-4), 5.0);
    vec3 bounceCol = env2 * F2 * 0.80;
    envColor = mix(envColor, bounceCol, smoothstep(0.32, 0.02, tHit2));
  }

  // Crisp studio glint highlights
  vec3 L1 = normalize(vec3(-0.34 + uLightDrift.x * 0.5, 0.72, 0.62));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 1e-4), mix(180.0, 64.0, isFlatFace)) * 1.15;

  vec3 L2 = normalize(vec3(0.68, -0.18 + uLightDrift.y * 0.4, 0.70));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 1e-4), 140.0) * 0.65;

  vec3 metal = envColor * F * ao + (spec1 + spec2) * F * ao;
  metal += vec3(0.022, 0.021, 0.020) * (0.4 + 0.6 * max(N.y, 0.0)) * ao;
  return metal;
}

vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  float minDim = min(uResolution.x, uResolution.y);
  vec2 pScreen = (gl_FragCoord.xy - 0.5 * uResolution) / minDim;

  // Monumental studio hardware scale (~50% of viewport min dimension on both desktop and mobile)
  float camDist = 3.25;
  vec3 roWorld = vec3(pScreen * 1.50, camDist);
  vec3 rdWorld = normalize(vec3(pScreen * 0.36, -1.0));

  float bobY = (uReducedMotion > 0.5) ? 0.0 : sin(uTime * 0.62) * 0.010;
  roWorld.y -= bobY;

  mat3 objRot = rotY(uRot.x) * rotX(uRot.y);
  mat3 invRot = transpose(objRot);

  vec3 ro = invRot * roWorld;
  vec3 rd = normalize(invRot * rdWorld);

  float rad = length(pScreen);
  vec3 bg = mix(vec3(0.011, 0.011, 0.013), vec3(0.003, 0.003, 0.004), smoothstep(0.0, 0.85, rad));

  vec2 boxHit = intersectBox(ro, rd, BOX_HALF);
  vec3 col = bg;

  if (boxHit.y > max(boxHit.x, 0.0)) {
    float t = max(boxHit.x, 0.0);
    float tEnd = boxHit.y;
    float minD = 1e6;
    bool hit = false;

    for (int i = 0; i < 64; i++) {
      vec3 p = ro + rd * t;
      float d = mapTitanium(p);
      minD = min(minD, d);
      if (d < 0.00075) {
        hit = true;
        break;
      }
      t += d * 0.85;
      if (t > tEnd) break;
    }

    if (hit) {
      vec3 p = ro + rd * t;
      col = shadeTitanium(p, -rd);
    } else {
      // Soft sub-pixel edge anti-aliasing & subtle specular edge aura
      float pixelWorld = 2.67 / minDim;
      float aaMask = 1.0 - smoothstep(0.0, pixelWorld * 1.4, minD);
      float edgeGlow = exp(-minD * 52.0) * 0.022;
      col += vec3(0.88, 0.855, 0.82) * edgeGlow;
      if (aaMask > 0.005) {
        vec3 pNear = ro + rd * (tEnd * 0.5);
        col = mix(col, shadeTitanium(pNear, -rd) * 0.65, aaMask * 0.35);
      }
    }
  }

  col = acesFilmic(col);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Triangular dither eliminates 8-bit dark studio backdrop banding
  vec2 seed = gl_FragCoord.xy;
  float n1 = fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453);
  float n2 = fract(sin(dot(seed + 1.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += ((n1 + n2) - 1.0) * (1.0 / 255.0);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
