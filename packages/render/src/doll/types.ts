/**
 * 파츠 조합 캐릭터 (종이 인형 방식)의 자료형.
 *
 * 모든 캐릭터는 같은 기준 몸체(32px, 2.5등신)를 쓴다. 파츠는 몸체의 부위(세그먼트)에 붙은 도트 레이어들이고,
 * 동작은 부위를 옮기고 돌리는 규칙이라 어떤 파츠 조합이든 모든 동작이 자동으로 따라 움직인다.
 * DOM을 쓰지 않는다.
 */

/** 그리는 방향: 앞(아래를 봄), 뒤, 옆(왼쪽을 봄 — 오른쪽은 좌우 반전) */
export type View = 'down' | 'up' | 'side';
export const VIEWS: View[] = ['down', 'side', 'up'];

/**
 * 몸체 부위. 파츠 레이어는 하나의 부위에 붙어 그 부위와 함께 움직인다.
 * main/off: 무기를 드는 손 쪽 / 반대쪽 (앞모습에선 화면 오른쪽이 main, 뒷모습은 왼쪽, 옆모습은 가까운 쪽)
 * headBack·torsoBack: 머리·몸통과 함께 움직이지만 몸 뒤에 그린다 (긴 머리 뒷부분, 망토, 날개)
 */
export type Seg =
  | 'torso' | 'head' | 'headBack' | 'torsoBack'
  | 'armMain' | 'armOff' | 'legMain' | 'legOff' | 'tail'
  | 'weapon' | 'offhand';
export const SEGS: Seg[] = ['torso', 'head', 'headBack', 'torsoBack', 'armMain', 'armOff', 'legMain', 'legOff', 'tail', 'weapon', 'offhand'];

/** 파츠 자리. 캐릭터는 자리마다 파츠를 하나씩 (또는 없음) 고른다 */
export type Slot =
  | 'body' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'cheek' | 'beard' | 'face' | 'ears' | 'hair' | 'hat'
  | 'top' | 'bottom' | 'shoes' | 'hands' | 'neck' | 'back' | 'tail' | 'weapon' | 'offhand';
export const SLOTS: Slot[] = [
  'body', 'hair', 'eyes', 'brows', 'nose', 'mouth', 'cheek', 'beard', 'face', 'ears', 'hat',
  'top', 'bottom', 'shoes', 'hands', 'neck', 'back', 'tail', 'weapon', 'offhand',
];

/**
 * 색 채널. 파츠는 색을 직접 갖지 않고 채널로 칠한다 → 같은 파츠를 색만 바꿔 무한히 쓴다.
 * skin·hair·eye는 캐릭터 공통, p·q·a는 파츠마다 (주색·보조색·포인트), 나머지는 고정 재질
 */
export const CHANNELS = [
  'skin', 'hair', 'eye', 'p', 'q', 'a',
  'metal', 'wood', 'gold', 'leather', 'cream', 'lip', 'blush', 'ink', 'white', 'mouth', 'pink',
] as const;
export type Channel = (typeof CHANNELS)[number];

/** 명암: 0 = 자동(이웃을 보고 정함), 1 어두움, 2 그늘, 3 기본, 4 밝음 */
export type Tone = 0 | 1 | 2 | 3 | 4;

/** 한 칸의 값: 0 = 비어 있음, 그 외 = 1 + 채널 * 5 + 명암 */
export const code = (ch: Channel, tone: Tone): number => 1 + CHANNELS.indexOf(ch) * 5 + tone;
export const decode = (v: number): { ch: Channel; tone: Tone } => ({
  ch: CHANNELS[Math.floor((v - 1) / 5)]!,
  tone: ((v - 1) % 5) as Tone,
});

/** 파츠의 도트 레이어 한 장 (기준 자세 좌표. weapon·offhand는 손 = (0,0) 기준) */
export interface Layer {
  view: View;
  seg: Seg;
  /** 같은 부위 안에서의 앞뒤 (자리 순서에 더해짐) */
  dz: number;
  x: number;
  y: number;
  w: number;
  h: number;
  px: Uint8Array;
}

export type WeaponKind = 'slash' | 'thrust' | 'bow' | 'cast' | 'tool' | 'none';

export interface Part {
  id: string;
  name: string;
  slot: Slot;
  /** 필터용 꼬리표 (판타지, 현대, 직업, 동물 …) */
  tags: string[];
  layers: Layer[];
  /** 이 파츠의 p·q·a 기본색 */
  colors?: Partial<Record<'p' | 'q' | 'a', string>>;
  /** 무기 종류 → 공격 동작과 드는 자세가 바뀐다 */
  weapon?: WeaponKind;
  /** 긴 무기(창·지팡이)는 세워 든다 */
  long?: boolean;
  /** 이 파츠가 있으면 숨길 자리 (예: 투구 → 앞머리) — 지금은 정보용 */
  hides?: Slot[];
  /** 사용자가 만든 파츠 */
  custom?: boolean;
}

/** 캐릭터 한 명 = 자리별 파츠 + 색 */
export interface Recipe {
  parts: Partial<Record<Slot, string | null>>;
  colors: {
    skin: string;
    hair: string;
    eye: string;
    /** 자리별 주색·보조색·포인트 (없으면 파츠 기본색) */
    slots?: Partial<Record<Slot, Partial<Record<'p' | 'q' | 'a', string>>>>;
  };
}
