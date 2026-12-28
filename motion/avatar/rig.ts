import * as THREE from "three";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import { Pose } from "kalidokit";
import type { TrackingFrame } from "../tracking/types";
import { shoulderInLeap, type LeapFrame, type LeapMount } from "../tracking/leap";
import { AutoCenter, CameraMotion, readLean, torsoAngles, TorsoMotion, writeLean, type Lean } from "./cameraMotion";
import { OneEuroFilter, QuaternionFilter, type FilterParams } from "./filter";
import { HandRetargeter, handBones, type Side } from "./handRig";
import { LegIK } from "./legIK";
import {
  DEFAULT_STYLE,
  ExpressionSnapper,
  KOMA_ADAPTIVE_DEG,
  lagFactor,
  scaleRotation,
  springStep,
  type StyleOptions,
} from "./style";

export interface RigOptions {
  /** true: 鏡のように動く（自分が右手を上げると、アバターは画面右側の手＝アバターの左手を上げる） */
  mirror: boolean;
  /** 上半身（腕・胴）を動かすか */
  pose: boolean;
  cameraSmooth?: number;
  /** 体の傾きを常にゆっくり正面に戻す：戻るまでの目安の秒数（0 / 未指定ならオフ） */
  recenterSeconds?: number;
}

export interface LeapOptions {
  mount: LeapMount;
  /** 手の位置に合わせて上腕も動かす（IK） */
  ik: boolean;
  /** 本人の腕の長さ（肩〜手首、mm） */
  armLength: number;
  /** 肘の開きやすさ 0..1（0.5 で Leap の推定どおり） */
  elbowOut: number;
  /** 手の位置のずらし（mm）。+ で上 / 前。IK のときに効く */
  offsetUp: number;
  offsetForward: number;
  /** Leap を使う設定。優先時は再接続中もオンのままにする */
  enabled: boolean;
  /** Leap 使用中は Webカメラで腕を動かさない（腕は Leap だけで動かす） */
  leapOnlyArms: boolean;
  /** 手を見失ったとき：hold = 最後の姿勢のまま固定、drop = dropDelay 秒後に腕を下ろす */
  lostMode: "hold" | "drop";
  /** 見失ってから腕を下ろすまでの秒数 */
  dropDelay: number;
}

export const DEFAULT_LEAP: LeapOptions = {
  mount: "neck",
  ik: true,
  armLength: 550,
  elbowOut: 0.5,
  offsetUp: 0,
  offsetForward: 0,
  enabled: false,
  leapOnlyArms: true,
  lostMode: "drop",
  dropDelay: 1,
};

export interface SmoothingOptions {
  /** 0..1 大きいほど揺れを抑える（静止時の滑らかさ） */
  smoothness: number;
  /** 0..1 大きいほど速い動きに遅れず付いてくる */
  responsiveness: number;
}

export const DEFAULT_SMOOTHING: SmoothingOptions = { smoothness: 0.5, responsiveness: 0.5 };

/**
 * 揺れ取りスライダー → One Euro の minCutoff
 * 0..0.5 は従来の 0..1 と同じ（線形）、0.5..1 はさらに最大 1/ratio まで下げる（指数で連続につなぐ）
 */
const cutoffCurve = (s: number, loose: number, mid: number, ratio: number) =>
  s <= 0.5 ? lerp(loose, mid, s * 2) : mid * Math.pow(ratio, (s - 0.5) * 2);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type XYZ = { x: number; y: number; z: number };

const IDENTITY = new THREE.Quaternion();
const DEG = Math.PI / 180;

/** 何も見えていないときに戻る姿勢（VRM1 の正規化ボーン空間＝アバターが +Z を向く空間、T ポーズ基準） */
const REST: Partial<Record<VRMHumanBoneName, THREE.Quaternion>> = {
  leftUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -70 * DEG)),
  rightUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 70 * DEG)),
  leftLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -10 * DEG, 0)),
  rightLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 10 * DEG, 0)),
};

const DRIVEN_BONES: VRMHumanBoneName[] = [
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "leftUpperArm",
  "leftLowerArm",
  "rightUpperArm",
  "rightLowerArm",
];

