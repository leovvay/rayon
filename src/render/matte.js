// Матовый свет для тонкого и шершавого: ветки, хвоя, листва, трава.
// Обычный материал three.js на каждой точке экрана считает блик по физической модели и читает карту отражений неба.
// Веткам блик ни к чему (шершавость у них и так единица), а закрывают они друг друга в десяток слоёв:
// на ближних и средних ветках видеокарта тратила до 40% всего кадра. Здесь остаются солнце с тенью и свет неба.
// Зовётся из onBeforeCompile материала: matte(shader).
import * as THREE from 'three';
import { TOON } from './comic-style.js';
import { FLAT } from './flat-shading.js';

const CHEAP = `
#undef RE_Direct
#undef RE_IndirectSpecular
void RE_Direct_Matte( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Matte( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Matte
#define RE_IndirectSpecular RE_IndirectSpecular_Matte
`;
// карту отражений для блика не читаем вовсе
const MAPS = THREE.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getIBLRadiance\([^;]*;/, '');
// Тень от солнца считаем в вершинах карточки, а не в каждой точке: чтение карты теней на десятке слоёв веток
// стоило пятую часть кадра. Ветка тонкая, тень на ней и так мягкая: между вершинами она просто плавно меняется.
// Формула та же, что у three.js для мягких теней (VSMShadow), только в вершинном шейдере.
const SHADE_V = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_VSM ) && NUM_DIR_LIGHT_SHADOWS > 0
	{
		vec4 sc = vDirectionalShadowCoord[ 0 ];
		sc.xyz /= sc.w;
		sc.z += directionalLightShadows[ 0 ].shadowBias;
		vShade = 1.0;
		if ( sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0 && sc.z <= 1.0 ) {
			vec4 st = textureLod( directionalShadowMap[ 0 ], sc.xy, 0.0 );
			vec2 ds = vec2( st.x + st.y / 255.0, st.z + st.w / 255.0 );
			float hard = step( sc.z, ds.x );
			if ( hard != 1.0 ) {
				float far = sc.z - ds.x, vr = max( 0.0, ds.y * ds.y );
				hard = clamp( max( hard, clamp( ( vr / ( vr + far * far ) - 0.3 ) / 0.65, 0.0, 1.0 ) ), 0.0, 1.0 );
			}
			vShade = mix( 1.0, hard, directionalLightShadows[ 0 ].shadowIntensity * (1. - smoothstep(.8, .97, max(abs(sc.x - .5), abs(sc.y - .5)) * 2.)) );
		}
	}
#endif
`;
const PARS_V = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_VSM ) && NUM_DIR_LIGHT_SHADOWS > 0
	uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
	varying float vShade;
#endif
`;
// в точке вместо чтения карты берём то, что пришло из вершин
const PARS_F = `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_VSM ) && NUM_DIR_LIGHT_SHADOWS > 0
	varying float vShade;
	#define getShadow( a, b, c, d, e, f ) vShade
#endif
`;
// слабым устройствам и комиксу свет уже упростили по-своему (render/flat-shading.js, render/comic-style.js)
export const MATTE = !FLAT && !TOON;
export function matte(s) {
  if (!MATTE) return s;
  const a = '#include <lights_physical_pars_fragment>',
    b = '#include <lights_fragment_maps>',
    c = '#include <shadowmap_pars_fragment>',
    d = '#include <shadowmap_pars_vertex>',
    e = '#include <shadowmap_vertex>';
  if (![a, b, c].every((k) => s.fragmentShader.includes(k)) || ![d, e].every((k) => s.vertexShader.includes(k))) {
    return s;
  }
  s.fragmentShader = s.fragmentShader.replace(a, a + CHEAP).replace(b, MAPS).replace(c, c + PARS_F);
  s.vertexShader = s.vertexShader.replace(d, d + PARS_V).replace(e, e + SHADE_V);
  return s;
}
