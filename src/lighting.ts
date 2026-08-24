import { Color3, DirectionalLight, HemisphericLight, Scene, Vector3 } from "@babylonjs/core";

export const AMBIENT_LIGHT_NAME = "__sceneHemisphereAmbient";
export const SUNLIGHT_NAME = "__sceneSunlight";

export const DEFAULT_AMBIENT_INTENSITY = 2.26;
export const DEFAULT_SUNLIGHT_INTENSITY = 4;
export const DEFAULT_HDR_ENVIRONMENT_INTENSITY = 0.44;

export const DEFAULT_AMBIENT_SKY_COLOR_HEX = "#d1dbf0";
export const DEFAULT_AMBIENT_GROUND_COLOR_HEX = "#61665c";
export const DEFAULT_SUNLIGHT_COLOR_HEX = "#fff5db";

export type LightingParams = {
  ambientEnabled: boolean;
  ambientIntensity: number;
  ambientSkyColorHex: string;
  ambientGroundColorHex: string;
  sunlightEnabled: boolean;
  sunlightIntensity: number;
  sunlightColorHex: string;
  hdrEnabled: boolean;
  hdrEnvironmentIntensity: number;
};

function color3ToHex(c: Color3): string {
  return c.toHexString();
}

function applyHexToColor3(target: Color3, hex: string): void {
  try {
    target.copyFrom(Color3.FromHexString(hex));
  } catch {
    /* ignore */
  }
}

export function defaultLightingParams(): LightingParams {
  return {
    ambientEnabled: true,
    ambientIntensity: DEFAULT_AMBIENT_INTENSITY,
    ambientSkyColorHex: DEFAULT_AMBIENT_SKY_COLOR_HEX,
    ambientGroundColorHex: DEFAULT_AMBIENT_GROUND_COLOR_HEX,
    sunlightEnabled: true,
    sunlightIntensity: DEFAULT_SUNLIGHT_INTENSITY,
    sunlightColorHex: DEFAULT_SUNLIGHT_COLOR_HEX,
    hdrEnabled: true,
    hdrEnvironmentIntensity: DEFAULT_HDR_ENVIRONMENT_INTENSITY,
  };
}

export function getAmbientLight(scene: Scene): HemisphericLight | null {
  const light = scene.getLightByName(AMBIENT_LIGHT_NAME);
  return light instanceof HemisphericLight ? light : null;
}

export function getSunlight(scene: Scene): DirectionalLight | null {
  const light = scene.getLightByName(SUNLIGHT_NAME);
  return light instanceof DirectionalLight ? light : null;
}

/** 创建场景默认灯（与园区全貌一致：半球 + 平行日光） */
export function createDefaultLights(scene: Scene): void {
  const hemi = new HemisphericLight(AMBIENT_LIGHT_NAME, new Vector3(0.12, 1, 0.22), scene);
  hemi.intensity = DEFAULT_AMBIENT_INTENSITY;
  hemi.diffuse = Color3.FromHexString(DEFAULT_AMBIENT_SKY_COLOR_HEX);
  hemi.groundColor = Color3.FromHexString(DEFAULT_AMBIENT_GROUND_COLOR_HEX);
  hemi.specular = Color3.Black();

  // 上午 11 点大致方向
  const sun = new DirectionalLight(SUNLIGHT_NAME, new Vector3(-0.55, -0.75, -0.35), scene);
  sun.intensity = DEFAULT_SUNLIGHT_INTENSITY;
  sun.diffuse = Color3.FromHexString(DEFAULT_SUNLIGHT_COLOR_HEX);
  sun.specular = new Color3(0.95, 0.92, 0.82).scale(0.35);
  sun.shadowEnabled = false;
}

export function readLightingParamsFromScene(scene: Scene): LightingParams {
  const defaults = defaultLightingParams();
  const hemi = getAmbientLight(scene);
  const sun = getSunlight(scene);
  if (hemi) {
    defaults.ambientEnabled = hemi.isEnabled();
    defaults.ambientIntensity = hemi.intensity;
    defaults.ambientSkyColorHex = color3ToHex(hemi.diffuse);
    defaults.ambientGroundColorHex = color3ToHex(hemi.groundColor);
  }
  if (sun) {
    defaults.sunlightEnabled = sun.isEnabled();
    defaults.sunlightIntensity = sun.intensity;
    defaults.sunlightColorHex = color3ToHex(sun.diffuse);
  }
  defaults.hdrEnabled = scene.environmentIntensity > 0;
  if (scene.environmentIntensity > 0) {
    defaults.hdrEnvironmentIntensity = scene.environmentIntensity;
  }
  return defaults;
}

export function applyLightingParams(scene: Scene, params: LightingParams): void {
  scene.shadowsEnabled = false;

  const sun = getSunlight(scene);
  if (sun) {
    sun.setEnabled(params.sunlightEnabled);
    if (params.sunlightEnabled) {
      sun.intensity = params.sunlightIntensity;
    }
    applyHexToColor3(sun.diffuse, params.sunlightColorHex);
    sun.shadowEnabled = false;
  }

  const hemi = getAmbientLight(scene);
  if (hemi) {
    hemi.setEnabled(params.ambientEnabled);
    if (params.ambientEnabled) {
      hemi.intensity = params.ambientIntensity;
    }
    applyHexToColor3(hemi.diffuse, params.ambientSkyColorHex);
    applyHexToColor3(hemi.groundColor, params.ambientGroundColorHex);
    hemi.specular = Color3.Black();
  }

  scene.environmentIntensity = params.hdrEnabled ? params.hdrEnvironmentIntensity : 0;
  scene.markAllMaterialsAsDirty(1);
}
