# PlayForge

데이터로 장르를 정의하는 범용 시뮬레이션 엔진. 엔진 코어는 장르를 모르고, 장르는 **룰팩(JSON)** 으로 정의한다.

## 현재 진행 상황

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| 1 | 엔진 코어 (엔티티·속성·규칙·틱·저장, 규칙 언어) | 완료: 카페 룰팩 헤드리스 실행 |
| 2 | MVP 플레이 (도트 월드 렌더러, 관리자·아바타 모드, 국가 운영 룰팩) | 완료: 웹에서 카페·국가 운영 플레이 |
| 3 | 파츠 조합 캐릭터 | 완료: 기준 몸체 + 파츠 조합, 17가지 동작 x 4방향, 필터·프리셋·무작위·파츠 편집기 |
| 3.5 | 파츠 조합 타일·아이템 | 예정 |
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
  src/doll/      파츠 조합 캐릭터: 기준 몸체·관절(rig), 동작(anims), 조합기(compose), 기본 파츠(lib-*), 프리셋, 무작위, JSON 저장
packages/app/    웹 플레이 화면 (React): HUD, 배속, 도트 해상도, 정보·명령 패널, 기록, 룰 편집기, 캐릭터 공방·파츠 편집기, 에셋 갤러리,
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

### 캐릭터 공방 (파츠 조합)

모든 캐릭터는 **같은 기준 몸체**(32px, 2.5등신, 머리·몸통·팔·다리 비율 고정)를 쓰고 **파츠를 조합**해 만든다.

- **자리 20곳**: 몸체, 머리카락, 눈, 눈썹, 코, 입, 볼, 수염, 얼굴 장식, 귀·뿔, 모자, 상의, 하의, 신발, 장갑, 목, 등, 꼬리, 무기, 보조 손
- **기본 파츠 약 150개** (머리 14, 모자 14, 상의 15, 무기 14, 보조 손 10, 눈 14 …). 프리셋 22종 (모험가·기사·마법사·궁수·닌자·왕·공주·바리스타·해적·악마·천사 …)
- **부위에 붙는 레이어**: 파츠는 방향(앞·옆·뒤)마다 몸의 부위(몸통·머리·팔·다리·등 뒤·머리 뒤·꼬리·손)에 붙은 도트 레이어다.
  부위는 관절(목·어깨·골반·손)을 기준으로 움직이므로 파츠를 한 번 그리면 **모든 동작이 자동으로 따라 움직인다**. 오른쪽은 왼쪽을 뒤집는다
- **동작 17가지**: 대기, 걷기, 달리기, 점프, 앉기, 베기, 찌르기, 활쏘기, 마법, 피격(번쩍), 쓰러짐, 줍기, 사용, 일하기, 기쁨, 슬픔, 화남.
  `attack`(게임의 `action`)은 **무기 종류에 맞는 공격**으로 바뀐다 (검 → 베기, 창 → 찌르기, 활 → 활쏘기, 지팡이 → 마법, 곡괭이 → 일하기). 무기는 손을 따라 돌고 효과(궤적·화살·별·하트·눈물)가 붙는다
- **색 채널**: 파츠는 색 대신 채널(피부·머리색·눈동자·주색·보조색·포인트·금속·나무·금 …)과 명암 단계로 칠한다.
  같은 파츠를 캐릭터마다 다른 색으로 쓰고, 명암 단계는 OKLab으로 자동 계산한다. 외곽선·팔 경계·먼 팔다리 어둡게는 자동
- **회전**: Scale2x를 두 번 적용한 4배 그림에서 뽑아 도트가 덜 깨지게 돈다 (RotSprite 방식)
- **찍어 내기**: 꼬리표 필터(판타지·현대·동물·직업 …)와 검색, 자리 잠금(🔒), 무작위, '여러 명 찍기'(20명), 색은 그대로 두기
- **저장·내보내기**: 내 캐릭터(게임 속 인물 대신 쓰기), 내 프리셋, 스프라이트 시트 PNG + 위치 JSON(다른 게임용), 조합 JSON,
  내 파츠·프리셋 세트 JSON (가져오기 가능). 모두 이 브라우저(localStorage)에 저장

### 파츠 편집기

- 방향(앞·옆·뒤) x 부위 x 앞뒤 순서별 레이어를, 기준 몸체(지금 캐릭터)를 밑그림으로 깔고 칠한다
- 펜·지우개·채우기·스포이트, 좌우 대칭, 되돌리기, 이동, 뒤집기, 다른 방향으로 복사
- 색 채널 17개 x 명암 5단계 ('자동'은 이웃을 보고 밝고 어두운 곳을 정한다)
- 무기는 손을 기준으로 위를 향해 그리고 종류(베기·찌르기·활·마법·도구)와 긴 무기 여부를 정한다
- 그리는 동안 오른쪽에서 걷기·공격 등으로 바로 움직여 본다. 기본 파츠는 복사본으로 편집된다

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
