import { CompileError, Simulation, SimulationError, type Diagnostic } from '@playforge/core';
import { MapRenderer, type Resolution } from '@playforge/render';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Controls } from './Controls';
import { fmt, skyHour, timeText } from './format';
import type { PackEntry } from './packs';
import { ResolutionPicker, LIGHTS, loadLight, loadResolution, saveLight, saveResolution, type LightMode } from './settings';
import { PalettePicker } from './ArtStyle';
import { SidePanel } from './SidePanel';
import { ThemeToggle } from './theme';

const SPEEDS = [0, 1, 2, 4, 8] as const;
type Dir = [number, number];
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};
/** 아바타 모드에서 화면 높이에 보일 타일 수 */
const AVATAR_VIEW_TILES = 11;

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
  const [res, setRes] = useState<Resolution>(loadResolution);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [, refresh] = useReducer((x: number) => x + 1, 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const heldDir = useRef<Dir | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const [light, setLight] = useState(loadLight);
  const lightRef = useRef(light);
  lightRef.current = light;
  const resRef = useRef(res);
  resRef.current = res;

  const avatarMode = sim.scenario.controlMode === 'avatar' && sim.avatar !== null;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2500);
  }, []);

  /** 이동 시작/정지 (키보드·가상 방향키 공통) */
  const setDir = useCallback((dir: Dir | null) => {
    heldDir.current = dir;
    if (dir && speedRef.current === 0) setSpeed(1);
  }, []);

  /** 렌더러 생성, 크기 맞춤 */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const r = new MapRenderer(canvas);
    r.setResolution(resRef.current);
    rendererRef.current = r;
    let first = true;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const { clientWidth, clientHeight } = wrapRef.current!;
      canvas.width = Math.max(1, Math.floor(clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(clientHeight * dpr));
      if (!first) return;
      first = false;
      if (sim.scenario.controlMode === 'avatar' && sim.avatar) {
        r.setTileScreenSize(canvas.height / AVATAR_VIEW_TILES);
        r.centerOn(Number(sim.avatar.props.x) + 0.5, Number(sim.avatar.props.y) + 0.5);
      } else {
        r.fitMap(sim);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapRef.current!);
    return () => ro.disconnect();
  }, [sim]);

  /** 해상도 변경: 화면의 타일 크기는 유지 */
  useEffect(() => {
    rendererRef.current?.setResolution(res);
    saveResolution(res);
  }, [res]);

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
      r.hour = skyHour(sim, lightRef.current);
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
        setDir(dir);
      }
    };
    const up = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (dir && heldDir.current === dir) setDir(null);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [sim, setDir]);

  /** 포인터(마우스·터치): 탭/클릭 선택, 드래그 이동, 휠 확대 */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const r = rendererRef.current!;
    let drag: { id: number; x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
    const ratio = () => canvas.width / canvas.getBoundingClientRect().width;
    const pos = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return [(e.clientX - rect.left) * ratio(), (e.clientY - rect.top) * ratio()] as const;
    };
    const onDown = (e: PointerEvent) => {
      if (drag) return; // 두 번째 손가락은 무시
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: r.camera.x, cy: r.camera.y, moved: false };
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        const [px, py] = pos(e);
        const [wx, wy] = r.toWorld(px, py);
        r.hoverTile = { x: Math.floor(wx), y: Math.floor(wy) };
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
      if (drag.moved && !(sim.scenario.controlMode === 'avatar' && sim.avatar)) {
        r.camera.x = drag.cx - (dx * ratio()) / r.scale;
        r.camera.y = drag.cy - (dy * ratio()) / r.scale;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved) {
        const [px, py] = pos(e);
        const hit = r.pick(sim, px, py);
        setSelected(hit.entity?.id ?? null);
      }
      drag = null;
    };
    const onCancel = () => {
      drag = null;
    };
    const onLeave = () => {
      r.hoverTile = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      r.zoomBy(e.deltaY < 0 ? 1 : -1);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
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
        <button className="ghost" onClick={onExit} title="처음으로" aria-label="처음으로">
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
          <ResolutionPicker value={res} onChange={setRes} />
          <PalettePicker />
          <label className="res-picker" title="자동: 게임 시각에 따라 하늘빛이 바뀝니다. 어두워지면 불이 켜집니다">
            <span>하늘</span>
            <select id="game-light" value={light} onChange={(e) => { setLight(e.target.value as LightMode); saveLight(e.target.value as LightMode); }}>
              {(Object.keys(LIGHTS) as LightMode[]).map((k) => (
                <option key={k} value={k}>
                  {LIGHTS[k]}
                </option>
              ))}
            </select>
          </label>
          <ThemeToggle />
          <button onClick={save}>저장</button>
          <button onClick={load}>불러오기</button>
        </div>
      </header>

      <div className="stage" ref={wrapRef}>
        <canvas ref={canvasRef} />
        <Controls
          sim={sim}
          avatarMode={avatarMode}
          onDir={setDir}
          onZoom={(d) => rendererRef.current?.zoomBy(d)}
          notify={notify}
        />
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
        res={res}
        selected={selected}
        onSelect={setSelected}
        packSource={packSource}
        onApplyPack={restart}
        notify={notify}
      />
    </div>
  );
}
