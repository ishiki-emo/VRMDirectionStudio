import * as THREE from "three";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import type { LeapHand } from "../tracking/leap";

export type Side = "left" | "right";

const FINGERS = ["thumb", "index", "middle", "ring", "little"] as const;
const THUMB_SEGMENTS = ["Metacarpal", "Proximal", "Distal"] as const;
const FINGER_SEGMENTS = ["Proximal", "Intermediate", "Distal"] as const;

/** 片手ぶんの、Leap で動かすボーン名（前腕 → 手 → 指 15 本） */
export function handBones(side: Side): VRMHumanBoneName[] {
  const bones: VRMHumanBoneName[] = [`${side}LowerArm`, `${side}Hand`];
  for (const f of FINGERS) {
    const segs = f === "thumb" ? THUMB_SEGMENTS : FINGER_SEGMENTS;
    for (const s of segs) bones.push(`${side}${capitalize(f)}${s}` as VRMHumanBoneName);
  }
  return bones;
}

function capitalize(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

interface RestBone {
  name: VRMHumanBoneName;
  /** T ポーズでのボーンの向き（ワールド、子ボーンへの方向） */
  dir: THREE.Vector3;
  /** T ポーズでのワールド回転 */
  worldQ: THREE.Quaternion;
}

interface RestHand {
  upperArm?: RestBone;
  lowerArm?: RestBone;
  /** 上腕・前腕の長さ（ワールド単位）。IK に使う */
  upperLen: number;
  lowerLen: number;
  hand?: RestBone;
  /** fingers[指][関節]。モデルに無いボーンは undefined */
  fingers: (RestBone | undefined)[][];
  /** T ポーズの手のひらの法線（下向き）と、親指側⇔小指側の軸 */
  normal: THREE.Vector3;
  side: THREE.Vector3;
}

const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
/** T ポーズ（手のひら下向き）で肘を曲げると前腕が向かう方向＝アバターの前方 */
const FORWARD = new THREE.Vector3(0, 0, 1);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Leap の手をアバターに当てはめるときの追加情報 */
export interface ArmContext {
  /** 現在の上腕のワールド回転（IK しないとき、前腕のローカル回転を求めるのに使う） */
  upperArmWorldQ: THREE.Quaternion;
  /** IK するとき：上腕の親（肩ボーン）のワールド回転など */
  ik?: {
    shoulderWorldQ: THREE.Quaternion;
    /** デスクトップ座標系での本人の肩の位置（mm） */
    shoulderLeap: number[];
    /** 本人の腕の長さ（肩〜手首、mm） */
    userArmLength: number;
    /** 肘の開きやすさ 0..1（0.5 で Leap の肘の位置どおり、1 に近いほど脇を開いて肘が外へ、0 に近いほど脇を締める） */
    elbowOut: number;
  };
  /** Leap の向きを胸の向きに合わせて回す（首掛けのとき。デバイスが体と一緒に回るため） */
  bodyRelative: boolean;
}

/** 方向 d と参照軸 ref から正規直交基底（列: d, ref', d×ref'）を作る */
function basis(out: THREE.Matrix4, d: THREE.Vector3, ref: THREE.Vector3) {
  _a.copy(d).normalize();
  _b.copy(ref).addScaledVector(_a, -ref.dot(_a)).normalize();
  _c.crossVectors(_a, _b);
  return out.makeBasis(_a, _b, _c);
}

/** (restDir, restRef) を (dir, ref) に重ねる回転 */
export function alignRotation(restDir: THREE.Vector3, restRef: THREE.Vector3, dir: THREE.Vector3, ref: THREE.Vector3) {
  basis(_m1, restDir, restRef).transpose(); // 直交行列なので転置 = 逆行列
  basis(_m2, dir, ref);
  return new THREE.Quaternion().setFromRotationMatrix(_m2.multiply(_m1));
}

/**
 * Leap の手のデータを VRM の前腕・手・指の回転に変換する。
 * 指の各関節の「向き」を Leap の関節位置から求め、T ポーズでの向きとの差を回転として与える方式。
 */
export class HandRetargeter {
  private readonly rest: Record<Side, RestHand>;
  private readonly restChestQ = new THREE.Quaternion();

  /** VRM を読み込んだ直後（T ポーズのまま）に作ること */
  constructor(private readonly vrm: VRM) {
    vrm.scene.updateMatrixWorld(true);
    this.rest = { left: this.captureRest("left"), right: this.captureRest("right") };
    this.chestNode()?.getWorldQuaternion(this.restChestQ);
  }

  private chestNode() {
    return this.node("upperChest") ?? this.node("chest") ?? this.node("spine");
  }

  private node(name: VRMHumanBoneName) {
    return this.vrm.humanoid.getNormalizedBoneNode(name) ?? undefined;
  }

  private pos(name: VRMHumanBoneName) {
    return this.node(name)?.getWorldPosition(new THREE.Vector3());
  }

  private restBone(name: VRMHumanBoneName, childNames: VRMHumanBoneName[], fallbackDir: THREE.Vector3): RestBone | undefined {
    const node = this.node(name);
    if (!node) return undefined;
    const p = node.getWorldPosition(new THREE.Vector3());
    let dir: THREE.Vector3 | undefined;
    for (const c of childNames) {
      const cp = this.pos(c);
      if (cp && cp.distanceToSquared(p) > 1e-8) {
        dir = cp.sub(p).normalize();
        break;
      }
    }
    return { name, dir: dir ?? fallbackDir.clone(), worldQ: node.getWorldQuaternion(new THREE.Quaternion()) };
  }

  private captureRest(side: Side): RestHand {
    // T ポーズでアバターは +Z を向くので、左手は +X、右手は -X 方向に伸びている
    const outward = new THREE.Vector3(side === "left" ? 1 : -1, 0, 0);
    const n = (s: string) => `${side}${s}` as VRMHumanBoneName;

    const upperArm = this.restBone(n("UpperArm"), [n("LowerArm")], outward);
    const lowerArm = this.restBone(n("LowerArm"), [n("Hand")], outward);
    const pS = this.pos(n("UpperArm"));
    const pE = this.pos(n("LowerArm"));
    const pW = this.pos(n("Hand"));
    const upperLen = pS && pE ? pS.distanceTo(pE) : 0;
    const lowerLen = pE && pW ? pE.distanceTo(pW) : 0;
    const hand = this.restBone(n("Hand"), [n("MiddleProximal"), n("IndexProximal")], lowerArm?.dir ?? outward);
    const handDir = hand?.dir ?? outward;

    const fingers = FINGERS.map((f) => {
      const segs = f === "thumb" ? THUMB_SEGMENTS : FINGER_SEGMENTS;
      const names = segs.map((s) => n(`${capitalize(f)}${s}`));
      let prevDir = handDir;
      return names.map((name, i) => {
        const bone = this.restBone(name, names.slice(i + 1), prevDir);
        if (bone) prevDir = bone.dir;
        return bone;
      });
    });

    const normal = new THREE.Vector3(0, -1, 0);
    const sideAxis = new THREE.Vector3().crossVectors(handDir, normal).normalize();
    return { upperArm, lowerArm, upperLen, lowerLen, hand, fingers, normal, side: sideAxis };
  }

  /**
   * @param avatarSide 動かすアバターの手
   * @param mirror true なら Leap データを左右反転して使う（呼び出し側で左右の手も入れ替えておく）
   * @returns ボーン名 → ローカル回転（正規化ボーン空間）
   */
  solve(hand: LeapHand, avatarSide: Side, mirror: boolean, ctx: ArmContext) {
    const rest = this.rest[avatarSide];
    const out = new Map<VRMHumanBoneName, THREE.Quaternion>();

    // Leap デスクトップ座標（X 右・Y 上・Z ユーザー側）→ アバターのワールド座標（アバターは +Z を向く）
    // 非ミラー：ユーザーの右 = アバターの右（-X）、ユーザーの前方 = アバターの前方（+Z）→ (-x, y, -z)
    // ミラー：X をさらに反転 → (x, y, -z)
    const sx = mirror ? 1 : -1;
    const frameQ = new THREE.Quaternion();
    if (ctx.bodyRelative) {
      const chest = this.chestNode();
      if (chest) frameQ.copy(chest.getWorldQuaternion(new THREE.Quaternion()).multiply(this.restChestQ.clone().invert()));
    }
    const T = (a: number[]) => new THREE.Vector3(sx * a[0], a[1], -a[2]).applyQuaternion(frameQ);

    const palmDir = T(hand.palm.direction).normalize();
    const palmNormal = T(hand.palm.normal).normalize();
    const palmSide = new THREE.Vector3().crossVectors(palmDir, palmNormal).normalize();

    // 前腕の向き（肘 → 手首）。IK するときは下で上書きする
    let armDir = T(hand.arm.wrist).sub(T(hand.arm.elbow));
    let parentWorld = ctx.upperArmWorldQ.clone();

    // 上腕：肩 → 手首の 2 ボーン IK。肘の曲がる向きは Leap の肘の位置に合わせる
    if (ctx.ik && rest.upperArm && rest.lowerArm && rest.upperLen > 0 && rest.lowerLen > 0) {
      const ik = this.solveArm(hand, rest, ctx.ik, T, palmNormal, avatarSide, frameQ);
      if (ik) {
        out.set(rest.upperArm.name, ctx.ik.shoulderWorldQ.clone().invert().multiply(ik.upperWorld));
        parentWorld = ik.upperWorld;
        armDir = ik.lowerDir;
      }
    }

    // 前腕：ひねりは手のひらの向きに合わせる
    if (rest.lowerArm && armDir.lengthSq() > 1e-8) {
      const w = alignRotation(rest.lowerArm.dir, rest.normal, armDir, palmNormal).multiply(rest.lowerArm.worldQ);
      out.set(rest.lowerArm.name, parentWorld.clone().invert().multiply(w));
      parentWorld = w;
    }

    // 手首
    let handWorld = parentWorld;
    if (rest.hand) {
      handWorld = alignRotation(rest.hand.dir, rest.normal, palmDir, palmNormal).multiply(rest.hand.worldQ);
      out.set(rest.hand.name, parentWorld.clone().invert().multiply(handWorld));
    }

    // 指：Leap の 5 点のうち 2〜5 点目の区間が VRM の 3 関節に対応（親指の Leap metacarpal は長さ 0）
    hand.fingers.forEach((pts, f) => {
      // 指の曲げは「親指側⇔小指側の軸」回りなので、その軸をひねりの基準にする。
      // 親指は向きがその軸と平行になりやすいので手のひらの法線を基準にする
      const refRest = f === 0 ? rest.normal : rest.side;
      const refNow = f === 0 ? palmNormal : palmSide;
      let parent = handWorld;
      for (let i = 0; i < 3; i++) {
        const bone = rest.fingers[f]?.[i];
        const seg = T(pts[i + 2]).sub(T(pts[i + 1]));
        if (!bone || seg.lengthSq() < 1e-4) continue;
        const w = alignRotation(bone.dir, refRest, seg, refNow).multiply(bone.worldQ);
        out.set(bone.name, parent.clone().invert().multiply(w));
        parent = w;
      }
    });

    return out;
  }

  /**
   * 2 ボーン IK。本人の「肩 → 手首」をアバターの腕の長さに縮尺して手首の目標位置とし、
   * 余弦定理で肘の位置を決める。肘の曲がる向き（ポール）は Leap の肘の位置から取る
   */
  private solveArm(
    hand: LeapHand,
    rest: RestHand,
    ik: NonNullable<ArmContext["ik"]>,
    T: (a: number[]) => THREE.Vector3,
    palmNormal: THREE.Vector3,
    avatarSide: Side,
    frameQ: THREE.Quaternion,
  ) {
    const a = rest.upperLen;
    const b = rest.lowerLen;
    const scale = (a + b) / ik.userArmLength;
    const shoulder = T(ik.shoulderLeap);
    const wrist = T(hand.arm.wrist).sub(shoulder).multiplyScalar(scale);
    const elbowHint = T(hand.arm.elbow).sub(shoulder).multiplyScalar(scale);

    const dist = wrist.length();
    if (dist < 1e-6) return undefined;
    const u = wrist.clone().divideScalar(dist);
    const d = Math.min(Math.max(dist, Math.abs(a - b) + 1e-4), (a + b) * 0.9995);
    const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
    const sinA = Math.sqrt(1 - cosA * cosA);

    // ポール：肘のヒントを「肩 → 手首」に垂直な成分にする。取れなければ下・後ろ寄り
    const pole = elbowHint.addScaledVector(u, -elbowHint.dot(u));
    if (pole.lengthSq() < (0.05 * a) ** 2) {
      pole.set(0, -1, -0.3);
      pole.addScaledVector(u, -pole.dot(u));
    }
    pole.normalize();

    // 肘の開きやすさ：ポールを「体の外側」または「真下（脇を締める）」へ寄せる
    const bias = (ik.elbowOut - 0.5) * 2;
    if (Math.abs(bias) > 1e-3) {
      const toward = (bias > 0 ? _a.set(avatarSide === "left" ? 1 : -1, 0, 0) : _a.set(0, -1, 0)).applyQuaternion(frameQ);
      toward.addScaledVector(u, -toward.dot(u));
      if (toward.lengthSq() > 1e-6) {
        pole.lerp(toward.normalize(), Math.abs(bias) * 0.85);
        if (pole.lengthSq() < 1e-6) pole.copy(toward);
        pole.normalize();
      }
    }

    const elbow = u.clone().multiplyScalar(a * cosA).addScaledVector(pole, a * sinA);
    const lowerDir = u.clone().multiplyScalar(d).sub(elbow);

    // 上腕のひねり：肘の曲がる向き（前腕が向かう方向）を T ポーズの前方に合わせる。
    // 腕が伸びきって曲がる向きが決まらないときは、前腕（手のひらの向き）に合わせる
    const bend = lowerDir.clone().addScaledVector(elbow, -lowerDir.dot(elbow) / elbow.lengthSq());
    const lowerRot = alignRotation(rest.lowerArm!.dir, rest.normal, lowerDir, palmNormal);
    const fallback = FORWARD.clone().applyQuaternion(lowerRot);
    const w = clamp01(bend.length() / (0.35 * b));
    const ref = fallback.lerp(bend.normalize(), w);
    if (ref.lengthSq() < 1e-8) ref.copy(fallback);

    const upperWorld = alignRotation(rest.upperArm!.dir, FORWARD, elbow, ref).multiply(rest.upperArm!.worldQ);
    return { upperWorld, lowerDir };
  }

  /** 手を見失ったときの、軽く指を曲げた自然な形 */
  relaxed(side: Side): Map<VRMHumanBoneName, THREE.Quaternion> {
    const out = new Map<VRMHumanBoneName, THREE.Quaternion>();
    // 指先を下（-Y）へ曲げる回転：左手（+X 向き）は Z 回りに負、右手は正
    const sign = side === "left" ? -1 : 1;
    for (const name of handBones(side)) {
      if (name.endsWith("LowerArm") || name.endsWith("Hand")) continue;
      const angle = name.includes("Thumb") ? 0 : (name.endsWith("Proximal") ? 12 : 18) * (Math.PI / 180);
      out.set(name, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sign * angle));
    }
    out.set(`${side}Hand`, new THREE.Quaternion());
    return out;
  }
}