/** Leap を見失って手放した腕・指を下ろすときの速さ（大きいほど速い。通常の補間は 20） */
const RELEASE_SPEED = 5;
/** 手放してからこの時間（ミリ秒）は、ゆっくり下ろす速さを使う */
const RELEASE_EASE_MS = 1500;
const SIDES: Side[] = ["left", "right"];

const EXPRESSIONS = ["blinkLeft", "blinkRight", "aa", "ih", "ou", "ee", "oh", "happy"] as const;

/** トラッキング結果を VRM のボーン・表情に反映する */
export class AvatarRig {
  /** 正面を向いたときの頭の回転（キャリブレーション用） */
  private neutralHead = new THREE.Quaternion();
  /** 正面・まっすぐ立ったときの腰・背骨の回転（キャリブレーション用、モデル空間） */
  private neutralBody = new Map<VRMHumanBoneName, THREE.Quaternion>();
  /** 直近の Webカメラから求めた腰・背骨の回転（キャリブレーション前） */
  private lastBody = new Map<VRMHumanBoneName, THREE.Quaternion>();
  private readonly headCenter = new AutoCenter();
  private readonly bodyCenters = new Map<VRMHumanBoneName, AutoCenter>([
    ["hips", new AutoCenter(.5)], ["spine", new AutoCenter(.45)]
  ]);

  resetCenter() {
    this.headCenter.reset();
    this.bodyCenters.forEach(c => c.reset());
  }
  private targets = new Map<VRMHumanBoneName, THREE.Quaternion>();
  private exprTarget: Record<string, number> = {};
  private exprCurrent: Record<string, number> = {};
  private gazeTarget = { yaw: 0, pitch: 0 };
  private gazeCurrent = { yaw: 0, pitch: 0 };
  private lastFace?: TrackingFrame["face"];
  private lastFaceTime = 0;
  private lastPoseTime = 0;
  private lastLeapTime: Record<Side, number> = { left: -Infinity, right: -Infinity };
  /** Leap の IK で上腕を動かしているか */
  private leapIK: Record<Side, boolean> = { left: false, right: false };
  private readonly handRig: HandRetargeter;
  private readonly legIK: LegIK;

  // ---- 演出（スタイル）
  private readonly cameraMotion = new Map<VRMHumanBoneName, CameraMotion>([
    ["neck", new CameraMotion(.4)], ["head", new CameraMotion(.6)],
    ["hips", new CameraMotion(.5)], ["spine", new CameraMotion(.45)]
  ]);
  private readonly torso = new TorsoMotion();
  /** 腰の点がどれだけ見えているか（0..1、急に切り替わらないようならした値） */
  private hipConfidence = 0;
  private lastHips?: Lean;
  private cameraStrength = 0;
  private style: StyleOptions = { ...DEFAULT_STYLE };
  /** なめらかに動かしている途中の姿勢（コマ打ちのときは、これを間引いて表示する） */
  private readonly current = new Map<VRMHumanBoneName, THREE.Quaternion>();
  private readonly velocity = new Map<VRMHumanBoneName, THREE.Vector3>();
  private komaTimer = 0;
  private readonly snapper = new ExpressionSnapper();
  /** 表示中の表情・視線（コマ打ちで保持する） */
  private exprShown: Record<string, number> = {};
  private gazeShown = { yaw: 0, pitch: 0 };

  // Read the smoothed channel even if this VRM has no matching preset.
  expressionInput(name: string) { return this.exprShown[name] ?? 0; }

  setStyle(style: StyleOptions) {
    // ばねを切ったときに残った勢いで動き続けないよう、速度は捨てる
    if (style.spring <= 0 && this.style.spring > 0) this.velocity.forEach((v) => v.set(0, 0, 0));
    this.style = { ...style };
  }
  private footLocked = false;

  // One Euro Filter のパラメータ（フィルタはこのオブジェクトを参照するのでスライダー変更が即反映される）
  private readonly boneParams: FilterParams = { minCutoff: 1, beta: 4, dCutoff: 1 };
  private readonly exprParams: FilterParams = { minCutoff: 3, beta: 0.5, dCutoff: 1 };
  private readonly boneFilters = new Map<VRMHumanBoneName, QuaternionFilter>();
  private readonly exprFilters = new Map<string, OneEuroFilter>();

