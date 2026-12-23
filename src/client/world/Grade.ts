import { CustomToneMapping, ShaderChunk, type WebGLRenderer } from "three";

/** A filmic curve that keeps paints rich, with shadows a touch cooler and lights a touch warmer. */
const CURVE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
	color = max( color * toneMappingExposure, 0.0 );
	vec3 c = ( color * ( 2.51 * color + 0.03 ) ) / ( color * ( 2.43 * color + 0.59 ) + 0.14 );
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c *= mix( vec3( 0.93, 0.99, 1.10 ), vec3( 1.02, 1.0, 0.965 ), smoothstep( 0.0, 0.42, l ) );
	return clamp( c, 0.0, 1.0 );
}`;
const STUB = "vec3 CustomToneMapping( vec3 color ) { return color; }";

/** Sets how light becomes color on screen. Call before anything is drawn. */
export function grade(renderer: WebGLRenderer): void {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(STUB, CURVE);
  renderer.toneMapping = CustomToneMapping;
  renderer.toneMappingExposure = 0.78;
}
