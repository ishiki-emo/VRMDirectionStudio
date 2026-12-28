import * as THREE from "three";
import type { Landmark, NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { TrackingFrame } from "./types";
import type { Vision, VisionResult } from "./vision";
import type { VisionRequest, VisionResponse } from "./visionWorker";

const WASM_BASE = new URL("wasm", location.href).href;

const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

export interface CameraSize {
  width: number;
  height: number;
  fps: number;
}

export interface WebcamTrackerOptions {
  video: HTMLVideoElement;
  onVideo?: (label: string, id?: string) => void;
  overlay?: HTMLCanvasElement;
  onFrame: (frame: TrackingFrame) => void;
}

/**
 * 推論の実行場所。基本は Web Worker（メインスレッドを止めないので Leap や描画がカクつかない）。
 * ワーカーで初期化できない環境ではメインスレッドで推論する
 */
interface Backend {
  close(): void;
  readonly kind: "worker" | "main";
  /** 推論を投げる。結果は onResult に届く。処理中なら false（このフレームは捨てる） */
  submit(video: HTMLVideoElement, time: number, withPose: boolean): boolean;
}

class WorkerBackend implements Backend {
  close(){this.worker.terminate()}
  readonly kind = "worker";
  private busy = false;

  private constructor(
    private readonly worker: Worker,
    onResult: (time: number, r: VisionResult) => void,
  ) {
    worker.onmessage = (ev: MessageEvent<VisionResponse>) => {
      const msg = ev.data;
      if (msg.type === "result") onResult(msg.time, msg.result);
      else if (msg.type === "error") console.warn("[webcam] 推論エラー:", msg.message);
      this.busy = false;
    };
  }

  static create(onResult: (time: number, r: VisionResult) => void): Promise<WorkerBackend> {
    const worker = new Worker(new URL("worker.js", location.href), { type: "module" });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail(new Error("ワーカーの初期化がタイムアウトしました")), 60000);
      const fail = (e: Error) => {
        clearTimeout(timer);
        worker.terminate();
        reject(e);
      };
      worker.onerror = (e) => fail(new Error(e.message || "ワーカーを起動できませんでした"));
      worker.onmessage = (ev: MessageEvent<VisionResponse>) => {
        if (ev.data.type === "ready") {
          clearTimeout(timer);
          worker.onerror = null;
          resolve(new WorkerBackend(worker, onResult));
        } else if (ev.data.type === "error") fail(new Error(ev.data.message));
      };
      worker.postMessage({ type: "init", wasmBase: WASM_BASE } satisfies VisionRequest);
    });
  }

  submit(video: HTMLVideoElement, time: number, withPose: boolean) {
    if (this.busy) return false;
    this.busy = true;
    createImageBitmap(video).then(
      (bitmap) => this.worker.postMessage({ type: "frame", bitmap, time, pose: withPose } satisfies VisionRequest, [bitmap]),
      () => (this.busy = false),
    );
    return true;
  }
}

class MainBackend implements Backend {
  close(){this.vision.close()}
  readonly kind = "main";
  constructor(
    private readonly vision: Vision,
    private readonly onResult: (time: number, r: VisionResult) => void,
  ) {}

  submit(video: HTMLVideoElement, time: number, withPose: boolean) {
    this.onResult(time, this.vision.detect(video, time, withPose));
    return true;
  }
}

/**
 * Ultraleap（Leap Motion Controller 2 など）は Windows からはカメラとしても見える。
 * ブラウザがこれを開くと Tracking Service と映像を取り合い、Leap の手が飛び飛びにしか取れなくなる
 */
export const isLeapCamera = (label: string) => /ultraleap|leap ?motion|rigel/i.test(label);

/** Webカメラ映像から顔（表情・頭の向き）と上半身のランドマークを取る */
export class WebcamTracker {
  enablePose = true;
  /** 直近 1 秒の推論 FPS */
  fps = 0;
  /** 使っているカメラの名前 */
  cameraLabel = "";

  private backend?: Backend;
  private stream?: MediaStream;
  private running = false;
  private cancelled = false;
  private lastVideoTime = -1;
  private fpsCount = 0;
  private fpsStart = 0;
  private requestedSize?: CameraSize;
  private switching = false;

  constructor(private readonly opts: WebcamTrackerOptions) {}