  /**
   * VRM0 は正規化ボーン空間でアバターが -Z を向いている（rotateVRM0 でシーンごと 180° 回して表示している）。
   * VRM1 の空間（+Z 向き）で作った回転を、Y 軸 180° 回りの共役でモデルの空間に直す
   */
  private readonly vrm0: boolean;
  private readonly rest: Partial<Record<VRMHumanBoneName, THREE.Quaternion>> = {};
  private readonly relaxedPose: Record<Side, Map<VRMHumanBoneName, THREE.Quaternion>>;

  private toModel(q: THREE.Quaternion) {
    if (this.vrm0) q.set(-q.x, q.y, -q.z, q.w);
    return q;
  }

  constructor(private readonly vrm: VRM) {
    this.vrm0 = vrm.meta?.metaVersion === "0";
    for (const [bone, q] of Object.entries(REST)) this.rest[bone as VRMHumanBoneName] = this.toModel(q.clone());
    // T ポーズのうちに手・脚の基準姿勢を記録しておく
    this.handRig = new HandRetargeter(vrm);
    this.legIK = new LegIK(vrm);
    const relaxed = (side: Side) => {
      const m = this.handRig.relaxed(side);
      for (const q of m.values()) this.toModel(q);
      return m;
    };
    this.relaxedPose = { left: relaxed("left"), right: relaxed("right") };
    for (const bone of DRIVEN_BONES) this.targets.set(bone, (this.rest[bone] ?? IDENTITY).clone());
    for (const side of SIDES) {
      for (const [bone, q] of this.relaxedPose[side]) this.targets.set(bone, q.clone());
      for (const bone of handBones(side)) this.boneFilters.set(bone, new QuaternionFilter(this.boneParams));
    }
    for (const e of EXPRESSIONS) {
      this.exprTarget[e] = 0;
      this.exprCurrent[e] = 0;
    }
    for (const bone of DRIVEN_BONES) if (!this.boneFilters.has(bone)) this.boneFilters.set(bone, new QuaternionFilter(this.boneParams));
    for (const name of [...EXPRESSIONS, "yaw", "pitch"]) this.exprFilters.set(name, new OneEuroFilter(this.exprParams));
    this.setSmoothing(DEFAULT_SMOOTHING);
    // 読み込み直後から腕を下ろしておく
    for (const [bone, q] of this.targets) this.vrm.humanoid.getNormalizedBoneNode(bone)?.quaternion.copy(q);
  }

  setSmoothing({ smoothness, responsiveness }: SmoothingOptions) {
    // ボーン：静止時のカットオフ 4Hz → 0.3Hz（スライダー中央）→ 0.15Hz（従来の上限の倍の強さ）
    this.boneParams.minCutoff = cutoffCurve(smoothness, 4, 0.3, 0.5);
    this.boneParams.beta = lerp(0.5, 10, responsiveness);
    // 表情：まばたきが鈍らないよう、ボーンより高めのカットオフで、強い側の伸びも控えめに（最大 0.7Hz）
    this.exprParams.minCutoff = cutoffCurve(smoothness, 8, 1, 0.7);
    this.exprParams.beta = lerp(0.1, 2, responsiveness);
  }

  /** フィルタを通して骨の目標回転を設定 */
  private setBone(bone: VRMHumanBoneName, q: THREE.Quaternion, t: number) {
    if (this.cameraMotion.get(bone)?.accept(q, t, this.cameraStrength) === false) return;
    this.targets.get(bone)!.copy(this.boneFilters.get(bone)!.filter(q.clone(), t));
  }

  /** フィルタを通して表情・視線の目標値を返す */
  private smooth(name: string, value: number, t: number) {
    return this.exprFilters.get(name)!.filter(value, t);
  }

