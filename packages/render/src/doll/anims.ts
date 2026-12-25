/**
 * 동작 = 부위를 옮기고 돌리는 규칙. 파츠와 무관하게 정의되므로 어떤 조합에도 그대로 쓰인다.
 *
 * 앞(front) 자세는 앞모습 기준이고 뒷모습은 좌우를 뒤집어 쓴다. 옆(side) 자세는 왼쪽을 보는 모습 기준.
 * 각도는 도(°). 팔 aM·aO: 앞모습은 바깥쪽으로 들어 올리는 각, 옆모습은 앞으로 휘두르는 각 (음수 = 뒤로).
 * 무기 w: 화면에서 위쪽이 0, 시계 방향이 + (옆모습에서 −90 = 앞쪽 수평). 생략하면 팔을 따라간다.
 *
 * 도트 애니메이션 원칙: 프레임 수보다 타이밍. 준비 동작과 마무리 자세는 hold로 조금 더 오래 보여 주고,
 * 걷기는 6프레임, 가만히 있어도 숨쉬기·눈 깜빡임으로 살아 있게 한다.
 */

export type Fx = 'swoosh' | 'stab' | 'arrow' | 'spark' | 'spark2' | 'hit' | 'dust' | 'heart' | 'tear' | 'anger';

export interface Pose {
  /** 몸 전체 이동 (점프·넉백) */
  dx?: number;
  dy?: number;
  /** 윗몸(몸통·머리·팔)만 위아래 (숨쉬기·걸음 들썩임) */
  bob?: number;
  /** 몸통 기울기 (옆모습: 음수 = 앞으로 숙임) */
  tilt?: number;
  /** 머리 이동·기울기 */
  hx?: number;
  hy?: number;
  hr?: number;
  /** 팔 각도 (무기 손 / 반대 손) */
  aM?: number;
  aO?: number;
  /** 팔 위아래 (앞모습 걷기 팔 흔들기) */
  mDy?: number;
  oDy?: number;
  /** 다리 앞뒤 각도 (옆모습) */
  lM?: number;
  lO?: number;
  /** 다리 들기 (위로 몇 칸) */
  uM?: number;
  uO?: number;
  /** 무기 각도 */
  w?: number;
  /** 꼬리 흔들기 (도), 날개·망토 들썩임 */
  tail?: number;
  wing?: number;
  fx?: Fx;
  /** 쓰러져 누움 */
  lie?: boolean;
  /** 맞아서 하얗게 번쩍 */
  flash?: boolean;
  /** 눈 감기 (깜빡임) */
  blink?: boolean;
  /** 이 프레임을 기본 길이의 몇 배로 보여줄지 (자세에 무게 주기) */
  hold?: number;
}

export interface AnimDef {
  label: string;
  /** 프레임당 ms */
  ms: number;
  /** 반복 여부 (쓰러짐 등은 한 번) */
  loop: boolean;
  front: Pose[];
  side: Pose[];
  /** 무기·보조 손 물건을 내려놓는 동작 (먹기·박수 등) */
  emptyHands?: boolean;
}

const same = (ps: Pose[]) => ({ front: ps, side: ps });

