/**
 * 手のデータ（mm）。ブリッジから届いた時点ではデバイス座標系で、
 * toDesktopFrame() で「机に上向きに置いたとき」と同じ座標系（X 右・Y 上・Z ユーザー側）にそろえる
 */
export interface LeapHand {
  id: number;
  side: "left" | "right";
  confidence: number;
  grab: number;
  pinch: number;
  palm: { position: number[]; normal: number[]; direction: number[] };
  arm: { elbow: number[]; wrist: number[] };
  /** 親指・人差し指・中指・薬指・小指 × 根元から指先までの 5 点 */
  fingers: number[][][];
}

export interface LeapFrame {
  hands: LeapHand[];
  /** 受信時刻（performance.now() 基準のミリ秒） */
  time: number;
  /** 撮影時刻を performance.now() 基準に直したもの（ミリ秒）。ブリッジが古いと無い */
  sampleTime?: number;
}

/** Leap の設置方法 */
export type LeapMount = "neck" | "desktop";

const TRACKING_MODE: Record<LeapMount, string> = { neck: "hmd", desktop: "desktop" };

/**
 * デバイス座標 → デスクトップ設置と同じ座標系への変換
 *  - neck：首掛けで前向き（Ultraleap の HMD モードと同じ向き）。デバイスの +Y が前方、-Z が上、+X が本人の左
 *  - upsideDown：デバイスを上下逆（前方を軸に 180°）に付けている
 */
export function toDesktopFrame(hand: LeapHand, mount: LeapMount, upsideDown: boolean): LeapHand {
  const f = (a: number[]): number[] => {
    let [x, y, z] = a;
    if (mount === "neck") [x, y, z] = [-x, -z, -y];
    if (upsideDown) [x, y] = [-x, -y];
    return [x, y, z];
  };
  return {
    ...hand,
    palm: { position: f(hand.palm.position), normal: f(hand.palm.normal), direction: f(hand.palm.direction) },
    arm: { elbow: f(hand.arm.elbow), wrist: f(hand.arm.wrist) },
    fingers: hand.fingers.map((pts) => pts.map(f)),
  };
}

/**
 * デスクトップ座標系での、本人の肩の位置の目安（mm）。腕の IK の起点に使う
 *  - neck：デバイスは胸の上のほうにあり、肩はその左右・少し上・少し後ろ
 *  - desktop：デバイスは体の前の机の上にあり、肩はその上・手前
 */
export function shoulderInLeap(mount: LeapMount, side: "left" | "right"): number[] {
  const x = side === "right" ? 170 : -170;
  return mount === "neck" ? [x, 30, 90] : [x, 350, 300];
}

export type LeapState = "disconnected" | "connecting" | "no-service" | "no-device" | "ready";

export interface LeapClientOptions {
  url: string;
  onFrame: (frame: LeapFrame) => void;
  onState?: (state: LeapState, fps: number) => void;
}

/** WebSocket で Leap ブリッジに接続し、切れたら自動で再接続する */
export class LeapClient {
  state: LeapState = "disconnected";
  fps = 0;
  private frameCount = 0;
  private fpsStart = 0;
  /** サービス側の現在のトラッキングモード（desktop / hmd / screentop） */
  serviceMode = "unknown";
  private mount: LeapMount = "neck";

  private ws?: WebSocket;
  private enabled = false;
  private retry?: number;

  constructor(private readonly opts: LeapClientOptions) {}

  start() {
    this.enabled = true;
    this.connect();
  }

  stop() {
    this.enabled = false;
    clearTimeout(this.retry);
    this.ws?.close();
    this.ws = undefined;
    this.setState("disconnected");
  }

  /** 設置方法に合わせてサービスのトラッキングモードを切り替える（サービス全体の設定が変わる） */
  setMount(mount: LeapMount) {
    if (mount === this.mount) return; // 接続時（onopen）には必ず送る
    this.mount = mount;
    this.sendMode();
  }

  /** デバイス時刻と performance.now() の差（いちばん遅延の少なかったフレーム基準） */
  private clockOffset?: number;

  /** デバイスの撮影時刻（マイクロ秒）→ performance.now() 基準のミリ秒 */
  private toLocalTime(ts: unknown, now: number) {
    if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) return undefined;
    const offset = now - ts / 1000;
    // 届くのが遅れたフレームに引っぱられないよう最小値を使い、時計のずれにはゆっくり追従する
    if (this.clockOffset === undefined || offset < this.clockOffset || offset - this.clockOffset > 1000) {
      this.clockOffset = offset;
    } else {
      this.clockOffset += (offset - this.clockOffset) * 0.001;
    }
    return ts / 1000 + this.clockOffset;
  }

  private sendMode() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "setTrackingMode", mode: TRACKING_MODE[this.mount] }));
    }
  }

  private connect() {
    if (!this.enabled) return;
    this.setState("connecting");
    const ws = new WebSocket(this.opts.url);
    this.ws = ws;
    ws.onopen = () => this.sendMode();

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string);
      if (msg.type === "status") {
        this.serviceMode = msg.mode ?? "unknown";
        this.setState(!msg.service ? "no-service" : !msg.device ? "no-device" : "ready");
      } else if (msg.type === "frame") {
        const now = performance.now();
        // サービス申告の fps ではなく、実際に届いている数を数える（USB 帯域不足などでの低下が見えるように）
        this.frameCount++;
        if (now - this.fpsStart >= 1000) {
          this.fps = (this.frameCount * 1000) / (now - this.fpsStart);
          this.frameCount = 0;
          this.fpsStart = now;
        }
        if (this.state !== "ready") this.setState("ready");
        this.opts.onFrame({ hands: msg.hands, time: now, sampleTime: this.toLocalTime(msg.ts, now) });
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = undefined;
      if (!this.enabled) return;
      this.setState("disconnected");
      this.retry = window.setTimeout(() => this.connect(), 2000);
    };
  }

  private setState(state: LeapState) {
    this.state = state;
    this.opts.onState?.(state, this.fps);
  }
}
