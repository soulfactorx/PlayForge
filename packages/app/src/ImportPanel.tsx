import { CHANNELS, code, type Tone } from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHANNEL_LABEL } from './doll-ui';
import {
  bounds, convert, crop, detectGrid, foreground, guessMapping, reduceColors, snapToGrid,
  type ChannelName, type Grid, type Mapping, type SampleMode, type Placement, type RGBA, type Rect,
} from './image-import';

/** 파일·붙여넣은 그림 → RGBA (긴 변 maxSide로 줄임) */
export async function blobToRGBA(blob: Blob, maxSide = 1024): Promise<RGBA> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s));
    c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = s < 1;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    return { width: d.width, height: d.height, data: d.data };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** RGBA(+전경 표시) → 캔버스. 배경은 투명하게 */
export function rgbaCanvas(img: RGBA, mask?: Uint8Array): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  const d = ctx.createImageData(img.width, img.height);
  d.data.set(img.data);
  if (mask) for (let p = 0; p < mask.length; p++) if (!mask[p]) d.data[p * 4 + 3] = 0;
  ctx.putImageData(d, 0, 0);
  return c;
}

export interface Overlay {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  opacity: number;
}

const TONE_NAMES: [Tone, string][] = [[0, '자동'], [1, '어둡게'], [2, '그늘'], [3, '기본'], [4, '밝게']];

interface Props {
  /** 편집 칸 크기와 손 기준 원점 */
  gw: number;
  gh: number;
  /** 그림을 처음 놓을 자리 (칸 좌표)와 긴 변 칸 수 */
  anchor: [number, number];
  span: number;
  slot: string;
  skin: string;
  hair: string;
  hexOf: (v: number) => string;
  placement: Placement | null;
  setPlacement: (p: Placement | null) => void;
  onOverlay: (o: Overlay | null) => void;
  onApply: (codes: Uint8Array, replace: boolean) => void;
  onMoveTool: () => void;
}

