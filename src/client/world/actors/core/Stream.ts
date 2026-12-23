import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Mesh,
} from "three";

/** Instances of one geometry, `width` vec4s each, named iA, iB, iC... */
export class Stream {
  readonly mesh: Mesh<InstancedBufferGeometry, Material>;
  data: Float32Array;
  count = 0;
  readonly stride: number;
  protected capacity: number;
  protected buffer!: InstancedInterleavedBuffer;
  private readonly geometry = new InstancedBufferGeometry();

  constructor(base: BufferGeometry, material: Material, private readonly width: number, capacity: number, private readonly limit = 8192) {
    this.stride = width * 4;
    this.capacity = capacity;
    this.data = new Float32Array(capacity * this.stride);
    this.geometry.index = base.index;
    for (const name of Object.keys(base.attributes)) this.geometry.setAttribute(name, base.attributes[name]);
    this.bind();
    this.geometry.instanceCount = 0;
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  /** Draws just this stretch of the index. */
  only(from: number, count: number): this {
    this.geometry.setDrawRange(from, count);
    return this;
  }

  private bind(): void {
    // three remembers how many instances the first buffer had room for.
    delete (this.geometry as { _maxInstanceCount?: number })._maxInstanceCount;
    this.buffer = new InstancedInterleavedBuffer(this.data, this.stride);
    this.buffer.setUsage(DynamicDrawUsage);
    for (let i = 0; i < this.width; i++)
      this.geometry.setAttribute(`i${"ABCDEFGH"[i]}`, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
  }

  protected grow(): boolean {
    if (this.capacity >= this.limit) return false;
    this.capacity = Math.min(this.limit, this.capacity * 2);
    const data = new Float32Array(this.capacity * this.stride);
    data.set(this.data);
    this.data = data;
    // Not disposed: that would also free the model's own buffers, which others draw.
    this.bind();
    return true;
  }

  begin(): void {
    this.count = 0;
  }

  /** Offset of a new instance in `data`, or -1 when full. */
  push(): number {
    if (this.count >= this.capacity && !this.grow()) return -1;
    return this.count++ * this.stride;
  }

  /** Sends what was pushed since `begin`. */
  end(): void {
    this.buffer.clearUpdateRanges();
    this.show(0, this.count);
  }

  protected show(from: number, to: number): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (to <= from) return;
    // Ranges add up until a frame is drawn.
    if (this.buffer.updateRanges.length > 24) {
      this.buffer.clearUpdateRanges();
      from = 0;
      to = this.count;
    }
    this.buffer.addUpdateRange(from * this.stride, (to - from) * this.stride);
    this.buffer.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
  }
}

/** Instances that live on the GPU by themselves until their time is up. */
export class Pool extends Stream {
  private readonly ends: Float64Array;
  private low = Infinity;
  private high = 0;

  constructor(base: BufferGeometry, material: Material, width: number, capacity: number) {
    super(base, material, width, capacity, capacity);
    this.ends = new Float64Array(capacity);
  }

  /** Offset of a new instance that is gone at `end`, or -1 when full. */
  spawn(end: number): number {
    if (this.count >= this.capacity) return -1;
    const i = this.count++;
    this.ends[i] = end;
    this.touch(i);
    return i * this.stride;
  }

  get room(): number {
    return this.capacity - this.count;
  }

  private touch(i: number): void {
    if (i < this.low) this.low = i;
    if (i + 1 > this.high) this.high = i + 1;
  }

  /** Drops what has ended and uploads what changed. */
  sweep(time: number): void {
    const { stride, ends, data } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      if (ends[i] > time) continue;
      const last = --this.count;
      if (i === last) continue;
      ends[i] = ends[last];
      data.copyWithin(i * stride, last * stride, (last + 1) * stride);
      this.touch(i);
    }
    this.show(this.low, Math.min(this.high, this.count));
    this.low = Infinity;
    this.high = 0;
  }
}
