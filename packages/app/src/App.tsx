import { useState } from 'react';
import { Gallery } from './Gallery';
import { Game } from './Game';
import { PACKS, type PackEntry } from './packs';
import { ThemeToggle } from './theme';
import { Workshop } from './Workshop';
import { CharacterStudio } from './CharacterStudio';

type Screen =
  | { kind: 'menu' }
  | { kind: 'gallery' }
  | { kind: 'workshop' }
  | { kind: 'studio' }
  | { kind: 'game'; rulepack: PackEntry['rulepack']; scenario: PackEntry['scenarios'][number] };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });

  if (screen.kind === 'game') {
    return <Game rulepack={screen.rulepack} scenario={screen.scenario} onExit={() => setScreen({ kind: 'menu' })} />;
  }
  if (screen.kind === 'gallery') return <Gallery onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'workshop') return <Workshop onExit={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'studio') return <CharacterStudio onExit={() => setScreen({ kind: 'menu' })} />;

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
            <span>일러스트의 특징을 읽어 4방향으로 걷고 움직이는 게임 캐릭터를 만듭니다. 날개·꼬리·귀도 고를 수 있습니다.</span>
          </button>
          <button className="scenario" onClick={() => setScreen({ kind: 'workshop' })}>
            <strong>도트 공방</strong>
            <span>일러스트 한 장으로 캐릭터·아이템·배경 타일을 만들어 게임에 넣습니다.</span>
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
