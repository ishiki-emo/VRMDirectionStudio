// MediaPipe の顔・姿勢推論（ワーカーとメインスレッドの両方から使う）
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const FACE_MODEL = new URL("face_landmarker.task", location.href).href;
const POSE_MODEL = new URL("pose_landmarker_lite.task", location.href).href;

type Point = { x: number; y: number; z: number; visibility?: number };

/** 推論結果（ワーカーから postMessage できるよう、プレーンなオブジェクトだけで構成） */
export interface VisionResult {
  face?: {
    blendshapes: Record<string, number>;
    /** 列優先 4x4 の顔の変換行列 */
    matrix: number[];
    /** プレビュー用に間引いた顔の点 */
    landmarks: { x: number; y: number }[];
  };
  pose?: { world: Point[]; image: Point[] };
}

const plain = (l: Point): Point => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility });

export interface Vision {
  close(): void;
  detect(source: TexImageSource, time: number, withPose: boolean): VisionResult;
}

/**
 * @param useModule ES モジュール版の WASM ローダーを使う（モジュールワーカー内では true）
 */
export async function createVision(wasmBase: string, useModule: boolean): Promise<Vision> {
  const fileset = await FilesetResolver.forVisionTasks(wasmBase, useModule);
  const [face, pose] = await Promise.all([
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate: "GPU" },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    }),
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate: "GPU" },
      runningMode: "VIDEO",
      numPoses: 1,
    }),
  ]);
  let lastTime = -1;

  return {
    close(){face.close();pose.close()},
    detect(source, time, withPose) {
      // VIDEO モードはタイムスタンプが増え続ける必要がある
      const ts = Math.max(time, lastTime + 1);
      lastTime = ts;
      const res: VisionResult = {};
      const f = face.detectForVideo(source, ts);
      if (f.faceBlendshapes.length > 0 && f.facialTransformationMatrixes.length > 0) {
        const blendshapes: Record<string, number> = {};
        for (const c of f.faceBlendshapes[0].categories) blendshapes[c.categoryName] = c.score;
        res.face = {
          blendshapes,
          matrix: Array.from(f.facialTransformationMatrixes[0].data),
          landmarks: (f.faceLandmarks[0] ?? []).filter((_, i) => i % 4 === 0).map((l) => ({ x: l.x, y: l.y })),
        };
      }
      if (withPose) {
        const p = pose.detectForVideo(source, ts);
        if (p.landmarks.length > 0 && p.worldLandmarks.length > 0) {
          res.pose = { world: p.worldLandmarks[0].map(plain), image: p.landmarks[0].map(plain) };
        }
      }
      return res;
    },
  };
}