  /** いまの頭の向きを「正面」とする */
  calibrate() {
    this.resetCenter();
    this.neutralBody.clear();
    if (this.lastFace) this.neutralHead.copy(this.lastFace.headRotation);
    // 体：いま見えている傾きを「まっすぐ」とする
    for (const [bone, q] of this.lastBody) this.neutralBody.set(bone, q.clone());
  }

  /** キャリブレーション結果（アバターを読み直しても引き継ぐため） */
  getCalibration() {
    // 体はモデルによらない空間（VRM1 の向き）で渡す。VRM0 ⇔ VRM1 を切り替えても正しく引き継げるように
    // （toModel は Y 軸 180° の共役なので、もう一度かけると元に戻る）
    return {
      head: this.neutralHead.clone(),
      body: new Map([...this.neutralBody].map(([b, q]) => [b, this.toModel(q.clone())])),
    };
  }

  setCalibration(c: ReturnType<AvatarRig["getCalibration"]>) {
    this.resetCenter();
    this.neutralHead.copy(c.head);
    this.neutralBody = new Map([...c.body].map(([b, q]) => [b, this.toModel(q.clone())]));
  }

  /** トラッキング 1 フレーム分を目標値に反映 */
  applyFrame(frame: TrackingFrame, video: HTMLVideoElement, opts: RigOptions) {
    this.cameraStrength = opts.cameraSmooth ?? 0;
    const t = frame.time / 1000;
    // しばらく見失っていたらフィルタの状態を捨てる（古い値からゆっくり戻るのを防ぐ）
    if (frame.face && frame.time - this.lastFaceTime > 500) {
      this.cameraMotion.get("head")!.reset();
      this.cameraMotion.get("neck")!.reset();
      this.exprFilters.forEach((f) => f.reset());
      this.boneFilters.get("neck")!.reset();
      this.boneFilters.get("head")!.reset();
    }
    if (opts.pose && frame.pose && frame.time - this.lastPoseTime > 500) {
      for (const bone of DRIVEN_BONES) {
        if (bone === "neck" || bone === "head") continue;
        this.cameraMotion.get(bone)?.reset();
        // Leap が動かしている腕のフィルタは触らない
        if (bone.endsWith("Arm") && this.leapActive(bone.startsWith("left") ? "left" : "right")) continue;
        this.boneFilters.get(bone)!.reset();
      }
    }
    if (frame.face) {
      this.lastFace = frame.face;
      this.lastFaceTime = frame.time;
      this.applyFace(frame.face, opts, t);
    }
    if (opts.pose && frame.pose) {
      if (this.applyPose(frame.pose, video, opts, t)) this.lastPoseTime = frame.time;
    }
  }

  private leap: LeapOptions = { ...DEFAULT_LEAP };

  setLeapOptions(leap: LeapOptions) {
    if (!leap.enabled || this.leap.lostMode !== leap.lostMode && leap.lostMode === 'hold') {
      for(const side of SIDES) {
        if(!leap.enabled || !this.leapActive(side))this.lastLeapTime[side] = -Infinity;
      }
    }
    this.leap = { ...leap };
  }

  handStatus(side: Side, now: number) {
    if (!this.leapActive(side, now)) return "待機";
    return now - this.lastLeapTime[side] < 200 ? "追従" : "保持";
  }

  /** 見失ってから手放すまでの時間（ミリ秒） */
  private leapHoldMs() {
    return this.leap.lostMode === "hold" ? Infinity : Math.max(0, this.leap.dropDelay) * 1000;
  }

  /** Leap がこの側の腕・手を受け持っているか（見失っても保持時間内なら最後の姿勢のまま） */
  private leapActive(side: Side, now = performance.now()) {
    if (!this.leap.enabled) return false;
    const since = now - this.lastLeapTime[side];
    // 1 フレームの間隔ぶんは見失い扱いにしない（保持時間 0 秒でもチラつかないように）
    return since < Math.max(this.leapHoldMs(), 100);
  }

  /** Leap 使用中で、Webカメラの腕トラッキングを止めているか */
  private webcamArmsOff() {
    return this.leap.enabled && this.leap.leapOnlyArms;
  }

  /** Leap が上腕まで動かしているか */
  private leapDrivesUpper(side: Side, now = performance.now()) {
    return this.leapIK[side] && this.leapActive(side, now);
  }

