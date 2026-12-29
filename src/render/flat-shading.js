// Свет попроще для слабых видеокарт. Обычный материал three.js на каждую точку экрана читает карту отражений
// неба и считает блик по физической модели: на старом телефоне это большая часть кадра.
// Здесь солнце светит по Ламберту, небо заменено двумя цветами (сверху и снизу), блик остаётся только гладкому.
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { TOON } from './comic-style.js';

// комикс правит те же куски шейдера по-своему и сам по себе лёгкий
export const FLAT = Q.flat && !TOON;
if (FLAT) {
  const C = THREE.ShaderChunk, L = 'lights_physical_pars_fragment';
  let s = C[L];
  const cut = (name, body) => {
    const i = s.indexOf(`void ${name}(`), j = s.indexOf('{', i);
    if (i < 0) console.warn('простой свет: не нашла', name);
    let d = 0, e = j;
    do {
      if (s[e] === '{') d++;
      if (s[e] === '}') d--;
      e++;
    } while (d);
    s = s.slice(0, j) + `{${body}}` + s.slice(e);
  };
  cut(
    'RE_Direct_Physical',
    `
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	reflectedLight.directDiffuse += dotNL * directLight.color * BRDF_Lambert( material.diffuseColor );
	float gl = 1. - material.roughness;
	if ( gl > .55 && dotNL > 0. ) { float q = pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), mix( 20., 180., gl ) ); reflectedLight.directSpecular += directLight.color * q * gl * .45; }
	`,
  );
  // рассеянный свет неба приходит сюда: гладкое (стёкла, лак, лужи) слегка отражает его под скользящим углом
  cut(
    'RE_IndirectDiffuse_Physical',
    `
	vec3 sky = irradiance * RECIPROCAL_PI; float gl = 1. - material.roughness;
	reflectedLight.indirectDiffuse += sky * material.diffuseColor;
	if ( gl > .55 ) { float f = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. ); reflectedLight.indirectSpecular += sky * mix( material.specularColor * .7, vec3( 1. ), f * .3 ) * gl * 1.15; }
	`,
  );
  cut('RE_IndirectSpecular_Physical', '');
  C[L] = s;
}

// Небо как рассеянный свет без карты отражений: средняя яркость купола сверху и снизу.
// Числа посчитаны по тому же куполу, из которого scene.js печёт карту отражений.
export function skyLight(scene) {
  const light = new THREE.HemisphereLight('#fff', '#fff', Math.PI), part = new THREE.Color();
  scene.add(light);
  return {
    // fog: цвет у горизонта, top: в зените
    tint(fog, top) {
      light.color.copy(fog).multiplyScalar(0.204).add(part.copy(top).multiplyScalar(1.376));
      light.groundColor.copy(fog).multiplyScalar(0.521);
    },
    set power(v) {
      light.intensity = Math.PI * v;
    },
  };
}
