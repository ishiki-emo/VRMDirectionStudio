/// <reference lib="webworker" />
// MediaPipe の推論を別スレッドで回す。
// メインスレッドで推論すると 1 回あたり数十ミリ秒止まり、その間 Leap の受信や描画が詰まってカクつくため。
import { createVision, type Vision, type VisionResult } from "./vision";

export type VisionRequest =
  | { type: "init"; wasmBase: string }
  | { type: "frame"; bitmap: ImageBitmap; time: number; pose: boolean };

export type VisionResponse =
  | { type: "ready" }
  | { type: "error"; message: string }
  | { type: "result"; time: number; result: VisionResult };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let vision: Vision | undefined;

scope.onmessage = async (ev: MessageEvent<VisionRequest>) => {
  const msg = ev.data;
  if (msg.type === "init") {
    try {
      vision = await createVision(msg.wasmBase, true);
      scope.postMessage({ type: "ready" } satisfies VisionResponse);
    } catch (e) {
      scope.postMessage({ type: "error", message: (e as Error)?.message ?? String(e) } satisfies VisionResponse);
    }
    return;
  }
  try {
    const result = vision ? vision.detect(msg.bitmap, msg.time, msg.pose) : {};
    scope.postMessage({ type: "result", time: msg.time, result } satisfies VisionResponse);
  } catch (e) {
    scope.postMessage({ type: "error", message: (e as Error)?.message ?? String(e) } satisfies VisionResponse);
  } finally {
    msg.bitmap.close();
  }
};