  /** Leap Motion の 1 フレーム分を腕・手・指の目標値に反映 */
  applyLeap(frame: LeapFrame, opts: RigOptions) {
    const leap = this.leap;
    if (!leap.enabled) return false;
    let applied = false;
    // フィルタには撮影時刻を使う（受信がまとめて届いても動きの速さを正しく見積もれる）
    const t = (frame.sampleTime ?? frame.time) / 1000;
    const used = new Set<Side>();
    for (const hand of frame.hands) {
      if (hand.confidence < 0.1) continue;
      // ミラー時は本人の左手 → アバターの右手
      const side: Side = opts.mirror ? (hand.side === "left" ? "right" : "left") : hand.side;
      if (used.has(side)) continue;
      used.add(side);

      const upper = this.vrm.humanoid.getNormalizedBoneNode(`${side}UpperArm`);
      if (!upper) continue;

      // しばらく見失っていたら（または IK を切り替えたら）フィルタを捨てる
      if (frame.time - this.lastLeapTime[side] > 350 || !this.leapActive(side, frame.time) || this.leapIK[side] !== leap.ik) {
        for (const b of handBones(side)) this.boneFilters.get(b)?.reset();
        if (leap.ik) this.boneFilters.get(`${side}UpperArm`)!.reset();
      }

      const shoulder = upper.parent;
      const result = this.handRig.solve(hand, side, opts.mirror, {
        upperArmWorldQ: upper.getWorldQuaternion(new THREE.Quaternion()),
        ik:
          leap.ik && shoulder
            ? {
                shoulderWorldQ: shoulder.getWorldQuaternion(new THREE.Quaternion()),
                // 本人の手（hand.side）の側の肩
                // 手を上・前へずらす = 肩の基準を下・後ろ（デスクトップ座標の +Z）へずらす
                shoulderLeap: ((s) => [s[0], s[1] - leap.offsetUp, s[2] + leap.offsetForward])(
                  shoulderInLeap(leap.mount, hand.side),
                ),
                userArmLength: leap.armLength,
                elbowOut: leap.elbowOut,
              }
            : undefined,
        bodyRelative: leap.mount === "neck",
      });
      // A degenerate wrist position can leave the solver without an upper-arm
      // rotation. Keep the previous complete solution instead of releasing it.
      if (leap.ik && this.leapIK[side] && !result.has(`${side}UpperArm`)) continue;
      for (const [bone, q] of result) this.setBone(bone, q, t);
      this.leapIK[side] = result.has(`${side}UpperArm`);
      this.lastLeapTime[side] = frame.time;
      applied = true;
    }
    return applied;
  }