export const DOLL_ANIMS = {
  idle: {
    label: '대기', ms: 240, loop: true,
    ...same([{ hold: 2.5 }, { bob: 1, tail: 8, wing: 1, hold: 2.5 }, { hold: 2 }, { blink: true, hold: 0.5 }]),
  },
  walk: {
    label: '걷기', ms: 110, loop: true,
    // 디딤 → 내려앉음 → 지나감 (반대 발로 한 번 더)
    front: [
      { mDy: 1, oDy: -1 },
      { bob: 1, mDy: 1, oDy: -1, tail: 4 },
      { bob: -1, uO: 2, tail: 8, wing: 1 },
      { mDy: -1, oDy: 1, tail: 16 },
      { bob: 1, mDy: -1, oDy: 1, tail: 12 },
      { bob: -1, uM: 2, tail: 8, wing: 1 },
    ],
    side: [
      { lM: 24, lO: -24, aM: -24, aO: 24 },
      { bob: 1, lM: 14, lO: -14, aM: -14, aO: 14, tail: 4 },
      { bob: -1, lM: 0, lO: 2, uO: 1, aM: 0, aO: 0, tail: 8, wing: 1 },
      { lM: -24, lO: 24, aM: 24, aO: -24, tail: 16 },
      { bob: 1, lM: -14, lO: 14, aM: 14, aO: -14, tail: 12 },
      { bob: -1, lM: 2, lO: 0, uM: 1, aM: 0, aO: 0, tail: 8, wing: 1 },
    ],
  },
  run: {
    label: '달리기', ms: 100, loop: true,
    front: [
      { mDy: 2, oDy: -2, uO: 1, bob: -1 },
      { dy: -1, bob: -1, uO: 3, wing: 2, tail: 12 },
      { mDy: -2, oDy: 2, uM: 1, bob: -1, tail: 20 },
      { dy: -1, bob: -1, uM: 3, wing: 2, tail: 12 },
    ],
    side: [
      { lM: 40, lO: -40, aM: -55, aO: 55, tilt: -8 },
      { dy: -2, lM: 10, lO: -15, uO: 2, aM: -10, aO: 10, tilt: -8, wing: 2, tail: 12 },
      { lM: -40, lO: 40, aM: 55, aO: -55, tilt: -8, tail: 20 },
      { dy: -2, lM: -15, lO: 10, uM: 2, aM: 10, aO: -10, tilt: -8, wing: 2, tail: 12 },
    ],
  },
  jump: {
    label: '점프', ms: 130, loop: true,
    front: [
      { bob: 2, aM: 20, aO: 20, fx: 'dust' },
      { dy: -4, aM: 120, aO: 120, uM: 1, uO: 1, wing: 2 },
      { dy: -6, aM: 150, aO: 150, uM: 2, uO: 2, wing: -1, hold: 1.8 },
      { bob: 1, aM: 30, aO: 30, fx: 'dust' },
    ],
    side: [
      { bob: 2, tilt: -6, aM: -30, aO: -30, fx: 'dust' },
      { dy: -4, aM: 140, aO: 120, lM: -20, lO: 20, wing: 2 },
      { dy: -6, aM: 160, aO: 150, lM: 25, lO: 35, uM: 1, uO: 1, wing: -1, hold: 1.8 },
      { bob: 1, aM: 20, aO: 20, fx: 'dust' },
    ],
  },
  sit: {
    label: '앉기', ms: 600, loop: true,
    front: [{ dy: 3, uM: 3, uO: 3 }, { dy: 3, uM: 3, uO: 3, bob: 1, tail: 8 }],
    side: [{ dy: 3, lM: 85, lO: 80, aM: 20, aO: 20 }, { dy: 3, lM: 85, lO: 80, aM: 20, aO: 20, bob: 1, tail: 8 }],
  },
  attack_slash: {
    label: '베기', ms: 110, loop: true,
    front: [
      { aM: 110, w: -70, bob: -1 },
      { aM: 145, w: -40, bob: -1, hold: 1.5 },
      { aM: 10, w: 125, bob: 1, fx: 'swoosh' },
      { aM: 30, w: 75, hold: 2 },
    ],
    side: [
      { aM: 165, w: 15 },
      { aM: 185, w: 30, tilt: 3, hold: 1.5 },
      { aM: 60, w: -125, tilt: -8, dx: -1, fx: 'swoosh' },
      { aM: 40, w: -145, tilt: -4, hold: 2 },
    ],
  },
  attack_thrust: {
    label: '찌르기', ms: 100, loop: true,
    front: [{ aM: 25, w: 150, mDy: -2 }, { aM: 0, w: 178, mDy: 2, bob: 1, fx: 'stab' }, { aM: 0, w: 178, mDy: 2, bob: 1, hold: 2 }, { aM: 15, w: 160 }],
    side: [
      { aM: 10, w: -90, dx: 1 },
      { aM: 80, w: -90, dx: -2, tilt: -6, fx: 'stab' },
      { aM: 85, w: -90, dx: -2, tilt: -6, hold: 2 },
      { aM: 40, w: -90 },
    ],
  },
  attack_bow: {
    label: '활쏘기', ms: 140, loop: true,
    front: [{ aM: 60, aO: 60, w: 0 }, { aM: 70, aO: 35, oDy: -1, w: 0 }, { aM: 70, aO: 70, w: 0, fx: 'arrow' }, { aM: 40, aO: 30, w: 0 }],
    side: [{ aM: 90, aO: 80, w: 0 }, { aM: 90, aO: 55, w: 0 }, { aM: 90, aO: 90, w: 0, fx: 'arrow' }, { aM: 50, aO: 30, w: 0 }],
  },
  attack_cast: {
    label: '마법', ms: 130, loop: true,
    front: [{ aM: 90, aO: 90, w: -10 }, { aM: 150, aO: 150, w: -5, dy: -1, fx: 'spark' }, { aM: 150, aO: 150, w: 0, fx: 'spark2' }, { aM: 60, aO: 60 }],
    side: [{ aM: 100, aO: 80, w: -30 }, { aM: 150, aO: 130, w: -10, fx: 'spark' }, { aM: 120, aO: 110, w: -40, fx: 'spark2' }, { aM: 40, aO: 30 }],
  },
  hurt: {
    label: '피격', ms: 120, loop: true,
    front: [{ flash: true, hy: -1, bob: 1, aM: 30, aO: 30, fx: 'hit', blink: true }, { bob: 1, hold: 2 }],
    side: [{ flash: true, dx: 2, tilt: 8, hr: 10, aM: -30, aO: -30, fx: 'hit', blink: true }, { dx: 1, tilt: 4, hold: 2 }],
  },
  die: {
    label: '쓰러짐', ms: 200, loop: false,
    front: [{ flash: true, hy: -1, bob: 1, aM: 30, aO: 30, blink: true }, { dy: 2, uM: 2, uO: 2, bob: 2, hy: 1, aM: 10, aO: 10, blink: true }, { lie: true, blink: true }, { lie: true, blink: true, hold: 4 }],
    side: [{ flash: true, dx: 2, tilt: 8, hr: 10, aM: -30, aO: -30, blink: true }, { dy: 2, tilt: -20, lM: 40, lO: 30, hy: 1, blink: true }, { lie: true, blink: true }, { lie: true, blink: true, hold: 4 }],
  },
  pickup: {
    label: '줍기', ms: 160, loop: true,
    front: [{ bob: 2, hy: 1, aM: 20, aO: 20, mDy: 2, oDy: 2 }, { bob: 3, hy: 2, mDy: 3, oDy: 3 }, { bob: 1, aM: 10 }],
    side: [{ tilt: -15, aM: 40, bob: 1 }, { tilt: -28, aM: 65, aO: 30, bob: 2 }, { tilt: -10, aM: 30 }],
  },
  use: {
    label: '사용', ms: 160, loop: true,
    front: [{ aM: 90, w: -20 }, { aM: 160, w: 0, dy: -1, fx: 'spark' }, { aM: 160, w: 0, hold: 2 }],
    side: [{ aM: 100, w: -40 }, { aM: 170, w: 0, fx: 'spark' }, { aM: 170, w: 0 }],
  },
  work: {
    label: '일하기', ms: 130, loop: true,
    front: [{ aM: 140, w: -50 }, { aM: 90, w: 10 }, { aM: 10, w: 150, bob: 1, fx: 'dust' }, { aM: 40, w: 90 }],
    side: [{ aM: 170, w: 30 }, { aM: 110, w: -60 }, { aM: 50, w: -150, tilt: -6, fx: 'dust' }, { aM: 90, w: -90 }],
  },
  happy: {
    label: '기쁨', ms: 120, loop: true,
    ...same([
      { aM: 150, aO: 150, fx: 'heart' },
      { dy: -2, aM: 160, aO: 160, fx: 'heart', tail: 16 },
      { aM: 150, aO: 150 },
      { dy: -2, aM: 160, aO: 160, tail: 16 },
    ]),
  },
  sad: {
    label: '슬픔', ms: 500, loop: true,
    front: [{ bob: 1, hy: 1, fx: 'tear' }, { bob: 1, hy: 2 }],
    side: [{ bob: 1, hy: 1, tilt: -4, fx: 'tear' }, { bob: 1, hy: 2, tilt: -5 }],
  },
  angry: {
    label: '화남', ms: 90, loop: true,
    ...same([{ dx: -1, aM: 40, aO: 40, fx: 'anger' }, { dx: 1, aM: 45, aO: 45 }, { dx: -1, aM: 40, aO: 40 }, { dx: 1, aM: 45, aO: 45, fx: 'anger' }]),
  },
  // ─── 일상 동작 (nb3-pixel-character-craft의 NPC 동작 목록을 참고해 이 몸체에 맞게 새로 만든 자세) ───
  wave: {
    label: '손 흔들기', ms: 150, loop: true, emptyHands: true,
    front: [{ aO: 150 }, { aO: 172, hr: -3 }, { aO: 150 }, { aO: 128, hr: 3 }],
    side: [{ aM: 150 }, { aM: 172 }, { aM: 150 }, { aM: 128 }],
  },
  clap: {
    label: '박수', ms: 110, loop: true, emptyHands: true,
    front: [{ aM: 62, aO: 62, bob: 0 }, { aM: 22, aO: 22, mDy: -3, oDy: -3, bob: 1, fx: 'heart' }, { aM: 62, aO: 62 }, { aM: 22, aO: 22, mDy: -3, oDy: -3, bob: 1 }],
    side: [{ aM: 95, aO: 60 }, { aM: 80, aO: 80, bob: 1, fx: 'heart' }, { aM: 95, aO: 60 }, { aM: 80, aO: 80, bob: 1 }],
  },
  bow: {
    label: '인사', ms: 200, loop: true, emptyHands: true,
    front: [{ hold: 1.5 }, { hy: 1, bob: 1 }, { hy: 3, bob: 2, blink: true, hold: 2.5 }, { hy: 1, bob: 1 }],
    side: [{ hold: 1.5 }, { tilt: -14, aM: 10, aO: 10 }, { tilt: -32, aM: 26, aO: 26, hy: 1, blink: true, hold: 2.5 }, { tilt: -14, aM: 10, aO: 10 }],
  },
  eat: {
    label: '먹기', ms: 170, loop: true, emptyHands: true,
    front: [{ aM: 20, mDy: -2, hold: 1.5 }, { aM: 12, mDy: -6 }, { aM: 12, mDy: -7, hy: 1, hold: 1.5 }, { aM: 20, mDy: -2, hy: 1, blink: true }],
    side: [{ aM: 50, hold: 1.5 }, { aM: 95 }, { aM: 118, hy: 1, hold: 1.5 }, { aM: 50, hy: 1, blink: true }],
  },
  drink: {
    label: '마시기', ms: 220, loop: true, emptyHands: true,
    front: [{ aO: 20, oDy: -2, hold: 2 }, { aO: 12, oDy: -6 }, { aO: 12, oDy: -7, hy: -1, blink: true, hold: 3 }, { aO: 16, oDy: -4 }],
    side: [{ aM: 55, hold: 2 }, { aM: 100 }, { aM: 122, hr: 8, blink: true, hold: 3 }, { aM: 80 }],
  },
  chat: {
    label: '이야기', ms: 190, loop: true, emptyHands: true,
    front: [{ aM: 35 }, { aM: 60, mDy: -1, bob: 1, hr: 3 }, { aM: 30, aO: 30 }, { aO: 55, oDy: -1, bob: 1, hr: -3 }],
    side: [{ aM: 40 }, { aM: 75, bob: 1 }, { aM: 45, aO: 25 }, { aM: 20, aO: 60, bob: 1 }],
  },
  surprised: {
    label: '놀람', ms: 130, loop: true, emptyHands: true,
    front: [{ dy: -2, aM: 115, aO: 115, hy: -1, fx: 'anger' }, { aM: 95, aO: 95, bob: 1, hold: 2 }, { aM: 88, aO: 88, hold: 2 }],
    side: [{ dy: -2, dx: 1, aM: 110, aO: 90, tilt: 6, fx: 'anger' }, { dx: 1, aM: 90, aO: 80, tilt: 4, bob: 1, hold: 2 }, { dx: 1, aM: 85, aO: 75, tilt: 4, hold: 2 }],
  },
  stretch: {
    label: '기지개', ms: 260, loop: true, emptyHands: true,
    front: [{ aM: 60, aO: 60 }, { aM: 155, aO: 155, dy: -1, blink: true, hold: 2.5 }, { aM: 165, aO: 165, hr: 5, blink: true, hold: 1.5 }, { aM: 40, aO: 40, bob: 1 }],
    side: [{ aM: 70, aO: 70 }, { aM: 165, aO: 160, tilt: 5, blink: true, hold: 2.5 }, { aM: 170, aO: 165, tilt: 8, blink: true, hold: 1.5 }, { aM: 30, aO: 30, bob: 1 }],
  },
  sleep: {
    label: '잠자기', ms: 700, loop: true, emptyHands: true,
    ...same([{ lie: true, blink: true }, { lie: true, blink: true, bob: 1 }]),
  },
  nap: {
    label: '졸기', ms: 420, loop: true, emptyHands: true,
    front: [{ dy: 3, uM: 3, uO: 3, hy: 1, blink: true, hold: 2 }, { dy: 3, uM: 3, uO: 3, hy: 2, blink: true, hold: 2 }, { dy: 3, uM: 3, uO: 3, hy: 3, hr: 6, blink: true }, { dy: 3, uM: 3, uO: 3, hold: 0.7 }],
    side: [{ dy: 3, lM: 85, lO: 80, hr: -6, blink: true, hold: 2 }, { dy: 3, lM: 85, lO: 80, hr: -12, hy: 1, blink: true, hold: 2 }, { dy: 3, lM: 85, lO: 80, hr: -18, hy: 2, blink: true }, { dy: 3, lM: 85, lO: 80, hold: 0.7 }],
  },
} satisfies Record<string, AnimDef>;

export type DollAnim = keyof typeof DOLL_ANIMS | 'attack' | 'action';
export const DOLL_ANIM_NAMES = [...Object.keys(DOLL_ANIMS), 'attack', 'action'] as DollAnim[];
