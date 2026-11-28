import type { ActionInfo, Diagnostic, Prim, Simulation } from '@playforge/core';
import { spriteDataUrl, spriteKeyOf, type Resolution } from '@playforge/render';
import { useMemo, useState } from 'react';
import { entityName, fmt } from './format';

interface Props {
  sim: Simulation;
  res: Resolution;
  selected: number | null;
  onSelect: (id: number | null) => void;
  packSource: unknown;
  onApplyPack: (source: unknown) => Diagnostic[] | null;
  notify: (msg: string) => void;
}

type Tab = 'play' | 'log' | 'values' | 'rules';

export function SidePanel(props: Props) {
  const [tab, setTab] = useState<Tab>('play');
  return (
    <aside className="side">
      <nav className="tabs">
        {(
          [
            ['play', '플레이'],
            ['log', '기록'],
            ['values', '모든 값'],
            ['rules', '룰 편집'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="tab-body">
        {tab === 'play' && <PlayTab {...props} />}
        {tab === 'log' && <LogTab sim={props.sim} />}
        {tab === 'values' && <ValuesTab sim={props.sim} onSelect={props.onSelect} />}
        {tab === 'rules' && <RulesTab {...props} />}
      </div>
    </aside>
  );
}

function Icon({ sim, id, res }: { sim: Simulation; id: number; res: Resolution }) {
  const e = sim.getEntity(id);
  const key = e ? spriteKeyOf(sim, e) : undefined;
  const url = useMemo(() => (key ? spriteDataUrl(key, 96, res) : null), [key, res]);
  return url ? <img className="icon" src={url} alt="" /> : <span className="icon" />;
}

function EntityCard({ sim, id, res, title }: { sim: Simulation; id: number; res: Resolution; title?: string }) {
  const e = sim.getEntity(id);
  if (!e) return <p className="muted">사라진 대상입니다.</p>;
  const t = sim.pack.types[e.type];
  return (
    <div className="entity">
      <div className="entity-head">
        <Icon sim={sim} id={id} res={res} />
        <div>
          {title && <small className="muted">{title}</small>}
          <strong>{entityName(sim, id)}</strong>
        </div>
      </div>
      <dl className="props">
        {Object.entries(e.props)
          .filter(([k]) => k !== 'x' && k !== 'y' && k !== 'name' && !t?.props[k]?.hidden)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{t?.props[k]?.label ?? k}</dt>
              <dd>{fmtProp(sim, k, v)}</dd>
            </div>
          ))}
        <div>
          <dt>위치</dt>
          <dd>
            {String(e.props.x)}, {String(e.props.y)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** id를 담는 속성(예: serving, house)은 이름으로 보여준다 */
function fmtProp(sim: Simulation, key: string, v: Prim): string {
  if (typeof v === 'number' && v > 0 && Number.isInteger(v) && /(_id|serving|house|owner|lord|target)$/.test(key)) {
    const e = sim.getEntity(v);
    if (e) return entityName(sim, v);
  }
  return fmt(v);
}

function Actions({ sim, target, notify }: { sim: Simulation; target?: number; notify: (m: string) => void }) {
  const list = sim.availableActions(target);
  if (!list.length) return null;
  return (
    <div className="actions">
      {list.map((a) => (
        <ActionRow key={a.id} sim={sim} action={a} target={target} notify={notify} />
      ))}
    </div>
  );
}

function ActionRow({
  sim, action, target, notify,
}: { sim: Simulation; action: ActionInfo; target?: number; notify: (m: string) => void }) {
  const [values, setValues] = useState<Record<string, Prim>>(() =>
    Object.fromEntries(Object.entries(action.params).map(([k, d]) => [k, d.default])),
  );
  if (sim.pack.ui.moveAction === action.id) return null;
  const run = () => {
    try {
      sim.dispatch({ action: action.id, ...(target !== undefined ? { target } : {}), params: values });
      notify(`${action.label} 지시`);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <div className={`action ${action.available ? '' : 'off'}`} title={action.description}>
      <div className="params">
        {Object.entries(action.params).map(([k, d]) => (
          <label key={k}>
            <span>{d.label ?? k}</span>
            {d.type === 'number' ? (
              <input
                type="number"
                value={Number(values[k])}
                min={d.min}
                max={d.max}
                step={d.int ? 1 : 'any'}
                onChange={(e) => setValues({ ...values, [k]: Number(e.target.value) })}
              />
            ) : d.type === 'boolean' ? (
              <input type="checkbox" checked={Boolean(values[k])} onChange={(e) => setValues({ ...values, [k]: e.target.checked })} />
            ) : (
              <input value={String(values[k] ?? '')} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
            )}
          </label>
        ))}
      </div>
      <button disabled={!action.available} onClick={run}>
        {action.label}
      </button>
    </div>
  );
}

function PlayTab({ sim, res, selected, notify }: Props) {
  const avatar = sim.avatar;
  return (
    <>
      {avatar && (
        <section>
          <h3>나</h3>
          <EntityCard sim={sim} id={avatar.id} res={res} />
          <Actions sim={sim} target={avatar.id} notify={notify} />
        </section>
      )}
      {selected !== null && selected !== avatar?.id && (
        <section>
          <h3>선택한 대상</h3>
          <EntityCard sim={sim} id={selected} res={res} />
          <Actions sim={sim} target={selected} notify={notify} />
        </section>
      )}
      {selected === null && !avatar && <p className="muted">맵에서 대상을 클릭하면 정보와 명령이 나타납니다.</p>}
      <section>
        <h3>전체 명령</h3>
        <Actions sim={sim} notify={notify} />
      </section>
      <section>
        <h3>최근 기록</h3>
        <LogList sim={sim} limit={6} />
      </section>
    </>
  );
}

function LogList({ sim, limit }: { sim: Simulation; limit: number }) {
  const msgs = sim.messages.slice(-limit).reverse();
  if (!msgs.length) return <p className="muted">아직 기록이 없습니다.</p>;
  return (
    <ul className="log">
      {msgs.map((m, i) => (
        <li key={`${m.tick}-${i}`} className={m.kind}>
          <span className="muted">{m.tick}</span> {m.text}
        </li>
      ))}
    </ul>
  );
}

function LogTab({ sim }: { sim: Simulation }) {
  return <LogList sim={sim} limit={200} />;
}

function ValuesTab({ sim, onSelect }: { sim: Simulation; onSelect: (id: number) => void }) {
  const byType = new Map<string, number[]>();
  for (const e of sim.entities()) byType.set(e.type, [...(byType.get(e.type) ?? []), e.id]);
  return (
    <>
      <section>
        <h3>전역 값</h3>
        <dl className="props">
          {Object.entries(sim.globalValues).map(([k, v]) => (
            <div key={k}>
              <dt>{sim.pack.globals[k]?.label ?? k}</dt>
              <dd>{fmt(v)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {[...byType].map(([type, ids]) => (
        <section key={type}>
          <h3>
            {sim.pack.types[type]?.label ?? type} ({ids.length})
          </h3>
          <ul className="entity-list">
            {ids.slice(0, 50).map((id) => (
              <li key={id}>
                <button className="link" onClick={() => onSelect(id)}>
                  {entityName(sim, id)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function RulesTab({ packSource, onApplyPack }: Props) {
  const [text, setText] = useState(() => JSON.stringify(packSource, null, 2));
  const [diags, setDiags] = useState<Diagnostic[] | null>(null);
  const [ok, setOk] = useState(false);
  const apply = () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      setDiags([{ path: 'JSON', message: err instanceof Error ? err.message : String(err) }]);
      setOk(false);
      return;
    }
    const res = onApplyPack(parsed);
    setDiags(res);
    setOk(res === null);
  };
  return (
    <section className="rules">
      <p className="muted">
        룰팩을 직접 고치고 적용하면 시나리오가 처음부터 다시 시작됩니다. 수치(기본값·범위), 규칙, 명령, 목표를 모두 바꿀 수 있습니다.
      </p>
      <textarea spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <button onClick={apply}>적용하고 다시 시작</button>
        <button className="ghost" onClick={() => setText(JSON.stringify(packSource, null, 2))}>
          되돌리기
        </button>
      </div>
      {ok && <p className="good">적용했습니다.</p>}
      {diags && (
        <ul className="diags">
          {diags.map((d, i) => (
            <li key={i}>
              <code>{d.path}</code> {d.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
