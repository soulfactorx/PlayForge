import { useState } from 'react';
import { Gallery } from './Gallery';
import { Game } from './Game';
import { PACKS, type PackEntry } from './packs';
import { ThemeToggle } from './theme';
import { DollStudio } from './DollStudio';
import { FxStudio } from './FxStudio';

type Screen =
  | { kind: 'menu' }
  | { kind: 'gallery' }
  | { kind: 'studio' }
  | { kind: 'fx' }
  | { kind: 'game'; rulepack: PackEntry['rulepack']; scenario: PackEntry['scenarios'][number] };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });

  if (screen.kind === 'game') {
    return <Game rulepack={screen.rulepack} scenario={screen.scenario} onExit={() => setScreen({ kind: 'menu' })} />;
  }
  if (screen.kind === 'gallery') return <Gallery onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'studio') return <DollStudio onExit={() => setScreen({ kind: 'menu' })} />;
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
            <span>기준 몸체에 머리·옷·신발·무기 등 파츠를 조합해 캐릭터를 찍어 냅니다. 17가지 동작, 4방향, 파츠 편집기.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'fx' })}>
            <strong>이펙트 공방</strong>
            <span>불·폭발·마법·날씨·보상 등 픽셀 효과 244종. 색을 바꾸고 캐릭터에 입혀 보고, 시트로 내보내거나 게임에 띄웁니다.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'gallery' })}>
            <strong>도트 에셋 갤러리</strong>
            <span>기본 스프라이트와 내 에셋을 해상도별로 봅니다.</span>
          </button>
        </section>
      </main>
    </div>
  );
}
