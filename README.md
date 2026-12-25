# PlayForge

데이터로 장르를 정의하는 범용 시뮬레이션 엔진. 엔진 코어는 장르를 모르고, 장르는 **룰팩(JSON)** 으로 정의한다.

## 현재 진행 상황

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| 1 | 엔진 코어 (엔티티·속성·규칙·틱·저장, 규칙 언어) | 완료: 카페 룰팩 헤드리스 실행 |
| 2 | MVP 플레이 (도트 월드 렌더러, 관리자·아바타 모드, 국가 운영 룰팩) | 완료: 웹에서 카페·국가 운영 플레이 |
| 3 | 파츠 조합 캐릭터 | 완료: 기준 몸체 + 파츠 조합, 27가지 동작 x 4방향, 필터·프리셋·무작위·파츠 편집기 |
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
packages/pixelfx/ pixelfx(MIT) 사본: 코드로 그리는 픽셀 효과 244종
packages/codixel/ codixel(MIT) 사본: 나무·바위·점묘·GIF 저장 (타일 공방·장면 공방이 씀)
packages/assets/  함께 든 그림 125종: 물건·건물·적·동물 (tools/bake-assets.py로 구움)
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
| 효과 (do 안에서만) | `spawn("타입", x?, y?) destroy(e) move_toward(e, x, y, 칸?) emit("이벤트", 값?) log(텍스트) vfx("효과", e)` |

### 캐릭터 공방 (파츠 조합)

모든 캐릭터는 **같은 기준 몸체**(32px, 2.5등신, 머리·몸통·팔·다리 비율 고정)를 쓰고 **파츠를 조합**해 만든다.

- **자리 20곳**: 몸체, 머리카락, 눈, 눈썹, 코, 입, 볼, 수염, 얼굴 장식, 귀·뿔, 모자, 상의, 하의, 신발, 장갑, 목, 등, 꼬리, 무기, 보조 손
- **기본 파츠 약 150개** (머리 14, 모자 14, 상의 15, 무기 14, 보조 손 10, 눈 14 …). 프리셋 22종 (모험가·기사·마법사·궁수·닌자·왕·공주·바리스타·해적·악마·천사 …)
- **부위에 붙는 레이어**: 파츠는 방향(앞·옆·뒤)마다 몸의 부위(몸통·머리·팔·다리·등 뒤·머리 뒤·꼬리·손)에 붙은 도트 레이어다.
  부위는 관절(목·어깨·골반·손)을 기준으로 움직이므로 파츠를 한 번 그리면 **모든 동작이 자동으로 따라 움직인다**. 오른쪽은 왼쪽을 뒤집는다
- **동작 27가지**: 대기, 걷기, 달리기, 점프, 앉기, 베기, 찌르기, 활쏘기, 마법, 피격(번쩍), 쓰러짐, 줍기, 사용, 일하기, 기쁨, 슬픔, 화남,
  손 흔들기, 박수, 인사, 이야기, 먹기, 마시기, 놀람, 기지개, 잠자기, 졸기 (일상 동작은 무기를 내려놓는다).
  `attack`(게임의 `action`)은 **무기 종류에 맞는 공격**으로 바뀐다 (검 → 베기, 창 → 찌르기, 활 → 활쏘기, 지팡이 → 마법, 곡괭이 → 일하기). 무기는 손을 따라 돌고 효과(궤적·화살·별·하트·눈물)가 붙는다
- **색 채널**: 파츠는 색 대신 채널(피부·머리색·눈동자·주색·보조색·포인트·금속·나무·금 …)과 명암 단계로 칠한다.
  같은 파츠를 캐릭터마다 다른 색으로 쓰고, 명암 단계는 OKLab으로 자동 계산한다. 외곽선·팔 경계·먼 팔다리 어둡게는 자동
