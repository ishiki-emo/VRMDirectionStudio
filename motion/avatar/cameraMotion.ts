import { Euler, Quaternion } from "three";

// Temporary offset from the saved calibration. Never learn a large turn
// or integrate the time spent waiting for a lost tracker.
export class AutoCenter {
  private correction = new Quaternion();
  private anchor = new Quaternion();
  private since = 0;
  private last = -Infinity;

  constructor(private readonly fraction = 1) {}

  reset() {
    this.correction.identity();
    this.last = -Infinity;
  }

  apply(relative: Quaternion, time: number, seconds = 0) {
    if (!(seconds > 0)) {
      this.reset();
      return relative;
    }
    const dt = time - this.last;
    const unit = this.fraction * Math.PI / 180;
    if (!Number.isFinite(relative.lengthSq()) || relative.lengthSq() < 1e-8) return relative;
    relative.normalize();
    const angle = 2 * Math.acos(Math.min(1, Math.abs(relative.w)));
    if (dt <= 0 || dt > .3 || angle > 12 * unit || this.anchor.angleTo(relative) > 3 * unit) {
      this.anchor.copy(relative);
      this.since = time;
    } else if (time - this.since >= .65) {
      this.correction.slerp(relative, 1 - Math.exp(-dt / seconds));
    }
    this.last = time;
    return this.correction.clone().invert().multiply(relative);
  }
}

export interface Lean { yaw: number; roll: number }
export interface TorsoAngles { hips: Lean; upper: Lean }

const soft = (value: number, linear: number, range: number) => {
  const over = Math.abs(value) - linear;
  return over <= 0 ? value : Math.sign(value) * (linear + range * Math.tanh(over / range));
};

// Shoulder/hip measurements in degrees. A webcam usually cannot see the hips,
// so the shoulders lead and visible hips only contribute by their confidence.
// Turning also shows up as a false side lean (depth error and camera height),
// so the lean fades while the body is turned.
export function torsoAngles(shoulders: Lean, hips?: Lean, confidence = 0): TorsoAngles {
  const w = hips ? Math.min(1, Math.max(0, confidence)) : 0;
  const pelvis = (k: keyof Lean) => shoulders[k] * .2 * (1 - w) + (hips?.[k] ?? 0) * .4 * w;
  const raw = { yaw: pelvis("yaw") + shoulders.yaw * .7, roll: pelvis("roll") + shoulders.roll * .7 };
  const yaw = soft(raw.yaw, 12, 12);
  const roll = soft(raw.roll, 10, 8) / (1 + (raw.yaw / 18) ** 2);
  const scale = (from: number, to: number) => Math.abs(from) < 1e-6 ? 0 : to / from;
  const ky = scale(raw.yaw, yaw), kr = scale(raw.roll, roll);
  // Cap the pelvis on its own: it moves the whole body and the leg IK height.
  const hip = { yaw: soft(pelvis("yaw") * ky, 5, 4), roll: soft(pelvis("roll") * kr, 3, 2) };
  const rest = (total: number, part: number) => soft(total - part, 12, 12);
  return { hips: hip, upper: { yaw: rest(yaw, hip.yaw), roll: rest(roll, hip.roll) } };
}

// Critically damped follower with a speed limit. Velocity is continuous across
// new samples, tracking loss and recovery, so the torso never starts abruptly.
export class TorsoMotion {
  private target = [0, 0, 0, 0];
  private value = [0, 0, 0, 0];
  private speed = [0, 0, 0, 0];

  aim({ hips, upper }: TorsoAngles) {
    const next = [hips.yaw, hips.roll, upper.yaw, upper.roll];
    if (next.every(Number.isFinite)) this.target = next;
  }

  update(dt: number, strength: number, lost: boolean): TorsoAngles {
    const rate = lost ? 2.5 : 12 - 7 * Math.min(1, Math.max(0, strength));
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let n = 0; n < steps; n++) for (let i = 0; i < 4; i++) {
      const error = (lost ? 0 : this.target[i]) - this.value[i];
      const limit = i < 2 ? 15 : 45;
      const v = (this.speed[i] + rate * rate * h * error) / (1 + rate * h) ** 2;
      this.speed[i] = Math.min(limit, Math.max(-limit, v));
      this.value[i] += this.speed[i] * h;
    }
    const [a, b, c, d] = this.value;
    return { hips: { yaw: a, roll: b }, upper: { yaw: c, roll: d } };
  }
}

