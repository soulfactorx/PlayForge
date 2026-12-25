import { useState } from 'react';
import { Gallery } from './Gallery';
import { Game } from './Game';
import { PACKS, type PackEntry } from './packs';
import { ThemeToggle } from './theme';
import { DollStudio } from './DollStudio';
import { FxStudio } from './FxStudio';
import { SceneStudio } from './SceneStudio';
import { TileStudio } from './TileStudio';

type Screen =
  | { kind: 'menu' }
  | { kind: 'gallery' }
  | { kind: 'studio' }
  | { kind: 'tiles' }
  | { kind: 'scene' }
  | { kind: 'fx' }
  | { kind: 'game'; rulepack: PackEntry['rulepack']; scenario: PackEntry['scenarios'][number] };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });

  if (screen.kind === 'game') {
    return <Game rulepack={screen.rulepack} scenario={screen.scenario} onExit={() => setScreen({ kind: 'menu' })} />;
  }
  if (screen.kind === 'gallery') return <Gallery onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'studio') return <DollStudio onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'tiles') return <TileStudio onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'scene') return <SceneStudio onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'fx') return <FxStudio onExit={() => setScreen({ kind: 'menu' })} />;

  return (
    <div className="menu">
      <header className="menu-head">
        <div className="head-row">
          <h1>PlayForge</h1>
          <ThemeToggle />
        </div>
        <p>규칙을 만들면 게임이 되는 시뮬레이션 샌드박스</p>
      </header>
      <main className="menu-list">
        {PACKS.map((p) => (
          <section key={p.rulepack.id} className="pack">
            <h2>{p.rulepack.name}</h2>
            {p.rulepack.description && <p className="muted">{p.rulepack.description}</p>}
            <div className="scenarios">
              {p.scenarios.map((s) => (
                <button
                  key={s.id}
                  className="scenario"
                  onClick={() => setScreen({ kind: 'game', rulepack: p.rulepack, scenario: s })}
                >
                  <strong>{s.name}</strong>
                  {s.description && <span>{s.description}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
        <section className="pack tools-row">
          <button className="scenario" onClick={() => setScreen({ kind: 'studio' })}>
            <strong>캐릭터 공방</strong>
            <span>기준 몸체에 머리·옷·신발·무기 등 파츠를 조합해 캐릭터를 찍어 냅니다. 27가지 동작, 4방향, 파츠 편집기.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'tiles' })}>
            <strong>타일 공방</strong>
            <span>재질·색·장식·테두리를 조합해 이어지는 타일을, 모양과 색을 골라 나무·바위·보석을 만들어 게임에 씁니다.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'scene' })}>
            <strong>장면 공방</strong>
            <span>배경 앞에 캐릭터·동물·물건·효과를 놓고 걸어 다녀 봅니다. PNG·GIF로 저장.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'fx' })}>
            <strong>이펙트 공방</strong>
            <span>불·폭발·마법·날씨·보상 등 픽셀 효과 497종. 색을 바꾸고 캐릭터에 입혀 보고, 시트로 내보내거나 게임에 띄웁니다.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'gallery' })}>
            <strong>도트 에셋 갤러리</strong>
            <span>기본 스프라이트, 내 에셋, 함께 든 물건·건물·적·동물 125종을 보고 게임 그림을 바꿉니다.</span>
          </button>
        </section>
      </main>
    </div>
  );
}
