import type { Simulation } from '@playforge/core';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

type Dir = [number, number];

interface Props {
  sim: Simulation;
  avatarMode: boolean;
  onDir: (dir: Dir | null) => void;
  onZoom: (d: 1 | -1) => void;
  notify: (msg: string) => void;
}

/** 화면 위 조작: 확대/축소(항상), 가상 방향키·빠른 행동(아바타 모드) */
export function Controls({ sim, avatarMode, onDir, onZoom, notify }: Props) {
  return (
    <>
      <div className="zoom-ctl" role="group" aria-label="확대">
        <button aria-label="확대" onClick={() => onZoom(1)}>
          +
        </button>
        <button aria-label="축소" onClick={() => onZoom(-1)}>
          −
        </button>
      </div>
      {avatarMode && (
        <>
          <DPad onDir={onDir} />
          <QuickActions sim={sim} notify={notify} />
        </>
      )}
    </>
  );
}

/**
 * 가상 방향키. 누른 채로 손가락을 미끄러뜨리면 방향이 바뀐다.
 * 중심에서의 각도로 상하좌우를 고르고, 가운데 작은 영역은 멈춤.
 */
function DPad({ onDir }: { onDir: (dir: Dir | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const pointer = useRef<number | null>(null);

  const update = (e: ReactPointerEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < rect.width * 0.12) {
      setActive(null);
      onDir(null);
      return;
    }
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    const name = dir[0] === 1 ? 'right' : dir[0] === -1 ? 'left' : dir[1] === 1 ? 'down' : 'up';
    if (name !== active) {
      setActive(name);
      onDir(dir);
      navigator.vibrate?.(8);
    }
  };

  const end = () => {
    pointer.current = null;
    setActive(null);
    onDir(null);
  };

  return (
    <div
      ref={ref}
      className="dpad"
      role="group"
      aria-label="이동 방향키"
      onPointerDown={(e) => {
        e.preventDefault();
        pointer.current = e.pointerId;
        ref.current!.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) update(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {(['up', 'left', 'right', 'down'] as const).map((d) => (
        <span key={d} className={`arrow ${d} ${active === d ? 'on' : ''}`} aria-hidden="true" />
      ))}
    </div>
  );
}

/** 플레이어 전용 명령 중 매개변수가 없는 것을 한 번에 누를 수 있게 */
function QuickActions({ sim, notify }: { sim: Simulation; notify: (msg: string) => void }) {
  const me = sim.avatar;
  if (!me) return null;
  const list = sim
    .availableActions(me.id)
    .filter((a) => a.avatarOnly && a.id !== sim.pack.ui.moveAction && Object.keys(a.params).length === 0);
  // 지금 할 수 있는 것만 (화면을 덜 가리도록). 나머지는 아래 패널에서 볼 수 있다
  const shown = list.filter((a) => a.available).slice(0, 4);
  if (!shown.length) return null;
  return (
    <div className="quick" role="group" aria-label="빠른 행동">
      {shown.map((a) => (
        <button
          key={a.id}
          title={a.description}
          onClick={() => {
            try {
              sim.dispatch({ action: a.id, target: me.id });
              notify(a.label);
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}