  /** 毎描画フレーム呼ぶ。目標値へなめらかに近づけて VRM を更新する */
  update(dt: number, opts: RigOptions) {
    const now = performance.now();
    // 見失ったら少しずつ初期姿勢に戻す
    if (now - this.lastFaceTime > 500) {
      this.targets.get("neck")!.copy(IDENTITY);
      this.targets.get("head")!.copy(IDENTITY);
      for (const e of EXPRESSIONS) this.exprTarget[e] = 0;
      this.gazeTarget.yaw = this.gazeTarget.pitch = 0;
    }
    const poseLost = !opts.pose || now - this.lastPoseTime > 500;
    // 胴体は専用の補間で動かす（見失っても止まっても、速さが急に変わらない）
    const torso = this.torso.update(dt, opts.cameraSmooth ?? 0, poseLost);
    for (const [bone, lean, share] of [["hips", torso.hips, 1], ["spine", torso.upper, .45 / .7], ["chest", torso.upper, .25 / .7]] as const) {
      writeLean(this.targets.get(bone)!, lean, share);
    }
    // 腕：Leap が受け持っていれば Leap、Webカメラの腕が使えなければ下ろした姿勢
    const webcamArms = !poseLost && !this.webcamArmsOff();
    for (const side of SIDES) {
      const upper: VRMHumanBoneName = `${side}UpperArm`;
      const lower: VRMHumanBoneName = `${side}LowerArm`;
      const active = this.leapActive(side, now);
      if (!webcamArms) {
        if (!active || !this.leapIK[side]) this.targets.get(upper)!.copy(this.rest[upper]!);
        if (!active) this.targets.get(lower)!.copy(this.rest[lower]!);
      }
      if (!active) for (const [bone, q] of this.relaxedPose[side]) this.targets.get(bone)!.copy(q);
    }

    // 揺れ取りは One Euro で済んでいるので、ここは 30fps の推論を描画フレームへつなぐ補間だけ
    const kExpr = 1 - Math.exp(-dt * 30);

    // Leap を手放した直後の腕・指は、ゆっくり下ろす
    const releasing = new Set<VRMHumanBoneName>();
    for (const side of SIDES) {
      // Leap をオフにしたときは保持時間を待たずに手放している
      const released = now - this.lastLeapTime[side] - (this.leap.enabled ? this.leapHoldMs() : 0);
      if (!this.leapActive(side, now) && released < RELEASE_EASE_MS) {
        for (const b of [...handBones(side), `${side}UpperArm` as const]) releasing.add(b);
      }
    }

    // ---- なめらかに目標へ（ばね・時間差つき）
    const st = this.style;
    const zeta = lerp(1, 0.35, st.spring);
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (const [bone, target] of this.targets) {
      const node = this.vrm.humanoid.getNormalizedBoneNode(bone);
      if (!node) continue;
      let cur = this.current.get(bone);
      if (!cur) this.current.set(bone, (cur = node.quaternion.clone()));
      if (bone === "hips" || bone === "spine" || bone === "chest") {
        cur.copy(target);
        continue;
      }
      const release = releasing.has(bone);
      const rate = (release ? RELEASE_SPEED : 20) * (st.lag > 0 ? lerp(1, lagFactor(bone), st.lag) : 1);
      if (st.spring > 0 && !release) {
        let vel = this.velocity.get(bone);
        if (!vel) this.velocity.set(bone, (vel = new THREE.Vector3()));
        // 指数補間と同じくらいの速さになるよう、固有角振動数は速さの 1.5 倍
        for (let i = 0; i < steps; i++) springStep(cur, vel, target, rate * 1.5, zeta, dt / steps);
      } else {
        const camera = this.cameraMotion.get(bone);
        if (camera) camera.follow(cur, target, dt, rate, opts.cameraSmooth ?? 0);
        else cur.slerp(target, 1 - Math.exp(-dt * rate));
        this.velocity.get(bone)?.set(0, 0, 0);
      }
    }

    for (const e of EXPRESSIONS) this.exprCurrent[e] += (this.exprTarget[e] - this.exprCurrent[e]) * kExpr;
    this.gazeCurrent.yaw += (this.gazeTarget.yaw - this.gazeCurrent.yaw) * kExpr;
    this.gazeCurrent.pitch += (this.gazeTarget.pitch - this.gazeCurrent.pitch) * kExpr;

    // ---- コマ打ち：一定間隔でだけ表示を更新し、その間は止める
    this.komaTimer += dt;
    let draw = st.koma <= 1 || this.komaTimer >= st.koma / 24 - 1e-4;
    if (!draw && st.komaAdaptive) {
      // 速い動き（表示中の姿勢から大きくずれた）ならコマを詰める
      const limit = Math.cos((KOMA_ADAPTIVE_DEG * DEG) / 2);
      for (const [bone, cur] of this.current) {
        const node = this.vrm.humanoid.getNormalizedBoneNode(bone);
        if (node && Math.abs(node.quaternion.dot(cur)) < limit) {
          draw = true;
          break;
        }
      }
    }
    if (draw) {
      this.komaTimer = 0;
      for (const [bone, cur] of this.current) this.vrm.humanoid.getNormalizedBoneNode(bone)?.quaternion.copy(cur);
      for (const e of EXPRESSIONS) {
        this.exprShown[e] = st.snapExpressions ? this.snapper.snap(e, this.exprCurrent[e]) : this.exprCurrent[e];
      }
      this.gazeShown = { ...this.gazeCurrent };
    }

    const em = this.vrm.expressionManager;
    for (const e of EXPRESSIONS) em?.setValue(e, this.exprShown[e] ?? 0);
    if (this.vrm.lookAt) {
      this.vrm.lookAt.yaw = this.gazeShown.yaw;
      this.vrm.lookAt.pitch = this.gazeShown.pitch;
    }

    // Morning Studio updates the model once, after expression mapping.
  }

