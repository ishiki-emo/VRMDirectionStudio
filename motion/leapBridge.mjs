// Ultraleap Tracking Service (Gemini v5+) → WebSocket ブリッジ
// Gemini は WebSocket を出さないので、SDK 付属の LeapC.dll を koffi で直接呼び、
// 収録ページ専用の WebSocket に両手のデータを送る。
import { existsSync } from "node:fs";
import koffi from "koffi";

const DEFAULT_DLL_PATHS = [
  process.env.LEAPC_DLL,
  "C:/Program Files/Ultraleap/LeapSDK/lib/x64/LeapC.dll",
  "C:/Program Files/Ultraleap/OpenXR/LeapC.dll",
].filter(Boolean);

// ---- LeapC.h の構造体（#pragma pack(1)）--------------------------------------
// 名前を付けると、Vite の再起動で同じプロセスに二重登録されてエラーになるので無名で定義する
let types;
function defineTypes() {
  if (types) return types;
  const VEC = koffi.pack({ x: "float", y: "float", z: "float" });
  const QUAT = koffi.pack({ x: "float", y: "float", z: "float", w: "float" });
  const BONE = koffi.pack({ prev_joint: VEC, next_joint: VEC, width: "float", rotation: QUAT });
  const DIGIT = koffi.pack({ finger_id: "int32_t", bones: koffi.array(BONE, 4), is_extended: "uint32_t" });
  const PALM = koffi.pack({
    position: VEC,
    stabilized_position: VEC,
    velocity: VEC,
    normal: VEC,
    width: "float",
    direction: VEC,
    orientation: QUAT,
  });
  const HAND = koffi.pack({
    id: "uint32_t",
    flags: "uint32_t",
    type: "int32_t",
    confidence: "float",
    visible_time: "uint64_t",
    pinch_distance: "float",
    grab_angle: "float",
    pinch_strength: "float",
    grab_strength: "float",
    palm: PALM,
    digits: koffi.array(DIGIT, 5),
    arm: BONE,
  });
  const HEADER = koffi.pack({ reserved: "void*", frame_id: "int64_t", timestamp: "int64_t" });
  const TRACKING = koffi.pack({
    info: HEADER,
    tracking_frame_id: "int64_t",
    nHands: "uint32_t",
    pHands: "void*",
    framerate: "float",
  });
  const MESSAGE = koffi.pack({
    size: "uint32_t",
    type: "int32_t",
    pointer: "void*",
    device_id: "uint32_t",
  });
  const MODE_EVENT = koffi.pack({ reserved: "uint32_t", current_tracking_mode: "int32_t" });
  types = { HAND, TRACKING, MESSAGE, MODE_EVENT };
  return types;
}

const EVT_CONNECTION = 1;
const EVT_CONNECTION_LOST = 2;
const EVT_DEVICE = 3;
const EVT_DEVICE_LOST = 0x104;
const EVT_TRACKING = 0x100;
const EVT_TRACKING_MODE = 0x10b;
/** eLeapTrackingMode */
const MODES = { desktop: 0, hmd: 1, screentop: 2 };
const MODE_NAMES = ["desktop", "hmd", "screentop", "unknown"];
const POLICY_BACKGROUND_FRAMES = 0x1;
const RS_SUCCESS = 0;
const RS_TIMEOUT = 0xe2010004 | 0; // int32 として比較する

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const vec = (p) => [r1(p.x), r1(p.y), r1(p.z)];
const dir = (p) => [r3(p.x), r3(p.y), r3(p.z)];

/** LEAP_HAND → 送信用 JSON（mm 単位、Leap の座標系のまま） */
function serializeHand(h) {
  return {
    id: h.id,
    side: h.type === 0 ? "left" : "right",
    confidence: r3(h.confidence),
    grab: r3(h.grab_strength),
    pinch: r3(h.pinch_strength),
    palm: { position: vec(h.palm.position), normal: dir(h.palm.normal), direction: dir(h.palm.direction) },
    arm: { elbow: vec(h.arm.prev_joint), wrist: vec(h.arm.next_joint) },
    // 指ごとに 5 点：metacarpal 根元 → proximal 根元 → intermediate 根元 → distal 根元 → 指先
    fingers: h.digits.map((d) => [vec(d.bones[0].prev_joint), ...d.bones.map((b) => vec(b.next_joint))]),
  };
}

/**
 * @param {{ wss: import('ws').WebSocketServer, log?: (msg: string) => void, maxFps?: number }} opts
 * @returns {{ close: () => Promise<void> }}
 */
