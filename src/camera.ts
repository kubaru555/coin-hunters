export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
export function followAngle(from: number, to: number, dt: number, sharpness = 12) {
  return from + angleDelta(from, to) * (1 - Math.exp(-sharpness * dt));
}

/** Heading is intentionally separate from the camera's orbit angle. */
export class CharacterHeading {
  yaw = Math.PI;
  update(cameraYaw: number, x: number, forward: number, aiming: boolean, dt: number) {
    if (aiming) this.yaw = followAngle(this.yaw, cameraYaw, dt, 22);
    else if (Math.hypot(x, forward) > .05) {
      this.yaw = followAngle(this.yaw, cameraYaw + Math.atan2(x, forward), dt);
    }
    return this.yaw;
  }
}
