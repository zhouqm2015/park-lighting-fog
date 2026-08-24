import {
  Camera,
  Color3,
  Constants,
  Effect,
  Matrix,
  PostProcess,
  Scene,
  Vector3,
} from "@babylonjs/core";
import type { PrePassEffectConfiguration } from "@babylonjs/core/Rendering/prePassEffectConfiguration";
import type { PrePassRenderer } from "@babylonjs/core/Rendering/prePassRenderer";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";

import {
  ATMO_FOG_COLOR_HEX,
  ATMO_FOG_END,
  ATMO_FOG_HEIGHT_BASE,
  ATMO_FOG_HEIGHT_STRENGTH,
  ATMO_FOG_HEIGHT_TOP,
  ATMO_FOG_MAX,
  ATMO_FOG_SHADER_VERSION,
  ATMO_FOG_SKY_HAZE,
  ATMO_FOG_START,
} from "./sceneProfile";

export {
  ATMO_FOG_COLOR_HEX,
  ATMO_FOG_END,
  ATMO_FOG_HEIGHT_BASE,
  ATMO_FOG_HEIGHT_STRENGTH,
  ATMO_FOG_HEIGHT_TOP,
  ATMO_FOG_MAX,
  ATMO_FOG_SHADER_VERSION,
  ATMO_FOG_SKY_HAZE,
  ATMO_FOG_START,
};

class AtmosphericFogPrePassConfiguration implements PrePassEffectConfiguration {
  enabled = false;
  name = "exampleAtmosphericFog";
  readonly texturesRequired = [Constants.PREPASS_DEPTH_TEXTURE_TYPE];
}

Effect.ShadersStore["exampleAtmosphericFogFragmentShader"] = `
precision highp float;

varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D depthSampler;
uniform vec3 fogColor;
uniform vec3 cameraPositionWorld;
uniform mat4 invView;
uniform vec2 tanHalfFovAspect;
uniform float fogStart;
uniform float fogEnd;
uniform float fogMax;
uniform float heightBase;
uniform float heightTop;
uniform float heightStrength;
uniform float skyHaze;

void main(void) {
  vec4 base = texture2D(textureSampler, vUV);
  float viewZ = texture2D(depthSampler, vUV).r;

  if (abs(viewZ) < 1e-3) {
    // HDR 天空盒不写深度，base 已是天空色；仅在地平线做轻微霾
    float horizon = smoothstep(0.88, 0.98, 1.0 - vUV.y);
    float skyFog = skyHaze * horizon * 0.35;
    gl_FragColor = vec4(mix(base.rgb, fogColor, skyFog), base.a);
    return;
  }

  vec2 ndc = vUV * 2.0 - 1.0;
  float zScale = max(-viewZ, abs(viewZ));
  vec3 viewPos = vec3(
    ndc.x * tanHalfFovAspect.x * zScale,
    ndc.y * tanHalfFovAspect.y * zScale,
    viewZ
  );
  float dist = length(viewPos);
  vec3 worldPos = (invView * vec4(viewPos.x, viewPos.y, viewZ, 1.0)).xyz;

  float distFog = pow(smoothstep(fogStart, fogEnd, dist), 0.65);
  float airHaze = distFog * 0.35;

  float heightFog = 1.0 - smoothstep(heightBase, heightTop, worldPos.y);
  heightFog = mix(1.0, heightFog, clamp(heightStrength, 0.0, 1.0));

  float fogFactor = clamp(max(distFog * heightFog, airHaze), 0.0, fogMax);
  vec3 fogged = mix(base.rgb, fogColor, fogFactor);
  fogged = mix(fogged, base.rgb, fogFactor * 0.08);
  gl_FragColor = vec4(fogged, base.a);
}
`;

export type AtmosphericFogParams = {
  colorHex?: string;
  fogStart?: number;
  fogEnd?: number;
  fogMax?: number;
  heightBase?: number;
  heightTop?: number;
  heightStrength?: number;
  skyHaze?: number;
};

export type AtmosphericFogGuiParams = Required<AtmosphericFogParams> & {
  enabled: boolean;
};

export function defaultAtmosphericFogParams(): AtmosphericFogGuiParams {
  return {
    enabled: true,
    colorHex: ATMO_FOG_COLOR_HEX,
    fogStart: ATMO_FOG_START,
    fogEnd: ATMO_FOG_END,
    fogMax: ATMO_FOG_MAX,
    heightBase: ATMO_FOG_HEIGHT_BASE,
    heightTop: ATMO_FOG_HEIGHT_TOP,
    heightStrength: ATMO_FOG_HEIGHT_STRENGTH,
    skyHaze: ATMO_FOG_SKY_HAZE,
  };
}

function bindPrePassDepth(effect: Effect, prePass: PrePassRenderer): void {
  const rt = prePass.getRenderTarget();
  const depthIndex = prePass.getIndex(Constants.PREPASS_DEPTH_TEXTURE_TYPE);
  effect.setTexture("depthSampler", rt.textures[depthIndex]);
}

/**
 * 距离 × 高度 × 混合上限大气雾。
 * 深度来自 PrePass（与主场景同帧），避免 DepthRenderer 一帧滞后。
 */
