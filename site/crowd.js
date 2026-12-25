// Draws a crowd of phones: real proportions, dark glass under studio lights, soft shadows, and light that comes apart into
// its colours where they move fast. Raw WebGL2 and no library.
//
// There is one mesh for every phone. What makes each one itself (its size, its place, what it shows) is a row of a table
// that lies on the graphics card. One unit is one CSS pixel in the plane of the page; y goes up; 0, 0 is the middle.

import { makeFlat } from './flat.js';

/** What a row of the table holds, as places in it. Four numbers belong together. */
export const AT = 0, TURN = 4, WAS = 8, WAS_TURN = 12, BOX = 16, GLASS = 20, FRONT = 24, SHOWS = 28, PART = 32, NEXT = 36, PLAIN = 40, BODY = 44, LOOK = 48, FACE = 52, ROW = 56;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform sampler2D uTable;
vec4 row(int phone, int column) { return texelFetch(uTable, ivec2(column, phone), 0); }
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 back(vec4 q, vec3 v) { return turn(vec4(-q.xyz, q.w), v); }
float slab(vec2 p, vec2 half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/** How much of a light in the direction d phone k hides from the point p. soft: how wide the light is. */
float hides(int k, vec3 p, vec3 d, float soft) {
  vec4 at = row(k, 0), q = row(k, 1), box = row(k, 4);
  if (at.w <= 0.) return 0.;
  vec3 l = back(q, p - at.xyz) / at.w, e = back(q, d);
  float away = -l.z / (abs(e.z) < 1e-3 ? 1e-3 : e.z);
  if (away <= 0. || away > 900.) return 0.;
  float edge = away * soft + .7;
  float part = 1. - smoothstep(-edge, edge, slab(l.xy + e.xy * away, box.xy, box.w));
  return part * smoothstep(.01, .12, abs(e.z)) * min(1., 1.6 * box.x / edge) * min(1., 1.6 * box.y / edge);      // a light along the slab throws no shadow worth a line
}
`;

const PHONE_VERTEX = COMMON + `
layout(location = 0) in vec2 aCorner; layout(location = 1) in vec2 aAlong; layout(location = 2) in vec2 aCut;
uniform mat4 uCamera; uniform float uWhen; uniform vec2 uShift;
out vec3 vAt, vLocal, vNormal, vFlat; flat out int vPhone;
void main() {
  int k = gl_InstanceID;
  vec4 now = row(k, 0), was = row(k, 2), q = row(k, 1), p = row(k, 3), box = row(k, 4);
  vec4 at = mix(was, now, uWhen);
  q = normalize(mix(p * (dot(p, q) < 0. ? -1. : 1.), q, uWhen));
  float round_ = min(box.z * .8, box.w), s = sin(aCut.y), c = cos(aCut.y);
  vLocal = vec3(aCorner * (box.xy - box.w) + aAlong * (box.w - round_ * (1. - s)), aCut.x * (box.z - round_ * (1. - c)));
  vFlat = vec3(aAlong * s, aCut.x * c);
  vNormal = turn(q, vFlat);
  vAt = at.xyz + turn(q, vLocal * at.w);
  vPhone = k;
  gl_Position = at.w > 0. ? uCamera * vec4(vAt, 1.) : vec4(2., 2., 2., 1.);
  gl_Position.xy += uShift * gl_Position.w;
}`;

const LIGHTS = `
uniform vec3 uSky, uFloor, uKey; uniform float uLamps;
const vec3 KEY = normalize(vec3(-.42, .8, .5));
float lamp(vec3 d, vec3 n, vec3 across, vec2 size, float edge) {
  float k = dot(d, n);
  if (k <= 0.) return 0.;
  vec2 p = abs(vec2(dot(d, across), dot(d, cross(n, across)))) / k;
  vec2 s = 1. - smoothstep(size - edge, size + edge, p);
  return s.x * s.y;
}
/** The same, brighter towards one corner, as a real soft box is: flat glass shows a slope and not one grey. */
float slope(vec3 d, vec3 n, vec3 across, vec2 size) {
  vec2 p = vec2(dot(d, across), dot(d, cross(n, across))) / max(dot(d, n), .05) / size;
  return mix(.12, 1.25, smoothstep(-1.1, 1.1, p.x * .75 + p.y * .65));
}
/** What a mirror sees in the direction d: a bright sweep, a large soft box above, a strip at the side and one behind. */
vec3 studio(vec3 d, float rough) {
  float e = .05 + rough * .9;
  vec3 c = mix(uFloor, uSky, smoothstep(-.55 - rough, .75 + rough, d.y));
  vec3 above = normalize(vec3(-.42, .66, .62)), aside = normalize(vec3(.843, .537, 0.));
  c += uLamps * uKey * 5.2 * lamp(d, above, aside, vec2(.36, .62), e) * slope(d, above, aside, vec2(.36, .62));
  c += uLamps * 3.4 * lamp(d, normalize(vec3(.93, .16, .33)), normalize(vec3(-.33, 0., .93)), vec2(.09, 1.1), e * .7);
  c += uLamps * 3.0 * lamp(d, normalize(vec3(.05, .62, -.78)), vec3(1., 0., 0.), vec2(1.5, .16), e);
  vec3 window = normalize(vec3(-.12, .2, .97)), sill = normalize(vec3(.88, .47, .012));      // a tall window behind the camera, at a slant: it sweeps over what turns
  float pane = lamp(d, window, sill, vec2(.115, 1.3), e * .55 + .012) + .55 * lamp(d, normalize(window + sill * .21), sill, vec2(.035, 1.3), e * .5 + .01);
  c += uLamps * uKey * 2.6 * pane * smoothstep(-.6, .75, d.y + .35);
  return c;
}
vec3 falls(vec3 n) { return mix(uFloor, uSky, n.y * .5 + .5) * .75 + uLamps * uKey * .85 * max(0., dot(n, KEY) * .8 + .2); }
`;

const PHONE_FRAGMENT = COMMON + LIGHTS + `
in vec3 vAt, vLocal, vNormal, vFlat; flat in int vPhone;
uniform sampler2DArray uPages; uniform vec2 uMusic; uniform float uTime, uNearby; uniform vec3 uEye; uniform vec2 uPageSize; uniform int uNear;
out vec4 colour;

vec3 ink(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
/** The sea of the song "Slow Tide", drawn here so that it can be as large as a wall and move with the music. p: 0, 0 is the upper left. */
vec3 sea(vec2 p) {
  float x = (p.x - .5) * 2.69, y = .5 - p.y, line_ = -.07, bass = uMusic.x, high_ = uMusic.y;
  vec3 c = mix(ink(196., 70., 84.), ink(247., 128., 62.), smoothstep(line_, .5, y));
  c = mix(c, ink(214., 78., 40.), smoothstep(.4, 1.5, abs(x)) * .75);
  vec2 s = vec2(x, y - .1);
  float r = .185 + .022 * bass, d = length(s);
  c += ink(255., 170., 90.) * (.55 + .5 * bass) * exp(-max(d - r, 0.) * 5.5);
  c = mix(c, mix(ink(255., 150., 78.), ink(255., 222., 150.), smoothstep(-r, r, s.y)), 1. - smoothstep(r - .004, r + .004, d));
  if (y < line_) {
    float t = (line_ - y) / (line_ + .5), far = 1. / (t + .06);
    float swell = sin(far * 5.2 + 1.3 * sin(x * (2.4 + 1.6 * t) + uTime * .5) + uTime * (.8 + .4 * bass)) * .5 + .5;
    swell = mix(swell, sin(far * 11. - 2. * sin(x * 5. - uTime * .37) + uTime * 1.3) * .5 + .5, .4);
    vec3 deep = mix(ink(128., 50., 86.), ink(38., 20., 58.), smoothstep(0., .8, t));
    c = mix(deep, ink(214., 92., 92.), swell * swell * (.75 - .45 * t));
    float path = exp(-pow(x / (.13 + .34 * t), 2.)) * smoothstep(.35, .8, sin(far * 17. + 3. * sin(x * 9. + uTime) + uTime * 2.2) * .5 + .5);
    c += ink(255., 176., 104.) * path * (.8 + .7 * high_);
  }
  return c;
}
vec3 page(vec2 uv, float layer, vec4 part, float aspect) {
  if (layer < 0.) return sea(part.xy + (vec2(.5 + .5 * uv.x, .5 - .5 * uv.y)) * part.zw);
  float own = uPageSize.x * part.z / (uPageSize.y * part.w);
  uv *= aspect > own ? vec2(1., own / aspect) : vec2(aspect / own, 1.);      // fills the glass, what is too much is cut off
  vec2 at = vec2(.5 + .5 * uv.x, .5 - .5 * uv.y);
  return texture(uPages, vec3(part.xy + at * part.zw, layer)).rgb;
}
float ring(float d, float w) { return 1. - smoothstep(0., w, abs(d)); }
vec3 metalOf(vec3 body) { return mix(vec3(.62), body + .08, .72); }

void main() {
  vec4 box = row(vPhone, 4), glass = row(vPhone, 5), front = row(vPhone, 6), shows = row(vPhone, 7), plain = row(vPhone, 10), body = row(vPhone, 11), look = row(vPhone, 12), face = row(vPhone, 13);
  vec3 n = normalize(vNormal), eye = normalize(uEye - vAt), f = normalize(vFlat);
  float facing = max(dot(n, eye), 0.), wide = fwidth(vLocal.x) + fwidth(vLocal.y);
  vec3 mirror = normalize(reflect(-eye, n) + vAt * uNearby);      // the lamps stand in the same room, so what a mirror shows moves along it
  float bent = min(1., 2.2 * length(fwidth(n)));      // an edge thinner than a pixel must not glitter

  float open_ = 1.;      // how much light the neighbours leave
  for (int i = 1; i <= uNear; i++) {
    if (vPhone - i >= 0) open_ *= 1. - .85 * hides(vPhone - i, vAt, KEY, .3);
    open_ *= 1. - .85 * hides(vPhone + i, vAt, KEY, .3);
  }

  vec3 c;
  if (f.z > .55) {      // the front: glass, with a screen under it
    float fresnel = .042 + .958 * pow(1. - facing, 5.);
    vec3 shine = studio(mirror, .012 + bent) * fresnel * mix(.35, 1., open_);
    c = face.rgb * falls(n) * .55 * open_;
    vec2 s = vLocal.xy - glass.xy;
    float on = 1. - smoothstep(-.5 * wide, .5 * wide, slab(s, glass.zw, front.x));
    bool aside = look.y > .5;
    vec2 uv = aside ? vec2(-s.y / glass.w, s.x / glass.z) : s / glass.zw;
    float aspect = aside ? glass.w / glass.z : glass.z / glass.w;
    vec3 lit = vec3(0.);
    if (shows.w > 0. && on > 0.) {
      lit = plain.a >= 1. ? vec3(0.) : page(uv, shows.x, row(vPhone, 8), aspect);
      if (shows.z > 0. && plain.a < 1.) lit = mix(lit, page(uv, shows.y, row(vPhone, 9), aspect), shows.z);
      lit = mix(lit, plain.rgb, plain.a);
      if (look.x > 0.) { float edge = (1. - uv.y) * (aside ? glass.z : glass.w); lit = mix(lit, vec3(1., .045, .03), look.x * (1. - smoothstep(1.3, 2.2, edge))) + vec3(1., .03, .02) * look.x * .55 * exp(-edge * .28); }
      lit *= shows.w;
    }
    // what is cut out of the screen, and what lies on the glass around it
    int kind = int(front.y + .5);
    float top = box.y - glass.w - glass.y, chin = box.y - glass.w + glass.y;
    if (kind == 1) on *= smoothstep(-.5 * wide, .5 * wide, length(vLocal.xy - front.zw) - 2.);
    if (kind == 2) on *= smoothstep(-.5 * wide, .5 * wide, slab(vLocal.xy - vec2(0., glass.y + glass.w), vec2(front.z, front.w), min(front.w, 3.2)));
    c = mix(c, lit + min(shine, vec3(.5)) * mix(1., .3, min(1., shows.w)), on) + shine * (1. - on);
    if (kind >= 3) {
      vec2 key = vec2(0., -box.y + chin * .5);
      float d = kind == 3 ? slab(vLocal.xy - key, vec2(8.4, 2.9), 2.8) : length(vLocal.xy - key) - 5.4;
      if (kind == 3 || kind == 4) { c = mix(c, face.rgb * .9 * falls(n) * .6 + shine * .8, 1. - smoothstep(0., wide, d)); c += body.rgb * studio(mirror, .3) * .5 * ring(d, .28 + .5 * wide); }
    }
    if (top > 2.2) {      // the slit one listens to, and the little camera beside it
      float slit = slab(vLocal.xy - vec2(0., box.y - top * .5), vec2(5.2, .62), .6);
      c = mix(c, vec3(.004), 1. - smoothstep(0., wide, slit));
      float hole = length(vLocal.xy - vec2(12.5, box.y - top * .5)) - 1.25;
      c = mix(c, vec3(.006, .007, .012) + shine * .6, 1. - smoothstep(0., wide, hole));
    }
  } else if (f.z < -.5) {      // the back
    vec2 p = vec2(-vLocal.x, vLocal.y);
    float fresnel = mix(.085, .04, look.w) + .92 * pow(1. - facing, 5.);
    c = body.rgb * falls(n) * mix(.62, .9, look.w) * open_ + studio(mirror, look.w * .5 + bent) * mix(fresnel, .05, look.w) * mix(.4, 1., open_) + body.rgb * studio(mirror, .3 + look.w * .5 + bent) * .16 * open_;
    float d; vec2 eyes[3]; int code = int(body.a + .5), kind = code % 8, many = 1; float pupil = 3.2; vec2 flash = vec2(-box.x + 21.5, box.y - 11.);
    if (kind == 0) { eyes[0] = vec2(-box.x + 11., box.y - 11.); d = length(p - eyes[0]) - 4.9; }
    else if (kind == 1) { vec2 o = vec2(-box.x + 10.5, box.y - 17.); d = slab(p - o, vec2(5.4, 11.), 5.3); eyes[0] = o + vec2(0., 5.5); eyes[1] = o - vec2(0., 5.5); many = 2; pupil = 3.3; flash = o + vec2(0., -14.5); }
    else if (kind == 2) { eyes[0] = vec2(0., box.y - 14.); d = length(p - eyes[0]) - 6.; pupil = 3.9; flash = eyes[0] + vec2(10.5, 0.); }
    else if (kind == 4) { vec2 o = vec2(0., box.y - 16.); d = slab(p - o, vec2(13.5, 4.7), 4.6); eyes[0] = o - vec2(7.6, 0.); eyes[1] = o + vec2(1., 0.); many = 2; pupil = 3.2; flash = o + vec2(9., 0.); }
    else { vec2 o = vec2(-box.x + 15.5, box.y - 15.5); d = slab(p - o, vec2(10.5), 5.); eyes[0] = o + vec2(-4.4, 4.4); eyes[1] = o + vec2(-4.4, -4.4); eyes[2] = o + vec2(4.6, 0.); many = 3; pupil = 3.; flash = o + vec2(5.6, 6.4); }
    float soft = .5 * wide + .04;
    c = mix(c, vec3(.02, .021, .024) * falls(n) + studio(mirror, .02) * fresnel, 1. - smoothstep(-soft, soft, d));
    c = mix(c, metalOf(body.rgb) * studio(mirror, .12), .9 * ring(d, .34 + soft));
    for (int i = 0; i < many; i++) {      // a rim, dark glass, and in it the round lens with its coat of blue and violet
      vec2 o = p - eyes[i]; float r = length(o);
      c = mix(c, vec3(.004), 1. - smoothstep(-soft, soft, r - pupil));
      c = mix(c, vec3(.10, .105, .115) * studio(normalize(mirror + vec3(-o.x, o.y, 0.) * .05), .1), .8 * ring(r - pupil, .24 + soft));
      vec3 dome = normalize(reflect(-eye, normalize(n + turn(row(vPhone, 1), vec3(-o.x, o.y, 0.)) * .17)));
      float inside = 1. - smoothstep(-soft, soft, r - pupil * .58);
      c = mix(c, vec3(.002, .003, .007) + studio(dome, .01) * vec3(.05, .055, .12), inside);
      c += vec3(.35, .3, .75) * .05 * inside * smoothstep(pupil * .6, 0., length(o - vec2(pupil * .22, -pupil * .24))) * falls(n);
    }
    float led = length(p - flash) - 1.15;
    c = mix(c, vec3(.86, .80, .62) * falls(n) * .8, 1. - smoothstep(-soft, soft, led));
    c = mix(c, c * .55, ring(led, .16 + soft));
    if (code >= 8) { float touch = length(p - vec2(0., box.y - 40.)); c *= 1. - .3 * (1. - smoothstep(5.7, 5.9 + wide, touch)); c += .12 * studio(mirror, .3) * ring(touch - 5.8, .25 + soft); }
  } else {      // the frame
    vec3 metal = metalOf(body.rgb);
    float fresnel = pow(1. - facing, 5.);
    c = studio(mirror, .16 + look.w * .3 + bent) * mix(metal, vec3(1.), fresnel * .7) * .82 * mix(.35, 1., open_) + metal * falls(n) * .1;
    float key = f.x > .7 ? min(slab(vec2(vLocal.y - box.y * .28, vLocal.z), vec2(5.5, 1.1), 1.), slab(vec2(vLocal.y - box.y * .56, vLocal.z), vec2(10., 1.1), 1.)) : 9.;
    c = mix(c, c * .35, ring(key, .22 + .5 * wide));
    if (f.y < -.7) { float port = slab(vLocal.xz, vec2(4.4, 1.35), 1.3); c = mix(c, vec3(.006), 1. - smoothstep(0., wide, port)); }
  }
  // a dark seam where glass meets metal. Both sides end in the same colour, so it stays a line where it is thinner than a pixel
  float seam = 1. - smoothstep(0., max(fwidth(f.z) * 1.4, .06), min(abs(f.z - .55), abs(f.z + .5)));
  c = mix(c, metalOf(body.rgb) * falls(n) * .16 * open_ + min(c, vec3(1.)) * .12, seam * .85);
  colour = vec4(c, 1.);
}`;

const SHADE_VERTEX = COMMON + `
layout(location = 0) in vec2 aAt;
uniform mat4 uCamera; uniform vec4 uGround; uniform vec3 uLight; uniform float uSoft;
out vec3 vAt; flat out int vPhone;
void main() {
  vPhone = gl_InstanceID;
  vec4 at = row(vPhone, 0), box = row(vPhone, 4);
  vec3 n = uGround.xyz, across = normalize(abs(n.y) > .9 ? cross(n, vec3(0., 0., 1.)) : cross(vec3(0., 1., 0.), n)), along = cross(n, across);
  float high = dot(n, at.xyz) - uGround.w, slant = max(dot(uLight, n), .2);
  vec3 under = at.xyz - uLight * (high / slant);
  float size = length(box.xy) * at.w / slant + max(high, 0.) * uSoft * 1.7 + 12.;
  vAt = under + (across * aAt.x + along * aAt.y) * size;
  gl_Position = at.w > 0. && high > -size ? uCamera * vec4(vAt, 1.) : vec4(2., 2., 2., 1.);
}`;
const SHADE_FRAGMENT = COMMON + `
in vec3 vAt; flat in int vPhone; uniform vec3 uLight, uTint; uniform float uSoft, uStrength; out vec4 colour;
void main() { colour = vec4(mix(vec3(1.), uTint, uStrength * hides(vPhone, vAt, uLight, uSoft)), 1.); }`;

const GLOW_VERTEX = COMMON + `
layout(location = 0) in vec2 aAt; uniform mat4 uCamera; out vec2 vOn; flat out int vPhone; flat out float vReach;
void main() {
  vPhone = gl_InstanceID;
  vec4 at = row(vPhone, 0), q = row(vPhone, 1), box = row(vPhone, 4), look = row(vPhone, 12);
  vReach = 1.1 * box.y;
  vOn = aAt * (box.xy + vReach);
  gl_Position = at.w > 0. && look.z > 0. ? uCamera * vec4(at.xyz + turn(q, vec3(vOn, -box.z)) * at.w, 1.) : vec4(2., 2., 2., 1.);
}`;
const GLOW_FRAGMENT = COMMON + `
in vec2 vOn; flat in int vPhone; flat in float vReach; out vec4 colour;
void main() {
  vec4 box = row(vPhone, 4), plain = row(vPhone, 10), look = row(vPhone, 12);
  float d = max(slab(vOn, box.xy, box.w), 0.) / vReach, k = max(0., 1. - d);
  colour = vec4(plain.rgb * look.z * (k * k * k * .16 + exp(-d * 14.) * .2), 0.);
}`;

const FLAT_VERTEX = `#version 300 es
layout(location = 0) in vec2 aAt; out vec2 vUv; void main() { vUv = aAt * .5 + .5; gl_Position = vec4(aAt, 0., 1.); }`;
/** The phones of one moment on what lies behind them. */
const LAYERS = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uPicture, uUnder; out vec4 colour;
vec4 whole() { vec4 had = texture(uPicture, vUv); return vec4(had.rgb + (1. - had.a) * texture(uUnder, vUv).rgb, had.a); }
`;
const ADD_FRAGMENT = LAYERS + `uniform vec4 uWeight; void main() { colour = whole() * uWeight; }`;
// The crowd is drawn on the page's colour, and that colour is taken away again at the end: what is left covers just as much of
// the page as it must, so real text can stand behind the phones and lie in their shadows.
const SHOW_FRAGMENT = LAYERS + `
uniform float uSeed; uniform bool uAdded; uniform vec3 uBehind;
vec3 seen(vec3 c) { return mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec4 had = uAdded ? texture(uPicture, vUv) : whole();
  vec3 c = seen(clamp(had.rgb, 0., 1.)), b = seen(uBehind);
  vec3 more = max((c - b) / max(1. - b, .02), 1. - (c + .02) / (b + .02));
  float a = clamp(max(had.a, max(more.r, max(more.g, more.b)) - .003), 0., 1.);
  float grain = (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  colour = vec4(clamp(c - b * (1. - a) + grain * step(.01, a), 0., a), a);
}`;

/** A slab with round corners and round edges. Every point says where it lies in words that fit any size of phone. */
function mesh(steps = 9, cuts = 5) {
  const ring = [], points = [], faces = [], quarter = Math.PI / 2;
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], i) => { for (let k = 0; k <= steps; k++) { const a = (i + k / steps) * quarter; ring.push([x, y, Math.cos(a), Math.sin(a)]); } });
  const rows = [...Array.from({ length: cuts + 1 }, (_, i) => [1, i / cuts * quarter]), ...Array.from({ length: cuts + 1 }, (_, i) => [-1, (1 - i / cuts) * quarter])];
  for (const row of rows) for (const point of ring) points.push(...point, ...row);
  const n = ring.length, next = (i) => (i + 1) % n;
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = a + n, c = (r + 1) * n + next(i), d = r * n + next(i); faces.push(a, b, c, a, c, d); }
  points.push(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, -1, 0);
  const middle = rows.length * n, last = (rows.length - 1) * n;
  for (let i = 0; i < n; i++) faces.push(middle, i, next(i), middle + 1, last + next(i), last + i);
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}

