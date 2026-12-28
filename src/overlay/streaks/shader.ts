// Fire and frost, drawn on the graphics card. One shader for both.

export const VERTEX_SHADER = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`

export const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 size;       // in CSS pixels
uniform float time;
uniform float spread;    // how far frost reaches in, 0 to 1
uniform float strength;  // overall opacity, 0 to 1
uniform float seed;      // so no two effects look the same
uniform float scale;     // device pixels per CSS pixel
uniform float flames;    // flame height as a share of the canvas, 0 to 1
uniform float icicles;   // height of the icicle area at the bottom, 0 for none
uniform bool isFire;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y);
}

float cloud(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}

float ridge(vec2 p) {
  float v = 0.0, a = 0.55;
  mat2 m = mat2(1.7, 1.1, -1.1, 1.7);
  for (int i = 0; i < 5; i++) {
    v += a * (1.0 - abs(2.0 * noise(p) - 1.0));
    p = m * p;
    a *= 0.5;
  }
  return v;
}

// Flames rise from the bottom edge
vec4 fire(vec2 p) {
  float height = size.y * flames;
  if (p.y > height * 1.8) return vec4(0.0);
  vec2 q = p / 22.0 + vec2(seed * 17.0, 0.0);
  q.x += (noise(vec2(q.x * 0.8, time * 0.9 - q.y * 0.6)) - 0.5) * 1.1 * (p.y / height);
  vec2 warp = vec2(
    cloud(q * 1.3 + vec2(0.0, -time * 1.7)),
    cloud(q * 1.3 + vec2(5.2, -time * 2.1)));
  float f = cloud(q * vec2(1.7, 0.85) + warp * 1.1 + vec2(0.0, -time * 2.6));
  float tongue = 0.45 + noise(vec2(q.x * 1.05, time * 1.25))
    * (0.6 + 0.8 * noise(vec2(q.x * 2.7 + 9.0, time * 2.1)));
  float y = p.y / (height * tongue);
  float v = clamp(f * 1.75 - y * 0.95 + 0.12 * (1.0 - y), 0.0, 1.0);
  float heat = clamp(v * (1.05 - 0.5 * y), 0.0, 0.9);
  vec3 color = vec3(
    1.65 * heat + 0.25,
    1.435 * heat * heat,
    1.65 * pow(heat, 5.0));
  float a = smoothstep(0.16, 0.52, v);
  return vec4(min(color, 1.0) * a, a);
}

// Frost grows in from the edges, with icicles hanging below
vec4 frost(vec2 p) {
  if (p.y >= icicles) {
    vec2 q = p - vec2(0.0, icicles);
    float edge = min(min(q.x, size.x - q.x), min(q.y, size.y - icicles - q.y));
    vec2 s = p / 13.0 + seed * 31.0;
    vec2 warp = vec2(cloud(s * 0.7), cloud(s * 0.7 + 7.0));
    float fern = ridge(s * vec2(1.0, 1.35) + warp * 2.2);
    float fine = ridge(s * 3.1 + warp * 3.0);
    float grow = edge / mix(6.0, 40.0, spread)
      + (cloud(p / 19.0 + seed * 9.0) - 0.5) * 1.25;
    float cover = 1.0 - smoothstep(0.15, 1.0, grow);
    float crystal = clamp(fern * 0.8 + fine * 0.35 - 0.25, 0.0, 1.0);
    float a = clamp(
      cover * (0.25 + crystal) + (1.0 - smoothstep(0.0, 0.45, grow)) * 0.4,
      0.0, 0.95);
    vec3 color = mix(
      vec3(0.50, 0.74, 0.93),
      vec3(0.97, 1.0, 1.0),
      smoothstep(0.35, 0.95, crystal + 0.25 * fine));
    vec2 cell = floor(p / 1.6);
    float glint = pow(hash(cell + seed), 60.0)
      * (0.5 + 0.5 * sin(time * 2.5 + hash(cell) * 60.0)) * cover;
    a = min(1.0, a + glint);
    return vec4(min(color + glint, 1.0) * a, a);
  }

  vec4 result = vec4(0.0);
  float column = p.x / 8.5 + seed * 13.0;
  for (int k = -1; k <= 1; k++) {
    float i = floor(column) + float(k);
    float center = i + 0.5 + (hash(vec2(i, 3.0)) - 0.5) * 0.7;
    float len = icicles * pow(hash(vec2(i, 1.0)), 1.6) * strength;
    float down = icicles - p.y;
    if (len < 2.0 || down >= len) continue;
    float width = 0.42 * (1.0 - pow(down / len, 1.4)) * (0.6 + 0.5 * hash(vec2(i, 5.0)));
    float x = (column - center) / width;
    if (abs(x) >= 1.0) continue;
    float shine = 1.0 - smoothstep(0.0, 0.45, abs(x + 0.35));
    vec3 color = mix(vec3(0.42, 0.66, 0.88), vec3(0.95, 1.0, 1.0), min(shine * 0.9 + 0.15, 1.0));
    float a = (0.55 + 0.4 * shine) * (1.0 - 0.35 * down / len)
      * (1.0 - smoothstep(0.75, 1.0, abs(x)));
    result = vec4(color * a, a) + result * (1.0 - a);
  }
  return result;
}

void main() {
  vec2 p = gl_FragCoord.xy / scale;
  gl_FragColor = isFire
    ? fire(p) * strength
    : frost(p) * min(strength * 1.2, 1.0);
}`
