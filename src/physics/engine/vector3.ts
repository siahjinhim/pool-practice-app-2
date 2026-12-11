/** The few vector operations the engine needs. Methods change and return the vector itself. */
export class Vector3 {
  x: number
  y: number
  z: number

  constructor(x = 0, y = 0, z = 0) {
    this.x = x
    this.y = y
    this.z = z
  }

  set(x: number, y: number, z: number): this {
    this.x = x
    this.y = y
    this.z = z
    return this
  }

  copy(v: Vector3): this {
    return this.set(v.x, v.y, v.z)
  }

  clone(): Vector3 {
    return new Vector3(this.x, this.y, this.z)
  }

  sub(v: Vector3): this {
    return this.set(this.x - v.x, this.y - v.y, this.z - v.z)
  }

  addScaledVector(v: Vector3, s: number): this {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s)
  }

  multiplyScalar(s: number): this {
    return this.set(this.x * s, this.y * s, this.z * s)
  }

  dot(v: Vector3): number {
    return this.x * v.x + this.y * v.y + this.z * v.z
  }

  crossVectors(a: Vector3, b: Vector3): this {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
  }

  lengthSq(): number {
    return this.dot(this)
  }

  length(): number {
    return Math.sqrt(this.lengthSq())
  }
}
