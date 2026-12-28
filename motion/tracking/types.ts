import type { Landmark, NormalizedLandmark } from "@mediapipe/tasks-vision";
import type * as THREE from "three";

/** 顔トラッキング結果（カメラ画像そのまま＝非ミラーの座標系） */
export interface FaceFrame {
  /** ARKit 互換の 52 ブレンドシェイプ（名前 → 0..1） */
  blendshapes: Record<string, number>;
  /** 頭の回転。X 右・Y 上・Z カメラ方向の右手系で、正面を向くと単位回転 */
  headRotation: THREE.Quaternion;
}

/** 上半身トラッキング結果（MediaPipe Pose の 33 点） */
export interface PoseFrame {
  world: Landmark[];
  image: NormalizedLandmark[];
}

export interface TrackingFrame {
  face?: FaceFrame;
  pose?: PoseFrame;
  /** performance.now() 基準のミリ秒 */
  time: number;
}
