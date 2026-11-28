// 규칙 언어의 구문 트리. 모든 노드는 원문 위치(pos)를 가져 오류 메시지에 쓴다.

export type Expr =
  | { k: 'num'; v: number; pos: number }
  | { k: 'str'; v: string; pos: number }
  | { k: 'bool'; v: boolean; pos: number }
  | { k: 'null'; pos: number }
  | { k: 'id'; name: string; pos: number }
  | { k: 'member'; obj: Expr; prop: string; pos: number }
  | { k: 'call'; callee: string; args: Expr[]; pos: number }
  | { k: 'unary'; op: '-' | 'not'; arg: Expr; pos: number }
  | { k: 'bin'; op: BinOp; l: Expr; r: Expr; pos: number }
  | { k: 'cond'; test: Expr; then: Expr; else: Expr; pos: number };

export type BinOp =
  | '+' | '-' | '*' | '/' | '%'
  | '==' | '!=' | '<' | '<=' | '>' | '>='
  | 'and' | 'or';

export type AssignOp = '=' | '+=' | '-=' | '*=' | '/=';

/** 한 줄짜리 문장: 대입, let 선언, 함수 호출 */
export type Stmt =
  | { k: 'assign'; target: Expr; op: AssignOp; value: Expr; pos: number }
  | { k: 'let'; name: string; value: Expr; pos: number }
  | { k: 'call'; call: Expr & { k: 'call' }; pos: number };
