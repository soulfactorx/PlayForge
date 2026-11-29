# PlayForge

데이터로 장르를 정의하는 범용 시뮬레이션 엔진. 엔진 코어는 장르를 모르고, 장르는 **룰팩(JSON)** 으로 정의한다.

## 현재 진행 상황

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| 1 | 엔진 코어 (엔티티·속성·규칙·틱·저장, 규칙 언어) | 완료: 카페 룰팩 헤드리스 실행 |
| 2 | MVP 플레이 (도트 월드 렌더러, 관리자·아바타 모드, 국가 운영 룰팩) | 완료: 웹에서 카페·국가 운영 플레이 |
| 3 | 도트 변환기 | 완료: 일러스트 → 캐릭터·아이템·배경 타일, 게임에 바로 적용 |
| 4 | 창작 도구 | 예정 |
| 5 | 규모 확장 | 예정 |

## 빠르게 실행

```bash
pnpm install
pnpm test                                                     # 테스트
pnpm sim packs/cafe/scenarios/first-cafe.json --days 3 --bot cafe   # 화면 없이 3일 운영
pnpm sim packs/cafe/scenarios/first-cafe.json --days 3              # 아무 명령 없이 (재고가 떨어진다)
pnpm sim packs/kingdom/scenarios/crown-road.json --days 300 --bot kingdom  # 평민에서 왕까지
pnpm --filter @playforge/app dev                                      # 웹에서 플레이 (http://localhost:5173)
SINGLE=1 pnpm --filter @playforge/app build                           # HTML 파일 하나로 빌드
```

### GitHub Pages 배포

`.github/workflows/pages.yml`이 push마다 타입 검사·테스트·빌드 후 Pages에 배포한다.
처음 한 번 저장소 **Settings → Pages → Source를 "GitHub Actions"**로 바꾼다.
`main`이 아닌 브랜치에서 배포하려면 **Settings → Environments → github-pages**의 배포 브랜치 규칙에 그 브랜치를 추가한다.

## 구조

```
packages/core/   시뮬레이션 엔진 (장르 무관)
  src/expr/      규칙 언어: 파서, 평가기, 내장 함수
  src/schema.ts  룰팩·시나리오 형식 (zod)
  src/compile.ts 룰팩 검증 + 모든 식을 미리 파싱·정적 검사
  src/simulation.ts  틱 진행, 명령, 이벤트, 목표, 저장/불러오기/리플레이
packages/render/ 도트 렌더러 (해상도 8~256px 10단계, 16색 팔레트, 코드로 생성한 스프라이트, 카메라·보간·선택)
packages/pixelizer/ 일러스트 → 도트 변환 (배경 제거, 축소, 팔레트, 외곽선, 걷기 프레임, 배경 → 타일셋·맵)
packages/app/    웹 플레이 화면 (React): HUD, 배속, 도트 해상도, 정보·명령 패널, 기록, 룰 편집기, 에셋 갤러리,
                 모바일 가상 방향키·빠른 행동·확대 버튼, 터치 선택·드래그
packs/cafe/      카페 운영 룰팩 + 시나리오 (관리자 모드)
packs/kingdom/   국가 운영 룰팩 + 시나리오 (아바타 모드: 평민 → 기사 → 영주 → 국왕)
tools/           헤드리스 실행기(sim.ts), 테스트용 자동 플레이어(bots.ts)
```

## 룰팩 작성법

룰팩은 다섯 가지로 이루어진다: **전역 값**, **엔티티 타입**, **규칙**, **명령(플레이어 행동)**, **목표**.

