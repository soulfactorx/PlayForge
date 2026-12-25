/** codixel(MIT) 중 PlayForge가 쓰는 부분의 타입 */
export type RGB = [number, number, number];
export type Color = number | RGB;
export interface PBuf {
  w: number;
  h: number;
  ox: number;
  oy: number;
  px: Uint32Array;
  clear(c?: Color): void;
  get(x: number, y: number): number;
  pset(x: number, y: number, c: Color): void;
  rect(x0: number, y0: number, x1: number, y1: number, c: Color): void;
}
type O = Record<string, unknown>;
declare const P: {
  Buf: new (w: number, h: number) => PBuf;
  Gem: new (o: O) => { render(phi: number): PBuf; frames(n: number): PBuf[] };
  clamp(v: number, a?: number, b?: number): number;
  hash(a: number, b: number, s?: number): number;
  fbm(x: number, y: number, oct?: number, s?: number): number;
  rng(seed: number): () => number;
  col(c: Color): number;
  mix(a: RGB, b: RGB, u: number): RGB;
  unpack(c: number): RGB;
  bt(x: number, y: number): number;
  ditherIndex(v: number, n: number, x: number, y: number, width?: number): number;
  band(v: number, n: number, x: number, y: number, strip?: number): number;
  toHsl(c: Color): [number, number, number];
  hueRamp(n: number, opt?: O): number[];
  rockHeight(o?: O): (x: number, y: number) => number;
  surface(buf: PBuf, o: O): void;
  sky(buf: PBuf, o: O): void;
  clouds(buf: PBuf, o: O): void;
  tree(buf: PBuf, o: O): void;
  branchTree(buf: PBuf, o: O): void;
  conifer(buf: PBuf, o: O): void;
  foliage(buf: PBuf, clumps: { x: number; y: number; r: number; z: number }[], o: O): void;
  grass(buf: PBuf, o: O): void;
  selout(buf: PBuf, lit: Color, shade: Color, opt?: O): PBuf;
  cleanup(buf: PBuf, opt?: O): PBuf;
  gif(frames: PBuf[], opt?: { scale?: number; delay?: number | number[]; loop?: number }): Uint8Array;
};
export default P;