export class AtmosphericFogController {
  private scene: Scene | null = null;
  private camera: Camera | null = null;
  private postProcess: PostProcess | null = null;
  private active = false;
  private attached = false;
  private shaderVersionAttached = -1;
  private readonly prePassConfiguration = new AtmosphericFogPrePassConfiguration();
  private params: Required<AtmosphericFogParams> = {
    colorHex: ATMO_FOG_COLOR_HEX,
    fogStart: ATMO_FOG_START,
    fogEnd: ATMO_FOG_END,
    fogMax: ATMO_FOG_MAX,
    heightBase: ATMO_FOG_HEIGHT_BASE,
    heightTop: ATMO_FOG_HEIGHT_TOP,
    heightStrength: ATMO_FOG_HEIGHT_STRENGTH,
    skyHaze: ATMO_FOG_SKY_HAZE,
  };
  private readonly _invView = Matrix.Identity();
  private readonly _camPos = new Vector3();
  private readonly _fogColor = Color3.FromHexString(ATMO_FOG_COLOR_HEX);

  attach(scene: Scene, camera: Camera, params?: AtmosphericFogParams): void {
    this.dispose();
    this.scene = scene;
    this.camera = camera;
    if (params) this.params = { ...this.params, ...params };
    this._fogColor.copyFrom(Color3.FromHexString(this.params.colorHex));

    scene.fogMode = Scene.FOGMODE_NONE;
    scene.enablePrePassRenderer();

    this.postProcess = new PostProcess(
      "exampleAtmosphericFog",
      "exampleAtmosphericFog",
      [
        "fogColor",
        "cameraPositionWorld",
        "invView",
        "tanHalfFovAspect",
        "fogStart",
        "fogEnd",
        "fogMax",
        "heightBase",
        "heightTop",
        "heightStrength",
        "skyHaze",
      ],
      ["depthSampler"],
      1.0,
      null,
      undefined,
      scene.getEngine(),
      true
    );
    this.postProcess.autoClear = false;
    this.postProcess._prePassEffectConfiguration = this.prePassConfiguration;

    this.postProcess.onApply = (effect) => {
      const cam = this.camera;
      const sc = this.scene;
      if (!cam || !sc) return;

      const prePass = sc.prePassRenderer;
      if (prePass) {
        bindPrePassDepth(effect, prePass);
      }

      effect.setColor3("fogColor", this._fogColor);
      this._camPos.copyFrom(cam.globalPosition ?? cam.position);
      effect.setFloat3(
        "cameraPositionWorld",
        this._camPos.x,
        this._camPos.y,
        this._camPos.z
      );

      cam.getViewMatrix().invertToRef(this._invView);
      effect.setMatrix("invView", this._invView);

      const engine = sc.getEngine();
      const aspect = engine.getAspectRatio(cam);
      const tanHalf = Math.tan(cam.fov * 0.5);
      effect.setFloat2("tanHalfFovAspect", tanHalf * aspect, tanHalf);

      const p = this.params;
      effect.setFloat("fogStart", p.fogStart);
      effect.setFloat("fogEnd", p.fogEnd);
      effect.setFloat("fogMax", p.fogMax);
      effect.setFloat("heightBase", p.heightBase);
      effect.setFloat("heightTop", p.heightTop);
      effect.setFloat("heightStrength", p.heightStrength);
      effect.setFloat("skyHaze", p.skyHaze);
    };

    this.attached = false;
    this.shaderVersionAttached = ATMO_FOG_SHADER_VERSION;
    this.setActive(false);
  }

  ensureAttached(scene: Scene, camera: Camera, params?: AtmosphericFogParams): void {
    if (
      this.scene === scene &&
      this.camera === camera &&
      this.postProcess &&
      this.shaderVersionAttached === ATMO_FOG_SHADER_VERSION
    ) {
      if (params) this.setParams(params);
      return;
    }
    this.attach(scene, camera, params);
  }

  setParams(params: AtmosphericFogParams): void {
    this.params = { ...this.params, ...params };
    if (params.colorHex) {
      this._fogColor.copyFrom(Color3.FromHexString(params.colorHex));
    }
  }

  getParams(): Required<AtmosphericFogParams> {
    return { ...this.params };
  }

  setActive(active: boolean): void {
    const cam = this.camera;
    const pp = this.postProcess;
    const sc = this.scene;
    if (!cam || !pp) {
      this.active = false;
      return;
    }

    if (active) {
      if (sc) sc.fogMode = Scene.FOGMODE_NONE;
      if (!this.attached) {
        cam.attachPostProcess(pp);
        this.attached = true;
        sc?.prePassRenderer?.markAsDirty();
      }
    } else if (this.attached) {
      cam.detachPostProcess(pp);
      this.attached = false;
      sc?.prePassRenderer?.markAsDirty();
    }
    this.active = active;
  }

  isActive(): boolean {
    return this.active;
  }

  isAttached(): boolean {
    return this.postProcess != null && this.scene != null;
  }

  dispose(): void {
    if (this.camera && this.postProcess && this.attached) {
      this.camera.detachPostProcess(this.postProcess);
    }
    this.attached = false;
    this.postProcess?.dispose();
    this.postProcess = null;
    this.scene?.prePassRenderer?.markAsDirty();
    this.scene = null;
    this.camera = null;
    this.active = false;
    this.shaderVersionAttached = -1;
  }
}
