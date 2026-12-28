import * as THREE from "three";

/**
 * One Euro Filter（Casiez et al. 2012）
 * 動きが遅いときは強く平滑化して細かい揺れを消し、速いときは遅延を減らして追従する。
 *  - minCutoff: 小さいほど静止時が滑らか（揺れが減る代わりに遅れが増える）
 *  - beta: 大きいほど速い動きへの追従が良くなる
 */
export interface FilterParams {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuroFilter {
  private x?: number;
  private dx = 0;
  private t = 0;

  constructor(private readonly params: FilterParams) {}

  /** @param t 秒 */
  filter(value: number, t: number): number {
    if (this.x === undefined) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = t - this.t;
    if (dt <= 0) return this.x;
    this.t = t;

    const { minCutoff, beta, dCutoff } = this.params;
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(dCutoff, dt) * (rawDx - this.dx);
    const cutoff = minCutoff + beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }

  reset() {
    this.x = undefined;
    this.dx = 0;
  }
}

/** クォータニオン用：4 成分それぞれに One Euro をかけて正規化する */
export class QuaternionFilter {
  private readonly f: OneEuroFilter[];
  private readonly prev = new THREE.Quaternion();
  private hasPrev = false;

  constructor(params: FilterParams) {
    this.f = [0, 1, 2, 3].map(() => new OneEuroFilter(params));
  }

  /** q を上書きして返す */
  filter(q: THREE.Quaternion, t: number): THREE.Quaternion {
    // q と -q は同じ回転。直前の値と同じ半球にそろえて成分の飛びを防ぐ
    if (this.hasPrev && this.prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    q.set(
      this.f[0].filter(q.x, t),
      this.f[1].filter(q.y, t),
      this.f[2].filter(q.z, t),
      this.f[3].filter(q.w, t),
    ).normalize();
    this.prev.copy(q);
    this.hasPrev = true;
    return q;
  }

  reset() {
    this.f.forEach((f) => f.reset());
    this.hasPrev = false;
  }
}