```jsonc
{
  "format": "playforge-rulepack",
  "id": "village", "name": "마을", "version": "0.1.0",
  "time": { "tickLabel": "1시간", "ticksPerDay": 24 },
  "globals": {
    "food": { "default": 100, "min": 0, "label": "식량" }   // 숫자만 써도 됨: "food": 100
  },
  "entityTypes": {
    "citizen": {
      "props": {
        "hunger": { "random": [0, 30], "int": true },     // 생성 시 난수
        "job": { "choice": ["농부", "대장장이"] }          // 생성 시 무작위 선택
      }
    }
  },
  "rules": [
    {
      "id": "eat", "for": "citizen",                       // 시민마다 실행 (self)
      "if": "self.hunger > 80 and world.food > 0",
      "do": ["self.hunger = 0", "world.food -= 1"],
      "else": ["self.hunger += 1"]
    },
    { "id": "census", "every": 24, "do": ["log(\"인구 \" + count(\"citizen\"))"] },
    { "id": "on_famine", "on": "famine", "do": ["log(\"기근!\")"] }   // emit("famine")에 반응
  ],
  "actions": [
    { "id": "feast", "label": "잔치", "if": "world.food >= 20", "do": ["world.food -= 20"] }
  ],
  "goals": [
    { "id": "grow", "label": "인구 50", "result": "win", "if": "count(\"citizen\") >= 50" }
  ]
}
```

### 규칙 언어

- 값: 숫자, `"문자열"`, `true/false`, `null`
- 연산: `+ - * / %`, `== != < <= > >=`, `and or not` (`&& || !`도 가능), `조건 ? a : b`
- 이름: `world`(전역 값), `time`(`tick`, `day`, `tick_of_day`), `self`(for 규칙·명령 대상), `params`(명령 매개변수), `event`(`name`, `value`), `it`(집계 함수 안)
- 문장(`do`): `a = b`, `+= -= *= /=`, `let 변수 = 값`, 함수 호출, 중첩 블록 `{ "if": ..., "do": [...], "else": [...] }`
- 속성에 `min/max/int`를 정의하면 값을 넣을 때 자동으로 범위가 적용된다.

| 분류 | 함수 |
| --- | --- |
| 수학·문자 | `min max abs floor ceil round(x, 자릿수?) sqrt pow clamp distance text josa(단어, "이/가")` |
| 난수 (시드 기반) | `random() random_int(a, b) chance(p) pick(a, b, ...) random_entity("타입", 조건?)` |
| 조회·집계 | `get(id) exists(id) tile(x, y) count/any/first("타입", 조건?) all("타입", 조건) sum/avg/best("타입", 값, 조건?) nearest("타입", x, y, 조건?)` |
| 효과 (do 안에서만) | `spawn("타입", x?, y?) destroy(e) move_toward(e, x, y, 칸?) emit("이벤트", 값?) log(텍스트)` |

### 캐릭터 공방 (특징 → 틀)

일러스트를 그대로 줄이는 대신 **특징만 읽어 정해진 틀로 다시 그린다**. 모든 캐릭터가 같은 그림체(32px, 2.5등신)와 동작을 갖는다.

- 틀: 4방향(앞·뒤·왼쪽·오른쪽) x 대기 2·걷기 4·행동 3프레임. 게임에서는 움직이는 방향을 바라보며 걷는다
- 몸: 성별(구분 없음·남·여: 어깨·허리·속눈썹), 체형 4종(보통·마른·건장한·어린이)
- 얼굴: 눈 6종, 눈썹 5종, 코 3종, 입 6종, 수염 4종, 안경 4종, 볼터치
- 부위: 머리 13종, 모자 10종, 귀·뿔 6종, 옷 6종, 망토, 소지품 10종(검·지팡이 등은 휘두르는 각도대로 회전), 날개 5종, 꼬리 6종, 색 15곳
- 그리는 방식: 도형(타원·다각형·굵은 선) + 자동 명암(왼쪽 위 빛, 4단계 색) + 자동 외곽선 → 8~256px 어느 해상도로도
- AI 특징 읽기: Claude에게 그림을 보여 주고 모든 항목을 JSON 스키마(틀 목록으로 제한)로 받는다. 목록에 없는 값은 버린다
  - Claude API 키 (모델 선택: Opus 5.5 기본 / Sonnet 5.5 / Haiku 5.5, Opus·Sonnet은 거절 시 서버 측 대체 모델): 브라우저에서 직접 호출. 키는 이 브라우저에만 저장.
    claude.ai에 올린 페이지는 외부 호출이 막혀 있어 로컬 실행(`pnpm --filter @playforge/app dev`)이나 별도 호스팅에서 쓴다
  - claude.ai 계정 (키 없이): claude.ai에 올린 페이지 안에서만
