/**
 * AI 사용량 기록: 부를 때마다 토큰과 비용(달러)을 이 브라우저에 남긴다.
 * Claude는 응답의 토큰 수 × 모델 가격으로 계산하고, OpenRouter는 응답에 적힌 비용을 그대로 쓴다.
 * 실제 청구액은 각 콘솔(Claude Console · OpenRouter Activity)이 기준이다.
 */
import { useEffect, useState } from 'react';

export interface UsageRecord {
  at: number;
  provider: 'claude' | 'openrouter';
  model: string;
  /** 무엇을 했는지 (특징 읽기, 관절 찾기, 4방향 그림) */
  task: string;
  input: number;
  output: number;
  /** 달러 */
  cost: number;
}

export interface UsageTotals {
  calls: number;
  input: number;
  output: number;
  cost: number;
}

const KEY = 'playforge.usage';
const MAX_RECORDS = 100;

/** 100만 토큰당 [입력, 출력] 달러 */
export const CLAUDE_PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

export interface ClaudeUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/** Claude 응답 usage → 비용 (캐시 쓰기 1.25배, 캐시 읽기 0.1배) */
export function claudeCost(model: string, u: ClaudeUsage, requested?: string): number {
  const price = CLAUDE_PRICES[model] ?? (requested ? CLAUDE_PRICES[requested] : undefined) ?? [0, 0];
  const inTok = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1;
  return (inTok * price[0] + (u.output_tokens ?? 0) * price[1]) / 1e6;
}

interface Stored {
  records: UsageRecord[];
  total: UsageTotals;
}

const empty = (): UsageTotals => ({ calls: 0, input: 0, output: 0, cost: 0 });
let session = empty();
const listeners = new Set<() => void>();

function read(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (raw && Array.isArray(raw.records) && raw.total) return raw;
  } catch {
    // 못 읽으면 새로
  }
  return { records: [], total: empty() };
}

function add(t: UsageTotals, r: UsageRecord): UsageTotals {
  return { calls: t.calls + 1, input: t.input + r.input, output: t.output + r.output, cost: t.cost + r.cost };
}

let memRecords: UsageRecord[] = [];

export function recordUsage(r: Omit<UsageRecord, 'at'>): UsageRecord {
  const rec: UsageRecord = { ...r, at: Date.now() };
  session = add(session, rec);
  memRecords = [rec, ...memRecords].slice(0, MAX_RECORDS);
  const s = read();
  s.records = [rec, ...s.records].slice(0, MAX_RECORDS);
  s.total = add(s.total, rec);
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장 못 하는 환경: 이번 화면에서만 센다
  }
  for (const l of listeners) l();
  return rec;
}

export function getUsage(): { session: UsageTotals; total: UsageTotals; records: UsageRecord[] } {
  const s = read();
  // 저장이 막힌 환경에서는 이번 화면 기록을 쓴다
  if (s.total.calls < session.calls) return { session, total: session, records: memRecords };
  return { session, total: s.total, records: s.records };
}

export function resetUsage(): void {
  session = empty();
  memRecords = [];
  try {
    localStorage.setItem(KEY, JSON.stringify({ records: [], total: empty() }));
  } catch {
    // 무시
  }
  for (const l of listeners) l();
}

export function useUsage(): ReturnType<typeof getUsage> {
  const [u, setU] = useState(getUsage);
  useEffect(() => {
    const l = () => setU(getUsage());
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return u;
}

export function formatCost(usd: number): string {
  if (usd === 0) return '$0';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(usd < 1 ? 3 : 2)}`;
}

export function formatTokens(n: number): string {
  return n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
