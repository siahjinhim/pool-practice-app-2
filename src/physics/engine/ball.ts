import type { BallId } from "../../table/layout"
import { I, m } from "./constants"
import { Vector3 } from "./vector3"

export type BallState = "stationary" | "sliding" | "rolling" | "pocketed"

export class Ball {
  readonly id: BallId
  readonly pos: Vector3
  readonly vel = new Vector3()
  /** Spin as an angular velocity. z is side spin. */
  readonly rvel = new Vector3()
  state: BallState = "stationary"

  constructor(id: BallId, x: number, y: number) {
    this.id = id
    this.pos = new Vector3(x, y, 0)
  }

  get moving(): boolean {
    return this.state === "sliding" || this.state === "rolling"
  }

  get energy(): number {
    return 0.5 * m * this.vel.lengthSq() + 0.5 * I * this.rvel.lengthSq()
  }
}
