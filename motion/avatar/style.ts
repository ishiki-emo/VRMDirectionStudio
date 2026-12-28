import * as THREE from "three";
import type { VRMHumanBoneName } from "@pixiv/three-vrm";

/**
 * アニメ・ゲームのキャラクターらしい動きにするための「演出」の設定。
 * どれもトラッキング結果（目標の姿勢）は変えず、見せ方だけを変える。
 */
export interface StyleOptions {
  /** コマ打ち：1 = 毎フレーム（なし）、2 = 2コマ（12fps）、3 = 3コマ（8fps） */
  koma: number;
  /** 速く動いた瞬間だけはコマを詰めて滑らかに見せる */
  komaAdaptive: boolean;
  /** 誇張：頭・体の回転の倍率（1 = そのまま） */
  exaggerate: number;
  /** オーバーシュート（ばね感）0..1：止めたときに少し行き過ぎて戻る */
  spring: number;
  /** 時間差 0..1：頭が先に動き、胴体・指が遅れて付いてくる */
  lag: number;
  /** 表情のメリハリ：まばたきは閉じ切り、口は 3 段階の口パクに */
  snapExpressions: boolean;
}

export const STYLE_PRESETS = {
  real: { koma: 1, komaAdaptive: true, exaggerate: 1, spring: 0, lag: 0, snapExpressions: false },
  anime: { koma: 3, komaAdaptive: true, exaggerate: 1.25, spring: 0.3, lag: 0.4, snapExpressions: true },
  game: { koma: 1, komaAdaptive: true, exaggerate: 1.15, spring: 0.6, lag: 0.5, snapExpressions: false },
} satisfies Record<string, StyleOptions>;

export type StylePreset = keyof typeof STYLE_PRESETS;

export const DEFAULT_STYLE: StyleOptions = { ...STYLE_PRESETS.real };

/** コマ打ち中でも、表示中の姿勢からこれ以上ずれたら（＝速い動き）すぐ描き直す角度 */
export const KOMA_ADAPTIVE_DEG = 9;

const _axis = new THREE.Vector3();

/** 回転の角度を f 倍にする（誇張）。180° を超えないよう抑える */
export function scaleRotation(q: THREE.Quaternion, f: number) {
  if (f === 1) return q;
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const angle = 2 * Math.acos(Math.min(1, q.w));
  if (angle < 1e-6) return q;
  _axis.set(q.x, q.y, q.z).normalize();
  return q.setFromAxisAngle(_axis, Math.min(angle * f, Math.PI * 0.9));
}

/**
 * 時間差：部位ごとの追従の速さの倍率（1 = 基準）。
 * 頭が先に動き、胸 → 背骨 → 腰の順に遅れる。腕は肩から先へ順に、指は手首より遅れる
 */
export function lagFactor(bone: VRMHumanBoneName): number {
  if (bone === "head") return 1.15;
  if (bone === "neck") return 1;
  if (bone === "chest") return 0.6;
  if (bone === "spine") return 0.5;
  if (bone === "hips") return 0.4;
  if (bone.endsWith("UpperArm")) return 0.75;
  if (bone.endsWith("LowerArm")) return 0.9;
  if (bone.endsWith("Hand")) return 1;
  if (bone.endsWith("Distal")) return 0.5;
  if (bone.endsWith("Intermediate")) return 0.6;
  if (bone.endsWith("Proximal") || bone.endsWith("Metacarpal")) return 0.7;
  return 1;
}

const _err = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _step = new THREE.Quaternion();
const _v = new THREE.Vector3();

/**
 * 回転のばね（減衰振動）。current を target へ角速度付きで近づける。
 * zeta = 1 で行き過ぎなし、小さいほど行き過ぎて戻る
 */
export function springStep(
  current: THREE.Quaternion,
  velocity: THREE.Vector3,
  target: THREE.Quaternion,
  omega: number,
  zeta: number,
  dt: number,
) {
  // ずれ（target ← current）を回転ベクトルに
  _err.copy(target).multiply(_inv.copy(current).invert());
  if (_err.w < 0) _err.set(-_err.x, -_err.y, -_err.z, -_err.w);
  const angle = 2 * Math.acos(Math.min(1, _err.w));
  const s = Math.sqrt(Math.max(0, 1 - _err.w * _err.w));
  if (s > 1e-6) _v.set(_err.x / s, _err.y / s, _err.z / s).multiplyScalar(angle);
  else _v.set(0, 0, 0);

  // 半陰的オイラー法：v += (ω²·err − 2ζω·v)·dt
  velocity.addScaledVector(_v, omega * omega * dt).multiplyScalar(1 / (1 + 2 * zeta * omega * dt));
  const len = velocity.length() * dt;
  if (len > 1e-9) {
    _step.setFromAxisAngle(_v.copy(velocity).normalize(), len);
    current.premultiply(_step).normalize();
  }
}

/** 表情のメリハリ：まばたきは開/閉の 2 値（ヒステリシス付き）、口は 0 / 0.5 / 1 の 3 段階 */
export class ExpressionSnapper {
  private blinkClosed: Record<string, boolean> = {};

  snap(name: string, v: number) {
    if (name === "blinkLeft" || name === "blinkRight") {
      const closed = this.blinkClosed[name] ? v > 0.3 : v > 0.55;
      this.blinkClosed[name] = closed;
      return closed ? 1 : 0;
    }
    if (name === "happy") return v; // 笑顔は段階にしない
    return v < 0.15 ? 0 : v < 0.55 ? 0.5 : 1;
  }
}
