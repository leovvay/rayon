// Дымка светится в сторону низкого солнца и холодеет напротив него. Днём и глухой ночью ветка не считается вовсе.
// Направление на солнце переводим в вершинах, поэтому на точку экрана уходит всего несколько умножений.
import * as THREE from 'three';
import { MOOD } from '../core/config.js';
import { Q } from '../core/quality.js';
import { eachShader } from '../world/terrain.js';

// x, z: куда садится солнце, y: сила заката, w: сколько от неё осталось к ночи
export const low = { value: new THREE.Vector4(-1, 0, 0, 1) };
export const setHaze = (west, dusk, night) => {
  const l = Math.hypot(west.x, west.z) || 1;
  low.value.set(west.x / l, dusk * (1 - night), west.z / l, dusk * (1 - 0.6 * night));
};

// w: косинус угла до солнца по горизонту, e: высота над горизонтом. Та же добавка стоит в небе, поэтому даль сливается с ним
export const HAZE = `uniform vec4 uLow;
vec3 hazeC(vec3 c, float w, float e) {
  float a = max(1. - .8 * abs(e), 0.), k = a * a;
  if (w < 0.) return c * (1. + vec3(.34, .19, .02) * (w * uLow.y * k));
  float g = w * w, r = g * g;
  return c * (1. + vec3(.02, -.34, -.67) * (g * k * uLow.y)) + vec3(1., .40, .10) * (uLow.w * k * k * k * g * (.22 + .75 * r * r));
}
`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying vec2 vHz; uniform vec4 uLow;
#endif`;
// туман плотнее к верхним этажам: «низкое небо»
C.fog_vertex = `#ifdef USE_FOG
  vec3 fogV = mvPosition.xyz * mat3(viewMatrix); float fogY = cameraPosition.y + fogV.y - rS;
  vFogDepth = length(mvPosition.xyz) * (1.0 + ${MOOD.lowCloud.toFixed(3)} * smoothstep(8.0, 34.0, fogY));
  vHz = vec2(dot(fogV.xz, uLow.xz), fogV.y);
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec2 vHz; ${HAZE}
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  vec3 fogC = fogColor;
  #ifdef FOG_EXP2
    float fogD = fogDensity * vFogDepth; fogD *= fogD;
    // вблизи дымки не видно, там и не считаем
    if (uLow.w > .01 && fogD > .004) { vec2 hz = vHz / vFogDepth; fogC = hazeC(fogC, hz.x, hz.y); if (hz.x > 0.) fogD += fogD * .9 * uLow.w * hz.x * hz.x * hz.x; }
    float fogFactor = 1. - exp(-fogD);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  #ifdef FOG_LATE
    fogC = CustomToneMapping(fogC);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
#endif`;

eachShader.push((s, m) => {
  if (!/fog_pars_fragment/.test(s.fragmentShader)) return;
  s.uniforms.uLow = low;
  // без плёночного прохода кривую цвета к материалу применяют раньше тумана: туману нужна своя
  if (Q.direct && !m.isShaderMaterial && m.toneMapped) s.fragmentShader = '#define FOG_LATE\n' + s.fragmentShader;
});
