import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/ai-features';

describe('AI 특징 응답 정리', () => {
  it('목록에 있는 값과 올바른 색만 남긴다', () => {
    const r = sanitize({
      gender: 'female', body: 'giant', hairStyle: 'long', hair: '#F2D45C', eyes: 'blue', mouth: 'smile',
      wings: 'angel', blush: 'yes', boots: true, notes: ['금발', 3, '흰 날개'], extra: 'x',
    });
    expect(r.spec).toEqual({
      gender: 'female', hairStyle: 'long', hair: '#f2d45c', mouth: 'smile', wings: 'angel', boots: true,
      earColor: '#f2d45c', tailColor: '#f2d45c',
    });
    expect(r.notes).toEqual(['금발', '흰 날개']);
  });

  it('엉뚱한 답이면 빈 결과', () => {
    expect(sanitize('그림을 볼 수 없습니다').spec).toEqual({});
    expect(sanitize(null).notes).toEqual([]);
  });
});