const DEG = Math.PI / 180;
const angles = new Euler(0, 0, 0, "YXZ");
export const readLean = (q: Quaternion, share: number): Lean => {
  angles.setFromQuaternion(q, "YXZ");
  return { yaw: angles.y / share / DEG, roll: angles.z / share / DEG };
};
export const writeLean = (q: Quaternion, { yaw, roll }: Lean, share = 1) =>
  q.setFromEuler(angles.set(0, yaw * share * DEG, roll * share * DEG, "YXZ"));

// Recorded takes keep their raw rotations. Rebuild hips/spine/chest with the
// same rules, smoothed in both directions so the motion does not lag the voice.
export function steadyTake(frames: number[][], at = 1): Quaternion[][] {
  const q = new Quaternion(), r = new Quaternion();
  const raw = frames.map(f => {
    q.fromArray(f, at + 4).multiply(r.fromArray(f, at + 8)).normalize();
    const { hips, upper } = torsoAngles(readLean(q, .7));
    return [hips.yaw, hips.roll, upper.yaw, upper.roll];
  });
  const sigma = .16, reach = 3 * sigma;
  let from = 0;
  return frames.map((f, i) => {
    while (frames[from][0] < f[0] - reach) from++;
    const sum = [0, 0, 0, 0];
    let total = 0;
    for (let j = from; j < frames.length && frames[j][0] <= f[0] + reach; j++) {
      // Weight by the covered time: live recordings are not evenly spaced.
      const span = (frames[Math.min(j + 1, frames.length - 1)][0] - frames[Math.max(j - 1, 0)][0]) || 1;
      const w = span * Math.exp(-.5 * ((frames[j][0] - f[0]) / sigma) ** 2);
      total += w;
      for (let k = 0; k < 4; k++) sum[k] += raw[j][k] * w;
    }
    const [a, b, c, d] = sum.map(v => v / total);
    const upper = { yaw: c, roll: d };
    return [writeLean(new Quaternion(), { yaw: a, roll: b }),
      writeLean(new Quaternion(), upper, .45 / .7), writeLean(new Quaternion(), upper, .25 / .7)];
  });
}

// Per-camera-bone state. Reject one implausible detection before it enters
// the adaptive filter (a spike would also raise the filter's cutoff).
export class CameraMotion {
  private raw = new Quaternion();
  private time = -Infinity;
  private suspect = false;
  private stage?: Quaternion;

  constructor(private readonly fraction: number) {}

  reset() {
    this.time = -Infinity;
    this.suspect = false;
    this.stage = undefined;
  }

  accept(q: Quaternion, t: number, strength: number) {
    if (!Number.isFinite(q.lengthSq()) || q.lengthSq() < 1e-8 || t <= this.time) return false;
    const dt = t - this.time;
    // Account for rotation distributed over the neck/head or torso.
    const limit = this.fraction * (6 + Math.min(dt, .12) * 240) * Math.PI / 180;
    const jump = strength > 0 && dt < .25 && this.raw.angleTo(q) > limit;
    if (jump && !this.suspect) {
      this.suspect = true;
      return false;
    }
    this.suspect = false;
    this.time = t;
    this.raw.copy(q);
    return true;
  }

  // A second low-pass stage maintains motion between camera samples.
  // Split its step around the original follower to approximate the midpoint.
  follow(cur: Quaternion, target: Quaternion, dt: number, rate: number, strength: number) {
    if (!strength) {
      this.stage = undefined;
      cur.slerp(target, 1 - Math.exp(-dt * rate));
      return;
    }
    const stage = this.stage ??= cur.clone();
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const half = 1 - Math.exp(-h / (.12 * strength));
    const gain = 1 - Math.exp(-h * rate);
    for (let i = 0; i < steps; i++) {
      stage.slerp(target, half);
      cur.slerp(stage, gain);
      stage.slerp(target, half);
    }
  }
}
