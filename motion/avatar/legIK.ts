import * as THREE from "three";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import { alignRotation } from "./handRig";
import type { Side } from "./handRig";

interface RestLeg {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  foot: THREE.Object3D;
  upperLen: number;
  lowerLen: number;
  /** T ポーズでの太もも・すねの向き（ワールド） */
  upperDir: THREE.Vector3;
  lowerDir: THREE.Vector3;
  upperQ: THREE.Quaternion;
  lowerQ: THREE.Quaternion;
  footQ: THREE.Quaternion;
  /** 足首を置く位置（ワールド）。T ポーズの位置 */
  anklePos: THREE.Vector3;
}

/** 膝が曲がる向き＝アバターの前方（T ポーズで +Z を向く） */
const FORWARD = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

/**
 * 足首を T ポーズの位置（床の上）に固定する脚の 2 ボーン IK。
 * 腰が回っても足は床に付いたまま動かず、膝で吸収する。
 */
export class LegIK {
  private readonly legs: Partial<Record<Side, RestLeg>> = {};
  private readonly hips?: THREE.Object3D;
  private readonly hipsRestPos = new THREE.Vector3();
  /** T ポーズでの腰のワールド回転（VRM0 はシーンごと 180° 回っているので、その分を差し引くのに使う） */
  private readonly hipsRestQ = new THREE.Quaternion();

  /** VRM を読み込んだ直後（T ポーズのまま）に作ること */
  constructor(vrm: VRM) {
    vrm.scene.updateMatrixWorld(true);
    const node = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n) ?? undefined;
    this.hips = node("hips");
    this.hipsRestPos.copy(this.hips?.position ?? _v.set(0, 0, 0));
    this.hips?.getWorldQuaternion(this.hipsRestQ);
    for (const side of ["left", "right"] as const) {
      const upper = node(`${side}UpperLeg`);
      const lower = node(`${side}LowerLeg`);
      const foot = node(`${side}Foot`);
      if (!upper || !lower || !foot) continue;
      const p0 = upper.getWorldPosition(new THREE.Vector3());
      const p1 = lower.getWorldPosition(new THREE.Vector3());
      const p2 = foot.getWorldPosition(new THREE.Vector3());
      const upperLen = p0.distanceTo(p1);
      const lowerLen = p1.distanceTo(p2);
      if (upperLen < 1e-4 || lowerLen < 1e-4) continue;
      this.legs[side] = {
        upper,
        lower,
        foot,
        upperLen,
        lowerLen,
        upperDir: p1.clone().sub(p0).normalize(),
        lowerDir: p2.clone().sub(p1).normalize(),
        upperQ: upper.getWorldQuaternion(new THREE.Quaternion()),
        lowerQ: lower.getWorldQuaternion(new THREE.Quaternion()),
        footQ: foot.getWorldQuaternion(new THREE.Quaternion()),
        anklePos: p2,
      };
    }
  }

  /**
   * 腰・背骨の回転を反映した後、vrm.update() の前に呼ぶ
   * @param weight 0..1（切り替え時になめらかに効かせる用）
   */
  apply(weight: number) {
    if (!this.hips) return;
    // 毎回基準位置から解く。左右のうち遠い足にも届く高さまで腰を下げる。
    this.hips.position.copy(this.hipsRestPos);
    if (weight <= 0) return;
    let drop = 0;
    for (const leg of Object.values(this.legs)) {
      if (!leg) continue;
      const offset = leg.upper.getWorldPosition(_v).sub(leg.anklePos);
      const reach = (leg.upperLen + leg.lowerLen) * 0.9998;
      const vertical = Math.sqrt(Math.max(0, reach * reach - offset.x ** 2 - offset.z ** 2));
      drop = Math.max(drop, offset.y - vertical);
    }
    const hipWorld = this.hips.getWorldPosition(_v);
    hipWorld.y -= drop * weight;
    this.hips.position.copy(this.hips.parent!.worldToLocal(hipWorld));
    // T ポーズからの腰の回転（ワールド）
    const hipsQ = this.hips.getWorldQuaternion(new THREE.Quaternion()).multiply(this.hipsRestQ.clone().invert());

    for (const leg of Object.values(this.legs)) {
      if (!leg) continue;
      leg.upper.updateWorldMatrix(true, false);
      const root = leg.upper.getWorldPosition(new THREE.Vector3());
      const toTarget = leg.anklePos.clone().sub(root);
      const dist = toTarget.length();
      if (dist < 1e-6) continue;
      const u = toTarget.divideScalar(dist);
      const a = leg.upperLen;
      const b = leg.lowerLen;
      const d = Math.min(Math.max(dist, Math.abs(a - b) + 1e-4), (a + b) * 0.9999);
      const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
      const sinA = Math.sqrt(1 - cosA * cosA);

      // 膝は体の前（腰の向きの前方）へ出す
      const pole = FORWARD.clone().applyQuaternion(hipsQ);
      pole.addScaledVector(u, -pole.dot(u));
      if (pole.lengthSq() < 1e-8) pole.copy(FORWARD);
      pole.normalize();

      const knee = u.clone().multiplyScalar(a * cosA).addScaledVector(pole, a * sinA);
      const shin = u.clone().multiplyScalar(d).sub(knee);

      const upperW = alignRotation(leg.upperDir, FORWARD, knee, pole).multiply(leg.upperQ);
      const lowerW = alignRotation(leg.lowerDir, FORWARD, shin, pole).multiply(leg.lowerQ);
      const parentQ = leg.upper.parent!.getWorldQuaternion(_q);

      const upperLocal = parentQ.clone().invert().multiply(upperW);
      const lowerLocal = upperW.clone().invert().multiply(lowerW);
      // 足の裏は床と平行・正面向きのまま
      const footLocal = lowerW.clone().invert().multiply(leg.footQ);

      leg.upper.quaternion.slerp(upperLocal, weight);
      leg.lower.quaternion.slerp(lowerLocal, weight);
      leg.foot.quaternion.slerp(footLocal, weight);
    }
  }

  /** IK を切ったときに脚を T ポーズへ戻す */
  reset() {
    this.hips?.position.copy(this.hipsRestPos);
    for (const leg of Object.values(this.legs)) {
      if (!leg) continue;
      leg.upper.quaternion.identity();
      leg.lower.quaternion.identity();
      leg.foot.quaternion.identity();
    }
  }
}