- 규칙 기반 특징 읽기 (`extractCharacter`, AI를 못 쓸 때): 얼굴(피부색)을 기준으로 머리색·모자 종류·옷 종류와 색·소지품·날개·꼬리·고양이 귀를 추정하고, 읽은 내용과 확신이 낮은 항목을 알려준다
- 저장: 픽셀이 아니라 특징값(JSON 몇 줄)으로 저장되어 게임 해상도를 바꿔도 다시 그려진다

### 원본 그대로 움직이기 (파츠 리깅)

캐릭터 공방의 두 번째 방식. 원본 모양을 유지한 채 틀과 같은 동작을 준다.

1. 원본을 32·48·64px로 도트화 (원본 16색 또는 PlayForge 16색)
2. 관절 9곳(머리·목·양 어깨·양손·엉덩이·양발): 실루엣으로 자동 추정, Claude가 찾기, 점을 끌어 직접 고치기
3. 각 도트를 가장 가까운 뼈(머리·몸통·팔·다리)에 배정. 어느 뼈에서도 먼 부분(날개·망토·넓은 치마)은 몸통에 붙인다
4. 대기·걷기·행동 x 4방향 프레임: 걷기는 다리 들기·팔 흔들기·몸 들썩임, 행동은 오른팔을 어깨 기준으로 회전,
   뒷모습은 얼굴을 머리색으로 덮고, 옆모습은 몸을 좁히고 머리를 앞쪽으로 돌린다

정면 그림 한 장의 한계로 뒷모습·옆모습은 추정이다. 이를 메우는 것이 4방향 그림이다.

#### 4방향 그림 (선택)

Claude는 그림을 읽기만 하고 그리지는 못하므로, 뒷모습·옆모습 그림은 이미지 생성 모델이 그린다.

1. OpenRouter 이미지 API(`POST /api/v1/images`)에 원본을 참고 그림(`input_references`)으로 보내
   "앞·왼쪽 보기·뒤·오른쪽 보기를 가로로 한 줄" 시트를 받는다. 배경은 캐릭터에 가장 적게 쓰인 색(초록·자홍·파랑)으로 그리게 해
   흰 옷이 배경과 함께 지워지지 않게 한다. 모델 목록에 적힌 설정(가로 비율, PNG)만 보낸다. 모델은 참고 그림을 받는 모델 목록에서 고른다
   (기본 Gemini 2.5 Flash Image). 직접 그린 시트를 올려도 된다
2. `splitSheet`: 배경을 지우고 빈 열로 네 명을 자른다 (안 떨어져 있으면 4등분하고 알려 준다)
3. `sharedPalette`: 세 방향 그림에서 함께 쓸 16색을 뽑아 모두 같은 팔레트로 도트화 (`fixedPalette`)
4. 방향마다 관절을 맞추고(앞·옆·뒤 탭) `rigFromViews`로 움직인다. 오른쪽은 왼쪽 그림을 뒤집어 쓴다

키는 이 브라우저에만 두고 openrouter.ai로만 보낸다. 실패(502)는 청구되지 않는다.
참고 그림을 받지 않는 모델(예: Recraft V4.1 Flash)은 원본을 볼 수 없어 목록에서 뺀다.

#### 저장 (중복 비용 방지)

- 만든 4방향 그림은 참고 그림과 함께 IndexedDB에 저장되어, 같은 그림을 열면 자동으로 불러온다. '저장된 4방향 그림' 목록에서 다시 열거나 지운다
- Claude의 답(특징 읽기·관절 찾기)은 모델 + 그림 지문으로 저장해, 같은 요청이면 다시 묻지 않는다 ('AI에 다시 묻기'로 새로 받기)
- 손으로 고친 관절 위치도 그림마다 저장된다
- 결과 도트 크기: 24·32·48·64·96·128. 배경이 밝은 시트는 '안쪽 빈 곳 지우기'를 끄고, 배경 지우기 범위를 조절할 수 있다

