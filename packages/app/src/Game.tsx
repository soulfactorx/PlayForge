import { CompileError, Simulation, SimulationError, type Diagnostic } from '@playforge/core';
import { MapRenderer, TILE } from '@playforge/render';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { fmt, timeText } from './format';
import type { PackEntry } from './packs';
import { SidePanel } from './SidePanel';

const SPEEDS = [0, 1, 2, 4, 8] as const;
const KEY_DIRS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};

interface Props {
  rulepack: PackEntry['rulepack'];
  scenario: PackEntry['scenarios'][number];
  onExit: () => void;
}

function saveKey(scenarioId: string) {
  return `playforge.save.${scenarioId}`;
}

export function Game({ rulepack, scenario, onExit }: Props) {
  const [packSource, setPackSource] = useState<unknown>(rulepack);
  const [sim, setSim] = useState(() => Simulation.create(rulepack, scenario));
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [, refresh] = useReducer((x: number) => x + 1, 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const heldDir = useRef<[number, number] | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const avatarMode = sim.scenario.controlMode === 'avatar' && sim.avatar !== null;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2500);
  }, []);

  /** 렌더러 생성, 크기 맞춤 */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const r = new MapRenderer(canvas);
    rendererRef.current = r;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const { clientWidth, clientHeight } = wrapRef.current!;
      canvas.width = Math.max(1, Math.floor(clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(clientHeight * dpr));
      if (sim.scenario.controlMode === 'avatar' && sim.avatar) {
        r.camera.zoom = Math.max(2, Math.min(8, Math.round(canvas.height / (TILE * 12))));
      } else {
        r.fitMap(sim);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapRef.current!);
    return () => ro.disconnect();
  }, [sim]);

  /** 게임 루프: 배속에 맞춰 틱을 돌리고 매 프레임 그린다 */
  useEffect(() => {
    const r = rendererRef.current!;
    const tps = sim.pack.ui.ticksPerSecond;
    const moveAction = sim.pack.ui.moveAction;
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(250, now - last);
      last = now;
      const sp = speedRef.current;
      if (sp > 0 && sim.status === 'running' && !error) {
        acc += (dt / 1000) * tps * sp;
        let steps = 0;
        try {
          while (acc >= 1 && steps < 400 && sim.status === 'running') {
            const dir = heldDir.current;
            if (dir && moveAction && sim.avatar) {
              sim.dispatch({ action: moveAction, target: sim.avatar.id, params: { dx: dir[0], dy: dir[1] } });
            }
            r.beforeStep(sim);
            sim.step();
            r.afterStep(sim);
            acc -= 1;
            steps++;
          }
        } catch (err) {
          setError(err instanceof SimulationError ? err.message : String(err));
        }
        if (steps >= 400) acc = 0;
      }
      if (sim.scenario.controlMode === 'avatar' && sim.avatar) {
        const a = sim.avatar;
        // 카메라는 아바타를 부드럽게 따라간다
        r.camera.x += (Number(a.props.x) + 0.5 - r.camera.x) * 0.15;
        r.camera.y += (Number(a.props.y) + 0.5 - r.camera.y) * 0.15;
      }
      r.selectedId = selected;
      r.render(sim, sp > 0 ? Math.min(1, acc) : 1, now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sim, selected, error]);

  /** 패널 갱신 (초당 5회) */
  useEffect(() => {
    const id = window.setInterval(refresh, 200);
    return () => window.clearInterval(id);
  }, []);

  /** 키보드: 아바타 이동, 스페이스 = 일시정지 */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('textarea, input, select')) return;
      if (e.key === ' ') {
        e.preventDefault();
        setSpeed((s) => (s === 0 ? 1 : 0));
        return;
      }
      const dir = KEY_DIRS[e.key];
      if (dir && sim.pack.ui.moveAction && sim.avatar) {
        e.preventDefault();
        heldDir.current = dir;
        if (speedRef.current === 0) setSpeed(1);
      }
    };
    const up = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (dir && heldDir.current === dir) heldDir.current = null;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [sim]);

  /** 마우스: 클릭 선택, 휠 확대, 드래그 이동 */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const r = rendererRef.current!;
    let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
    const pos = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = canvas.width / rect.width;
      return [(e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr] as const;
    };
    const onDown = (e: MouseEvent) => {
      drag = { x: e.clientX, y: e.clientY, cx: r.camera.x, cy: r.camera.y, moved: false };
    };
    const onMove = (e: MouseEvent) => {
      const [px, py] = pos(e);
      const [wx, wy] = r.toWorld(px, py);
      r.hoverTile = { x: Math.floor(wx), y: Math.floor(wy) };
      if (drag && (e.buttons & 1)) {
        const dpr = canvas.width / canvas.getBoundingClientRect().width;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved && !(sim.scenario.controlMode === 'avatar' && sim.avatar)) {
          r.camera.x = drag.cx - (dx * dpr) / (TILE * r.camera.zoom);
          r.camera.y = drag.cy - (dy * dpr) / (TILE * r.camera.zoom);
        }
      }
    };
    const onUp = (e: MouseEvent) => {
      if (drag && !drag.moved) {
        const [px, py] = pos(e);
        const hit = r.pick(sim, px, py);
        setSelected(hit.entity?.id ?? null);
      }
      drag = null;
    };
    const onLeave = () => {
      r.hoverTile = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      r.camera.zoom = Math.max(1, Math.min(10, r.camera.zoom + (e.deltaY < 0 ? 1 : -1)));
    };
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('mouseleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('mousedown', onDown);
      canvas.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      canvas.removeEventListener('mouseleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [sim]);

  const restart = useCallback(
    (source: unknown = packSource): Diagnostic[] | null => {
      try {
        const next = Simulation.create(source, scenario);
        setPackSource(source);
        setSim(next);
        setSelected(null);
        setError(null);
        setSpeed(1);
        return null;
      } catch (err) {
        if (err instanceof CompileError) return err.diagnostics;
        return [{ path: '(전체)', message: String(err) }];
      }
    },
    [packSource, scenario],
  );

  const save = () => {
    try {
      localStorage.setItem(saveKey(sim.scenario.id), JSON.stringify(sim.save()));
      notify('저장했습니다');
    } catch {
      notify('이 브라우저에서는 저장할 수 없습니다');
    }
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(saveKey(sim.scenario.id));
      if (!raw) return notify('저장된 게임이 없습니다');
      setSim(Simulation.load(packSource, scenario, JSON.parse(raw)));
      setSelected(null);
      setError(null);
      notify('불러왔습니다');
    } catch (err) {
      notify(`불러오기 실패: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const hud = sim.pack.ui.hud;

  return (
    <div className="game">
      <header className="topbar">
        <button className="ghost" onClick={onExit} title="처음으로">
          ←
        </button>
        <div className="title">
          <strong>{sim.scenario.name}</strong>
          <span className="muted">{timeText(sim)}</span>
        </div>
        <div className="hud">
          {hud.map((k) => (
            <div key={k} className="stat">
              <span>{sim.pack.globals[k]?.label ?? k}</span>
              <b>{fmt(sim.globalValues[k] ?? null)}</b>
            </div>
          ))}
        </div>
        <div className="speed" role="group" aria-label="속도">
          {SPEEDS.map((s) => (
            <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)}>
              {s === 0 ? '❚❚' : `${s}x`}
            </button>
          ))}
        </div>
        <div className="file">
          <button onClick={save}>저장</button>
          <button onClick={load}>불러오기</button>
        </div>
      </header>

      <div className="stage" ref={wrapRef}>
        <canvas ref={canvasRef} />
        {avatarMode && <div className="hint">방향키/WASD 이동 · 스페이스 일시정지</div>}
        {sim.outcome && (
          <div className="overlay">
            <div className={`card ${sim.outcome.result}`}>
              <h2>{sim.outcome.result === 'win' ? '승리!' : '패배'}</h2>
              <p>{sim.outcome.label}</p>
              <p className="muted">{timeText(sim)}</p>
              <button onClick={() => restart()}>다시 하기</button>
            </div>
          </div>
        )}
        {error && (
          <div className="overlay">
            <div className="card lose">
              <h2>규칙 실행 오류</h2>
              <pre>{error}</pre>
              <p className="muted">룰 편집 탭에서 고친 뒤 적용하세요.</p>
              <button onClick={() => restart()}>처음부터 다시</button>
            </div>
          </div>
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>

      <SidePanel
        sim={sim}
        selected={selected}
        onSelect={setSelected}
        packSource={packSource}
        onApplyPack={restart}
        notify={notify}
      />
    </div>
  );
}
