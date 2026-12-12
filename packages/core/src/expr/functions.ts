/**
 * 내장 함수 명세. 컴파일 단계(검사)와 실행 단계가 함께 쓴다.
 *
 * kind
 * - pure:   부작용 없음. 어디서나 사용 가능
 * - random: 난수 상태만 바꿈. 조건식에서도 사용 가능 (결정적 시드 사용)
 * - effect: 세계를 바꿈 (생성·삭제·이동·로그). 문장(do)에서만 사용 가능
 */
export type FnKind = 'pure' | 'random' | 'effect';

export interface FnSpec {
  kind: FnKind;
  min: number;
  max: number;
  /** 첫 인자가 엔티티 타입 이름이어야 하는 함수 */
  typeArg?: boolean;
  /** 이 인덱스부터의 인자는 엔티티마다 `it`을 바꿔가며 평가된다 (집계 함수) */
  itFrom?: number;
  doc: string;
}

export const FUNCTIONS: Record<string, FnSpec> = {
  // 수학
  min: { kind: 'pure', min: 1, max: 16, doc: 'min(a, b, ...) 가장 작은 값' },
  max: { kind: 'pure', min: 1, max: 16, doc: 'max(a, b, ...) 가장 큰 값' },
  abs: { kind: 'pure', min: 1, max: 1, doc: 'abs(x) 절댓값' },
  floor: { kind: 'pure', min: 1, max: 1, doc: 'floor(x) 내림' },
  ceil: { kind: 'pure', min: 1, max: 1, doc: 'ceil(x) 올림' },
  round: { kind: 'pure', min: 1, max: 2, doc: 'round(x, 자릿수?) 반올림' },
  sqrt: { kind: 'pure', min: 1, max: 1, doc: 'sqrt(x) 제곱근' },
  pow: { kind: 'pure', min: 2, max: 2, doc: 'pow(x, y) 거듭제곱' },
  clamp: { kind: 'pure', min: 3, max: 3, doc: 'clamp(x, 최소, 최대)' },
  distance: { kind: 'pure', min: 4, max: 4, doc: 'distance(x1, y1, x2, y2) 맨해튼 거리' },
  text: { kind: 'pure', min: 1, max: 1, doc: 'text(x) 문자열로 변환' },
  josa: { kind: 'pure', min: 2, max: 2, doc: 'josa(단어, "이/가") 받침에 맞는 조사를 붙인다 (이/가, 을/를, 은/는, 과/와, 으로/로)' },

  // 난수 (시드 기반)
  random: { kind: 'random', min: 0, max: 0, doc: 'random() 0 이상 1 미만' },
  random_int: { kind: 'random', min: 2, max: 2, doc: 'random_int(a, b) a~b 정수' },
  chance: { kind: 'random', min: 1, max: 1, doc: 'chance(p) 확률 p로 true' },
  pick: { kind: 'random', min: 1, max: 16, doc: 'pick(a, b, ...) 무작위로 하나' },

  // 엔티티 조회 / 집계
  get: { kind: 'pure', min: 1, max: 1, doc: 'get(id) 엔티티 (없으면 null)' },
  tile: { kind: 'pure', min: 2, max: 2, doc: 'tile(x, y) 그 칸의 타일 이름 (맵 밖이면 null)' },
  exists: { kind: 'pure', min: 1, max: 1, doc: 'exists(id) 엔티티가 있는지' },
  count: { kind: 'pure', min: 1, max: 2, typeArg: true, itFrom: 1, doc: 'count("타입", 조건?) 개수' },
  any: { kind: 'pure', min: 1, max: 2, typeArg: true, itFrom: 1, doc: 'any("타입", 조건?) 하나라도 있는지' },
  all: { kind: 'pure', min: 2, max: 2, typeArg: true, itFrom: 1, doc: 'all("타입", 조건) 모두 만족하는지' },
  sum: { kind: 'pure', min: 2, max: 3, typeArg: true, itFrom: 1, doc: 'sum("타입", 값, 조건?) 합계' },
  avg: { kind: 'pure', min: 2, max: 3, typeArg: true, itFrom: 1, doc: 'avg("타입", 값, 조건?) 평균 (없으면 0)' },
  first: { kind: 'pure', min: 1, max: 2, typeArg: true, itFrom: 1, doc: 'first("타입", 조건?) 가장 먼저 생긴 엔티티' },
  best: {
    kind: 'pure', min: 2, max: 3, typeArg: true, itFrom: 1,
    doc: 'best("타입", 값, 조건?) 값이 가장 큰 엔티티',
  },
  random_entity: {
    kind: 'random', min: 1, max: 2, typeArg: true, itFrom: 1,
    doc: 'random_entity("타입", 조건?) 무작위 엔티티 (없으면 null)',
  },
  nearest: {
    kind: 'pure', min: 3, max: 4, typeArg: true, itFrom: 3,
    doc: 'nearest("타입", x, y, 조건?) 가장 가까운 엔티티',
  },

  // 효과 (문장에서만)
  spawn: { kind: 'effect', min: 1, max: 3, typeArg: true, doc: 'spawn("타입", x?, y?) 생성 후 반환' },
  destroy: { kind: 'effect', min: 1, max: 1, doc: 'destroy(엔티티) 삭제' },
  move_toward: { kind: 'effect', min: 3, max: 4, doc: 'move_toward(엔티티, x, y, 칸수?) 이동, 도착하면 true' },
  emit: { kind: 'effect', min: 1, max: 2, doc: 'emit("이벤트", 값?) 이벤트 발생' },
  log: { kind: 'effect', min: 1, max: 1, doc: 'log(텍스트) 메시지 기록' },
  vfx: { kind: 'effect', min: 1, max: 3, doc: 'vfx("효과", 엔티티?) 또는 vfx("효과", x, y): 화면 효과 (게임 상태는 바뀌지 않음)' },
};