  // Live and recorded hips use the same solver in actor space.
  solveFeet(enabled: boolean) {
    if (enabled) {
      this.legIK.apply(1);
      this.footLocked = true;
    } else if (this.footLocked) {
      this.legIK.reset();
      this.footLocked = false;
    }

  }

  // ---------------------------------------------------------------- face

  private applyFace(face: NonNullable<TrackingFrame["face"]>, opts: RigOptions, t: number) {
    // 頭の回転：キャリブレーション分を差し引き、ミラー時は YZ 平面で反転
    const relative = this.neutralHead.clone().invert().multiply(face.headRotation);
    const q = this.headCenter.apply(relative, t, opts.recenterSeconds);
    if (opts.mirror) {
      q.y = -q.y;
      q.z = -q.z;
    }
    // 首と頭に分配
    this.toModel(q);
    scaleRotation(q, this.style.exaggerate);
    this.setBone("neck", new THREE.Quaternion().slerpQuaternions(IDENTITY, q, 0.4), t);
    this.setBone("head", new THREE.Quaternion().slerpQuaternions(IDENTITY, q, 0.6), t);

    const b = face.blendshapes;
    const v = (name: string) => b[name] ?? 0;
    const clamp = (x: number) => Math.min(1, Math.max(0, x));

    // まばたき：MediaPipe の Left/Right は本人から見た左右として扱う
    const blinkL = clamp((v("eyeBlinkLeft") - 0.15) / 0.55);
    const blinkR = clamp((v("eyeBlinkRight") - 0.15) / 0.55);
    // ミラー時は本人の左目 → アバターの右目
    this.exprTarget.blinkLeft = opts.mirror ? blinkR : blinkL;
    this.exprTarget.blinkRight = opts.mirror ? blinkL : blinkR;

    // 口（あいうえお）
    const smile = (v("mouthSmileLeft") + v("mouthSmileRight")) / 2;
    this.exprTarget.aa = clamp(v("jawOpen") * 1.6 - 0.05);
    this.exprTarget.oh = clamp(v("mouthFunnel") * 1.5);
    this.exprTarget.ou = clamp(v("mouthPucker") * 1.3 - 0.1);
    this.exprTarget.ee = clamp(((v("mouthStretchLeft") + v("mouthStretchRight")) / 2) * 2);
    this.exprTarget.ih = clamp(smile * 0.6 - 0.1);
    this.exprTarget.happy = clamp((smile - 0.35) * 1.5) * 0.8;
    for (const e of EXPRESSIONS) this.exprTarget[e] = clamp(this.smooth(e, this.exprTarget[e], t));

    // 視線：本人の左を見る → +
    const lookLeft = (v("eyeLookOutLeft") + v("eyeLookInRight")) / 2;
    const lookRight = (v("eyeLookOutRight") + v("eyeLookInLeft")) / 2;
    const lookUp = (v("eyeLookUpLeft") + v("eyeLookUpRight")) / 2;
    const lookDown = (v("eyeLookDownLeft") + v("eyeLookDownRight")) / 2;
    const h = lookLeft - lookRight;
    // VRM の yaw は + がアバターの左。ミラー時は本人の左 → 画面左 → アバターの右
    this.gazeTarget.yaw = this.smooth("yaw", (opts.mirror ? -h : h) * 25, t);
    this.gazeTarget.pitch = this.smooth("pitch", (lookUp - lookDown) * 15, t);
  }

  // ---------------------------------------------------------------- pose

