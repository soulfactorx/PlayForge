import {
  KEYPOINT_LABELS, Part, encodeFrame, estimateKeypoints, pixelize, rigAnimations, segmentParts, toSpriteCoords,
  type Keypoints, type PixelAsset, type PixelImage, type RGBAImage,
} from '@playforge/pixelizer';
import { ANIMS, type AnimName } from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiReadError, imageBase64, requestKeypoints, type ClaudeModel } from './ai-claude';
import { AnimSheet } from './AnimSheet';
import { pixelsToCanvas } from './PixelEditor';

const SIZES = [32, 48, 64] as const;
const PART_TINT: Record<number, string> = {
  [Part.Head]: 'rgba(242,212,92,0.55)', [Part.Torso]: 'rgba(98,168,78,0.5)',
  [Part.ArmL]: 'rgba(62,110,200,0.55)', [Part.ArmR]: 'rgba(138,74,176,0.55)',
  [Part.LegL]: 'rgba(232,144,58,0.55)', [Part.LegR]: 'rgba(200,64,60,0.55)',
};
const BONES: [keyof Keypoints, keyof Keypoints][] = [
  ['head', 'neck'], ['neck', 'hip'], ['shoulderL', 'shoulderR'], ['shoulderL', 'handL'], ['shoulderR', 'handR'],
  ['hip', 'footL'], ['hip', 'footR'],
];

interface Props {
  source: { image: RGBAImage; name: string };
  apiKey: string;
  model: ClaudeModel;
  name: string;
  onSave: (make: (key: string) => PixelAsset, replace?: string) => void;
  targets: readonly (readonly [string, string])[];
}

