import { AdditiveBlending, Color, DoubleSide, FrontSide, MeshBasicMaterial, MeshLambertMaterial, Vector2, Vector3, type IUniform } from "three";
import { rgb, type Paint } from "./palette";

/** Light and weather shared by everything in a scene. Change the values, never the objects. */
export interface Air {
  uTime: IUniform<number>;
  /** Two edge lights: direction towards the light, and colour. */
  uRimDirA: IUniform<Vector3>;
  uRimA: IUniform<Color>;
  uRimDirB: IUniform<Vector3>;
  uRimB: IUniform<Color>;
  /** Haze: [density, curve, how quickly it thins with height]. */
  uHaze: IUniform<Vector3>;
  uHazeCool: IUniform<Color>;
  uHazeWarm: IUniform<Color>;
  uSunDir: IUniform<Vector3>;
  /** What polished things reflect. */
  uSkyTop: IUniform<Color>;
  uSkyEdge: IUniform<Color>;
  uSkyFloor: IUniform<Color>;
  /** Softness of the light-to-dark turn, 0-1. */
  uWrap: IUniform<number>;
  uWind: IUniform<number>;
}

export function air(): Air {
  return {
    uTime: { value: 0 },
    uRimDirA: { value: new Vector3(-0.6, 0.5, -0.8).normalize() },
    uRimA: { value: new Color(0, 0, 0) },
    uRimDirB: { value: new Vector3(0.8, 0.4, -0.6).normalize() },
    uRimB: { value: new Color(0, 0, 0) },
    uHaze: { value: new Vector3(0, 1.4, 0) },
    uHazeCool: { value: new Color("#54bcd6") },
    uHazeWarm: { value: new Color("#ffd9a0") },
    uSunDir: { value: new Vector3(-1, 0.4, -0.3).normalize() },
    uSkyTop: { value: new Color("#4a5a8c") },
    uSkyEdge: { value: new Color("#fff0d0") },
    uSkyFloor: { value: new Color("#5a4030") },
    uWrap: { value: 0.18 },
    uWind: { value: 0 },
  };
}

/** Light that belongs to one group of objects: the strip under a desk, the spot above it. */
export interface Lamp {
  uFill: IUniform<Color>;
  /** Height where the fill light starts, and where it has died away. */
  uFillY: IUniform<Vector2>;
  uSpot: IUniform<Color>;
  uDim: IUniform<number>;
  uGlow: IUniform<number>;
}

export function lamp(): Lamp {
  return {
    uFill: { value: new Color(0, 0, 0) },
    uFillY: { value: new Vector2(0, 1.6) },
    uSpot: { value: new Color(0, 0, 0) },
    uDim: { value: 1 },
    uGlow: { value: 1 },
  };
}

const HEAD_VERTEX = /* glsl */ `
#include <common>
attribute vec3 fx;
varying vec3 vFx;
varying vec3 vWorld;
uniform float uTime;
uniform float uWind;
`;

const SWAY = /* glsl */ `
#include <begin_vertex>
#ifdef CLAY_SWAY
  {
    float phase = position.x * 0.9 + position.z * 0.7;
    float gust = sin(uTime * 2.1 + phase) + 0.45 * sin(uTime * 5.3 + phase * 2.7);
    transformed += fx.z * uWind * vec3(gust * 0.7, gust * 0.18, cos(uTime * 1.7 + phase * 1.3));
  }
#endif
`;

const WORLD = /* glsl */ `
#include <project_vertex>
  {
    vec4 w = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    vWorld = (modelMatrix * w).xyz;
    vFx = fx;
  }
`;