const linear = (value) => (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
/** '#rrggbb' as three numbers of light. */
export const light = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

/** Where the phones of a table lie on the page. `eye` is the camera: the size of the page, and how far away it stands. */
export function viewed(table) {
  const eye = { width: 1, height: 1, distance: 1 };
  /** A point of phone i in CSS pixels. x, y, z in millimetres from its middle. */
  function spot(i, x, y, z) {
    const o = i * ROW, s = table[o + 3], [qx, qy, qz, qw] = table.subarray(o + 4, o + 8);
    const cx = qy * z - qz * y + qw * x, cy = qz * x - qx * z + qw * y, cz = qx * y - qy * x + qw * z;
    const px = table[o] + s * (x + 2 * (qy * cz - qz * cy)), py = table[o + 1] + s * (y + 2 * (qz * cx - qx * cz)), pz = table[o + 2] + s * (z + 2 * (qx * cy - qy * cx));
    const k = eye.distance / (eye.distance - pz);
    return [eye.width / 2 + px * k, eye.height / 2 - py * k];
  }
  /** The corners of phone i's screen as it lies on its side: upper left, upper right, lower right, lower left. */
  function corners(i) {
    const [x, y, w, h] = table.subarray(i * ROW + GLASS, i * ROW + GLASS + 4), z = table[i * ROW + BOX + 2];
    return [[x + w, y + h], [x + w, y - h], [x - w, y - h], [x - w, y + h]].map(([a, b]) => spot(i, a, b, z));
  }
  return { eye, spot, corners };
}

/** Gives phone i of a table the body of a model, as models.js has it. */
export function wear(table, i, [, , w, h, d, r, sw, sh, sr, my, kind, a, b, body, back, rough, face]) {
  const k = i * ROW;
  table.set([w / 2, h / 2, d / 2, r], k + BOX); table.set([0, my, sw / 2, sh / 2], k + GLASS); table.set([sr, kind, a, b], k + FRONT);
  table.set([...light(body), back], k + BODY); table[k + LOOK + 3] = rough; table.set([...light(face), 0], k + FACE);
  table.set([0, 0, 1, 1], k + PART); table.set([0, 0, 1, 1], k + NEXT);
}

let card;
/** Asked on a canvas of its own. A processor that plays graphics card takes seconds for a picture: the flat crowd is better then. */
function hasCard() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const more = gl.getExtension('WEBGL_debug_renderer_info'), name = String(more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export function makeCrowd(canvas, { count, layers, pageWidth, pageHeight }) {
  card ??= hasCard();
  const gl = card && canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return makeFlat(canvas, { count });
  const deep = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');

  function program(vertex, fragment) {
    const made = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const shader = gl.createShader(kind); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(made, shader); }
    gl.linkProgram(made);
    return made;
  }
  const programs = { phone: program(PHONE_VERTEX, PHONE_FRAGMENT), shade: program(SHADE_VERTEX, SHADE_FRAGMENT), glow: program(GLOW_VERTEX, GLOW_FRAGMENT), add: program(FLAT_VERTEX, ADD_FRAGMENT), show: program(FLAT_VERTEX, SHOW_FRAGMENT) };
  const places = {};
  for (const [name, made] of Object.entries(programs)) {      // asked for together, so that they can be compiled side by side
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(made) + gl.getAttachedShaders(made).map((shader) => gl.getShaderInfoLog(shader)).join('\n'));
    places[name] = {};
    for (let i = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name: uniform } = gl.getActiveUniform(made, i); places[name][uniform] = gl.getUniformLocation(made, uniform); }
  }

  const { points, faces } = mesh();
  const shape = gl.createVertexArray(), square = gl.createVertexArray();
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 24, i * 8); }
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const table = new Float32Array(count * ROW), { eye, spot, corners } = viewed(table), rows = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, rows);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW / 4, count);
  for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);

  const pages = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, pages);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(Math.max(pageWidth, pageHeight))) + 1, gl.SRGB8_ALPHA8, pageWidth, pageHeight, layers);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  let fresh = false;

  // ---- what is drawn on. `under`: shadows and glow, soft and therefore small. Phones that rest: `scene`, smoothed into `still`, as sharp
  // as the screen. Phones that fly: several moments of `quick` added up in `sum`, with fewer pixels, which nobody can see in flight
  let width = 1, height = 1, density = 1, wide = 0, high = 0, scene, still, under, quick, sum;
  const scrap = [], WIDEST = 1.25;
  function target(format, kind, x, y, deep_) {
    const picture = gl.createTexture(), place = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, picture); gl.texStorage2D(gl.TEXTURE_2D, 1, format, x, y);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, kind); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, kind);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, place); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    scrap.push(() => { gl.deleteTexture(picture); gl.deleteFramebuffer(place); });
    if (deep_) store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, x, y, 0);
    return { picture, place, x, y };
  }
  function store(format, where, x, y, samples) {
    const made = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, made); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, x, y);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, made);
    scrap.push(() => gl.deleteRenderbuffer(made));
  }
  function size(w, h, d) {
    width = eye.width = w; height = eye.height = h; density = d;
    const x = Math.max(2, Math.round(w * d)), y = Math.max(2, Math.round(h * d));
    if (x === wide && y === high) return;
    wide = canvas.width = x; high = canvas.height = y;
    scrap.splice(0).forEach((drop) => drop());
    const place = gl.createFramebuffer(), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, place);
    store(gl.SRGB8_ALPHA8, gl.COLOR_ATTACHMENT0, x, y, samples); store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, x, y, samples);
    scrap.push(() => gl.deleteFramebuffer(place));
    scene = { place, x, y };
    still = target(gl.SRGB8_ALPHA8, gl.NEAREST, x, y);
    const part = Math.min(1, WIDEST / d), fx = Math.max(2, Math.round(x * part)), fy = Math.max(2, Math.round(y * part)), soft = Math.min(1, .6 / d);
    under = target(gl.SRGB8_ALPHA8, gl.LINEAR, Math.max(2, Math.round(x * soft)), Math.max(2, Math.round(y * soft)));
    quick = deep ? target(gl.SRGB8_ALPHA8, gl.NEAREST, fx, fy, true) : null;
    sum = deep ? target(gl.RGBA16F, gl.LINEAR, fx, fy) : null;
  }

  // ---- the camera: a long lens, straight in front of the page
  const camera = new Float32Array(16);
  let distance = 1, lens = 27;
  function aim() {
    const k = 1 / Math.tan(lens * Math.PI / 360);
    distance = eye.distance = height / 2 * k;
    const near = distance * .08, far = distance * 7;
    camera.fill(0);
    camera[0] = k * height / width; camera[5] = k; camera[10] = (far + near) / (near - far); camera[11] = -1;
    camera[14] = 2 * far * near / (near - far) + distance * -camera[10]; camera[15] = distance;
  }

  /** Chooses the lens, in degrees. What lies in the plane of the page stays where it is, whatever the lens. */
  function look(degrees = 27) { lens = degrees; aim(); }

  const use = (name) => { gl.useProgram(programs[name]); return places[name]; };
  const onto = (to) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.place : null); gl.viewport(0, 0, to ? to.x : wide, to ? to.y : high); };
  /** What lies behind the phones: the page's colour, shadows, and the glow of lit screens. */
  function background(view) {
    onto(under);
    gl.clearColor(...view.background, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(square);
    if (view.shade > 0) {
      const u = use('shade');
      gl.uniform1i(u.uTable, 0); gl.uniformMatrix4fv(u.uCamera, false, camera); gl.uniform4fv(u.uGround, view.ground); gl.uniform3fv(u.uTint, view.tint);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      for (const [direction, soft, strength] of [[view.sun, view.soft, .62], [view.ground.slice(0, 3), 1.1, .5]]) {
        gl.uniform3fv(u.uLight, direction); gl.uniform1f(u.uSoft, soft); gl.uniform1f(u.uStrength, strength * view.shade);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
    }
    if (view.glow) {
      const u = use('glow');
      gl.uniform1i(u.uTable, 0); gl.uniformMatrix4fv(u.uCamera, false, camera);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    gl.disable(gl.BLEND);
  }
  /** The phones of one moment, and nothing else. `when` lies between the frame before (0) and this one (1). */
  function phones(view, when, to, shift) {
    onto(to);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    const u = use('phone');
    gl.uniform1i(u.uTable, 0); gl.uniform1i(u.uPages, 1); gl.uniformMatrix4fv(u.uCamera, false, camera); gl.uniform1f(u.uWhen, when); gl.uniform2f(u.uShift, ...shift);
    gl.uniform3f(u.uEye, 0, 0, distance); gl.uniform1f(u.uNearby, .9 / distance); gl.uniform1f(u.uTime, (view.time || 0) % 1000); gl.uniform2fv(u.uMusic, view.music || [0, 0]); gl.uniform2f(u.uPageSize, pageWidth, pageHeight); gl.uniform1i(u.uNear, view.near || 0);
    gl.uniform3fv(u.uSky, view.sky); gl.uniform3fv(u.uFloor, view.floor); gl.uniform3fv(u.uKey, view.key || [1, 1, 1]); gl.uniform1f(u.uLamps, view.lamps);
    gl.bindVertexArray(shape);
    gl.drawElementsInstanced(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0, count);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(square);
  }
  const lay = (u, picture) => {
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, under.picture);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.uniform1i(u.uPicture, 2); gl.uniform1i(u.uUnder, 3);
  };

  /** How far the fastest phone on the page moves between two frames, in pixels. */
  function speed() {
    let most = 0;
    for (let i = 0; i < table.length; i += ROW) {
      if (table[i + 3] <= 0) continue;
      const near = distance / Math.max(distance * .1, distance - table[i + 2]);
      if (Math.abs(table[i]) * near > width || Math.abs(table[i + 1]) * near > height) continue;
      const turned = 1 - Math.abs(table[i + 4] * table[i + 12] + table[i + 5] * table[i + 13] + table[i + 6] * table[i + 14] + table[i + 7] * table[i + 15]);
      const moved = Math.hypot(table[i] - table[i + 8], table[i + 1] - table[i + 9], (table[i + 2] - table[i + 10]) * .4) + Math.sqrt(Math.max(0, turned) * 8) * table[i + 17] * table[i + 3];
      most = Math.max(most, moved * near);
    }
    return most;
  }

  let seed = 0;
  /** Draws the crowd as the table has it. `step`: the time since the frame before, in 60ths of a second. */
  function draw(view, step = 1) {
    look(view.lens);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rows);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW / 4, count, gl.RGBA, gl.FLOAT, table);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, pages);
    if (fresh) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); fresh = false; }
    const shutter = (view.shutter ?? .9) / Math.max(.25, step), smear = speed() * shutter;
    const moments = sum && smear > 1.5 && (view.moments ?? 9) > 1 ? Math.min(view.moments || 9, 5 + Math.ceil(smear / 8)) : 1;
    background(view);
    if (moments === 1) {
      phones(view, 1, scene, [0, 0]);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.place); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, still.place);
      gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    } else {
      // red leaves first and blue comes last, so what stands still stays white and what flies draws a spectrum
      const weights = [], total = [0, 0, 0];
      for (let i = 0; i < moments; i++) { const t = i / (moments - 1); weights.push([.12, .5, .88].map((middle, k) => { const w = Math.exp(-(((t - middle) / .33) ** 2)); total[k] += w; return w; })); }
      for (let i = 0; i < moments; i++) {
        phones(view, 1 - shutter * (1 - (i + .5) / moments), quick, [((i * .7549 + .25) % 1 * 2 - 1) / quick.x, ((i * .5698 + .25) % 1 * 2 - 1) / quick.y]);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
        onto(sum);
        if (!i) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
        const u = use('add');
        lay(u, quick.picture);
        gl.uniform4f(u.uWeight, ...weights[i].map((w, k) => w / total[k]), 1 / moments);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disable(gl.BLEND);
      }
    }
    onto(null);
    const u = use('show');
    lay(u, moments === 1 ? still.picture : sum.picture);
    gl.uniform1i(u.uAdded, moments > 1 ? 1 : 0); gl.uniform1f(u.uSeed, seed = (seed + 7.13) % 97); gl.uniform3fv(u.uBehind, view.background);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    for (let i = 0; i < table.length; i += ROW) table.copyWithin(i + WAS, i, i + 8);
    return moments;
  }

  return {
    table, count, size, look, draw, spot, corners, eye, gl, pageWidth, pageHeight,
    /** Puts a picture on a layer. Phones show layers. */
    put(layer, picture) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, pages);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, pageWidth, pageHeight, 1, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      fresh = true;
    },
  };
}
