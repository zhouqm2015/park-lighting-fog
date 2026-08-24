import type { Scene } from "@babylonjs/core";
import GUI from "lil-gui";
import {
  applyLightingParams,
  defaultLightingParams,
  readLightingParamsFromScene,
  type LightingParams,
} from "./lighting";
import {
  defaultAtmosphericFogParams,
  type AtmosphericFogController,
  type AtmosphericFogGuiParams,
} from "./atmosphericFog";
import { SCENE_HORIZONTAL_SPAN } from "./sceneProfile";

export type MountLightingFogGuiOptions = {
  scene: Scene;
  atmosphericFog?: AtmosphericFogController | null;
};

export type LightingFogGuiHandle = {
  dispose: () => void;
  getLightingParams: () => LightingParams;
  getFogParams: () => AtmosphericFogGuiParams | null;
};

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback */
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** 与主项目一致的「园区光照 / 雾」GUI */
export function mountLightingFogGui(options: MountLightingFogGuiOptions): LightingFogGuiHandle {
  const params: LightingParams = readLightingParamsFromScene(options.scene);

  const fogCtrl = options.atmosphericFog ?? null;
  const fogParams: AtmosphericFogGuiParams = {
    ...defaultAtmosphericFogParams(),
    ...(fogCtrl ? fogCtrl.getParams() : {}),
    enabled: fogCtrl?.isAttached() ? fogCtrl.isActive() : true,
  };

  const gui = new GUI({ title: "园区光照 / 雾", width: 320 });
  gui.domElement.style.zIndex = "10000";
  gui.domElement.style.position = "fixed";
  gui.domElement.style.top = "12px";
  gui.domElement.style.right = "12px";

  const applyLighting = () => applyLightingParams(options.scene, params);

  const applyFog = () => {
    if (!fogCtrl) return;
    fogCtrl.setParams({
      colorHex: fogParams.colorHex,
      fogStart: fogParams.fogStart,
      fogEnd: fogParams.fogEnd,
      fogMax: fogParams.fogMax,
      heightBase: fogParams.heightBase,
      heightTop: fogParams.heightTop,
      heightStrength: fogParams.heightStrength,
      skyHaze: fogParams.skyHaze,
    });
    fogCtrl.setActive(fogParams.enabled);
  };

  const ambient = gui.addFolder("环境光");
  ambient.add(params, "ambientEnabled").name("启用").onChange(applyLighting);
  ambient.add(params, "ambientIntensity", 0, 4, 0.01).name("强度").onChange(applyLighting);
  ambient.addColor(params, "ambientSkyColorHex").name("天空色").onChange(applyLighting);
  ambient.addColor(params, "ambientGroundColorHex").name("地面色").onChange(applyLighting);

  const sun = gui.addFolder("日光（上午 11 点）");
  sun.add(params, "sunlightEnabled").name("启用").onChange(applyLighting);
  sun.add(params, "sunlightIntensity", 0, 4, 0.01).name("强度").onChange(applyLighting);
  sun.addColor(params, "sunlightColorHex").name("日光色").onChange(applyLighting);

  const hdr = gui.addFolder("HDR 光");
  hdr.add(params, "hdrEnabled").name("启用").onChange(applyLighting);
  hdr
    .add(params, "hdrEnvironmentIntensity", 0, 2, 0.01)
    .name("IBL 强度")
    .onChange(applyLighting);

  ambient.open();
  sun.open();
  hdr.open();

  if (fogCtrl) {
    const fogFolder = gui.addFolder("大气雾");
    fogFolder.add(fogParams, "enabled").name("启用").onChange(applyFog);
    fogFolder.addColor(fogParams, "colorHex").name("雾颜色").onChange(applyFog);
    fogFolder.add(fogParams, "fogStart", 0, SCENE_HORIZONTAL_SPAN, 1).name("起雾距离").onChange(applyFog);
    fogFolder
      .add(fogParams, "fogEnd", Math.round(SCENE_HORIZONTAL_SPAN * 0.1), SCENE_HORIZONTAL_SPAN * 1.2, 1)
      .name("消隐距离")
      .onChange(applyFog);
    fogFolder.add(fogParams, "fogMax", 0, 1, 0.01).name("混合上限").onChange(applyFog);
    fogFolder.add(fogParams, "heightBase", -20, 20, 0.5).name("高度基线").onChange(applyFog);
    fogFolder.add(fogParams, "heightTop", 5, 120, 1).name("高度顶部").onChange(applyFog);
    fogFolder
      .add(fogParams, "heightStrength", 0, 1, 0.01)
      .name("高度影响")
      .onChange(applyFog);
    fogFolder.add(fogParams, "skyHaze", 0, 1, 0.01).name("天空地平线霾").onChange(applyFog);
    fogFolder.open();
  }

  const updateGuiDisplays = (folder: GUI) => {
    folder.controllers.forEach((c) => c.updateDisplay());
    folder.folders.forEach(updateGuiDisplays);
  };

  let copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  const actions = {
    copyJson: async () => {
      const payload = fogCtrl
        ? { lighting: { ...params }, fog: { ...fogParams } }
        : { ...params };
      const text = JSON.stringify(payload, null, 2);
      console.log("[LightingFogGui] 参数 JSON:\n", text);

      const ok = await copyTextToClipboard(text);
      copyJsonController.name(ok ? "已复制到剪贴板" : "复制失败，见控制台");
      if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = setTimeout(() => {
        copyJsonController.name("复制 JSON");
      }, 2500);
    },
    reset: () => {
      Object.assign(params, defaultLightingParams());
      if (fogCtrl) {
        Object.assign(fogParams, defaultAtmosphericFogParams());
        applyFog();
      }
      updateGuiDisplays(gui);
      applyLighting();
    },
  };
  gui.add(actions, "reset").name("恢复默认");
  const copyJsonController = gui.add(actions, "copyJson").name("复制 JSON");

  applyLighting();
  if (fogCtrl) applyFog();

  return {
    dispose: () => {
      if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
      gui.destroy();
    },
    getLightingParams: () => params,
    getFogParams: () => (fogCtrl ? { ...fogParams } : null),
  };
}
