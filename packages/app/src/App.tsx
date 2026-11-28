import { useState } from 'react';
import { Gallery } from './Gallery';
import { Game } from './Game';
import { PACKS, type PackEntry } from './packs';

type Screen =
  | { kind: 'menu' }
  | { kind: 'gallery' }
  | { kind: 'game'; rulepack: PackEntry['rulepack']; scenario: PackEntry['scenarios'][number] };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });

  if (screen.kind === 'game') {
    return <Game rulepack={screen.rulepack} scenario={screen.scenario} onExit={() => setScreen({ kind: 'menu' })} />;
  }
  if (screen.kind === 'gallery') return <Gallery onExit={() => setScreen({ kind: 'menu' })} />;

  return (
    <div className="menu">
      <header className="menu-head">
        <h1>PlayForge</h1>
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
        <button className="link" onClick={() => setScreen({ kind: 'gallery' })}>
          도트 에셋 갤러리 보기 →
        </button>
      </main>
    </div>
  );
}