const HEAD_FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vFx;
varying vec3 vWorld;
uniform vec3 uRimDirA, uRimA, uRimDirB, uRimB;
uniform vec3 uHaze, uHazeCool, uHazeWarm, uSunDir;
uniform vec3 uSkyTop, uSkyEdge, uSkyFloor;
uniform vec3 uFill, uSpot;
uniform vec2 uFillY;
uniform float uWrap, uDim, uGlow;
`;

const LAMBERT = /* glsl */ `
varying vec3 vViewPosition;
struct LambertMaterial {
  vec3 diffuseColor;
  float specularStrength;
};
void RE_Direct_Clay(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  float ndl = dot(geometryNormal, directLight.direction);
  float lit = saturate((ndl + uWrap) / (1.0 + uWrap));
  reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert(material.diffuseColor);
  vec3 h = normalize(directLight.direction + geometryViewDir);
  float g = 0.06 + vFx.y;
  reflectedLight.directSpecular += directLight.color * step(0.0, ndl) * pow(saturate(dot(geometryNormal, h)), mix(7.0, 70.0, vFx.y)) * g * 0.16;
}
void RE_IndirectDiffuse_Clay(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_Clay
#define RE_IndirectDiffuse RE_IndirectDiffuse_Clay
`;

const OUT = /* glsl */ `
  vec3 base = diffuseColor.rgb;
  vec3 eye = normalize(vViewPosition);
  vec3 up = transformNormalByInverseViewMatrix(normal, viewMatrix);
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular * mix(vec3(1.0), base * 2.2, vFx.y);

  // team light washing up from the desk, and the follow spot from above
  float low = 1.0 - smoothstep(uFillY.x, uFillY.y, vWorld.y);
  outgoingLight += (base * 0.8 + 0.03) * uFill * low * saturate(0.62 - up.y * 0.55);
  outgoingLight += (base * 0.9 + 0.015) * uSpot * saturate(0.35 + up.y * 0.45 + up.z * 0.4);

  // edge light
  float edge = pow(1.0 - saturate(dot(normal, eye)), 1.8);
  outgoingLight += (base * 0.75 + 0.05) * (uRimA * saturate(dot(up, uRimDirA) * 0.8 + 0.25) + uRimB * saturate(dot(up, uRimDirB) * 0.8 + 0.25)) * edge;

  // polish: a painted sky, bright at the horizon
  if (vFx.y > 0.02) {
    vec3 ray = reflect(normalize(vWorld - cameraPosition), up);
    vec3 sky = mix(uSkyFloor, uSkyTop, smoothstep(-0.25, 0.6, ray.y));
    sky += uSkyEdge * (smoothstep(-0.12, 0.08, ray.y) * smoothstep(0.55, 0.12, ray.y));
    outgoingLight = mix(outgoingLight, outgoingLight * 0.55 + base * sky * 1.6, vFx.y * 0.85);
  }
  outgoingLight = outgoingLight * uDim + base * vFx.x * uGlow;

  if (uHaze.x > 0.0) {
    float far = length(vViewPosition) * uHaze.x;
    float veil = (1.0 - exp(-pow(far, uHaze.y))) * exp(-max(0.0, vWorld.y) * uHaze.z);
    float sunward = saturate(dot(normalize(vWorld - cameraPosition), uSunDir));
    outgoingLight = mix(outgoingLight, mix(uHazeCool, uHazeWarm, pow(sunward, 2.5)), veil);
  }
`;

export interface ClayOptions {
  sway?: boolean;
  doubleSided?: boolean;
  transparent?: boolean;
  opacity?: number;
  color?: Paint;
}

/**
 * The one material of this world: matte facets with soft-edged light, coloured rims, optional
 * polish (gold, glass) and glow, all driven by vertex attributes so a whole desk is one draw call.
 */
export function clay(weather: Air, own: Lamp = lamp(), { sway = false, doubleSided = false, transparent = false, opacity = 1, color }: ClayOptions = {}): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, side: doubleSided ? DoubleSide : FrontSide, transparent, opacity, dithering: true });
  if (color) m.color.setRGB(...rgb(color));
  if (sway) m.defines = { ...m.defines, CLAY_SWAY: "" };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather, own);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", HEAD_VERTEX).replace("#include <begin_vertex>", SWAY).replace("#include <project_vertex>", WORLD);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", HEAD_FRAGMENT)
      .replace("#include <lights_lambert_pars_fragment>", LAMBERT)
      .replace("vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;", OUT);
  };
  m.customProgramCacheKey = () => "clay";
  return m;
}

/** Pure light: beams, glows, light pools. Adds to whatever is behind it. */
export function beam(color: Paint = "#ffffff", opacity = 1): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false });
  m.color.setRGB(...rgb(color));
  return m;
}
