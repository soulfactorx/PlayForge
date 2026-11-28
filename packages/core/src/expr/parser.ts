import type { AssignOp, BinOp, Expr, Stmt } from './ast.js';

/** 구문 오류. pos는 원문 내 문자 위치. */
export class ExprSyntaxError extends Error {
  constructor(
    message: string,
    readonly source: string,
    readonly pos: number,
  ) {
    super(`${message} (위치 ${pos}: "${excerpt(source, pos)}")`);
    this.name = 'ExprSyntaxError';
  }
}

function excerpt(src: string, pos: number): string {
  const start = Math.max(0, pos - 10);
  return (start > 0 ? '…' : '') + src.slice(start, pos) + '⟨' + src.slice(pos, pos + 10) + '⟩';
}

type TokType = 'num' | 'str' | 'ident' | 'op' | 'eof';
interface Token {
  t: TokType;
  v: string;
  pos: number;
}

const OPS = [
  '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '&&', '||',
  '<', '>', '=', '+', '-', '*', '/', '%', '(', ')', ',', '.', '?', ':', '!',
];

const KEYWORDS = new Set(['and', 'or', 'not', 'true', 'false', 'null', 'let']);

export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?|^[0-9]+/.exec(src.slice(i))!;
      out.push({ t: 'num', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      out.push({ t: 'ident', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      const start = i;
      let s = '';
      i++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') {
          const n = src[i + 1];
          if (n === undefined) break;
          s += n === 'n' ? '\n' : n === 't' ? '\t' : n;
          i += 2;
        } else {
          s += src[i];
          i++;
        }
      }
      if (src[i] !== c) throw new ExprSyntaxError('문자열이 닫히지 않았습니다', src, start);
      i++;
      out.push({ t: 'str', v: s, pos: start });
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new ExprSyntaxError(`알 수 없는 문자 '${c}'`, src, i);
    out.push({ t: 'op', v: op, pos: i });
    i += op.length;
  }
  out.push({ t: 'eof', v: '', pos: src.length });
  return out;
}

class Parser {
  private i = 0;
  private readonly toks: Token[];

  constructor(private readonly src: string) {
    this.toks = tokenize(src);
  }

  private peek(): Token {
    return this.toks[this.i]!;
  }

  private next(): Token {
    return this.toks[this.i++]!;
  }

  private isOp(v: string): boolean {
    const t = this.peek();
    return t.t === 'op' && t.v === v;
  }

  private isKw(v: string): boolean {
    const t = this.peek();
    return t.t === 'ident' && t.v === v;
  }

  private expectOp(v: string): Token {
    const t = this.next();
    if (t.t !== 'op' || t.v !== v) this.fail(`'${v}'가 필요합니다`, t);
    return t;
  }

  private fail(msg: string, t: Token = this.peek()): never {
    throw new ExprSyntaxError(msg, this.src, t.pos);
  }

  expectEnd(): void {
    if (this.peek().t !== 'eof') this.fail(`예상하지 못한 '${this.peek().v}'`);
  }

  parseStatement(): Stmt {
    const start = this.peek();
    if (this.isKw('let')) {
      this.next();
      const name = this.next();
      if (name.t !== 'ident' || KEYWORDS.has(name.v)) this.fail('let 뒤에는 변수 이름이 필요합니다', name);
      this.expectOp('=');
      const value = this.parseExpr();
      return { k: 'let', name: name.v, value, pos: start.pos };
    }
    const target = this.parseExpr();
    const t = this.peek();
    if (t.t === 'op' && ['=', '+=', '-=', '*=', '/='].includes(t.v)) {
      if (target.k !== 'member' && target.k !== 'id') {
        this.fail('대입은 변수나 obj.속성 형태에만 할 수 있습니다', start);
      }
      this.next();
      const value = this.parseExpr();
      return { k: 'assign', target, op: t.v as AssignOp, value, pos: start.pos };
    }
    if (target.k !== 'call') this.fail('문장은 대입(a = b)이나 함수 호출이어야 합니다', start);
    return { k: 'call', call: target, pos: start.pos };
  }

