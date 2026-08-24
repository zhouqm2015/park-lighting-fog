import { Vector3 } from "@babylonjs/core";

/**
 * `public/植物道路1.glb` 世界包围盒（含节点变换）。
 * 场景为 X-Z 平面展开的园区道路 + 植物，Y 轴高度仅约 4 单位。
 */
export const PLANTS_ROAD_MODEL_BOUNDS = {
  min: new Vector3(-2596, -2.04, -2918),
  max: new Vector3(3413, 1.93, 3091),
  center: new Vector3(408.7, -0.06, 86.84),
  extent: new Vector3(6009, 3.97, 6010),
  maxAxis: 6010,
  horizontalExtent: 6010,
} as const;

/** 水平跨度，用于相机与雾距比例 */
export const SCENE_HORIZONTAL_SPAN = PLANTS_ROAD_MODEL_BOUNDS.horizontalExtent;

/** 雾距：约为场景跨度的 16% → 40%（与全貌观感一致） */
export const ATMO_FOG_START = Math.round(SCENE_HORIZONTAL_SPAN * 0.16);
export const ATMO_FOG_END = Math.round(SCENE_HORIZONTAL_SPAN * 0.4);

/** 近地平线灰蓝 */
export const ATMO_FOG_COLOR_HEX = "#c5d4e7";

export const ATMO_FOG_MAX = 1;
/** 地面 Y（模型世界空间） */
export const ATMO_FOG_HEIGHT_BASE = -2;
/** 低矮雾带上限（平面场景不宜用 400 这类建筑尺度） */
export const ATMO_FOG_HEIGHT_TOP = 35;
/** 平面场景减弱高度项，主要靠距离雾 + 天空霾 */
export const ATMO_FOG_HEIGHT_STRENGTH = 0.28;
export const ATMO_FOG_SKY_HAZE = 0.38;

export const ATMO_FOG_SHADER_VERSION = 1;

/** 相机初始姿态（俯瞰平面园区） */
export const CAMERA_INITIAL_ALPHA = -Math.PI / 2.15;
export const CAMERA_INITIAL_BETA = Math.PI / 2.85;
export const CAMERA_RADIUS_FACTOR = 0.58;
/** 百分比缩放：每格滚轮约改变当前半径的 4%（大场景比固定步长更跟手） */
export const CAMERA_WHEEL_DELTA_PERCENTAGE = 0.04;
export const CAMERA_PINCH_DELTA_PERCENTAGE = 0.04;
/** wheelDeltaPercentage 为 0 时才生效，保留作兜底 */
export const CAMERA_WHEEL_PRECISION = 12;
/** 数值越小平移越快（默认 50；大场景需降低） */
export const CAMERA_PANNING_SENSIBILITY = 14;
export const CAMERA_PANNING_INERTIA = 0.72;

/** 与雾色协调的清空色 */
export const SCENE_CLEAR_COLOR_HEX = "#b8c8dcff";
