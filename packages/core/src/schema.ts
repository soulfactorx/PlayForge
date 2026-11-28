import { z } from 'zod';

/** 엔티티 타입·전역 값의 속성 정의. 숫자만 쓰면 기본값, 객체로 쓰면 범위·난수 초기화 지정. */
const PrimSchema = z.union([z.number(), z.string(), z.boolean(), z.null()]);

export const PropDefSchema = z.union([
  PrimSchema,
  z
    .object({
      default: PrimSchema.optional(),
      label: z.string().optional(),
      min: z.number().optional(),
      max: z.number().optional(),
      int: z.boolean().optional(),
      /** 화면의 정보 카드에서 숨긴다 (내부 계산용 값) */
      hidden: z.boolean().optional(),
      /** 생성 시 [a, b] 범위의 난수로 초기화 (int면 정수) */
      random: z.tuple([z.number(), z.number()]).optional(),
      /** 생성 시 목록 중 하나를 무작위로 선택 */
      choice: z.array(PrimSchema).min(1).optional(),
    })
    .strict()
    .refine((d) => d.default !== undefined || d.random !== undefined || d.choice !== undefined, {
      message: 'default, random, choice 중 하나는 있어야 합니다',
    }),
]);

/** do/else 안의 문장: 한 줄 문자열 또는 중첩 조건 블록 */
export type StmtSrc = string | { if: string; do: StmtSrc[]; else?: StmtSrc[] };
export const StmtSrcSchema: z.ZodType<StmtSrc> = z.lazy(() =>
  z.union([
    z.string(),
    z
      .object({
        if: z.string(),
        do: z.array(StmtSrcSchema),
        else: z.array(StmtSrcSchema).optional(),
      })
      .strict(),
  ]),
);

const IdSchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, '영문/숫자/_ 로 된 이름이어야 합니다');

export const RuleSchema = z
  .object({
    id: IdSchema,
    label: z.string().optional(),
    /** "tick"(기본) 또는 emit()으로 발생한 이벤트 이름 */
    on: z.string().default('tick'),
    /** N틱마다 실행 (tick 규칙만) */
    every: z.number().int().min(1).optional(),
    offset: z.number().int().min(0).optional(),
    /** 이 타입의 엔티티마다 실행, self로 접근 */
    for: IdSchema.optional(),
    if: z.string().optional(),
    do: z.array(StmtSrcSchema),
    else: z.array(StmtSrcSchema).optional(),
  })
  .strict();

export const ParamDefSchema = z
  .object({
    type: z.enum(['number', 'string', 'boolean']),
    default: PrimSchema,
    label: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    int: z.boolean().optional(),
  })
  .strict();

export const ActionSchema = z
  .object({
    id: IdSchema,
    label: z.string(),
    description: z.string().optional(),
    /** 대상 엔티티 타입. 지정하면 명령에 target이 필요하고 self로 접근 */
    for: IdSchema.optional(),
    /** 플레이어 아바타만 대상으로 쓸 수 있는 명령 (for는 avatarType이어야 함) */
    avatarOnly: z.boolean().optional(),
    params: z.record(IdSchema, ParamDefSchema).default({}),
    /** 실행 가능 조건 */
    if: z.string().optional(),
    do: z.array(StmtSrcSchema),
  })
  .strict();

export const GoalSchema = z
  .object({
    id: IdSchema,
    label: z.string(),
    result: z.enum(['win', 'lose']),
    if: z.string(),
  })
  .strict();

export const EntityTypeSchema = z
  .object({
    label: z.string().optional(),
    /** 렌더러가 쓸 스프라이트 키 (2단계에서 사용) */
    sprite: z.string().optional(),
    /** 속성 값에 따라 스프라이트를 바꾼다. 예: { prop: "job", map: { "기사": "knight" } } */
    spriteBy: z.object({ prop: IdSchema, map: z.record(z.string(), z.string()) }).strict().optional(),
    props: z.record(IdSchema, PropDefSchema).default({}),
  })
  .strict();

export const RulepackSchema = z
  .object({
    format: z.literal('playforge-rulepack'),
    id: IdSchema,
    name: z.string(),
    version: z.string(),
    description: z.string().optional(),
    time: z
      .object({
        /** 1틱이 나타내는 시간 (표시용) */
        tickLabel: z.string().default('틱'),
        /** 하루가 몇 틱인지. time.day 계산에 사용 */
        ticksPerDay: z.number().int().min(1).default(1),
      })
      .strict()
      .default({}),
    globals: z.record(IdSchema, PropDefSchema).default({}),
    entityTypes: z.record(IdSchema, EntityTypeSchema),
    rules: z.array(RuleSchema).default([]),
    actions: z.array(ActionSchema).default([]),
    goals: z.array(GoalSchema).default([]),
    /** 아바타 모드에서 플레이어가 조종하는 엔티티 타입. 규칙에서 player로 접근 */
    avatarType: IdSchema.optional(),
    ui: z
      .object({
        /** 화면 상단에 항상 보여줄 전역 값 */
        hud: z.array(IdSchema).default([]),
        /** 방향키에 연결할 명령 (avatarType 대상, 매개변수 dx, dy) */
        moveAction: IdSchema.optional(),
        /** 1배속에서 초당 틱 수 */
        ticksPerSecond: z.number().min(0.1).max(120).default(8),
        /** 시계 표시: 하루 시작 시각(분)과 틱당 분 */
        clock: z.object({ start: z.number().min(0).default(0), minutesPerTick: z.number().min(0) }).strict().optional(),
      })
      .strict()
      .default({}),
  })
  .strict();

export const ScenarioSchema = z
  .object({
    format: z.literal('playforge-scenario'),
    id: IdSchema,
    name: z.string(),
    description: z.string().optional(),
    /** 사용할 룰팩 id */
    rulepack: IdSchema,
    seed: z.number().int(),
    controlMode: z.enum(['manager', 'avatar', 'observer']).default('manager'),
    map: z
      .object({
        width: z.number().int().min(1),
        height: z.number().int().min(1),
        /** 한 줄에 한 행. 각 글자는 legend의 타일 이름으로 바뀐다 */
        tiles: z.array(z.string()).optional(),
        legend: z.record(z.string().length(1), z.string()).default({}),
      })
      .strict(),
    /** 아바타 모드: entities 중 플레이어가 조종할 엔티티의 순번(0부터) */
    avatar: z.number().int().min(0).optional(),
    /** 룰팩 전역 값의 시작값 덮어쓰기 */
    globals: z.record(IdSchema, PrimSchema).default({}),
    entities: z
      .array(
        z
          .object({
            type: IdSchema,
            x: z.number().int().default(0),
            y: z.number().int().default(0),
            props: z.record(IdSchema, PrimSchema).default({}),
          })
          .strict(),
      )
      .default([]),
    /** 룰팩 목표에 추가되는 시나리오 전용 목표 (같은 id면 교체) */
    goals: z.array(GoalSchema).default([]),
  })
  .strict();

export type PropDef = z.infer<typeof PropDefSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export type Action = z.infer<typeof ActionSchema>;
export type ParamDef = z.infer<typeof ParamDefSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type Rulepack = z.infer<typeof RulepackSchema>;
export type RulepackInput = z.input<typeof RulepackSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScenarioInput = z.input<typeof ScenarioSchema>;