  parseExpr(): Expr {
    const test = this.parseOr();
    if (this.isOp('?')) {
      const q = this.next();
      const then = this.parseExpr();
      this.expectOp(':');
      const els = this.parseExpr();
      return { k: 'cond', test, then, else: els, pos: q.pos };
    }
    return test;
  }

  private parseOr(): Expr {
    let l = this.parseAnd();
    while (this.isKw('or') || this.isOp('||')) {
      const t = this.next();
      l = { k: 'bin', op: 'or', l, r: this.parseAnd(), pos: t.pos };
    }
    return l;
  }

  private parseAnd(): Expr {
    let l = this.parseNot();
    while (this.isKw('and') || this.isOp('&&')) {
      const t = this.next();
      l = { k: 'bin', op: 'and', l, r: this.parseNot(), pos: t.pos };
    }
    return l;
  }

  private parseNot(): Expr {
    if (this.isKw('not') || this.isOp('!')) {
      const t = this.next();
      return { k: 'unary', op: 'not', arg: this.parseNot(), pos: t.pos };
    }
    return this.parseCmp();
  }

  private parseCmp(): Expr {
    const l = this.parseAdd();
    const t = this.peek();
    if (t.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) {
      this.next();
      const r = this.parseAdd();
      const n = this.peek();
      if (n.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(n.v)) {
        this.fail('비교 연산은 연결할 수 없습니다. and로 나눠 쓰세요', n);
      }
      return { k: 'bin', op: t.v as BinOp, l, r, pos: t.pos };
    }
    return l;
  }

  private parseAdd(): Expr {
    let l = this.parseMul();
    while (this.isOp('+') || this.isOp('-')) {
      const t = this.next();
      l = { k: 'bin', op: t.v as BinOp, l, r: this.parseMul(), pos: t.pos };
    }
    return l;
  }

  private parseMul(): Expr {
    let l = this.parseUnary();
    while (this.isOp('*') || this.isOp('/') || this.isOp('%')) {
      const t = this.next();
      l = { k: 'bin', op: t.v as BinOp, l, r: this.parseUnary(), pos: t.pos };
    }
    return l;
  }

  private parseUnary(): Expr {
    if (this.isOp('-')) {
      const t = this.next();
      return { k: 'unary', op: '-', arg: this.parseUnary(), pos: t.pos };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let e = this.parsePrimary();
    while (this.isOp('.')) {
      this.next();
      const name = this.next();
      if (name.t !== 'ident') this.fail('. 뒤에는 속성 이름이 필요합니다', name);
      e = { k: 'member', obj: e, prop: name.v, pos: name.pos };
    }
    if (this.isOp('(')) this.fail('호출은 함수 이름에만 쓸 수 있습니다');
    return e;
  }

  private parsePrimary(): Expr {
    const t = this.next();
    switch (t.t) {
      case 'num':
        return { k: 'num', v: Number(t.v), pos: t.pos };
      case 'str':
        return { k: 'str', v: t.v, pos: t.pos };
      case 'ident': {
        if (t.v === 'true' || t.v === 'false') return { k: 'bool', v: t.v === 'true', pos: t.pos };
        if (t.v === 'null') return { k: 'null', pos: t.pos };
        if (KEYWORDS.has(t.v)) this.fail(`'${t.v}'는 여기 올 수 없습니다`, t);
        if (this.isOp('(')) {
          this.next();
          const args: Expr[] = [];
          if (!this.isOp(')')) {
            do {
              args.push(this.parseExpr());
            } while (this.isOp(',') && this.next());
          }
          this.expectOp(')');
          return { k: 'call', callee: t.v, args, pos: t.pos };
        }
        return { k: 'id', name: t.v, pos: t.pos };
      }
      case 'op':
        if (t.v === '(') {
          const e = this.parseExpr();
          this.expectOp(')');
          return e;
        }
        return this.fail(`예상하지 못한 '${t.v}'`, t);
      case 'eof':
        return this.fail('식이 끝났습니다. 값이 더 필요합니다', t);
    }
  }
}

export function parseExpr(src: string): Expr {
  const p = new Parser(src);
  const e = p.parseExpr();
  p.expectEnd();
  return e;
}

export function parseStatement(src: string): Stmt {
  const p = new Parser(src);
  const s = p.parseStatement();
  p.expectEnd();
  return s;
}
