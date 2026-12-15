// Étalonnage « photo » appliqué dans le tone mapping lui-même (aucun passage de rendu en plus, donc gratuit
// même sur téléphone) : couleurs un peu plus riches, lumière légèrement plus chaude, ombres pas bouchées.
// ?look=0 : rendu d'avant, pour comparer.
import * as THREE from 'three';
export const LOOK_ON = new URLSearchParams(location.search).get('look') !== '0';
export const LOOK_EXP = LOOK_ON ? 1.12 : 1;   // exposition (multiplie renderer.toneMappingExposure)
if (LOOK_ON) {
  const k = THREE.ShaderChunk.tonemapping_pars_fragment;
  const from = 'color = ACESOutputMat * color;';
  if (k.includes(from)) {
    THREE.ShaderChunk.tonemapping_pars_fragment = k.replace(from, `${from}
	{
		float lum = dot( max( color, 0.0 ), vec3( 0.2126, 0.7152, 0.0722 ) );
		color = mix( vec3( lum ), color, 1.17 );                         // saturation
		color *= mix( vec3( 1.0 ), vec3( 1.035, 1.0, 0.95 ), smoothstep( 0.05, 0.6, lum ) );   // hautes lumières plus chaudes
		color += vec3( 0.004, 0.006, 0.010 ) * ( 1.0 - smoothstep( 0.0, 0.08, lum ) );        // ombres légèrement bleutées, jamais noires
	}`);
  }
}