/** 원본 그대로 움직이기: 도트화 → 관절 → 부위별로 움직이는 프레임 */
export function RigMode({ source, apiKey, model, name, onSave, targets }: Props) {
  const [size, setSize] = useState<(typeof SIZES)[number]>(48);
  const [colors, setColors] = useState<'auto' | 'playforge'>('auto');
  const [anim, setAnim] = useState<AnimName>('walk');
  const [showParts, setShowParts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [target, setTarget] = useState('hero');
  const ctl = useRef<AbortController | null>(null);

  const sprite = useMemo<PixelImage>(
    () => pixelize(source.image, { kind: 'character', size, palette: colors === 'auto' ? 16 : 'playforge', removeHoles: true }),
    [source, size, colors],
  );
  const [kp, setKp] = useState<Keypoints>(() => estimateKeypoints(sprite));
  useEffect(() => {
    setKp(estimateKeypoints(sprite));
    setMsg(null);
  }, [sprite]);

  const anims = useMemo(() => rigAnimations(sprite, kp), [sprite, kp]);
  const labels = useMemo(() => segmentParts(sprite, kp), [sprite, kp]);

  const findWithAi = async () => {
    if (!apiKey.trim()) {
      setMsg({ text: '왼쪽에서 Claude API 키를 넣어 주세요.', bad: true });
      return;
    }
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setMsg(null);
    try {
      const pts = await requestKeypoints(apiKey.trim(), await imageBase64(source.image), c.signal, undefined, model);
      const next = {} as Keypoints;
      for (const [k, p] of Object.entries(pts) as [keyof Keypoints, { x: number; y: number }][]) {
        const [x, y] = toSpriteCoords(sprite, p.x * source.image.width, p.y * source.image.height);
        next[k] = [Math.min(size, Math.max(0, x)), Math.min(size, Math.max(0, y))];
      }
      setKp(next);
      setMsg({ text: 'Claude가 찾은 관절 위치를 적용했습니다. 어긋난 점은 끌어서 고치세요.' });
    } catch (e) {
      setMsg({ text: e instanceof AiReadError ? e.message : String(e), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const save = (replace?: string) => {
    const enc = Object.fromEntries(Object.entries(anims).map(([k, fs]) => [k, fs.map(encodeFrame)]));
    onSave(
      (key) => ({
        format: 'playforge-asset', version: 1, key, name: name || source.name || '움직이는 캐릭터', kind: 'character',
        size, palette: sprite.palette, frames: [encodeFrame(anims['idle_down']![0]!)], frameMs: ANIMS.walk.ms, anims: enc,
      }),
      replace,
    );
  };

  return (
    <>
      <section className="ws-card ws-result">
        <h2>2. 관절 맞추기</h2>
        <div className="row wrap">
          <div className="tools" role="group" aria-label="크기">
            {SIZES.map((n) => (
              <button key={n} className={size === n ? 'on' : ''} onClick={() => setSize(n)}>
                {n}px
              </button>
            ))}
          </div>
          <label className="check small">
            <input id="rig-parts" type="checkbox" checked={showParts} onChange={(e) => setShowParts(e.target.checked)} />
            <span>부위 색으로 보기</span>
          </label>
        </div>
        <KeypointEditor sprite={sprite} kp={kp} onChange={setKp} labels={showParts ? labels : null} />
        <p className="muted small">점을 끌어 관절을 맞추면 오른쪽 결과가 바로 바뀝니다. 색은 부위(머리·몸통·팔·다리)를 나타냅니다.</p>
        <div className="row wrap">
          <button onClick={() => setKp(estimateKeypoints(sprite))}>자동으로 찾기</button>
          <button className="primary" disabled={busy} onClick={() => void findWithAi()}>
            {busy ? 'Claude가 관절을 찾는 중…' : 'AI로 관절 찾기'}
          </button>
          {busy && (
            <button className="ghost" onClick={() => ctl.current?.abort()}>
              멈추기
            </button>
          )}
        </div>
        {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}
      </section>

      <section className="ws-card">
        <h2>3. 움직임 확인</h2>
        <div className="tools" role="group" aria-label="동작">
          {(Object.keys(ANIMS) as AnimName[]).map((a) => (
            <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>
              {ANIMS[a].label}
            </button>
          ))}
        </div>
        <AnimSheet anims={anims} palette={sprite.palette} size={size} anim={anim} />
        <p className="muted small">
          앞모습은 원본 그대로, 뒷모습은 얼굴을 머리색으로 덮고, 옆모습은 몸을 좁혀 흉내 냅니다. 행동은 오른쪽 팔을 휘두릅니다.
        </p>
        <label className="pick">
          <span>색</span>
          <select id="rig-colors" value={colors} onChange={(e) => setColors(e.target.value as typeof colors)}>
            <option value="auto">원본 색 (16색 추출)</option>
            <option value="playforge">PlayForge 16색 (게임과 통일)</option>
          </select>
        </label>
        <h2>4. 저장</h2>
        <div className="form">
          <button onClick={() => save()}>내 에셋에 저장</button>
          <label>
            <span>게임에서 대신할 캐릭터</span>
            <select id="rig-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => save(target)}>
            저장하고 게임에서 쓰기
          </button>
        </div>
      </section>
    </>
  );
}

/** 도트 그림 위에 관절 점과 뼈를 그리고, 점을 끌어 옮긴다 */
function KeypointEditor({ sprite, kp, onChange, labels }: {
  sprite: PixelImage; kp: Keypoints; onChange: (k: Keypoints) => void; labels: Uint8Array | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const n = sprite.width;
  const cell = Math.max(4, Math.floor(384 / n));
  const drag = useRef<keyof Keypoints | null>(null);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelsToCanvas(sprite.pixels, n, n, sprite.palette), 0, 0, n * cell, n * cell);
    if (labels) {
      for (let i = 0; i < labels.length; i++) {
        const t = PART_TINT[labels[i]!];
        if (!t) continue;
        ctx.fillStyle = t;
        ctx.fillRect((i % n) * cell, Math.floor(i / n) * cell, cell, cell);
      }
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (const [a, b] of BONES) {
      ctx.beginPath();
      ctx.moveTo(kp[a][0] * cell, kp[a][1] * cell);
      ctx.lineTo(kp[b][0] * cell, kp[b][1] * cell);
      ctx.stroke();
    }
    for (const [k, [x, y]] of Object.entries(kp)) {
      ctx.fillStyle = k.endsWith('R') ? '#c8403c' : k.endsWith('L') ? '#3e6ec8' : '#f2d45c';
      ctx.strokeStyle = '#1b1a24';
      ctx.beginPath();
      ctx.arc(x * cell, y * cell, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [sprite, kp, labels, n, cell]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * n, ((e.clientY - r.top) / r.height) * n];
  };

  return (
    <canvas
      ref={ref}
      className="pixel-editor rig-editor"
      width={n * cell}
      height={n * cell}
      aria-label="관절 편집: 점을 끌어 옮기기"
      onPointerDown={(e) => {
        const [x, y] = at(e);
        let best: keyof Keypoints | null = null;
        let bd = 2.5;
        for (const [k, p] of Object.entries(kp) as [keyof Keypoints, [number, number]][]) {
          const d = Math.hypot(p[0] - x, p[1] - y);
          if (d < bd) {
            bd = d;
            best = k;
          }
        }
        if (!best) return;
        drag.current = best;
        ref.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const [x, y] = at(e);
        onChange({ ...kp, [drag.current]: [Math.min(n, Math.max(0, x)), Math.min(n, Math.max(0, y))] });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      title={Object.values(KEYPOINT_LABELS).join(', ')}
    />
  );
}