export function startLeapBridge(opts) {
  const log = opts.log ?? ((m) => console.log(`[leap] ${m}`));
  const minInterval = 1000 / (opts.maxFps ?? 90);

  const dllPath = DEFAULT_DLL_PATHS.find((p) => existsSync(p));
  if (!dllPath) {
    log("LeapC.dll が見つかりません。Ultraleap Tracking をインストールするか LEAPC_DLL を指定してください。");
    return { close: async () => {} };
  }

  const { HAND, TRACKING, MESSAGE, MODE_EVENT } = defineTypes();
  const lib = koffi.load(dllPath);
  const LeapCreateConnection = lib.func("int32_t LeapCreateConnection(void* pConfig, _Out_ void** phConnection)");
  const LeapOpenConnection = lib.func("int32_t LeapOpenConnection(void* hConnection)");
  const LeapSetPolicyFlags = lib.func("int32_t LeapSetPolicyFlags(void* hConnection, uint64_t set, uint64_t clear)");
  const LeapPollConnection = lib.func("int32_t LeapPollConnection(void* hConnection, uint32_t timeout, void* evt)");
  const LeapSetTrackingMode = lib.func("int32_t LeapSetTrackingMode(void* hConnection, int32_t mode)");
  const LeapCloseConnection = lib.func("void LeapCloseConnection(void* hConnection)");
  const LeapDestroyConnection = lib.func("void LeapDestroyConnection(void* hConnection)");

  const out = [null];
  const rs = LeapCreateConnection(null, out);
  if (rs !== RS_SUCCESS) {
    log(`LeapCreateConnection 失敗 (0x${(rs >>> 0).toString(16)})`);
    return { close: async () => {} };
  }
  const conn = out[0];
  LeapOpenConnection(conn);

  const wss = opts.wss;
  wss.on("error", (e) => log(`WebSocket サーバーエラー: ${e.message}`));

  let status = { service: false, device: false, mode: "unknown" };
  /** ブラウザから指定された設置モード。サービス接続時・デバイス検出時にも適用する */
  let wantedMode = null;
  const applyMode = () => {
    if (wantedMode === null || !status.service) return;
    const rs = LeapSetTrackingMode(conn, MODES[wantedMode]);
    if (rs !== RS_SUCCESS) log(`LeapSetTrackingMode(${wantedMode}) 失敗 (0x${(rs >>> 0).toString(16)})`);
  };
  const broadcast = (obj) => {
    const msg = JSON.stringify(obj);
    for (const c of wss.clients) if (c.readyState === 1) c.send(msg);
  };
  wss.on("connection", (ws) => {
    ws.send(JSON.stringify({ type: "status", ...status }));
    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg.type === "setTrackingMode" && msg.mode in MODES) {
          if (wantedMode !== msg.mode) log(`トラッキングモードを ${msg.mode} に変更します`);
          wantedMode = msg.mode;
          applyMode();
        }
      } catch {
        // 不正なメッセージは無視
      }
    });
  });
  const setStatus = (patch) => {
    status = { ...status, ...patch };
    broadcast({ type: "status", ...status });
  };

  // LeapPollConnection は最大 timeout ms ブロックするので、koffi の async（別スレッド）で回す
  const msgBuf = koffi.alloc(MESSAGE, 1);
  let closed = false;
  let lastSent = 0;

  const poll = () => {
    if (closed) return;
    LeapPollConnection.async(conn, 250, msgBuf, (err, res) => {
      if (closed) return;
      if (err) {
        log(`poll エラー: ${err}`);
      } else if (res === RS_SUCCESS) {
        handleMessage(koffi.decode(msgBuf, MESSAGE));
      } else if (res !== RS_TIMEOUT) {
        // 接続が切れている間などはエラーが続くので、少し待つ
        setTimeout(poll, 200);
        return;
      }
      poll();
    });
  };

  const handleMessage = (msg) => {
    switch (msg.type) {
      case EVT_CONNECTION:
        LeapSetPolicyFlags(conn, POLICY_BACKGROUND_FRAMES, 0);
        setStatus({ service: true });
        log("Tracking Service に接続しました");
        applyMode();
        break;
      case EVT_CONNECTION_LOST:
        setStatus({ service: false, device: false });
        log("Tracking Service との接続が切れました");
        break;
      case EVT_DEVICE:
        setStatus({ device: true });
        log("デバイスを検出しました");
        applyMode();
        break;
      case EVT_DEVICE_LOST:
        setStatus({ device: false });
        log("デバイスが外れました");
        break;
      case EVT_TRACKING_MODE: {
        const ev = koffi.decode(msg.pointer, MODE_EVENT);
        const mode = MODE_NAMES[ev.current_tracking_mode] ?? "unknown";
        if (mode !== status.mode) log(`現在のトラッキングモード: ${mode}`);
        setStatus({ mode });
        break;
      }
      case EVT_TRACKING: {
        const now = performance.now();
        if (now - lastSent < minInterval || wss.clients.size === 0) break;
        lastSent = now;
        const ev = koffi.decode(msg.pointer, TRACKING);
        if (!status.device) setStatus({ device: true });
        const hands = ev.nHands > 0 ? koffi.decode(ev.pHands, HAND, ev.nHands) : [];
        // ts：デバイス側の撮影時刻（マイクロ秒）。受信の揺らぎに左右されずに平滑化するために使う
        broadcast({ type: "frame", fps: r1(ev.framerate), ts: Number(ev.info.timestamp), hands: hands.map(serializeHand) });
        break;
      }
    }
  };

  poll();

  return {
    /** WebSocket のポートを解放し、LeapC の接続を閉じる */
    close() {
      if (closed) return Promise.resolve();
      closed = true;
      for (const c of wss.clients) c.terminate();
      return new Promise((resolve) => {
        wss.close(() => {
          // poll 中の async 呼び出し（最大 250ms）が戻ってから接続を破棄する
          setTimeout(() => {
            LeapCloseConnection(conn);
            LeapDestroyConnection(conn);
            resolve();
          }, 300);
        });
      });
    },
  };
}
