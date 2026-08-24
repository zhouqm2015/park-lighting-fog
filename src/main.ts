import {
  AbstractMesh,
  ArcRotateCamera,
  Color4,
  Engine,
  Mesh,
  PBRMaterial,
  Scene,
  SceneLoader,
  Texture,
  Vector3,
} from "@babylonjs/core";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import "@babylonjs/loaders/glTF";
import { createDefaultLights, DEFAULT_HDR_ENVIRONMENT_INTENSITY } from "./lighting";
import { AtmosphericFogController, defaultAtmosphericFogParams } from "./atmosphericFog";
import { mountLightingFogGui } from "./gui";
import {
  CAMERA_INITIAL_ALPHA,
  CAMERA_INITIAL_BETA,
  CAMERA_RADIUS_FACTOR,
  CAMERA_WHEEL_DELTA_PERCENTAGE,
  CAMERA_PINCH_DELTA_PERCENTAGE,
  CAMERA_WHEEL_PRECISION,
  CAMERA_PANNING_SENSIBILITY,
  CAMERA_PANNING_INERTIA,
  PLANTS_ROAD_MODEL_BOUNDS,
  SCENE_CLEAR_COLOR_HEX,
  SCENE_HORIZONTAL_SPAN,
} from "./sceneProfile";

/** public/植物道路1.glb */
const PLANTS_ROAD_MODEL_URL = "/植物道路1.glb";
/** public/kloofendal_48d_partly_cloudy_puresky_2k.hdr */
const HDR_ENVIRONMENT_URL = "/kloofendal_48d_partly_cloudy_puresky_2k.hdr";

function createHdrSkybox(scene: Scene, env: HDRCubeTexture, camera: ArcRotateCamera): void {
  const size = Math.max(camera.maxZ * 0.48, 1000);
  const skybox = Mesh.CreateBox("hdrSkyBox", size, scene, false, Mesh.BACKSIDE);
  const material = new PBRMaterial("skyBox", scene);
  material.backFaceCulling = false;
  material.reflectionTexture = env;
  material.reflectionTexture.coordinatesMode = Texture.SKYBOX_MODE;
  material.microSurface = 1;
  material.disableLighting = true;
  skybox.material = material;
  skybox.isPickable = false;
  skybox.infiniteDistance = true;
  skybox.ignoreCameraMaxZ = true;
}

function setupHdrEnvironment(scene: Scene): HDRCubeTexture {
  const env = new HDRCubeTexture(HDR_ENVIRONMENT_URL, scene, 512, false, true, false, true);
  scene.environmentTexture = env;
  scene.environmentIntensity = DEFAULT_HDR_ENVIRONMENT_INTENSITY;
  return env;
}

async function ensureHdrSkybox(
  scene: Scene,
  env: HDRCubeTexture,
  camera: ArcRotateCamera
): Promise<void> {
  if (!env.isReady()) {
    await new Promise<void>((resolve) => {
      env.onLoadObservable.addOnce(() => resolve());
    });
  }
  createHdrSkybox(scene, env, camera);
}

function createScene(engine: Engine, canvas: HTMLCanvasElement): { scene: Scene; hdrEnv: HDRCubeTexture } {
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString(SCENE_CLEAR_COLOR_HEX);
  scene.useRightHandedSystem = true;

  const { center } = PLANTS_ROAD_MODEL_BOUNDS;
  const camera = new ArcRotateCamera(
    "camera",
    CAMERA_INITIAL_ALPHA,
    CAMERA_INITIAL_BETA,
    SCENE_HORIZONTAL_SPAN * CAMERA_RADIUS_FACTOR,
    center.clone(),
    scene
  );
  camera.attachControl(canvas, true);
  camera.wheelPrecision = CAMERA_WHEEL_PRECISION;
  camera.wheelDeltaPercentage = CAMERA_WHEEL_DELTA_PERCENTAGE;
  camera.pinchDeltaPercentage = CAMERA_PINCH_DELTA_PERCENTAGE;
  camera.panningSensibility = CAMERA_PANNING_SENSIBILITY;
  camera.panningInertia = CAMERA_PANNING_INERTIA;
  camera.minZ = 0.5;
  camera.maxZ = SCENE_HORIZONTAL_SPAN * 18;
  camera.lowerRadiusLimit = SCENE_HORIZONTAL_SPAN * 0.04;
  camera.upperRadiusLimit = SCENE_HORIZONTAL_SPAN * 1.15;

  createDefaultLights(scene);
  const hdrEnv = setupHdrEnvironment(scene);

  return { scene, hdrEnv };
}

async function loadPlantsRoadModel(scene: Scene): Promise<void> {
  const result = await SceneLoader.ImportMeshAsync("", PLANTS_ROAD_MODEL_URL, "", scene);

  // 全貌模式只用场景灯 + GUI，关闭 glb 自带灯
  for (const light of result.lights) {
    light.dispose();
  }

  for (const mesh of result.meshes) {
    mesh.isPickable = false;
  }
}

function frameCameraToContent(camera: ArcRotateCamera, scene: Scene): void {
  const meshes = scene.meshes.filter(
    (m): m is AbstractMesh => m instanceof AbstractMesh && m.isEnabled() && m.getTotalVertices() > 0
  );
  if (meshes.length === 0) {
    camera.setTarget(PLANTS_ROAD_MODEL_BOUNDS.center.clone());
    camera.radius = PLANTS_ROAD_MODEL_BOUNDS.horizontalExtent * CAMERA_RADIUS_FACTOR;
    return;
  }

  let min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
  let max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);

  for (const mesh of meshes) {
    mesh.computeWorldMatrix(true);
    const box = mesh.getBoundingInfo().boundingBox;
    min = Vector3.Minimize(min, box.minimumWorld);
    max = Vector3.Maximize(max, box.maximumWorld);
  }

  const center = min.add(max).scale(0.5);
  const extent = max.subtract(min);
  const horizontalSpan = Math.max(extent.x, extent.z);
  const radius = horizontalSpan * CAMERA_RADIUS_FACTOR;

  camera.setTarget(center);
  camera.radius = Math.max(radius, horizontalSpan * 0.08);
  camera.lowerRadiusLimit = horizontalSpan * 0.04;
  camera.upperRadiusLimit = horizontalSpan * 1.15;
  camera.maxZ = Math.max(horizontalSpan * 18, 8000);
}

async function main(): Promise<void> {
  const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error("找不到 #renderCanvas");
  }

  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
  });
  const { scene, hdrEnv } = createScene(engine, canvas);

  try {
    await loadPlantsRoadModel(scene);
  } catch (error) {
    console.error("[park-lighting-fog] 模型加载失败:", PLANTS_ROAD_MODEL_URL, error);
    throw error;
  }

  const camera = scene.activeCamera as ArcRotateCamera | null;
  if (!camera) {
    throw new Error("场景未创建相机");
  }
  frameCameraToContent(camera, scene);
  await ensureHdrSkybox(scene, hdrEnv, camera);

  const fog = new AtmosphericFogController();
  const fogDefaults = defaultAtmosphericFogParams();
  fog.ensureAttached(scene, camera, fogDefaults);
  fog.setActive(true);

  const gui = mountLightingFogGui({
    scene,
    atmosphericFog: fog,
  });

  engine.runRenderLoop(() => {
    scene.render();
  });

  window.addEventListener("resize", () => {
    engine.resize();
  });

  window.addEventListener("beforeunload", () => {
    gui.dispose();
    fog.dispose();
    scene.dispose();
    engine.dispose();
  });
}

void main();