  /** 使えるカメラ（Leap のカメラは除く） */
  static async listCameras(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "videoinput" && !isLeapCamera(d.label));
  }

  private static open(deviceId: string | undefined, size: CameraSize) {
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        // Prefer a native capture mode over downscaling a larger USB stream.
        ...({ resizeMode: { ideal: "none" } }),
        width: { ideal: size.width },
        height: { ideal: size.height },
        // 上限も指定して、カメラが余計な帯域を使わないようにする
        frameRate: { ideal: size.fps, max: size.fps },
      },
    });
  }

  /** 推論をどこで動かしているか（未初期化なら undefined） */
  get backendKind() {
    return this.backend?.kind;
  }

  private describe(track: MediaStreamTrack) {
    const { width, height, frameRate, deviceId } = track.getSettings();
    this.cameraLabel = [track.label || "カメラ", width && `${width}×${height}`, frameRate && `${Math.round(frameRate)} fps`].filter(Boolean).join(" ");
    return deviceId;
  }

  // Reopen the same selected device so the driver can negotiate a smaller
  // capture mode. Keep the inference worker and the avatar calibration.
  async useCompactMode(size: CameraSize) {
    const previous = this.stream?.getVideoTracks()[0];
    if (!previous || !this.running || this.switching || this.requestedSize?.fps === size.fps) return;
    const id = previous.getSettings().deviceId;
    if (!id) throw new Error("カメラを一度 OFF にして再度 ON にしてください");
    this.switching = true;
    try {
      previous.onended = null;
      previous.stop();
      const stream = await WebcamTracker.open(id, size);
      if (this.cancelled) { stream.getTracks().forEach(t=>t.stop()); return; }
      this.stream = stream;
      this.requestedSize = size;
      this.describe(stream.getVideoTracks()[0]);
      this.opts.video.srcObject = stream;
      await this.opts.video.play();
      this.lastVideoTime = -1;
      this.fpsCount = this.fps = 0;
      this.fpsStart = performance.now();
    } finally {
      this.switching = false;
    }
  }

  async start(deviceId?: string, size: CameraSize = { width: 640, height: 480, fps: 15 }) {
    if (this.running) return;
    // Avoid opening the tracking service's camera when labels are already visible.
    const devices = await WebcamTracker.listCameras();
    if(this.cancelled)return;
    const preferred = deviceId || devices.find(d=>d.label && d.deviceId)?.deviceId;
    let stream: MediaStream;
    try {
      stream = await WebcamTracker.open(preferred, size);
    } catch (error) {
      // Permission may have revealed a non-Leap camera even if the default device was busy.
      if(this.cancelled || preferred || !['NotReadableError','AbortError','OverconstrainedError'].includes((error as Error).name))throw error;
      const alternative = (await WebcamTracker.listCameras()).find(d=>d.label && d.deviceId);
      if(this.cancelled || !alternative)throw error;
      stream = await WebcamTracker.open(alternative.deviceId, size);
    }
    if(this.cancelled){stream.getTracks().forEach(t=>t.stop());return}
    // 既定のカメラが Leap だったら、すぐ閉じて別のカメラを開き直す（許可後なのでカメラ名が取れる）
    if (isLeapCamera(stream.getVideoTracks()[0]?.label ?? "")) {
      stream.getTracks().forEach((t) => t.stop());
      const other = (await WebcamTracker.listCameras()).find(d=>d.deviceId && d.label);
      if(this.cancelled)return;
      if (!other) throw new Error("Leap Motion 以外のカメラが見つかりません");
      stream = await WebcamTracker.open(other.deviceId, size);
    }
    if(this.cancelled){stream.getTracks().forEach(t=>t.stop());return}
    this.stream = stream;
    const track = stream.getVideoTracks()[0];
    this.requestedSize = size;
    const id = this.describe(track);
    const { video } = this.opts;
    video.srcObject = this.stream;
    await video.play();
    if(this.cancelled)return;
    this.opts.onVideo?.(this.cameraLabel,id);
    await this.loadBackend();
    if(this.cancelled){this.stop();return}
    this.running = true;
    this.lastVideoTime = -1;
    this.fpsStart = performance.now();
    this.fpsCount = 0;
    this.schedule();
  }

  stop() {
    this.cancelled = true;
    this.backend?.close();
    this.backend=undefined;
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.opts.video.srcObject = null;
    const ctx = this.opts.overlay?.getContext("2d");
    ctx?.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  get isRunning() {
    return this.running;
  }

  private async loadBackend() {
    if (this.backend) return;
    const onResult = (time: number, r: VisionResult) => this.handleResult(time, r);
    try {
      this.backend = await WorkerBackend.create(onResult);
    } catch (e) {
      if(this.cancelled)return;
      const {createVision}=await import(new URL("vision.js",location.href).href)
      console.warn("[webcam] ワーカーで推論できないので、メインスレッドで推論します:", (e as Error).message);
      this.backend = new MainBackend(await createVision(WASM_BASE, false), onResult);
    }
  }

  /** 新しい映像フレームが来たら推論に回す */
  private schedule() {
    if (!this.running) return;
    const { video } = this.opts;
    if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(this.tick);
    else requestAnimationFrame(this.tick);
  }

  private tick = () => {
    if (!this.running) return;
    const { video } = this.opts;
    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      // 推論が前のフレームを処理中なら、このフレームは捨てる（遅れを溜めない）
      if (this.backend!.submit(video, performance.now(), this.enablePose)) this.lastVideoTime = video.currentTime;
    }
    this.schedule();
  };

  private handleResult(time: number, r: VisionResult) {
    if (!this.running) return;
    const frame: TrackingFrame = { time };
    if (r.face) {
      // 列優先の 4x4 行列 → 回転だけ取り出す
      tmpMatrix.fromArray(r.face.matrix);
      const headRotation = new THREE.Quaternion();
      tmpMatrix.decompose(tmpPos, headRotation, tmpScale);
      frame.face = { blendshapes: r.face.blendshapes, headRotation };
    }
    if (r.pose) frame.pose = { world: r.pose.world as Landmark[], image: r.pose.image as NormalizedLandmark[] };

    this.drawOverlay(r.face?.landmarks, r.pose?.image);
    this.opts.onFrame(frame);

    this.fpsCount++;
    const now = performance.now();
    if (now - this.fpsStart >= 1000) {
      this.fps = (this.fpsCount * 1000) / (now - this.fpsStart);
      this.fpsCount = 0;
      this.fpsStart = now;
    }
  }

  private drawOverlay(face?: { x: number; y: number }[], pose?: { x: number; y: number; visibility?: number }[]) {
    const canvas = this.opts.overlay;
    if (!canvas) return;
    const { videoWidth: w, videoHeight: h } = this.opts.video;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);

    if (face) {
      ctx.fillStyle = "rgba(120, 220, 255, 0.8)";
      for (const p of face) ctx.fillRect(p.x * w - 1, p.y * h - 1, 2, 2);
    }
    if (pose) {
      ctx.fillStyle = "rgba(255, 190, 90, 0.95)";
      // 肩・肘・手首・腰だけ描く
      for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) {
        const p = pose[i];
        if (!p || (p.visibility ?? 1) < 0.5) continue;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
