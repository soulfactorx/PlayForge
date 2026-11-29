import { formatCost, formatTokens, resetUsage, useUsage } from './usage';

const TIME = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** AI 사용량: 마지막 호출 · 이번 화면 · 전체 누적 */
export function UsageBadge() {
  const { session, total, records } = useUsage();
  const last = records[0];
  return (
    <details className="usage">
      <summary>
        AI 사용량 <b>{formatCost(total.cost)}</b>
        <span className="muted small"> · {total.calls}회 (이번 화면 {formatCost(session.cost)})</span>
      </summary>
      {last && (
        <p className="small">
          마지막: {last.task} · {last.model} · 입력 {formatTokens(last.input)} / 출력 {formatTokens(last.output)} 토큰 ·{' '}
          <b>{formatCost(last.cost)}</b>
        </p>
      )}
      {records.length > 0 ? (
        <div className="usage-scroll">
          <table className="usage-table small">
            <thead>
              <tr>
                <th>때</th>
                <th>할 일</th>
                <th>모델</th>
                <th>토큰(입/출)</th>
                <th>비용</th>
              </tr>
            </thead>
            <tbody>
              {records.slice(0, 12).map((r, i) => (
                <tr key={`${r.at}-${i}`}>
                  <td>{TIME.format(r.at)}</td>
                  <td>{r.task}</td>
                  <td>{r.model}</td>
                  <td>{r.input || r.output ? `${formatTokens(r.input)}/${formatTokens(r.output)}` : '-'}</td>
                  <td>{formatCost(r.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">아직 AI를 부르지 않았습니다.</p>
      )}
      <p className="muted small">
        이 브라우저에만 기록됩니다. Claude 비용은 토큰 수 × 모델 가격으로 계산한 추정치, OpenRouter는 응답에 적힌 비용입니다.
        정확한 청구액은 Claude Console · OpenRouter Activity에서 확인하세요.
      </p>
      <button className="ghost" onClick={() => confirm('사용량 기록을 지울까요?') && resetUsage()}>
        기록 지우기
      </button>
    </details>
  );
}