  private applyPose(
    pose: NonNullable<TrackingFrame["pose"]>,
    video: HTMLVideoElement,
    opts: RigOptions,
    t: number,
  ): boolean {
    const vis = (i: number) => pose.image[i].visibility ?? 0;
    if (Math.min(vis(11), vis(12)) < 0.5) return false;

    const rig = Pose.solve(pose.world as never, pose.image as never, {
      runtime: "mediapipe",
      video,
      enableLegs: false,
    });
    if (!rig) return false;

    // Kalidokit はミラー前提で、VRM0 の生ボーン空間（-Z 向き）の Euler を返す
    const toQuat = (r: XYZ, damp = 1) => {
      // VRM0 生空間 → 正規化空間（+Z 向き）：x と z を反転
      const x = -r.x * damp;
      let y = r.y * damp;
      let z = -r.z * damp;
      if (!opts.mirror) {
        // 非ミラー：YZ 平面で反転
        y = -y;
        z = -z;
      }
      return this.toModel(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "XYZ")));
    };

    const body: [VRMHumanBoneName, THREE.Quaternion][] = [
      ["hips", toQuat(rig.Hips.rotation ?? { x: 0, y: 0, z: 0 }, 0.5)],
      ["spine", toQuat(rig.Spine, 0.45)],
      ["chest", toQuat(rig.Spine, 0.25)],
    ];
    const lean: Partial<Record<VRMHumanBoneName, Lean>> = {};
    for (const [bone, q] of body) {
      // Reject impossible estimates before they can corrupt calibration.
      const raw = bone === "hips" ? rig.Hips.rotation : rig.Spine;
      if ((raw && Math.abs(raw.z) > Math.PI / 4) || !Number.isFinite(q.lengthSq())) continue;
      this.lastBody.set(bone, q.clone());
      // 胸は背骨と同じ肩の角度から作るので、登録用に残すだけ
      if (bone === "chest") continue;
      const neutral = this.neutralBody.get(bone);
      const rel = neutral
        ? this.bodyCenters.get(bone)!.apply(neutral.clone().invert().multiply(q), t, opts.recenterSeconds)
        : q;
      if (this.cameraMotion.get(bone)!.accept(rel, t, this.cameraStrength) === false) continue;
      lean[bone] = readLean(scaleRotation(rel.clone(), this.style.exaggerate), bone === "hips" ? .5 : .45);
    }
    // 画面の外の腰は推測値なので使わない。見えている間だけ少しずつ混ぜる
    const seen = (i: number) => {
      const p = pose.image[i];
      return p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 ? vis(i) : 0;
    };
    const visible = lean.hips ? Math.max(0, Math.min(1, (Math.min(seen(23), seen(24)) - .6) / .3)) : 0;
    this.hipConfidence += (visible - this.hipConfidence) * .1;
    if (lean.hips) this.lastHips = lean.hips;
    if (lean.spine) this.torso.aim(torsoAngles(lean.spine, this.lastHips, this.hipConfidence));

    // Kalidokit の Right* は本人の左腕（ランドマーク 11/13/15）から計算される
    const arms = [
      { k: "Right", elbow: 13, wrist: 15 },
      { k: "Left", elbow: 14, wrist: 16 },
    ] as const;

    // Leap 使用中は腕を Leap だけで動かす設定なら、Webカメラは胴体だけ
    if (this.webcamArmsOff()) return true;

    for (const arm of arms) {
      // ミラー：Kalidokit の Right → アバターの right。非ミラー：左右入れ替え
      const side = (arm.k === "Right") === opts.mirror ? "right" : "left";
      const upper: VRMHumanBoneName = `${side}UpperArm`;
      const lower: VRMHumanBoneName = `${side}LowerArm`;
      // Leap の IK が上腕を動かしている側は、前腕ごと Leap に任せる
      if (this.leapDrivesUpper(side)) continue;
      if (vis(arm.elbow) > 0.5) {
        this.setBone(upper, toQuat(rig[`${arm.k}UpperArm`]), t);
        if (!this.leapActive(side)) {
          this.setBone(lower, vis(arm.wrist) > 0.5 ? toQuat(rig[`${arm.k}LowerArm`]) : this.rest[lower]!, t);
        }
      } else {
        this.setBone(upper, this.rest[upper]!, t);
        if (!this.leapActive(side)) this.setBone(lower, this.rest[lower]!, t);
      }
    }
    return true;
  }
}
