/**
 * Pure Euclidean Circle-Grid Analytic GLSL Raymarcher for ThinkSmart Systems Dual Profile
 * rendered in optical-grade mirror-polished Grade 5 Titanium (inspired by the iPhone Air rail).
 * Zero bitmap textures, zero JFA quantization — infinite float32 precision at every angle.
 */

export const FULLSCREEN_VERT = /* glsl */ `#version 300 es
precision highp float;

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

export const TITANIUM_FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uRot;        // (yaw, pitch)
uniform vec2 uLightDrift; // subtle hover specular shift
uniform float uTime;
uniform float uReducedMotion;

out vec4 fragColor;

const float HALF_DEPTH = 0.078;
const float BEVEL_R    = 0.019;

// Exact Euclidean Circle-Grid constants mapped to [-0.68, +0.68] Y-up object space
const float EMBLEM_HALF = 0.680000;
const float FRAME_THICK = 0.064600;
const float INNER_HALF  = EMBLEM_HALF - FRAME_THICK; // 0.615400
const float RIBBON_DX   = 0.378250;
const float RIBBON_HW   = 0.024650;

const vec3 BOX_HALF = vec3(EMBLEM_HALF + 0.06, EMBLEM_HALF + 0.06, HALF_DEPTH + 0.015);

// 6 C1-tangent circles (C1 extends cleanly to 12-o'clock apex inside top frame bar so ribbon joins flush with zero cap protrusion)
const vec2  C1_C   = vec2(-0.391000, 0.190400);
const float C1_R   = 0.450500;
const vec2  C1_P0  = vec2(-0.391000, 0.640900);
const vec2  C1_P1  = vec2(0.059500, 0.190400);
const vec2  C1_MID = vec2(0.707107, 0.707107);
const float C1_CH  = 0.707107;

const vec2  C2_C   = vec2(0.144500, 0.178500);
const float C2_R   = 0.085000;
const vec2  C2_P0  = vec2(0.059500, 0.178500);
const vec2  C2_P1  = vec2(0.068232, 0.140974);
const vec2  C2_MID = vec2(-0.973980, -0.226635);
const float C2_CH  = 0.973980;

const vec2  C3_C   = vec2(0.136850, -0.065875);
const float C3_R   = 0.029750;
const vec2  C3_P0  = vec2(0.163544, -0.052741);
const vec2  C3_P1  = vec2(0.143232, -0.094932);
const vec2  C3_MID = vec2(0.901024, -0.433769);
const float C3_CH  = 0.616965;

const vec2  C4_C   = vec2(0.095625, -0.142375);
const float C4_R   = 0.036125;
const vec2  C4_P0  = vec2(0.087875, -0.107091);
const vec2  C4_P1  = vec2(0.059500, -0.142375);
const vec2  C4_MID = vec2(-0.779271, 0.626687);
const float C4_CH  = 0.779271;

const vec2  C5_C   = vec2(-0.035700, -0.340000);
const float C5_R   = 0.095200;
const vec2  C5_P0  = vec2(0.059500, -0.340000);
const vec2  C5_P1  = vec2(-0.035700, -0.435200);
const vec2  C5_MID = vec2(0.707107, -0.707107);
const float C5_CH  = 0.707107;

const vec2  C6_C   = vec2(-0.157250, -0.490450);
const float C6_R   = 0.055250;
const vec2  C6_P0  = vec2(-0.157250, -0.435200);
const vec2  C6_P1  = vec2(-0.212500, -0.490450);
const vec2  C6_MID = vec2(-0.707107, 0.707107);
const float C6_CH  = 0.707107;

// 6 tangent connecting line segments
const vec2  L1_A   = vec2(0.059500, 0.190400);
const vec2  L1_B   = vec2(0.059500, 0.178500);
const vec2  L2_A   = vec2(0.068232, 0.140974);
const vec2  L2_B   = vec2(0.163544, -0.052741);
const vec2  L3_A   = vec2(0.143232, -0.094932);
const vec2  L3_B   = vec2(0.087875, -0.107091);
const vec2  L4_A   = vec2(0.059500, -0.142375);
const vec2  L4_B   = vec2(0.059500, -0.340000);
const vec2  L5_A   = vec2(-0.035700, -0.435200);
const vec2  L5_B   = vec2(-0.157250, -0.435200);
const vec2  L6_A   = vec2(-0.212500, -0.490450);
const vec2  L6_B   = vec2(-0.212500, -0.645000);

float sdBox2(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

float sdSegment2(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdArc2(vec2 p, vec2 c, float r, vec2 p0, vec2 p1, vec2 mid, float cosHalf) {
  vec2 q = p - c;
  float lq = length(q);
  if (lq > 1e-6 && dot(q / lq, mid) >= cosHalf) {
    return abs(lq - r);
  }
  return min(length(p - p0), length(p - p1));
}

// Unsigned Euclidean distance to the pure C1-tangent Dual Profile master chain
float sdChainUnsigned(vec2 p) {
  float d = sdArc2(p, C1_C, C1_R, C1_P0, C1_P1, C1_MID, C1_CH);
  d = min(d, sdSegment2(p, L1_A, L1_B));
  d = min(d, sdArc2(p, C2_C, C2_R, C2_P0, C2_P1, C2_MID, C2_CH));
  d = min(d, sdSegment2(p, L2_A, L2_B));
  d = min(d, sdArc2(p, C3_C, C3_R, C3_P0, C3_P1, C3_MID, C3_CH));
  d = min(d, sdSegment2(p, L3_A, L3_B));
  d = min(d, sdArc2(p, C4_C, C4_R, C4_P0, C4_P1, C4_MID, C4_CH));
  d = min(d, sdSegment2(p, L4_A, L4_B));
  d = min(d, sdArc2(p, C5_C, C5_R, C5_P0, C5_P1, C5_MID, C5_CH));
  d = min(d, sdSegment2(p, L5_A, L5_B));
  d = min(d, sdArc2(p, C6_C, C6_R, C6_P0, C6_P1, C6_MID, C6_CH));
  d = min(d, sdSegment2(p, L6_A, L6_B));
  return d;
}

// Exact analytical x_edge(y) lookup: y is monotonically decreasing across all segments!
float profileEdgeX(float y) {
  if (y >= C1_P1.y) {
    float dy = clamp(y - C1_C.y, -C1_R, C1_R);
    return C1_C.x + sqrt(max(0.0, C1_R * C1_R - dy * dy));
  }
  if (y >= L1_B.y) return C1_P1.x;
  if (y >= C2_P1.y) {
    float dy = clamp(y - C2_C.y, -C2_R, C2_R);
    return C2_C.x - sqrt(max(0.0, C2_R * C2_R - dy * dy));
  }
  if (y >= L2_B.y) {
    return mix(L2_B.x, L2_A.x, (y - L2_B.y) / (L2_A.y - L2_B.y));
  }
  if (y >= C3_P1.y) {
    float dy = clamp(y - C3_C.y, -C3_R, C3_R);
    return C3_C.x + sqrt(max(0.0, C3_R * C3_R - dy * dy));
  }
  if (y >= L3_B.y) {
    return mix(L3_B.x, L3_A.x, (y - L3_B.y) / (L3_A.y - L3_B.y));
  }
  if (y >= C4_P1.y) {
    float dy = clamp(y - C4_C.y, -C4_R, C4_R);
    return C4_C.x - sqrt(max(0.0, C4_R * C4_R - dy * dy));
  }
  if (y >= L4_B.y) return L4_A.x;
  if (y >= C5_P1.y) {
    float dy = clamp(y - C5_C.y, -C5_R, C5_R);
    return C5_C.x + sqrt(max(0.0, C5_R * C5_R - dy * dy));
  }
  if (y >= C6_P1.y) {
    float dy = clamp(y - C6_C.y, -C6_R, C6_R);
    return C6_C.x - sqrt(max(0.0, C6_R * C6_R - dy * dy));
  }
  return L6_B.x;
}

float mapDualProfile2D(vec2 p) {
  float outerBox = sdBox2(p, vec2(EMBLEM_HALF));
  float innerBox = sdBox2(p, vec2(INNER_HALF));

  // 1. Crisp square outer frame
  float dFrame = max(outerBox, -innerBox);

  // 2. Solid left profile (signed Euclidean distance inside inner square + clipped by frame)
  float yc = clamp(p.y, -INNER_HALF, INNER_HALF);
  float signLeft = (p.x < profileEdgeX(yc)) ? -1.0 : 1.0;
  // Ensure clean top/bottom inner boundary closure for solid left piece
  float dLeft = max(signLeft * sdChainUnsigned(p), outerBox);

  // 3. Concentric offset secondary ribbon shifted by +RIBBON_DX (exact offset = sdChain - RIBBON_HW)
  float dRibbon = max(sdChainUnsigned(p - vec2(RIBBON_DX, 0.0)) - RIBBON_HW, outerBox);

  return min(dFrame, min(dLeft, dRibbon));
}

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
}

mat3 rotX(float a) {
  float c = cos(a), s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
}

float mapTitanium(vec3 p) {
  float d2 = mapDualProfile2D(p.xy);
  vec2 w = vec2(d2 + BEVEL_R, abs(p.z) - (HALF_DEPTH - BEVEL_R));
  return length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - BEVEL_R;
}

// Fine analytic gradient: epsilon 0.00045 yields glassy C2 normals across curved rails
vec3 calcNormal(vec3 p) {
  const float e = 0.00045;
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
    float h = 0.010 + 0.020 * float(i);
    float d = mapTitanium(p + n * h);
    occ += (h - d) * weight;
    weight *= 0.65;
  }
  return clamp(1.0 - 3.6 * occ, 0.20, 1.0);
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

// iPhone Air PVD Mirror-Polished Grade 5 Titanium studio environment
vec3 sampleStudioEnv(vec3 dir, float rough) {
  vec3 R = normalize(dir);
  float sweep = (uReducedMotion > 0.5) ? 0.0 : sin(uTime * 0.40) * 0.30;

  // Deep obsidian negative-fill studio base
  vec3 env = vec3(0.014, 0.014, 0.016);

  // Smooth upper architectural dome reflection
  float upperDome = smoothstep(-0.08, 0.62, R.y + sweep * 0.08);
  env += vec3(0.18, 0.175, 0.168) * upperDome;

  // Crisp overhead main softbox card (warm neutral platinum-white)
  vec3 box1Dir = normalize(vec3(-0.28 + uLightDrift.x * 0.42, 0.78, 0.52));
  float b1 = smoothstep(0.56 - rough * 0.25, 0.88, dot(R, box1Dir));
  env += vec3(3.35, 3.27, 3.14) * pow(max(b1, 1e-4), 1.35);

  // Flowing studio light ribbon sweeping calmly across pure mirror bevels
  vec3 ribNormal = normalize(vec3(-0.60, 0.50, 0.56 + sweep * 0.35));
  vec3 ribbonDir = normalize(vec3(0.45 + sweep + uLightDrift.x, 0.46 + uLightDrift.y * 0.45, 0.72));
  float ribBand = smoothstep(0.16 + rough * 0.30, 0.012, abs(dot(R, ribNormal)));
  env += vec3(4.50, 4.38, 4.18) * ribBand * smoothstep(-0.25, 0.48, dot(R, ribbonDir));

  // Signature sharp dark studio horizon flag dividing bright reflections
  float horizonGap = exp(-pow((R.y + 0.04 - sweep * 0.12) * 14.0, 2.0));
  env *= mix(1.0, 0.18, horizonGap * smoothstep(-0.2, 0.6, R.z));

  // Right-hand specular rail strip illuminating the 3D side wall & nose bevels
  vec3 stripDir = normalize(vec3(0.92, -0.02, 0.38));
  float s2 = pow(max(1e-4, dot(R, stripDir)), mix(84.0, 14.0, rough));
  env += vec3(3.30, 3.22, 3.10) * s2;

  // Cool rear rim kicker separating the dark side edges from obsidian backdrop
  vec3 rimDir = normalize(vec3(-0.82, 0.24, -0.52));
  float rim = smoothstep(0.55 - rough * 0.25, 0.90, dot(R, rimDir));
  env += vec3(2.35, 2.45, 2.62) * rim;

  // Warm lower titanium champagne bounce card
  float lowerBounce = smoothstep(0.05, -0.55, R.y) * smoothstep(-0.4, 0.7, R.z);
  env += vec3(0.32, 0.295, 0.265) * lowerBounce;

  return env;
}

float traceSecondary(vec3 ro, vec3 rd) {
  float t = 0.006;
  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * t;
    if (any(greaterThan(abs(p), BOX_HALF + 0.03))) return -1.0;
    float d = mapTitanium(p);
    if (d < 0.0008) return t;
    t += max(d * 0.9, 0.0020);
  }
  return -1.0;
}

vec3 shadeTitanium(vec3 p, vec3 V) {
  vec3 N = calcNormal(p);
  float ao = calcAO(p, N);

  // Optical-grade mirror polish (zero procedural grain/scanlines) with subtle contrast between
  // lapped mirror faces and ultra-gloss PVD curved chamfer rails
  float isFlatFace = smoothstep(0.90, 0.985, abs(N.z));
  vec3 f0Bevel = vec3(0.91, 0.885, 0.845);
  vec3 f0Face  = vec3(0.84, 0.812, 0.772);
  vec3 F0 = mix(f0Bevel, f0Face, isFlatFace);
  float rough = mix(0.010, 0.022, isFlatFace);

  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  vec3 F = F0 + (1.0 - F0) * pow(max(1.0 - NdotV, 1e-4), 5.0);

  vec3 R = reflect(-V, N);
  vec3 envColor = sampleStudioEnv(R, rough);

  // 1-bounce analytic metal-on-metal self-reflection inside cutout voids
  float tHit2 = traceSecondary(p + N * 0.0025, R);
  if (tHit2 > 0.0) {
    vec3 p2 = p + N * 0.0025 + R * tHit2;
    vec3 N2 = calcNormal(p2);
    vec3 R2 = reflect(R, N2);
    vec3 env2 = sampleStudioEnv(R2, 0.025);
    vec3 F2 = F0 + (1.0 - F0) * pow(max(1.0 - clamp(dot(N2, -R), 0.0, 1.0), 1e-4), 5.0);
    vec3 bounceCol = env2 * F2 * 0.82;
    envColor = mix(envColor, bounceCol, smoothstep(0.30, 0.015, tHit2));
  }

  // Tight mirror glint highlights along bevel rims
  vec3 L1 = normalize(vec3(-0.34 + uLightDrift.x * 0.5, 0.72, 0.62));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 1e-4), mix(220.0, 88.0, isFlatFace)) * 1.15;

  vec3 L2 = normalize(vec3(0.68, -0.18 + uLightDrift.y * 0.4, 0.70));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 1e-4), 160.0) * 0.65;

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
      if (d < 0.00045) {
        hit = true;
        break;
      }
      t += d * 0.90;
      if (t > tEnd) break;
    }

    if (hit) {
      vec3 p = ro + rd * t;
      col = shadeTitanium(p, -rd);
    } else {
      float pixelWorld = 2.67 / minDim;
      float aaMask = 1.0 - smoothstep(0.0, pixelWorld * 1.35, minD);
      float edgeGlow = exp(-minD * 54.0) * 0.020;
      col += vec3(0.88, 0.855, 0.82) * edgeGlow;
      if (aaMask > 0.005) {
        vec3 pNear = ro + rd * (tEnd * 0.5);
        col = mix(col, shadeTitanium(pNear, -rd) * 0.68, aaMask * 0.35);
      }
    }
  }

  col = acesFilmic(col);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  vec2 seed = gl_FragCoord.xy;
  float n1 = fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453);
  float n2 = fract(sin(dot(seed + 1.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += ((n1 + n2) - 1.0) * (1.0 / 255.0);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