### AI 사용량

캐릭터 공방 왼쪽의 'AI 사용량'에 호출마다 모델·토큰·비용(달러)을 남긴다 (이 브라우저의 localStorage, 최근 100건과 누적).
Claude는 응답의 토큰 수 × 모델 가격(캐시 쓰기 1.25배, 읽기 0.1배)으로 계산한 추정치이고, OpenRouter는 응답의 `usage.cost`다.
정확한 청구액은 Claude Console과 OpenRouter Activity가 기준이다.

### 도트 공방 (일러스트 → 도트)

1. 그림 올리기 (파일 선택, 끌어다 놓기, 붙여넣기) 또는 예시 그림
2. 종류: 캐릭터(발 기준 아래 정렬 + 걷기 프레임 자동) / 아이템·오브젝트(가운데 정렬) / 배경 타일(그림 전체를 타일로 나누고 비슷한 타일은 합침)
3. 옵션: 크기 8~48, 팔레트(PlayForge 16색 또는 그림에서 2~32색 추출), 선명하게/부드럽게(+디더링), 배경 자동 제거(색 범위, 둘러싸인 배경), 외곽선 1px
4. 도트 편집기로 다듬기 (펜, 지우개, 채우기, 스포이드, 되돌리기)
5. 저장 → `my_` 로 시작하는 sprite 이름이 생긴다. 룰팩에서 그 이름을 쓰거나, 기본 스프라이트(예: hero)를 대신하도록 지정

에셋은 이 브라우저에 저장되고, `JSON 복사`로 다른 곳에 옮길 수 있다 (`format: "playforge-asset"`).

### 화면·플레이 설정

| 위치 | 키 | 의미 |
| --- | --- | --- |
| 룰팩 | `avatarType` | 아바타 모드에서 조종하는 엔티티 타입. 규칙에서 `player`로 접근 |
| 룰팩 | `ui.hud` | 화면 상단에 항상 보일 전역 값 |
| 룰팩 | `ui.moveAction` | 방향키에 연결할 명령 (매개변수 `dx`, `dy`) |
| 룰팩 | `ui.ticksPerSecond`, `ui.clock` | 1배속 속도, 시계 표시 (`start` 분, `minutesPerTick`) |
| 엔티티 타입 | `sprite`, `spriteBy` | 스프라이트 이름, 속성 값에 따라 바뀌는 스프라이트 |
| 속성 | `hidden` | 정보 카드에서 숨김 (내부 계산용) |
| 명령 | `avatarOnly` | 플레이어 자신에게만 쓰는 명령 |
| 시나리오 | `map.tiles`, `map.legend` | 글자 지도 → 타일 이름 |
| 시나리오 | `controlMode`, `avatar` | `manager`/`avatar`/`observer`, 조종할 엔티티 순번 |

### 실행 순서 (한 틱)

1. 예약된 플레이어 명령 적용
2. tick 규칙을 정의 순서대로 실행 (`for` 규칙은 엔티티 생성 순서대로)
3. `emit()`된 이벤트를 처리 (이벤트 규칙)
4. 목표 확인 → 달성 시 정지

같은 시드와 같은 명령이면 결과가 항상 같다. 그래서 저장 파일 없이 **명령 기록만으로 리플레이**가 가능하다.

### 오류 확인

룰팩을 불러올 때 모든 식을 미리 검사해서, 없는 값·속성·타입·함수, 조건식 안의 `spawn()` 같은 실수를 **한꺼번에** 위치와 함께 알려준다.

```
룰팩 검사 실패 (2건)
  - rules[eat].if: 전역 값 'world.gold'이(가) 정의되지 않았습니다
  - rules[eat].do[1]: 'citizen' 타입에 속성 'mood'이(가) 없습니다
```