- **회전**: Scale2x를 두 번 적용한 4배 그림에서 뽑아 도트가 덜 깨지게 돈다 (RotSprite 방식)
- **찍어 내기**: 꼬리표 필터(판타지·현대·동물·직업 …)와 검색, 자리 잠금(🔒), 무작위, '여러 명 찍기'(20명), 색은 그대로 두기
- **저장·내보내기**: 내 캐릭터(게임 속 인물 대신 쓰기), 내 프리셋, 스프라이트 시트 PNG + 위치 JSON(다른 게임용), 조합 JSON,
  내 파츠·프리셋 세트 JSON (가져오기 가능). 모두 이 브라우저(localStorage)에 저장

### 이펙트 공방 (pixelfx)

[pixelfx](https://github.com/patch-gg/pixelfx)(Patch, MIT)의 픽셀 효과 244종을 `packages/pixelfx`에 그대로 넣었다 (코드만, 원본 NOTICE 포함. MIT가 아닌 갤러리 글꼴은 뺐다).

- 이펙트 공방: 21개 분류(한국어 이름), 찾기, 실시간 재생, 색 바꾸기(불꽃·얼음·독·신성·어둠·피·분홍), 좌우 뒤집기, 다른 모양(seed),
  바탕·확대, **캐릭터에 입히는 효과**(빙결·중독·석화 등)는 내 캐릭터 모양에 입혀 본다, 스프라이트 시트(PNG + Aseprite JSON) 내보내기
- 게임: 규칙에서 `vfx("ui/coin-collect", self)` 또는 `vfx("weather/rain", x, y)`. 엔티티를 주면 그 엔티티를 따라다닌다.
  화면에만 그리며 게임 상태·저장·해시에는 들어가지 않는다. 반복 효과는 몇 초 뒤 사라진다
- 효과의 도트 크기는 캐릭터와 같고(타일 1칸 = 32도트), 게임 팔레트가 있으면 효과 색도 팔레트로 맞춘다
- 카페: 판매(동전), 바리스타 고용(펑), 교육(레벨 업), 휴식(잠), 기다리다 떠난 손님(느낌표).
  국가 운영: 일하기(동전), 쉬기(잠), 수련(레벨 업), 기사 서임(축복), 왕위(불꽃놀이), 영지 접수(전리품 빛), 축제(꽃가루), 반란(연막) 등
- 효과 코드(약 1.1MB)는 처음 쓸 때 따로 불러온다

여기에 **PVFX Foundry**(CC0) 그림 효과 253종을 더했다 (`vfx("pvfx/fire/campfire", self)`). 분류마다 시트 한 장이라 그 분류를 처음 볼 때만 받는다.
시트 파일(`pvfx/`)이 옆에 없는 곳에서는 pixelfx 효과만 나온다. 모든 효과는 GIF로도 내보낸다.

### 타일 공방

- **타일** = 바탕 재질 15종(풀밭·흙·모래·눈·조약돌·자갈·석판·벽돌·나무·물·용암·얼음·이끼·융단·대리석) + 색 + 장식 9종 + 무늬 크기 + 테두리.
  무늬가 칸 크기로 감겨 이음새가 없다. 물과 용암은 움직인다
- **테두리**(둥근·절벽)를 켜면 이웃에 따라 모양이 바뀌는 16장(위 1·오른쪽 2·아래 4·왼쪽 8)을 만들고, 게임에서도 이웃을 보고 자동으로 고른다
- **오브젝트** 7종: 둥근 나무, 가지 나무, 침엽수, 덤불, 바위, 보석(반짝임), 풀숲(흔들림)
- 꼬리표 필터, 무작위, 24개 찍기, 색 고정, 내 타일 저장, 게임 타일 대신 쓰기, PNG·GIF·JSON

### 장면 공방

옆에서 본 배경 6종(들판·숲·겨울·사막·노을·동굴)이 층마다 다른 빠르기로 움직인다. 캐릭터·동물·물건·효과를 놓고 끌어 옮기고,
층 순서·숨기기·동작을 바꾸고, 방향키나 버튼으로 걸어 다닌다. PNG·GIF(제자리·걷기)·JSON으로 내보낸다.

### 밤낮 조명

게임 위쪽 '하늘'에서 자동·낮·노을·밤을 고른다. 자동은 게임 시계를 따른다(하루가 30초도 안 되는 국가 운영은 번쩍거리지 않게 늘 낮).
어두워지면 집·탁자·내 캐릭터 둘레가 밝아진다. 빛은 네 단계 고리로 끊어지고 경계에만 점묘를 찍는다.

### 도트 그림 규칙 (적용한 것)

픽셀 아트 가이드(Mopan, "How to Make Real Pixel Art Games with AI")의 8가지 원칙 중 이 앱에 맞는 것을 넣었다.

| 원칙 | 적용 |
| --- | --- |
| 1. 한 격자 | 도트 해상도 기본값을 캐릭터와 같은 32px로 (다른 해상도는 캐릭터를 늘이거나 줄여 도트 크기가 섞인다) |
| 2. 정수 배율 | 이미 적용: 화면 확대는 해상도의 정수 배, 그리는 위치는 정수 픽셀, 시뮬레이션은 고정 틱 |
| 3. 한 팔레트 | **게임 팔레트**: PlayForge 16 · PICO-8 · Sweetie 16 · Endesga 32 · DawnBringer 32 · Pixelorama 56 또는 파일(.hex·.gpl·.pal·Pixelorama .json·PNG) 가져오기. 캐릭터·타일·효과의 모든 색을 마지막에 팔레트 색으로 맞추고, 명암 단계는 밝기 순서를 지켜 고른다. 명암 색은 그늘은 푸르게·밝은 쪽은 따뜻하게 (OKLab) |
| 4. 한 빛 | 빛은 왼쪽 위. **선택적 외곽선**: 빛 받는 쪽은 옆 색의 어두운 색, 그늘 쪽은 검정에 가깝게 (검은 외곽선도 고를 수 있음). 편집기의 **외톨이 도트 표시** |
| 6. 정수 픽셀 움직임 | 회전은 Scale2x 기반 (RotSprite 방식). **프레임마다 길이**: 준비·마무리 자세를 길게, 걷기 6프레임, 대기 중 **숨쉬기·눈 깜빡임**, 맞으면 흰색 번쩍. 시트는 **Aseprite JSON**(프레임 길이·동작 이름표)으로 내보낸다 |
| 7. 생성 그림을 격자에 | 이미지 가져오기의 **도트 격자 맞추기**: 확대된 도트 그림이나 AI 도트풍 그림에서 격자 크기·시작점을 찾아, 칸마다 가장 많은 색 하나로 줄인다 (평균 내지 않음, 투명은 반 이상이면 불투명) |
| 8. 숫자로 확인 | 캐릭터 공방의 **흑백으로 보기**(명암만으로 구분되는지)와 **색 수** 표시 |

5(배경 층·시차)는 장면 공방에 넣었고, 픽셀 글꼴·스프라이트 쌓기는 나중 과제로 남긴다.

### 파츠 편집기

도구: 펜(픽셀 퍼펙트), 지우개, 선, 사각형, 원, 채우기, 색 바꾸기, 밝게·어둡게, 스포이트, 그림 옮기기. Ctrl+Z 되돌리기, Ctrl+Shift+Z 다시 하기.
이미지 가져오기는 칸 색을 고를 때 가는 외곽선을 살리고, 비슷한 색 잡티만 정리한다.

- 방향(앞·옆·뒤) x 부위 x 앞뒤 순서별 레이어를, 기준 몸체(지금 캐릭터)를 밑그림으로 깔고 칠한다
- 펜·지우개·채우기·스포이트, 좌우 대칭, 되돌리기, 이동, 뒤집기, 다른 방향으로 복사
- 색 채널 17개 x 명암 5단계 ('자동'은 이웃을 보고 밝고 어두운 곳을 정한다)
- 무기는 손을 기준으로 위를 향해 그리고 종류(베기·찌르기·활·마법·도구)와 긴 무기 여부를 정한다
- 그리는 동안 오른쪽에서 걷기·공격 등으로 바로 움직여 본다. 기본 파츠는 복사본으로 편집된다

#### 이미지 가져오기

일러스트나 다른 도트 툴의 그림에서 필요한 부분만 골라 지금 레이어에 넣는다 (AI 없음, 비용 없음).

- 넣는 방법: 그림 파일 열기, 클립보드에서 붙여넣기 (버튼 또는 Ctrl+V / ⌘V), 끌어다 놓기
- 고르기: 원본에서 끌어서 사각형으로 고르고 '그림 있는 곳에 딱 맞추기'. 배경은 가장자리와 이어진 배경색을 지운다
  (투명 PNG, 단색 배경, 투명 그림을 캡처한 체크무늬 배경). 범위 0이면 지우지 않는다
- 놓기: 편집 칸에서 '그림 옮기기' 도구로 끌고 (휠로 크기), 크기·각도·좌우 뒤집기를 맞춘다. 부위마다 처음 놓는 자리가 다르다
- **밑그림으로 따라 그리기**: 고른 그림을 편집 칸 밑에 반투명으로 깔고 그 위에 칠한다 (눈·입처럼 작은 부분에 알맞다)
- **도트로 바꾸기**: 칸마다 여러 점을 찍어 가장 많은 색 묶음을 고른다. 색은 k개로 묶고 (OKLab k-means),
  비슷한 색끼리 한 채널(머리색·주색 …)에 붙여 밝기 순서로 명암을 나눈다. 묶음마다 채널·명암을 바꾸거나 '넣지 않음'으로 뺄 수 있다.
  바깥 검은 선은 빼서 자동 외곽선과 겹치지 않게 하고, 채움 기준으로 가는 부분을 남길지 정한다
- **도트 그림 (다른 툴의 PNG)**: 색이 16개 이하이고 64px 이하면 원본 색 그대로, 1픽셀 = 1칸으로 놓는다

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

## 함께 쓴 오픈소스

- [pixelfx](https://github.com/patch-gg/pixelfx) © 2026 Patch, Hugo Duprez · MIT (`packages/pixelfx/LICENSE`, `NOTICE.md`)
- [codixel](https://github.com/mankidev/codixel) · MIT (`packages/codixel/LICENSE`): 나무·바위·풀·점묘·색 단계·GIF 저장
- [pixel-asset-gen](https://github.com/MozeeB/pixel-asset-gen) · MIT (`packages/assets/licenses`): 물건·건물·적 그림 113종
- [nb3-pixel-character-craft](https://github.com/cayden970207/nb3-pixel-character-craft) · 그림 CC0, 도구 MIT: 고양이·강아지·돼지·여우, 일상 동작 목록
- [PVFX Foundry](https://github.com/Sunghwan0112/spritecast) · CC0 (`packages/app/public/pvfx/LICENSE.txt`, spritecast에 담긴 것): 그림 효과 253종
- [Pixelorama](https://github.com/Orama-Interactive/Pixelorama) · MIT (`packages/app/THIRD_PARTY.txt`): 팔레트 2종, 편집 도구 구성 참고
- [pixel-cat](https://github.com/pyros-projects/pixel-cat) · MIT (`packages/app/THIRD_PARTY.txt`): 가져오기의 '가는 선 살리기' 표본 방식

생각만 참고하고 코드·그림은 가져오지 않은 것: pixelcore(밤낮 조명 원리), gorest-2d-animation-spritesheet-generator(장면 층 편집·걷기 시험),
Picxel(GPL-3.0, 비슷한 색 묶기), texel-studio(자체 라이선스, 재질 조합형 타일).
  - 일부 효과는 [Sprite Fusion pixel art VFX](https://www.spritefusion.com/pixel-art-vfx) © 2026 Hugo Duprez (MIT),
    동작 타이밍은 [Hollow Crown](https://github.com/rehan-remade/hollow-crown) © 2026 rehan-remade (MIT)를 바탕으로 한다