/** 이미지 가져오기: 파일·붙여넣기 → 자르기 → 몸체 위에 놓기 → 밑그림 또는 도트 변환 */
export function ImportPanel(p: Props) {
  const [src, setSrc] = useState<{ img: RGBA; name: string } | null>(null);
  const [sel, setSel] = useState<Rect | null>(null);
  const [tol, setTol] = useState(0.1);
  const [k, setK] = useState(6);
  const [map, setMap] = useState<Mapping[]>([]);
  const [dropOutline, setDropOutline] = useState(true);
  const [fill, setFill] = useState(0.45);
  const [mode, setMode] = useState<SampleMode>('ink');
  const [clean, setClean] = useState(true);
  const [replace, setReplace] = useState(false);
  const [showTrace, setShowTrace] = useState(true);
  const [opacity, setOpacity] = useState(0.5);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cropRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<[number, number] | null>(null);

  const load = async (blob: Blob | null | undefined, name = '그림') => {
    if (!blob || !blob.type.startsWith('image/')) return;
    try {
      const img = await blobToRGBA(blob);
      setSrc({ img, name });
      setSel(null);
      setGrid(null);
      setMsg({ text: `${name} (${img.width}×${img.height}) 을 열었습니다. 왼쪽 그림에서 쓸 부분을 끌어 고르세요.` });
    } catch {
      setMsg({ text: '그림을 열지 못했습니다.', bad: true });
    }
  };

  // Ctrl+V / ⌘V로 붙여넣기 (글자 입력 중에는 그림만 가로챈다)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((it) => it.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      void load(item.getAsFile(), '붙여넣은 그림');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const pasteButton = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find((t) => t.startsWith('image/'));
        if (type) return void load(await it.getType(type), '붙여넣은 그림');
      }
      setMsg({ text: '클립보드에 그림이 없습니다. 그림을 복사한 뒤 다시 눌러 주세요.', bad: true });
    } catch {
      setMsg({ text: '이 브라우저는 버튼으로 붙여넣기를 막고 있습니다. 편집기에서 Ctrl+V (Mac은 ⌘V)를 눌러 주세요.', bad: true });
    }
  };

  // 자른 그림 · 전경 · 색 묶음
  const cropped = useMemo<RGBA | null>(() => (src ? (sel && sel.w > 1 && sel.h > 1 ? crop(src.img, sel) : src.img) : null), [src, sel]);
  // 격자 맞추기: 확대된 도트 그림을 원래 크기(1칸 = 1도트)로
  const area = useMemo<RGBA | null>(() => (cropped && grid ? snapToGrid(cropped, grid) : cropped), [cropped, grid]);
  const mask = useMemo(() => (area ? foreground(area, tol) : null), [area, tol]);
  const pal = useMemo(() => (area && mask ? reduceColors(area, mask, k) : null), [area, mask, k]);
  const pixelArt = Boolean(pal?.exact && area && Math.max(area.width, area.height) <= 64);

  useEffect(() => {
    if (pal) setMap(guessMapping(pal, { slot: p.slot, skin: p.skin, hair: p.hair }));
  }, [pal, p.slot, p.skin, p.hair]);

  // 새로 자르면 몸체 위 기본 자리에 놓는다
  const fitDefault = () => {
    if (!area) return;
    p.setPlacement(
      pixelArt
        ? { cx: p.gw / 2, cy: p.gh / 2, scale: 1, angle: 0, flip: false }
        : { cx: p.anchor[0], cy: p.anchor[1], scale: p.span / Math.max(area.width, area.height), angle: 0, flip: false },
    );
  };
  useEffect(fitDefault, [area]);

  // 밑그림
  const overlayCanvas = useMemo(() => (area && mask ? rgbaCanvas(area, mask) : null), [area, mask]);
  useEffect(() => {
    p.onOverlay(overlayCanvas && showTrace ? { canvas: overlayCanvas, width: area!.width, height: area!.height, opacity } : null);
  }, [overlayCanvas, showTrace, opacity]);
  useEffect(() => () => p.onOverlay(null), []);

  // 원본 + 고른 부분
  useEffect(() => {
    const c = cropRef.current;
    if (!c || !src) return;
    const s = Math.min(320 / src.img.width, 320 / src.img.height);
    c.width = Math.round(src.img.width * s);
    c.height = Math.round(src.img.height * s);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(rgbaCanvas(src.img), 0, 0, c.width, c.height);
    if (sel) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(rgbaCanvas(src.img), sel.x, sel.y, sel.w, sel.h, sel.x * s, sel.y * s, sel.w * s, sel.h * s);
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 2;
      ctx.strokeRect(sel.x * s, sel.y * s, sel.w * s, sel.h * s);
    }
  }, [src, sel]);

  // 변환 결과 미리보기
  const codes = useMemo(() => {
    if (!area || !mask || !pal || !p.placement || !map.length) return null;
    return convert(area, mask, pal, map, p.placement, p.gw, p.gh, CHANNELS, { fill, dropOutline, mode, clean });
  }, [area, mask, pal, map, p.placement, p.gw, p.gh, fill, dropOutline, mode, clean]);
  useEffect(() => {
    const c = previewRef.current;
    if (!c || !codes) return;
    const cell = 4;
    c.width = p.gw * cell;
    c.height = p.gh * cell;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < codes.length; i++) {
      if (!codes[i]) continue;
      ctx.fillStyle = p.hexOf(codes[i]!);
      ctx.fillRect((i % p.gw) * cell, Math.floor(i / p.gw) * cell, cell, cell);
    }
  }, [codes, p.gw, p.gh, p.hexOf]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = cropRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * src!.img.width, ((e.clientY - r.top) / r.height) * src!.img.height];
  };

  const pl = p.placement;
  const setPl = (patch: Partial<Placement>) => pl && p.setPlacement({ ...pl, ...patch });
  const span = pl && area ? Math.round(Math.max(area.width, area.height) * pl.scale * 10) / 10 : 0;

  return (
    <section
      className="ws-card import"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void load(e.dataTransfer.files[0], e.dataTransfer.files[0]?.name);
      }}
    >
      <h2>이미지 가져오기</h2>
      <p className="muted small">
        일러스트나 다른 도트 툴의 PNG에서 필요한 부분만 골라 몸체 위에 놓고, 밑그림으로 따라 그리거나 도트로 바꿔 지금 레이어에 넣습니다.
        32px에서 눈·입은 2~4칸이라 따라 그리기가, 머리·꼬리·날개·모자·무기처럼 큰 모양은 도트 변환이 잘 맞습니다.
      </p>
      <div className="row wrap">
        <input ref={fileRef} id="imp-file" type="file" accept="image/*" hidden onChange={(e) => void load(e.target.files?.[0], e.target.files?.[0]?.name)} />
        <button onClick={() => fileRef.current?.click()}>그림 파일 열기</button>
        <button onClick={() => void pasteButton()}>클립보드에서 붙여넣기</button>
        <span className="muted small">또는 Ctrl+V · 끌어다 놓기</span>
        {src && (
          <button
            className="ghost"
            onClick={() => {
              setSrc(null);
              p.setPlacement(null);
              setMsg(null);
            }}
          >
            닫기
          </button>
        )}
      </div>
      {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}

      {src && area && pal && (
        <div className="import-grid">
          <div>
            <h3>1. 쓸 부분 고르기</h3>
            <canvas
              ref={cropRef}
              className="import-src"
              aria-label="원본 그림: 끌어서 쓸 부분 고르기"
              onPointerDown={(e) => {
                cropRef.current!.setPointerCapture(e.pointerId);
                drag.current = at(e);
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const [x0, y0] = drag.current;
                const [x1, y1] = at(e);
                setSel({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
            />
            <div className="row wrap">
              <button onClick={() => { setSel(null); setGrid(null); }}>전체</button>
              <button
                onClick={() => {
                  if (!cropped) return;
                  const b = bounds(cropped, foreground(cropped, tol));
                  setSel(sel ? { x: sel.x + b.x, y: sel.y + b.y, w: b.w, h: b.h } : b);
                  setGrid(null);
                }}
              >
                그림 있는 곳에 딱 맞추기
              </button>
            </div>
            <div className="row wrap">
              {grid ? (
                <button onClick={() => setGrid(null)}>격자 맞추기 취소</button>
              ) : (
                <button
                  onClick={() => {
                    const g = cropped ? detectGrid(cropped) : null;
                    if (!g || g.size < 2) {
                      setMsg({ text: '도트 격자를 찾지 못했습니다. 일반 그림은 그대로 두고 아래에서 크기를 맞추세요.', bad: true });
                      return;
                    }
                    setGrid(g);
                    setMsg({ text: `도트 한 칸 = ${g.size}픽셀 격자를 찾아 칸마다 가장 많은 색 하나로 줄였습니다 (확실도 ${Math.round(g.confidence * 100)}%).` });
                  }}
                  title="크게 확대된 도트 그림이나 AI가 그린 도트풍 그림을 진짜 도트(1칸 = 1색)로"
                >
                  도트 격자 맞추기 (확대·AI 도트 그림)
                </button>
              )}
            </div>
            <label className="pick">
              <span>배경 지우기 {tol === 0 ? '(안 함)' : Math.round(tol * 100)}</span>
              <input id="imp-tol" type="range" min={0} max={0.4} step={0.01} value={tol} onChange={(e) => setTol(Number(e.target.value))} />
            </label>
            <p className="muted small">
              {area.width}×{area.height}px · {pal.exact ? `원본 색 ${pal.colors.length}개 그대로` : `${pal.colors.length}색으로 줄임`}
              {pixelArt ? ' · 도트 그림으로 보고 1픽셀 = 1칸으로 놓습니다' : ''}
              {grid ? ` · 격자 ${grid.size}px로 맞춤` : ''}
            </p>
          </div>

          <div>
            <h3>2. 몸체 위에 놓기</h3>
            <p className="muted small">편집 칸에서 '그림 옮기기' 도구로 끌어 옮기고, 아래에서 크기·각도를 맞춥니다.</p>
            <button onClick={p.onMoveTool}>그림 옮기기 도구</button>
            {pl && (
              <>
                <label className="pick">
                  <span>크기: 긴 변 {span}칸</span>
                  <input
                    id="imp-scale"
                    type="range"
                    min={2}
                    max={Math.max(p.gw, p.gh) * 1.5}
                    step={0.5}
                    value={span}
                    onChange={(e) => setPl({ scale: Number(e.target.value) / Math.max(area.width, area.height) })}
                  />
                </label>
                <label className="pick">
                  <span>각도 {pl.angle}°</span>
                  <input id="imp-angle" type="range" min={-180} max={180} step={5} value={pl.angle} onChange={(e) => setPl({ angle: Number(e.target.value) })} />
                </label>
                <div className="row wrap">
                  <label className="check small">
                    <input id="imp-flip" type="checkbox" checked={pl.flip} onChange={(e) => setPl({ flip: e.target.checked })} />
                    <span>좌우 뒤집기</span>
                  </label>
                  <button onClick={fitDefault}>기본 자리로</button>
                  <button onClick={() => setPl({ scale: 1, angle: 0 })}>1픽셀 = 1칸 (도트 그림)</button>
                </div>
              </>
            )}
            <label className="check small">
              <input id="imp-trace" type="checkbox" checked={showTrace} onChange={(e) => setShowTrace(e.target.checked)} />
              <span>밑그림으로 보이기 (따라 그리기)</span>
            </label>
            <label className="pick">
              <span>밑그림 진하기 {Math.round(opacity * 100)}%</span>
              <input id="imp-opacity" type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
          </div>

          <div>
            <h3>3. 도트로 바꿔 넣기</h3>
            {!pal.exact && (
              <label className="pick">
                <span>색 수 {k}</span>
                <input id="imp-k" type="range" min={2} max={12} value={k} onChange={(e) => setK(Number(e.target.value))} />
              </label>
            )}
            <table className="map-table small">
              <tbody>
                {pal.colors.map((c, i) => {
                  const m = map[i] ?? { ch: null, tone: 0 };
                  return (
                    <tr key={c + i}>
                      <td>
                        <span className="chip" style={{ background: c }} title={c} />
                      </td>
                      <td>→</td>
                      <td>
                        <select
                          aria-label={`${c} 색 채널`}
                          value={m.ch ?? ''}
                          onChange={(e) => setMap((ms) => ms.map((x, j) => (j === i ? { ...x, ch: (e.target.value || null) as ChannelName | null } : x)))}
                        >
                          <option value="">넣지 않음</option>
                          {CHANNELS.map((ch) => (
                            <option key={ch} value={ch}>
                              {CHANNEL_LABEL[ch]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`${c} 명암`}
                          value={m.tone}
                          onChange={(e) => setMap((ms) => ms.map((x, j) => (j === i ? { ...x, tone: Number(e.target.value) as Mapping['tone'] } : x)))}
                        >
                          {TONE_NAMES.map(([t, l]) => (
                            <option key={t} value={t}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>{m.ch && <span className="chip" style={{ background: p.hexOf(code(m.ch, m.tone)) }} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label className="pick">
              <span>칸 색 고르기</span>
              <select id="imp-mode" value={mode} onChange={(e) => setMode(e.target.value as SampleMode)}>
                <option value="ink">가장 많은 색 + 가는 선 살리기</option>
                <option value="crisp">가장 많은 색</option>
                <option value="center">칸 가운데 색 (도트 그림)</option>
              </select>
            </label>
            <label className="check small">
              <input id="imp-clean" type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />
              <span>비슷한 색 잡티 정리 (눈·하이라이트는 남김)</span>
            </label>
            <label className="check small">
              <input id="imp-outline" type="checkbox" checked={dropOutline} onChange={(e) => setDropOutline(e.target.checked)} />
              <span>바깥 검은 선 빼기 (외곽선은 자동으로 그려짐)</span>
            </label>
            <label className="pick">
              <span>채움 기준 {Math.round(fill * 100)}% (낮추면 가는 부분도 남음)</span>
              <input id="imp-fill" type="range" min={0.15} max={0.85} step={0.05} value={fill} onChange={(e) => setFill(Number(e.target.value))} />
            </label>
            <canvas ref={previewRef} className="import-preview" aria-label="변환 결과 미리보기" />
            <div className="row wrap">
              <label className="check small">
                <input id="imp-replace" type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                <span>레이어를 비우고 넣기</span>
              </label>
              <button
                className="primary"
                disabled={!codes}
                onClick={() => {
                  if (!codes) return;
                  p.onApply(codes, replace);
                  setMsg({ text: `${codes.reduce((n, v) => n + (v ? 1 : 0), 0)}칸을 지금 레이어에 넣었습니다. 되돌리기로 취소할 수 있습니다.` });
                }}
              >
                도트로 바꿔 지금 레이어에 넣기
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
