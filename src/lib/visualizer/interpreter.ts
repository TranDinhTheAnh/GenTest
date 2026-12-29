import type {
  ArrayCompare,
  ArraySwap,
  ArrayView,
  CallFlow,
  CallNode,
  PointerTone,
  Step,
  StepAction,
  StepExpr,
  StepQuestion,
  VarDelta,
} from './algorithms'

/*
 * A small tracing interpreter for a teaching subset of C++.
 * It runs the pasted code once and records one Step per executed statement,
 * which the 3D scene then plays back.
 */

export class TraceError extends Error {
  line: number
  constructor(message: string, line: number) {
    super(message)
    this.line = line
  }
}

class StepLimit extends Error {}
class ReturnSignal {
  value: Val | undefined
  constructor(value: Val | undefined) {
    this.value = value
  }
}
class BreakSignal {}
class ContinueSignal {}
class ExitSignal {}

const MAX_STEPS = 600
const MAX_OPS = 400000
const MAX_DEPTH = 120
const MAX_VIEW = 16

/* ------------------------------------------------------------------ */
/* Values                                                              */
/* ------------------------------------------------------------------ */
type F = { f: number }
type ElemTy = 'int' | 'll' | 'double' | 'bool' | 'char'
type Arr = { data: number[]; ty: ElemTy; vec: boolean }
type Iter = { iter: Arr; idx: number }
type StrIter = { strIter: string; varName?: string; idx: number }
type Cmp = { cmp: 'gt' | 'lt' }
type Manip = { manip: 'fixed' | 'precision' | 'noop'; value?: number }
type Val = number | F | string | Arr | Iter | StrIter | Cmp | Manip
type VType = 'int' | 'll' | 'double' | 'bool' | 'char' | 'string' | 'void' | 'auto'
type TypeInfo = { base: VType; vec: boolean; ref: boolean }

const isF = (v: unknown): v is F => typeof v === 'object' && v !== null && 'f' in v
const isArr = (v: unknown): v is Arr => typeof v === 'object' && v !== null && 'data' in v
const isIter = (v: unknown): v is Iter => typeof v === 'object' && v !== null && 'iter' in v
const isStrIter = (v: unknown): v is StrIter => typeof v === 'object' && v !== null && 'strIter' in v
const isCmp = (v: unknown): v is Cmp => typeof v === 'object' && v !== null && 'cmp' in v
const isManip = (v: unknown): v is Manip => typeof v === 'object' && v !== null && 'manip' in v
const toNum = (v: Val | undefined): number => {
  if (typeof v === 'number') return v
  if (isF(v)) return v.f
  if (typeof v === 'string') return v.length
  if (isIter(v)) return v.idx
  if (isStrIter(v)) return v.idx
  return 0
}

/* ------------------------------------------------------------------ */
/* Lexer                                                               */
/* ------------------------------------------------------------------ */
type Tok = { t: 'num' | 'str' | 'chr' | 'id' | 'op' | 'eof'; v: string; line: number; pos: number; end: number }

const OPS3 = ['<<=', '>>=']
const OPS2 = ['++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '->', '::']
const BASE_TYPES = new Set(['int', 'long', 'short', 'unsigned', 'signed', 'double', 'float', 'bool', 'char', 'void', 'auto', 'string', 'size_t', 'const', 'static', 'vector', 'int64_t', 'uint64_t', 'int32_t'])

function lex(src: string, aliases: Set<string>): Tok[] {
  const defines = new Map<string, string>()
  const toks: Tok[] = []
  let i = 0
  let line = 1
  const n = src.length
  const push = (t: Tok['t'], v: string, pos: number) => toks.push({ t, v, line, pos, end: i })
  while (i < n) {
    const c = src[i]
    if (c === '\n') {
      line++
      i++
      continue
    }
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++
        i++
      }
      i += 2
      continue
    }
    if (c === '#') {
      const start = i
      while (i < n && src[i] !== '\n') i++
      const text = src.slice(start, i)
      const define = /^#\s*define\s+(\w+)\s+(.+)$/.exec(text)
      const rhs = define ? define[2].trim() : ''
      if (define && rhs.split(/\s+/).every((w) => BASE_TYPES.has(w))) aliases.add(define[1])
      else if (define && /^\(?-?\d+(\.\d+)?\)?$/.test(rhs)) defines.set(define[1], rhs.replace(/[()]/g, ''))
      continue
    }
    const start = i
    if (/[A-Za-z_]/.test(c)) {
      while (i < n && /\w/.test(src[i])) i++
      const word = src.slice(start, i)
      const def = defines.get(word)
      if (def !== undefined) push('num', def, start)
      else push('id', word, start)
      continue
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? ''))) {
      if (c === '0' && /[xX]/.test(src[i + 1] ?? '')) {
        i += 2
        while (i < n && /[0-9a-fA-F]/.test(src[i])) i++
      } else {
        while (i < n && /[\d.]/.test(src[i])) i++
        if (/[eE]/.test(src[i] ?? '') && /[\d+-]/.test(src[i + 1] ?? '')) {
          i += 2
          while (i < n && /\d/.test(src[i])) i++
        }
      }
      const text = src.slice(start, i)
      while (i < n && /[uUlLfF]/.test(src[i])) i++
      push('num', text, start)
      continue
    }
    if (c === '"' || c === "'") {
      const quote = c
      i++
      let value = ''
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\') {
          const e = src[i + 1]
          value += e === 'n' ? '\n' : e === 't' ? '\t' : e === '0' ? '\0' : e
          i += 2
        } else {
          value += src[i]
          i++
        }
      }
      i++
      push(quote === '"' ? 'str' : 'chr', value, start)
      continue
    }
    const three = src.slice(i, i + 3)
    const two = src.slice(i, i + 2)
    if (OPS3.includes(three)) {
      i += 3
      push('op', three, start)
    } else if (OPS2.includes(two)) {
      i += 2
      push('op', two, start)
    } else {
      i++
      push('op', c, start)
    }
  }
  toks.push({ t: 'eof', v: '', line, pos: n, end: n })
  return toks
}

/* ------------------------------------------------------------------ */
/* AST                                                                 */
/* ------------------------------------------------------------------ */
type Pos = { line: number; ps: number; pe: number }
type Expr = Pos &
  (
    | { k: 'num'; v: number; f: boolean }
    | { k: 'str'; v: string }
    | { k: 'chr'; v: number }
    | { k: 'id'; name: string }
    | { k: 'bin'; op: string; l: Expr; r: Expr }
    | { k: 'un'; op: string; e: Expr }
    | { k: 'incdec'; op: string; prefix: boolean; e: Expr }
    | { k: 'assign'; op: string; l: Expr; r: Expr }
    | { k: 'cond'; c: Expr; a: Expr; b: Expr }
    | { k: 'call'; f: string; args: Expr[] }
    | { k: 'index'; a: Expr; i: Expr }
    | { k: 'member'; o: Expr; name: string; args: Expr[] }
    | { k: 'cast'; ty: TypeInfo; e: Expr }
    | { k: 'init'; items: Expr[] }
    | { k: 'sizeof'; ty?: TypeInfo; e?: Expr }
    | { k: 'addr'; e: Expr }
    | { k: 'deref'; e: Expr }
    | { k: 'cmp'; dir: 'gt' | 'lt' }
  )

type Declarator = { name: string; dim?: Expr | 'auto'; init?: Expr; ctor?: Expr[] }
type Param = { ty: TypeInfo; name: string; isArr: boolean }
type Stmt = { line: number } & (
  | { k: 'block'; body: Stmt[] }
  | { k: 'decl'; ty: TypeInfo; items: Declarator[] }
  | { k: 'expr'; e: Expr }
  | { k: 'if'; c: Expr; t: Stmt; f?: Stmt }
  | { k: 'for'; init?: Stmt; c?: Expr; u?: Expr; body: Stmt }
  | { k: 'rfor'; ty: TypeInfo; name: string; it: Expr; body: Stmt }
  | { k: 'while'; c: Expr; body: Stmt }
  | { k: 'do'; c: Expr; body: Stmt }
  | { k: 'switch'; e: Expr; cases: { value?: Expr; body: Stmt[]; line: number }[] }
  | { k: 'ret'; e?: Expr }
  | { k: 'break' }
  | { k: 'cont' }
  | { k: 'func'; name: string; ret: TypeInfo; params: Param[]; body: Stmt }
)

/* ------------------------------------------------------------------ */
/* Parser                                                              */
/* ------------------------------------------------------------------ */
const BIN_LEVELS: string[][] = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']]
const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='])

class Parser {
  toks: Tok[]
  p = 0
  src: string
  aliases: Set<string>
  indexNames = new Map<string, Set<string>>()

  constructor(src: string) {
    this.src = src
    this.aliases = new Set()
    this.toks = lex(src, this.aliases)
  }

  get cur() {
    return this.toks[this.p]
  }
  peek(o = 1) {
    return this.toks[Math.min(this.p + o, this.toks.length - 1)]
  }
  fail(message: string, tok: Tok = this.cur): never {
    throw new TraceError(message, tok.line)
  }
  isOp(v: string) {
    return this.cur.t === 'op' && this.cur.v === v
  }
  isId(v: string) {
    return this.cur.t === 'id' && this.cur.v === v
  }
  atEnd() {
    return this.cur.t === 'eof'
  }
  eatOp(v: string) {
    if (this.isOp(v)) {
      this.p++
      return true
    }
    return false
  }
  expectOp(v: string) {
    if (!this.eatOp(v)) this.fail(`Thiếu "${v}" (đang gặp "${this.cur.v || 'hết file'}").`)
  }
  expectId(): string {
    if (this.cur.t !== 'id') this.fail(`Cần một tên biến nhưng gặp "${this.cur.v || 'hết file'}".`)
    return this.toks[this.p++].v
  }

  isTypeWord(tok: Tok = this.cur) {
    return tok.t === 'id' && (BASE_TYPES.has(tok.v) || this.aliases.has(tok.v))
  }

  parseProgram(): Stmt[] {
    const out: Stmt[] = []
    while (this.cur.t !== 'eof') {
      const s = this.parseTopLevel()
      if (s) out.push(s)
    }
    return out
  }

  parseTopLevel(): Stmt | null {
    if (this.isId('using')) {
      this.p++
      if (this.isId('namespace')) {
        while (!this.isOp(';') && this.cur.t !== 'eof') this.p++
        this.eatOp(';')
        return null
      }
      const name = this.expectId()
      this.expectOp('=')
      while (!this.isOp(';') && this.cur.t !== 'eof') this.p++
      this.eatOp(';')
      this.aliases.add(name)
      return null
    }
    if (this.isId('typedef')) {
      this.p++
      let last = ''
      while (!this.isOp(';') && this.cur.t !== 'eof') {
        last = this.cur.v
        this.p++
      }
      this.eatOp(';')
      if (last) this.aliases.add(last)
      return null
    }
    if (this.isId('struct') || this.isId('class') || this.isId('template') || this.isId('namespace')) {
      this.fail(`Chưa hỗ trợ "${this.cur.v}" trong mô phỏng. Hãy dùng hàm và biến đơn giản.`)
    }
    if (this.isTypeWord()) {
      const save = this.p
      const line = this.cur.line
      const ty = this.parseType()
      if (this.cur.t === 'id' && this.peek().t === 'op' && this.peek().v === '(' && this.looksLikeParams()) {
        const name = this.expectId()
        return this.parseFunction(line, ty, name)
      }
      this.p = save
    }
    return this.parseStatement()
  }

  looksLikeParams() {
    const after = this.peek(2)
    return (after.t === 'op' && after.v === ')') || this.isTypeWord(after)
  }

  parseFunction(line: number, ret: TypeInfo, name: string): Stmt {
    this.expectOp('(')
    const params: Param[] = []
    if (!this.isOp(')')) {
      do {
        const ty = this.parseType()
        if (ty.base === 'void' && !ty.vec && this.isOp(')')) {
          break
        }
        const pname = this.expectId()
        let isArr = false
        if (this.eatOp('[')) {
          if (!this.isOp(']')) this.parseExpr()
          this.expectOp(']')
          isArr = true
          if (this.isOp('[')) this.fail('Chưa hỗ trợ mảng 2 chiều trong mô phỏng.')
        }
        params.push({ ty, name: pname, isArr })
      } while (this.eatOp(','))
    }
    this.expectOp(')')
    if (this.isOp(';')) {
      this.p++
      return { k: 'block', body: [], line }
    }
    const body = this.parseBlock()
    return { k: 'func', name, ret, params, body, line }
  }

  parseType(): TypeInfo {
    let base: VType | undefined
    let vec = false
    let sawWord = false
    while (this.isTypeWord()) {
      const w = this.cur.v
      this.p++
      sawWord = true
      if (w === 'const' || w === 'static' || w === 'unsigned' || w === 'signed') continue
      if (w === 'vector') {
        vec = true
        this.expectOp('<')
        if (this.isId('vector')) this.fail('Chưa hỗ trợ mảng 2 chiều (vector<vector<...>>) trong mô phỏng.')
        const inner = this.parseType()
        base = inner.base
        if (this.isOp('>>')) this.fail('Chưa hỗ trợ mảng 2 chiều trong mô phỏng.')
        this.expectOp('>')
        break
      }
      if (w === 'long') {
        base = 'll'
      } else if (w === 'short' || w === 'int' || w === 'int32_t') base = base === 'll' ? 'll' : 'int'
      else if (w === 'size_t' || w === 'int64_t' || w === 'uint64_t') base = 'll'
      else if (w === 'double' || w === 'float') base = 'double'
      else if (w === 'bool') base = 'bool'
      else if (w === 'char') base = 'char'
      else if (w === 'string') base = 'string'
      else if (w === 'void') base = 'void'
      else if (w === 'auto') base = 'auto'
      else base = 'll' // alias such as ll
    }
    if (!sawWord) this.fail('Không nhận ra kiểu dữ liệu.')
    let ref = false
    if (this.eatOp('&')) ref = true
    if (this.isOp('*')) this.fail('Chưa hỗ trợ con trỏ (*) trong mô phỏng.')
    return { base: base ?? 'int', vec, ref }
  }

  parseBlock(): Stmt {
    const line = this.cur.line
    this.expectOp('{')
    const body: Stmt[] = []
    while (!this.isOp('}')) {
      if (this.cur.t === 'eof') this.fail('Thiếu dấu "}" để đóng khối lệnh.')
      body.push(this.parseStatement())
    }
    this.p++
    return { k: 'block', body, line }
  }

  parseStatement(): Stmt {
    const line = this.cur.line
    if (this.isOp('{')) return this.parseBlock()
    if (this.eatOp(';')) return { k: 'block', body: [], line }
    if (this.isId('if')) {
      this.p++
      this.expectOp('(')
      const c = this.parseExpr()
      this.expectOp(')')
      const t = this.parseStatement()
      let f: Stmt | undefined
      if (this.isId('else')) {
        this.p++
        f = this.parseStatement()
      }
      return { k: 'if', c, t, f, line }
    }
    if (this.isId('while')) {
      this.p++
      this.expectOp('(')
      const c = this.parseExpr()
      this.expectOp(')')
      return { k: 'while', c, body: this.parseStatement(), line }
    }
    if (this.isId('do')) {
      this.p++
      const body = this.parseStatement()
      if (!this.isId('while')) this.fail('Thiếu "while" sau thân vòng do.')
      this.p++
      this.expectOp('(')
      const c = this.parseExpr()
      this.expectOp(')')
      this.eatOp(';')
      return { k: 'do', c, body, line }
    }
    if (this.isId('for')) {
      this.p++
      this.expectOp('(')
      if (this.isTypeWord()) {
        const save = this.p
        const ty = this.parseType()
        if (this.cur.t === 'id' && this.peek().t === 'op' && this.peek().v === ':') {
          const name = this.expectId()
          this.p++
          const it = this.parseExpr()
          this.expectOp(')')
          return { k: 'rfor', ty, name, it, body: this.parseStatement(), line }
        }
        this.p = save
      }
      let init: Stmt | undefined
      if (!this.isOp(';')) init = this.isTypeWord() ? this.parseDecl() : { k: 'expr', e: this.parseExpr(), line: this.cur.line }
      this.expectOp(';')
      const c = this.isOp(';') ? undefined : this.parseExpr()
      this.expectOp(';')
      const u = this.isOp(')') ? undefined : this.parseExpr()
      this.expectOp(')')
      return { k: 'for', init, c, u, body: this.parseStatement(), line }
    }
    if (this.isId('return')) {
      this.p++
      const e = this.isOp(';') ? undefined : this.parseExpr()
      this.expectOp(';')
      return { k: 'ret', e, line }
    }
    if (this.isId('break')) {
      this.p++
      this.expectOp(';')
      return { k: 'break', line }
    }
    if (this.isId('continue')) {
      this.p++
      this.expectOp(';')
      return { k: 'cont', line }
    }
    if (this.isId('switch')) {
      this.p++
      this.expectOp('(')
      const e = this.parseExpr()
      this.expectOp(')')
      this.expectOp('{')
      const cases: { value?: Expr; body: Stmt[]; line: number }[] = []
      while (!this.isOp('}')) {
        if (this.cur.t === 'eof') this.fail('Thiếu dấu "}" để đóng switch.')
        const cline = this.cur.line
        if (this.isId('case')) {
          this.p++
          const value = this.parseExpr()
          this.expectOp(':')
          const body: Stmt[] = []
          while (!this.isOp('}') && !this.isId('case') && !this.isId('default') && !this.atEnd()) body.push(this.parseStatement())
          cases.push({ value, body, line: cline })
        } else if (this.isId('default')) {
          this.p++
          this.expectOp(':')
          const body: Stmt[] = []
          while (!this.isOp('}') && !this.isId('case') && !this.isId('default') && !this.atEnd()) body.push(this.parseStatement())
          cases.push({ body, line: cline })
        } else {
          this.fail('Trong switch cần bắt đầu bằng "case" hoặc "default".')
        }
      }
      this.p++
      return { k: 'switch', e, cases, line }
    }
    if (this.isId('goto') || this.isId('struct') || this.isId('class')) {
      this.fail(`Chưa hỗ trợ "${this.cur.v}" trong mô phỏng.`)
    }
    if (this.isTypeWord()) {
      const d = this.parseDecl()
      this.expectOp(';')
      return d
    }
    const e = this.parseExpr()
    this.expectOp(';')
    return { k: 'expr', e, line }
  }

  parseDecl(): Stmt {
    const line = this.cur.line
    const ty = this.parseType()
    const items: Declarator[] = []
    do {
      const name = this.expectId()
      const d: Declarator = { name }
      if (this.eatOp('[')) {
        d.dim = this.isOp(']') ? 'auto' : this.parseExpr()
        this.expectOp(']')
        if (this.isOp('[')) this.fail('Chưa hỗ trợ mảng 2 chiều trong mô phỏng.')
      }
      if (this.eatOp('=')) d.init = this.isOp('{') ? this.parseInitList() : this.parseAssign()
      else if (this.isOp('{')) d.init = this.parseInitList()
      else if (this.eatOp('(')) {
        d.ctor = []
        if (!this.isOp(')')) {
          do d.ctor.push(this.parseAssign())
          while (this.eatOp(','))
        }
        this.expectOp(')')
      }
      items.push(d)
    } while (this.eatOp(','))
    return { k: 'decl', ty, items, line }
  }

  parseInitList(): Expr {
    const s = this.cur
    this.expectOp('{')
    const items: Expr[] = []
    while (!this.isOp('}')) {
      items.push(this.parseAssign())
      if (!this.eatOp(',')) break
    }
    this.expectOp('}')
    return { k: 'init', items, line: s.line, ps: s.pos, pe: this.toks[this.p - 1].end }
  }

  mk(node: object, startTok: Tok): Expr {
    return { ...node, line: startTok.line, ps: startTok.pos, pe: this.toks[this.p - 1].end } as Expr
  }

  parseExpr(): Expr {
    return this.parseAssign()
  }

  parseAssign(): Expr {
    const start = this.cur
    const left = this.parseTernary()
    if (this.cur.t === 'op' && ASSIGN_OPS.has(this.cur.v)) {
      const op = this.cur.v
      this.p++
      const right = this.parseAssign()
      return this.mk({ k: 'assign', op, l: left, r: right }, start)
    }
    return left
  }

  parseTernary(): Expr {
    const start = this.cur
    const c = this.parseBin(0)
    if (this.eatOp('?')) {
      const a = this.parseAssign()
      this.expectOp(':')
      const b = this.parseAssign()
      return this.mk({ k: 'cond', c, a, b }, start)
    }
    return c
  }

  parseBin(level: number): Expr {
    if (level >= BIN_LEVELS.length) return this.parseUnary()
    const start = this.cur
    let left = this.parseBin(level + 1)
    while (this.cur.t === 'op' && BIN_LEVELS[level].includes(this.cur.v)) {
      const op = this.cur.v
      this.p++
      const right = this.parseBin(level + 1)
      left = this.mk({ k: 'bin', op, l: left, r: right }, start)
    }
    return left
  }

  parseUnary(): Expr {
    const start = this.cur
    if (this.cur.t === 'op') {
      const v = this.cur.v
      if (v === '!' || v === '-' || v === '+' || v === '~') {
        this.p++
        return this.mk({ k: 'un', op: v, e: this.parseUnary() }, start)
      }
      if (v === '++' || v === '--') {
        this.p++
        return this.mk({ k: 'incdec', op: v, prefix: true, e: this.parseUnary() }, start)
      }
      if (v === '(' && this.isTypeWord(this.peek()) && !(this.peek().v === 'vector')) {
        this.p++
        const ty = this.parseType()
        this.expectOp(')')
        return this.mk({ k: 'cast', ty, e: this.parseUnary() }, start)
      }
      if (v === '*') {
        this.p++
        return this.mk({ k: 'deref', e: this.parseUnary() }, start)
      }
      if (v === '&') {
        this.p++
        return this.mk({ k: 'addr', e: this.parseUnary() }, start)
      }
    }
    return this.parsePostfix()
  }

  noteIndex(arr: Expr, idx: Expr) {
    if (arr.k !== 'id') return
    const names = new Set<string>()
    const walk = (e: Expr) => {
      if (e.k === 'id') names.add(e.name)
      else if (e.k === 'bin' && (e.op === '+' || e.op === '-')) {
        walk(e.l)
        walk(e.r)
      }
    }
    walk(idx)
    if (!names.size) return
    const set = this.indexNames.get(arr.name) ?? new Set<string>()
    names.forEach((n) => set.add(n))
    this.indexNames.set(arr.name, set)
  }

  parsePostfix(): Expr {
    const start = this.cur
    let e = this.parsePrimary()
    for (;;) {
      if (this.isOp('[')) {
        this.p++
        const i = this.parseExpr()
        this.expectOp(']')
        this.noteIndex(e, i)
        e = this.mk({ k: 'index', a: e, i }, start)
      } else if (this.isOp('++') || this.isOp('--')) {
        const op = this.cur.v
        this.p++
        e = this.mk({ k: 'incdec', op, prefix: false, e }, start)
      } else if (this.isOp('.')) {
        this.p++
        const name = this.expectId()
        const args: Expr[] = []
        if (this.eatOp('(')) {
          if (!this.isOp(')')) {
            do args.push(this.parseAssign())
            while (this.eatOp(','))
          }
          this.expectOp(')')
        }
        e = this.mk({ k: 'member', o: e, name, args }, start)
      } else break
    }
    return e
  }

  parsePrimary(): Expr {
    const t = this.cur
    if (t.t === 'num') {
      this.p++
      const isFloat = /[.eE]/.test(t.v) && !/^0[xX]/.test(t.v)
      return this.mk({ k: 'num', v: Number(t.v), f: isFloat }, t)
    }
    if (t.t === 'str') {
      this.p++
      return this.mk({ k: 'str', v: t.v }, t)
    }
    if (t.t === 'chr') {
      this.p++
      return this.mk({ k: 'chr', v: t.v.charCodeAt(0) || 0 }, t)
    }
    if (t.t === 'id') {
      if (t.v === 'sizeof') {
        this.p++
        this.expectOp('(')
        if (this.isTypeWord()) {
          const ty = this.parseType()
          this.expectOp(')')
          return this.mk({ k: 'sizeof', ty }, t)
        }
        const e = this.parseExpr()
        this.expectOp(')')
        return this.mk({ k: 'sizeof', e }, t)
      }
      if (t.v === 'static_cast') {
        this.p++
        this.expectOp('<')
        const ty = this.parseType()
        this.expectOp('>')
        this.expectOp('(')
        const e = this.parseExpr()
        this.expectOp(')')
        return this.mk({ k: 'cast', ty, e }, t)
      }
      this.p++
      let name = t.v
      while (this.isOp('::')) {
        this.p++
        name = this.expectId()
      }
      if ((name === 'greater' || name === 'less') && this.isOp('<')) {
        this.p++
        if (!this.isOp('>')) this.parseType()
        this.expectOp('>')
        if (this.eatOp('(')) this.expectOp(')')
        return this.mk({ k: 'cmp', dir: name === 'greater' ? 'gt' : 'lt' }, t)
      }
      if (name === 'true' || name === 'false') return this.mk({ k: 'num', v: name === 'true' ? 1 : 0, f: false }, t)
      if (this.isOp('(')) {
        this.p++
        const args: Expr[] = []
        if (!this.isOp(')')) {
          do args.push(this.parseAssign())
          while (this.eatOp(','))
        }
        this.expectOp(')')
        return this.mk({ k: 'call', f: name, args }, t)
      }
      return this.mk({ k: 'id', name }, t)
    }
    if (this.eatOp('(')) {
      const e = this.parseExpr()
      this.expectOp(')')
      return e
    }
    if (this.isOp('{')) return this.parseInitList()
    return this.fail(`Không hiểu cú pháp tại "${t.v || 'hết file'}".`)
  }
}

/* ------------------------------------------------------------------ */
/* Interpreter                                                         */
/* ------------------------------------------------------------------ */
type Var = { type: VType | 'array'; v: Val }
type Frame = { scopes: Map<string, Var>[]; callId: string; name: string }

const INPUT_STREAM = { stream: 'cin' }
const OUTPUT_STREAM = { stream: 'cout' }

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n)
  return String(Number(n.toFixed(6)))
}

function wrap32(n: number): number {
  return n | 0
}

class Interp {
  src: string
  funcs = new Map<string, Extract<Stmt, { k: 'func' }>>()
  globals: Frame = { scopes: [new Map()], callId: 'r', name: 'main' }
  frames: Frame[] = [this.globals]
  steps: Step[] = []
  output = ''
  coutFixed = false
  coutPrecision: number | undefined = undefined
  ops = 0
  inputTokens: string[]
  indexNames: Map<string, Set<string>>

  callNodes: { id: string; label: string; parent?: string }[] = [{ id: 'r', label: 'main()' }]
  callEntered: string[] = ['r']
  callStack: string[] = ['main()']
  callDone: Record<string, number> = {}
  callCounter = 0
  callLabelIds = new Map<string, string[]>()
  repeatedCalls = new Set<string>()

  comparisons = 0
  swaps = 0
  writes = 0
  callsCount = 0
  maxStackDepth = 1

  pendingSwap?: { arrName: string; swap: ArraySwap }
  pendingCompare?: { arrName: string; compare: ArrayCompare }
  pendingTarget?: { arrName: string; value: number; label: string }
  pendingCallFlow?: CallFlow
  lastTarget?: { arrName: string; value: number; label: string }

  prevScalars = new Map<string, string>()
  prevArrays = new Map<string, number[]>()

  constructor(src: string, input: string, indexNames: Map<string, Set<string>>) {
    this.src = src
    this.inputTokens = input.split(/\s+/).filter(Boolean)
    this.indexNames = indexNames
  }

  tick(line: number) {
    if (++this.ops > MAX_OPS) throw new TraceError('Chương trình chạy quá lâu (có thể là vòng lặp vô hạn).', line)
  }

  get frame() {
    return this.frames[this.frames.length - 1]
  }

  /* ---------- scopes ---------- */
  lookup(name: string, line: number): Var {
    const f = this.frame
    for (let i = f.scopes.length - 1; i >= 0; i--) {
      const v = f.scopes[i].get(name)
      if (v) return v
    }
    const g = this.globals.scopes[0].get(name)
    if (g) return g
    throw new TraceError(`Biến "${name}" chưa được khai báo.`, line)
  }

  define(name: string, v: Var) {
    const scopes = this.frame.scopes
    scopes[scopes.length - 1].set(name, v)
  }

  pushScope() {
    this.frame.scopes.push(new Map())
  }
  popScope() {
    this.frame.scopes.pop()
  }

  /* ---------- value helpers ---------- */
  coerce(type: VType | 'array', v: Val, line: number): Val {
    switch (type) {
      case 'int':
        return wrap32(Math.trunc(toNum(v)))
      case 'll':
        return Math.trunc(toNum(v))
      case 'char':
        return Math.trunc(toNum(v))
      case 'bool':
        return toNum(v) !== 0 ? 1 : 0
      case 'double':
        return { f: toNum(v) }
      case 'string':
        return typeof v === 'string' ? v : String(toNum(v))
      case 'auto':
      case 'array':
      case 'void':
        return v
      default:
        throw new TraceError('Kiểu dữ liệu không được hỗ trợ.', line)
    }
  }

  elemOut(arr: Arr, n: number): Val {
    return arr.ty === 'double' ? { f: n } : n
  }

  elemIn(arr: Arr, v: Val): number {
    const n = toNum(v)
    switch (arr.ty) {
      case 'int':
        return wrap32(Math.trunc(n))
      case 'll':
      case 'char':
        return Math.trunc(n)
      case 'bool':
        return n !== 0 ? 1 : 0
      default:
        return n
    }
  }

  show(v: Val | undefined, charLike = false): string {
    if (v === undefined) return 'void'
    if (typeof v === 'number') return charLike ? String.fromCharCode(v) : String(v)
    if (isF(v)) return fmtNum(v.f)
    if (typeof v === 'string') return `"${v}"`
    if (isIter(v)) return `iter[${v.idx}]`
    if (isStrIter(v)) return `iter[${v.idx}]`
    if (isCmp(v)) return v.cmp === 'gt' ? 'greater' : 'less'
    if (isManip(v)) return ''
    return `[${v.data.slice(0, 6).join(', ')}${v.data.length > 6 ? ', …' : ''}]`
  }

  /* ---------- condition / expression telemetry ---------- */
  describeExprVal(e: Expr, v: Val): string {
    if (e.k === 'index' && e.a.k === 'id') {
      return `${this.srcOf(e)} (${this.show(v)})`
    }
    if (e.k === 'id') return this.show(v)
    return this.show(v)
  }

  evalCondition(e: Expr): { ok: boolean; expr: StepExpr } {
    const raw = this.srcOf(e)
    const cmpOps = new Set(['<', '>', '<=', '>=', '==', '!='])
    if (e.k === 'bin' && cmpOps.has(e.op)) {
      const evalOperand = (expr: Expr): { val: Val; info?: { arr: string; idx: number } } => {
        if (expr.k === 'index' && expr.a.k === 'id') {
          const variable = this.lookup(expr.a.name, expr.line)
          if (variable.type === 'string') {
            const s = variable.v as string
            const idx = Math.trunc(toNum(this.evalExpr(expr.i)))
            if (idx < 0 || idx >= s.length) throw new TraceError(`Truy cập ngoài chuỗi: ${expr.a.name}[${idx}] nhưng chuỗi dài ${s.length}.`, expr.line)
            return { val: s.charCodeAt(idx), info: { arr: expr.a.name, idx } }
          }
          const { arr, idx } = this.indexTarget(expr)
          return { val: this.elemOut(arr, arr.data[idx]), info: { arr: expr.a.name, idx } }
        }
        return { val: this.evalExpr(expr) }
      }
      const leftOp = evalOperand(e.l)
      const rightOp = evalOperand(e.r)
      const lv = leftOp.val
      const rv = rightOp.val
      const resVal = this.arith(e.op, lv, rv, e.line, this.isCharExpr(e.r))
      const ok = this.truthy(resVal)
      this.comparisons++
      const leftStr = this.describeExprVal(e.l, lv)
      const rightStr = this.describeExprVal(e.r, rv)
      const evaluated = `${leftStr} ${e.op} ${rightStr}`

      // Detect array comparisons for 3D visual arches / target plane
      const lIdx = leftOp.info
      const rIdx = rightOp.info
      const sym = ok ? '✓' : '✗'
      if (lIdx && rIdx && lIdx.arr === rIdx.arr) {
        this.pendingCompare = {
          arrName: lIdx.arr,
          compare: {
            indices: [lIdx.idx, rIdx.idx],
            label: `${this.show(lv)} ${e.op} ${this.show(rv)} ${sym}`,
            passed: ok,
          },
        }
      } else if (lIdx && !isArr(rv) && typeof rv !== 'string') {
        const tv = toNum(rv)
        const tLabel = e.r.k === 'id' ? `${e.r.name} = ${this.show(rv)}` : this.show(rv)
        this.pendingCompare = {
          arrName: lIdx.arr,
          compare: {
            indices: [lIdx.idx],
            label: `${this.show(lv)} ${e.op} ${this.show(rv)} ${sym}`,
            passed: ok,
          },
        }
        this.pendingTarget = { arrName: lIdx.arr, value: tv, label: tLabel }
        this.lastTarget = this.pendingTarget
      } else if (rIdx && !isArr(lv) && typeof lv !== 'string') {
        const tv = toNum(lv)
        const tLabel = e.l.k === 'id' ? `${e.l.name} = ${this.show(lv)}` : this.show(lv)
        this.pendingCompare = {
          arrName: rIdx.arr,
          compare: {
            indices: [rIdx.idx],
            label: `${this.show(lv)} ${e.op} ${this.show(rv)} ${sym}`,
            passed: ok,
          },
        }
        this.pendingTarget = { arrName: rIdx.arr, value: tv, label: tLabel }
        this.lastTarget = this.pendingTarget
      }
      return { ok, expr: { raw, evaluated, result: ok } }
    }

    const val = this.evalExpr(e)
    const ok = this.truthy(val)
    this.comparisons++
    return { ok, expr: { raw, evaluated: this.show(val), result: ok } }
  }

  /* ---------- steps ---------- */
  snapshot(
    line: number,
    note: string,
    meta?: {
      action?: StepAction
      headline?: string
      reason?: string
      expr?: StepExpr
      question?: StepQuestion
    },
  ): Step {
    const frame = this.frame
    const merged = new Map<string, Var>()
    if (frame !== this.globals) this.globals.scopes[0].forEach((v, k) => merged.set(k, v))
    frame.scopes.forEach((scope) => scope.forEach((v, k) => merged.set(k, v)))

    const vars: Record<string, string | number> = {}
    const scalars: { name: string; value: string; changed: boolean }[] = []
    const arrays: { name: string; view: ArrayView }[] = []
    const changes: string[] = []
    const delta: VarDelta[] = []
    const nextScalars = new Map<string, string>()
    const nextArrays = new Map<string, number[]>()
    const scalarInts = new Map<string, number>()

    merged.forEach((variable, name) => {
      const key = `${frame.callId}:${name}`
      if (variable.type === 'array') {
        const arr = variable.v as Arr
        nextArrays.set(key, [...arr.data])
        return
      }
      let text: string
      if (variable.type === 'string') text = `"${variable.v as string}"`
      else if (variable.type === 'bool') text = toNum(variable.v) ? 'true' : 'false'
      else if (variable.type === 'char') text = `'${String.fromCharCode(toNum(variable.v))}'`
      else text = this.show(variable.v)
      vars[name] = text
      nextScalars.set(key, text)
      const prevText = this.prevScalars.get(key)
      const changed = prevText !== text
      scalars.push({ name, value: text, changed })
      if (changed) {
        if (prevText !== undefined) {
          changes.push(`${name} = ${text}`)
          delta.push({ name, before: prevText, after: text })
        } else {
          delta.push({ name, after: text })
        }
      }
      if (typeof variable.v === 'number' && (variable.type === 'int' || variable.type === 'll')) scalarInts.set(name, variable.v)
    })

    const swapNow = this.pendingSwap
    const cmpNow = this.pendingCompare
    const targetNow = this.pendingTarget ?? this.lastTarget
    const callFlowNow = this.pendingCallFlow
    this.pendingSwap = undefined
    this.pendingCompare = undefined
    this.pendingTarget = undefined
    this.pendingCallFlow = undefined

    merged.forEach((variable, name) => {
      if (variable.type !== 'array') return
      const arr = variable.v as Arr
      const key = `${frame.callId}:${name}`
      const prev = this.prevArrays.get(key)
      const shown = arr.data.slice(0, MAX_VIEW)
      const changedIdx: number[] = []
      if (prev) {
        shown.forEach((value, i) => {
          if (prev[i] !== value) {
            changedIdx.push(i)
            changes.push(`${name}[${i}] = ${arr.data[i]}`)
            delta.push({ name: `${name}[${i}]`, before: String(prev[i]), after: String(value) })
          }
        })
      }
      if (!shown.length) return
      const pointers: ArrayView['pointers'] = []
      const tones: PointerTone[] = ['a', 'b', 'c']
      const candidates = this.indexNames.get(name)
      const addPtr = (idName: string) => {
        if (pointers.some((p) => p.name === idName) || pointers.length >= 4) return
        const value = scalarInts.get(idName)
        if (value !== undefined && value >= 0 && value < shown.length) {
          pointers.push({ name: idName, index: value, tone: tones[pointers.length % 3] })
        }
      }
      if (candidates) candidates.forEach(addPtr)

      // Infer range bracket [lo..hi] / [l..r] / [left..right] automatically
      let range: [number, number] | undefined
      const boundPairs: [string, string][] = [
        ['lo', 'hi'],
        ['l', 'r'],
        ['left', 'right'],
        ['low', 'high'],
      ]
      for (const [loKey, hiKey] of boundPairs) {
        const loVal = scalarInts.get(loKey)
        const hiVal = scalarInts.get(hiKey)
        if (loVal !== undefined && hiVal !== undefined) {
          if (loVal >= 0 && hiVal < shown.length) {
            range = loVal <= hiVal ? [loVal, hiVal] : [1, 0]
            addPtr(loKey)
            addPtr(hiKey)
          }
          break
        }
      }

      const view: ArrayView = {
        values: shown,
        pointers,
        range,
        found: changedIdx,
        compare: cmpNow && cmpNow.arrName === name ? cmpNow.compare : undefined,
        swap: swapNow && swapNow.arrName === name ? swapNow.swap : undefined,
        targetValue: targetNow && targetNow.arrName === name ? targetNow.value : undefined,
        targetLabel: targetNow && targetNow.arrName === name ? targetNow.label : undefined,
      }
      arrays.push({ name: arr.data.length > MAX_VIEW ? `${name} (${MAX_VIEW}/${arr.data.length})` : name, view })
    })

    this.prevScalars = new Map([...this.prevScalars, ...nextScalars])
    this.prevArrays = new Map([...this.prevArrays, ...nextArrays])

    const text = note.replace(/`/g, '').replace('{Δ}', changes.length ? ` → ${changes.slice(0, 3).join(', ')}` : '')
    const action: StepAction = meta?.action ?? (swapNow ? 'swap' : cmpNow ? 'compare' : delta.length ? 'assign' : 'assign')
    return {
      line: line - 1,
      action,
      headline: meta?.headline ?? text,
      note: text,
      reason: meta?.reason,
      expr: meta?.expr,
      delta: delta.length ? delta.slice(0, 5) : undefined,
      question: meta?.question,
      metrics: {
        comparisons: this.comparisons,
        swaps: this.swaps,
        writes: this.writes,
        calls: this.callsCount,
        maxStackDepth: this.maxStackDepth,
      },
      vars,
      scalars: scalars.slice(0, 10),
      arrays: arrays.slice(0, 3),
      output: this.output || undefined,
      calls: {
        active: frame.callId,
        entered: [...this.callEntered],
        stack: [...this.callStack],
        done: { ...this.callDone },
        flow: callFlowNow,
        repeated: this.repeatedCalls.size ? [...this.repeatedCalls] : undefined,
      },
    }
  }

  emit(
    line: number,
    note: string,
    meta?: {
      action?: StepAction
      headline?: string
      reason?: string
      expr?: StepExpr
      question?: StepQuestion
    },
  ) {
    if (this.steps.length >= MAX_STEPS) throw new StepLimit()
    this.steps.push(this.snapshot(line, note, meta))
  }

  srcOf(e: Pos) {
    return this.src.slice(e.ps, e.pe).replace(/\s+/g, ' ').trim()
  }

  /* ---------- program ---------- */
  run(program: Stmt[]) {
    for (const s of program) if (s.k === 'func') this.funcs.set(s.name, s)
    const rest = program.filter((s) => s.k !== 'func')
    const main = this.funcs.get('main')
    try {
      for (const s of rest) this.exec(s)
      if (main) {
        this.frames.push({ scopes: [new Map()], callId: 'r', name: 'main' })
        try {
          this.exec(main.body)
        } catch (error) {
          if (!(error instanceof ReturnSignal)) throw error
        }
        this.frames.pop()
      }
    } catch (error) {
      if (error instanceof StepLimit) {
        const last = this.steps[this.steps.length - 1]
        if (last) {
          this.steps.push({
            ...last,
            action: 'done',
            headline: `Đã dừng sau ${MAX_STEPS} bước`,
            note: `Đã dừng sau ${MAX_STEPS} bước để tránh quá dài. Hãy dùng dữ liệu nhỏ hơn để xem trọn vẹn.`,
            reason: undefined,
            expr: undefined,
            question: undefined,
            delta: undefined,
          })
        }
        return
      }
      if (error instanceof BreakSignal || error instanceof ContinueSignal || error instanceof ExitSignal) return
      throw error
    }
    if (this.steps.length === 0) throw new TraceError('Đoạn code không có lệnh nào để mô phỏng. Hãy thêm lệnh vào trong main().', 1)
    const last = this.steps[this.steps.length - 1]
    this.steps.push({ ...last, action: 'done', headline: 'Chương trình kết thúc', note: 'Chương trình kết thúc.', expr: undefined, question: undefined, delta: undefined, line: last.line })
  }

  /* ---------- statements ---------- */
  exec(s: Stmt): void {
    this.tick(s.line)
    switch (s.k) {
      case 'block': {
        this.pushScope()
        try {
          for (const child of s.body) this.exec(child)
        } finally {
          this.popScope()
        }
        return
      }
      case 'func':
        return
      case 'decl':
        for (const item of s.items) this.declare(s, item)
        return
      case 'expr': {
        const e = s.e
        const isOut = this.isStreamExpr(e, 'cout') || this.isStreamExpr(e, 'cerr') || (e.k === 'call' && (e.f === 'printf' || e.f === 'puts' || e.f === 'putchar'))
        const isIn = this.isStreamExpr(e, 'cin') || (e.k === 'call' && (e.f === 'scanf' || e.f === 'getline'))
        const isSwap = e.k === 'call' && e.f === 'swap'
        const before = this.output.length
        this.evalExpr(e)
        if (isOut) {
          const printed = JSON.stringify(this.output.slice(before)).slice(1, -1) || '(rỗng)'
          this.emit(s.line, `In ra: ${printed}`, { action: 'output', headline: `In kết quả: ${printed}` })
        } else if (isIn) {
          this.emit(s.line, `Đọc dữ liệu vào: \`${this.srcOf(e)}\`{Δ}`, { action: 'init', headline: `Đọc input: ${this.srcOf(e)}` })
        } else if (isSwap) {
          this.emit(s.line, `Hoán đổi \`${this.srcOf(e)}\`{Δ}`, { action: 'swap', headline: `Hoán đổi ${this.srcOf(e)}` })
        } else if (e.k === 'call' && this.funcs.has(e.f)) {
          this.emit(s.line, `Gọi xong \`${this.srcOf(e)}\`{Δ}`, { action: 'return', headline: `Hoàn tất gọi ${this.srcOf(e)}` })
        } else {
          this.emit(s.line, `Thực hiện \`${this.srcOf(e)}\`{Δ}`, { action: 'assign', headline: `Thực hiện ${this.srcOf(e)}` })
        }
        return
      }
      case 'if': {
        const { ok: result, expr } = this.evalCondition(s.c)
        const question: StepQuestion = {
          prompt: `Điều kiện (${expr.raw}) với giá trị (${expr.evaluated}) sẽ đi nhánh nào?`,
          options: [
            'ĐÚNG — đi vào thân if',
            s.f ? 'SAI — chuyển sang nhánh else' : 'SAI — bỏ qua khối if',
          ],
          correctIndex: result ? 0 : 1,
          explanation: `Biểu thức ${expr.evaluated} cho kết quả ${result ? 'ĐÚNG' : 'SAI'}.`,
        }
        this.emit(
          s.line,
          `Kiểm tra \`${expr.raw}\` (${expr.evaluated}): ${result ? 'ĐÚNG, vào nhánh if' : s.f ? 'SAI, chuyển sang nhánh else' : 'SAI, bỏ qua khối if'}.`,
          {
            action: this.pendingCompare ? 'compare' : 'branch',
            headline: `Kiểm tra ${expr.raw} → ${result ? 'ĐÚNG' : 'SAI'}`,
            expr,
            question,
          },
        )
        if (result) this.exec(s.t)
        else if (s.f) this.exec(s.f)
        return
      }
      case 'while': {
        for (;;) {
          this.tick(s.line)
          const { ok: result, expr } = this.evalCondition(s.c)
          this.emit(
            s.line,
            `Kiểm tra \`${expr.raw}\` (${expr.evaluated}): ${result ? 'ĐÚNG, chạy thân vòng lặp' : 'SAI, thoát vòng lặp'}.`,
            {
              action: 'branch',
              headline: `Vòng while (${expr.raw}) → ${result ? 'Tiếp tục' : 'Thoát'}`,
              expr,
            },
          )
          if (!result) break
          try {
            this.exec(s.body)
          } catch (error) {
            if (error instanceof BreakSignal) break
            if (!(error instanceof ContinueSignal)) throw error
          }
        }
        return
      }
      case 'do': {
        for (;;) {
          this.tick(s.line)
          try {
            this.exec(s.body)
          } catch (error) {
            if (error instanceof BreakSignal) break
            if (!(error instanceof ContinueSignal)) throw error
          }
          const { ok: result, expr } = this.evalCondition(s.c)
          this.emit(
            s.line,
            `Kiểm tra \`${expr.raw}\` (${expr.evaluated}): ${result ? 'ĐÚNG, lặp tiếp' : 'SAI, thoát vòng lặp'}.`,
            {
              action: 'branch',
              headline: `do-while (${expr.raw}) → ${result ? 'Lặp tiếp' : 'Thoát'}`,
              expr,
            },
          )
          if (!result) break
        }
        return
      }
      case 'for': {
        this.pushScope()
        try {
          if (s.init) {
            this.exec(s.init)
          }
          for (;;) {
            this.tick(s.line)
            if (s.c) {
              const { ok: result, expr } = this.evalCondition(s.c)
              this.emit(
                s.line,
                `Kiểm tra \`${expr.raw}\` (${expr.evaluated}): ${result ? 'ĐÚNG, chạy thân vòng lặp' : 'SAI, thoát vòng lặp'}.`,
                {
                  action: 'branch',
                  headline: `Vòng for (${expr.raw}) → ${result ? 'Tiếp tục' : 'Thoát'}`,
                  expr,
                },
              )
              if (!result) break
            }
            try {
              this.exec(s.body)
            } catch (error) {
              if (error instanceof BreakSignal) break
              if (!(error instanceof ContinueSignal)) throw error
            }
            if (s.u) {
              this.evalExpr(s.u)
              this.emit(s.line, `Cập nhật \`${this.srcOf(s.u)}\`{Δ}`, {
                action: 'assign',
                headline: `Cập nhật biến lặp: ${this.srcOf(s.u)}`,
              })
            }
          }
        } finally {
          this.popScope()
        }
        return
      }
      case 'switch': {
        const target = toNum(this.evalExpr(s.e))
        this.emit(s.line, `Kiểm tra switch(\`${this.srcOf(s.e)}\` = ${target}).`)
        let matchIdx = -1
        let defaultIdx = -1
        for (let i = 0; i < s.cases.length; i++) {
          const c = s.cases[i]
          if (!c.value) defaultIdx = i
          else if (matchIdx === -1 && toNum(this.evalExpr(c.value)) === target) matchIdx = i
        }
        const startIdx = matchIdx !== -1 ? matchIdx : defaultIdx
        if (startIdx !== -1) {
          this.pushScope()
          try {
            for (let i = startIdx; i < s.cases.length; i++) {
              for (const stmt of s.cases[i].body) this.exec(stmt)
            }
          } catch (error) {
            if (!(error instanceof BreakSignal)) throw error
          } finally {
            this.popScope()
          }
        }
        return
      }
      case 'rfor': {
        const it = this.evalExpr(s.it)
        if (typeof it === 'string') {
          this.pushScope()
          try {
            const base: VType = s.ty.base === 'auto' ? 'char' : s.ty.base
            for (const ch of it) {
              const code = ch.charCodeAt(0)
              this.define(s.name, { type: base, v: this.coerce(base, code, s.line) })
              this.emit(s.line, `Lấy ký tự tiếp theo: ${s.name} = '${ch}'.`)
              try {
                this.exec(s.body)
              } catch (error) {
                if (error instanceof BreakSignal) break
                if (!(error instanceof ContinueSignal)) throw error
              }
            }
          } finally {
            this.popScope()
          }
          return
        }
        if (!isArr(it)) throw new TraceError('Vòng for-each chỉ hỗ trợ mảng, vector hoặc chuỗi.', s.line)
        this.pushScope()
        try {
          const base: VType = s.ty.base === 'auto' ? (it.ty === 'double' ? 'double' : it.ty === 'bool' ? 'bool' : it.ty === 'char' ? 'char' : 'int') : s.ty.base
          const snapshot = [...it.data]
          for (const item of snapshot) {
            this.define(s.name, { type: base, v: this.coerce(base, item, s.line) })
            this.emit(s.line, `Lấy phần tử tiếp theo: ${s.name} = ${fmtNum(item)}.`)
            try {
              this.exec(s.body)
            } catch (error) {
              if (error instanceof BreakSignal) break
              if (!(error instanceof ContinueSignal)) throw error
            }
          }
        } finally {
          this.popScope()
        }
        return
      }
      case 'ret': {
        const value = s.e ? this.evalExpr(s.e) : undefined
        const num = value === undefined || isArr(value) || typeof value === 'string' ? undefined : toNum(value)
        if (num !== undefined && this.frame.callId !== 'r') this.callDone[this.frame.callId] = num
        const parentFrame = this.frames.length >= 2 ? this.frames[this.frames.length - 2] : undefined
        if (parentFrame && this.frame.callId !== 'r') {
          this.pendingCallFlow = {
            from: this.frame.callId,
            to: parentFrame.callId,
            kind: 'return',
            label: value === undefined ? 'return' : `= ${this.show(value)}`,
          }
        }
        this.emit(s.line, value === undefined ? 'Kết thúc hàm (return).' : `Trả về ${this.show(value)}.`, {
          action: 'return',
          headline: value === undefined ? 'Kết thúc hàm (return)' : `Trả về ${this.show(value)}`,
        })
        throw new ReturnSignal(value)
      }
      case 'break':
        throw new BreakSignal()
      case 'cont':
        throw new ContinueSignal()
    }
  }

  truthy(v: Val): boolean {
    return toNum(v) !== 0
  }

  declare(s: Extract<Stmt, { k: 'decl' }>, item: Declarator) {
    const ty = s.ty
    if (item.dim !== undefined || ty.vec) {
      const elemTy: ElemTy = ty.base === 'double' ? 'double' : ty.base === 'bool' ? 'bool' : ty.base === 'char' ? 'char' : ty.base === 'll' ? 'll' : 'int'
      const arr: Arr = { data: [], ty: elemTy, vec: ty.vec }
      let size = 0
      let fill = 0
      if (item.init && item.init.k === 'init') {
        arr.data = item.init.items.map((e) => this.elemIn(arr, this.evalExpr(e)))
        if (typeof item.dim === 'object') {
          size = Math.trunc(toNum(this.evalExpr(item.dim)))
          if (!Number.isFinite(size) || size < 0 || size > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', s.line)
          while (arr.data.length < size) arr.data.push(0)
        }
      } else if (item.init) {
        const other = this.evalExpr(item.init)
        if (!isArr(other)) throw new TraceError('Không gán được giá trị này cho mảng.', s.line)
        arr.data = [...other.data]
      } else if (item.ctor) {
        size = Math.trunc(toNum(this.evalExpr(item.ctor[0])))
        if (!Number.isFinite(size) || size < 0 || size > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', s.line)
        fill = item.ctor[1] ? toNum(this.evalExpr(item.ctor[1])) : 0
        arr.data = Array.from({ length: size }, () => fill)
      } else if (typeof item.dim === 'object') {
        size = Math.trunc(toNum(this.evalExpr(item.dim)))
        if (!Number.isFinite(size) || size < 0 || size > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', s.line)
        arr.data = Array.from({ length: size }, () => 0)
      }
      if (!Number.isFinite(arr.data.length) || arr.data.length > 5000 || arr.data.length < 0) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', s.line)
      this.define(item.name, { type: 'array', v: arr })
      this.emit(s.line, `Khai báo ${ty.vec ? 'vector' : 'mảng'} \`${item.name}\` gồm ${arr.data.length} phần tử${arr.data.length ? `: ${arr.data.slice(0, 8).join(', ')}${arr.data.length > 8 ? ', …' : ''}` : ''}.`)
      return
    }
    let v: Val
    let type: VType = ty.base
    if (item.init) v = this.evalExpr(item.init)
    else if (item.ctor?.length) v = this.evalExpr(item.ctor[0])
    else v = ty.base === 'string' ? '' : 0
    if (type === 'auto') type = typeof v === 'string' ? 'string' : isF(v) ? 'double' : 'int'
    v = this.coerce(type, v, s.line)
    this.define(item.name, { type, v })
    this.emit(s.line, item.init || item.ctor ? `Khai báo \`${item.name}\` và gán ${this.show(v, type === 'char')}.` : `Khai báo \`${item.name}\` (chưa gán, mô phỏng đặt bằng 0).`)
  }

  /* ---------- expressions ---------- */
  isStreamExpr(e: Expr, name: string): boolean {
    let cur: Expr = e
    while (cur.k === 'bin' && (cur.op === '<<' || cur.op === '>>')) cur = cur.l
    return cur.k === 'id' && cur.name === name
  }

  isCharExpr(e: Expr): boolean {
    if (e.k === 'chr') return true
    if (e.k === 'id') {
      try {
        return this.lookup(e.name, e.line).type === 'char'
      } catch {
        return false
      }
    }
    if (e.k === 'index' && e.a.k === 'id') {
      try {
        const v = this.lookup(e.a.name, e.line).v
        return isArr(v) && v.ty === 'char'
      } catch {
        return false
      }
    }
    return false
  }

  evalExpr(e: Expr): Val {
    this.tick(e.line)
    switch (e.k) {
      case 'num':
        return e.f ? { f: e.v } : e.v
      case 'str':
        return e.v
      case 'chr':
        return e.v
      case 'id': {
        switch (e.name) {
          case 'endl':
            return '\n'
          case 'cout':
          case 'cerr':
            return OUTPUT_STREAM as unknown as Val
          case 'cin':
            return INPUT_STREAM as unknown as Val
          case 'NULL':
          case 'nullptr':
          case 'stdin':
          case 'stdout':
          case 'stderr':
            return 0
          case 'EOF':
          case 'npos':
            return -1
          case 'INT_MAX':
            return 2147483647
          case 'INT_MIN':
            return -2147483648
          case 'LLONG_MAX':
            return Number.MAX_SAFE_INTEGER
          case 'LLONG_MIN':
            return Number.MIN_SAFE_INTEGER
          case 'M_PI':
            return { f: Math.PI }
          case 'fixed':
            return { manip: 'fixed' }
          case 'left':
          case 'right':
          case 'boolalpha':
          case 'noboolalpha':
            return { manip: 'noop' }
        }
        const v = this.lookup(e.name, e.line)
        return v.v
      }
      case 'sizeof': {
        if (e.ty) return e.ty.base === 'char' || e.ty.base === 'bool' ? 1 : e.ty.base === 'll' || e.ty.base === 'double' ? 8 : 4
        if (e.e) {
          const val = this.evalExpr(e.e)
          if (isArr(val)) {
            const elemSize = val.ty === 'char' || val.ty === 'bool' ? 1 : val.ty === 'll' || val.ty === 'double' ? 8 : 4
            return val.data.length * elemSize
          }
          if (typeof val === 'string') return val.length
          if (isF(val)) return 8
          return 4
        }
        return 4
      }
      case 'cmp':
        return { cmp: e.dir }
      case 'addr':
        return this.evalExpr(e.e)
      case 'deref': {
        const v = this.evalExpr(e.e)
        if (isIter(v)) {
          if (v.idx < 0 || v.idx >= v.iter.data.length) throw new TraceError('Truy cập iterator ngoài phạm vi mảng.', e.line)
          return this.elemOut(v.iter, v.iter.data[v.idx])
        }
        if (isStrIter(v)) {
          if (v.idx < 0 || v.idx >= v.strIter.length) throw new TraceError('Truy cập iterator ngoài phạm vi chuỗi.', e.line)
          return v.strIter.charCodeAt(v.idx)
        }
        if (isArr(v)) {
          if (v.data.length === 0) throw new TraceError('Truy cập mảng rỗng.', e.line)
          return this.elemOut(v, v.data[0])
        }
        throw new TraceError('Chưa hỗ trợ giải tham chiếu con trỏ (*) trên kiểu này.', e.line)
      }
      case 'un': {
        const v = this.evalExpr(e.e)
        if (e.op === '!') return toNum(v) === 0 ? 1 : 0
        if (e.op === '~') return ~toNum(v)
        if (e.op === '-') return isF(v) ? { f: -v.f } : -toNum(v)
        return v
      }
      case 'cast':
        return this.coerce(e.ty.base, this.evalExpr(e.e), e.line)
      case 'cond':
        return this.truthy(this.evalExpr(e.c)) ? this.evalExpr(e.a) : this.evalExpr(e.b)
      case 'bin':
        return this.evalBin(e)
      case 'index': {
        const { arr, idx } = this.indexTarget(e)
        return this.elemOut(arr, arr.data[idx])
      }
      case 'assign':
        return this.evalAssign(e)
      case 'incdec': {
        const old = this.evalExpr(e.e)
        const delta = e.op === '++' ? 1 : -1
        const next = isF(old) ? { f: old.f + delta } : toNum(old) + delta
        this.store(e.e, next)
        return e.prefix ? this.evalExpr(e.e) : old
      }
      case 'member':
        return this.evalMember(e)
      case 'call':
        return this.evalCall(e)
      case 'init':
        throw new TraceError('Danh sách khởi tạo {…} chỉ dùng khi khai báo mảng.', e.line)
    }
  }

  indexTarget(e: Extract<Expr, { k: 'index' }>): { arr: Arr; idx: number } {
    const base = this.evalExpr(e.a)
    const idx = Math.trunc(toNum(this.evalExpr(e.i)))
    if (typeof base === 'string') {
      if (idx < 0 || idx >= base.length) {
        throw new TraceError(`Truy cập ngoài chuỗi: ${this.srcOf(e.a)}[${idx}] nhưng chuỗi dài ${base.length}.`, e.line)
      }
      return { arr: { data: [...base].map((c) => c.charCodeAt(0)), ty: 'char', vec: false }, idx }
    }
    if (!isArr(base)) throw new TraceError(`\`${this.srcOf(e.a)}\` không phải mảng nên không dùng [ ] được.`, e.line)
    if (idx < 0 || idx >= base.data.length) {
      throw new TraceError(`Truy cập ngoài mảng: ${this.srcOf(e.a)}[${idx}] nhưng mảng chỉ có ${base.data.length} phần tử (chỉ số từ 0 đến ${base.data.length - 1}).`, e.line)
    }
    return { arr: base, idx }
  }

  store(target: Expr, value: Val) {
    if (target.k === 'id') {
      const v = this.lookup(target.name, target.line)
      if (v.type === 'array') {
        if (!isArr(value)) throw new TraceError('Không gán được giá trị này cho mảng/vector.', target.line)
        ;(v.v as Arr).data = [...value.data]
        return
      }
      v.v = this.coerce(v.type, value, target.line)
      this.writes++
      return
    }
    if (target.k === 'index') {
      if (target.a.k === 'id') {
        const variable = this.lookup(target.a.name, target.line)
        if (variable.type === 'string') {
          const s = variable.v as string
          const idx = Math.trunc(toNum(this.evalExpr(target.i)))
          if (idx < 0 || idx >= s.length) throw new TraceError(`Truy cập ngoài chuỗi: ${target.a.name}[${idx}].`, target.line)
          const ch = typeof value === 'string' ? (value[0] ?? '\0') : String.fromCharCode(Math.trunc(toNum(value)))
          variable.v = s.slice(0, idx) + ch + s.slice(idx + 1)
          return
        }
      }
      const { arr, idx } = this.indexTarget(target)
      arr.data[idx] = this.elemIn(arr, value)
      this.writes++
      return
    }
    throw new TraceError('Vế trái của phép gán không hợp lệ.', target.line)
  }

  evalAssign(e: Extract<Expr, { k: 'assign' }>): Val {
    if (e.op === '=' && e.r.k === 'init' && e.l.k === 'id') {
      const v = this.lookup(e.l.name, e.line)
      if (v.type === 'array') {
        const arr = v.v as Arr
        if (e.r.items.length > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', e.line)
        arr.data = e.r.items.map((item) => this.elemIn(arr, this.evalExpr(item)))
        return arr
      }
    }
    if (e.op === '=') {
      const value = this.evalExpr(e.r)
      this.store(e.l, value)
      return value
    }
    const op = e.op.slice(0, -1)
    const rhsChar = this.isCharExpr(e.r)
    if (e.l.k === 'id') {
      const v = this.lookup(e.l.name, e.l.line)
      const value = this.arith(op, v.v, this.evalExpr(e.r), e.line, rhsChar)
      v.v = this.coerce(v.type, value, e.l.line)
      this.writes++
      return v.v
    }
    if (e.l.k === 'index') {
      if (e.l.a.k === 'id') {
        const variable = this.lookup(e.l.a.name, e.l.line)
        if (variable.type === 'string') {
          const s = variable.v as string
          const idx = Math.trunc(toNum(this.evalExpr(e.l.i)))
          if (idx < 0 || idx >= s.length) throw new TraceError(`Truy cập ngoài chuỗi: ${e.l.a.name}[${idx}].`, e.l.line)
          const value = this.arith(op, s.charCodeAt(idx), this.evalExpr(e.r), e.line, rhsChar)
          const ch = typeof value === 'string' ? (value[0] ?? '\0') : String.fromCharCode(Math.trunc(toNum(value)))
          variable.v = s.slice(0, idx) + ch + s.slice(idx + 1)
          this.writes++
          return ch.charCodeAt(0)
        }
      }
      const { arr, idx } = this.indexTarget(e.l)
      const cur = this.elemOut(arr, arr.data[idx])
      const value = this.arith(op, cur, this.evalExpr(e.r), e.line, rhsChar)
      arr.data[idx] = this.elemIn(arr, value)
      this.writes++
      return this.elemOut(arr, arr.data[idx])
    }
    throw new TraceError('Vế trái của phép gán không hợp lệ.', e.l.line)
  }

  arith(op: string, a: Val, b: Val, line: number, rhsChar = false): Val {
    if (isIter(a) || isIter(b)) {
      if (isIter(a) && !isIter(b) && !isArr(b)) {
        const delta = Math.trunc(toNum(b))
        if (op === '+') return { iter: a.iter, idx: a.idx + delta }
        if (op === '-') return { iter: a.iter, idx: a.idx - delta }
      }
      if (isIter(a) && isIter(b)) {
        if (op === '-') return a.idx - b.idx
        if (op === '==') return a.idx === b.idx ? 1 : 0
        if (op === '!=') return a.idx !== b.idx ? 1 : 0
        if (op === '<') return a.idx < b.idx ? 1 : 0
        if (op === '<=') return a.idx <= b.idx ? 1 : 0
        if (op === '>') return a.idx > b.idx ? 1 : 0
        if (op === '>=') return a.idx >= b.idx ? 1 : 0
      }
      if (isIter(a) && isArr(b) && op === '-') return a.idx
    }
    if (isStrIter(a) || isStrIter(b)) {
      if (isStrIter(a) && !isStrIter(b)) {
        const delta = Math.trunc(toNum(b))
        if (op === '+') return { ...a, idx: a.idx + delta }
        if (op === '-') return { ...a, idx: a.idx - delta }
      }
      if (isStrIter(a) && isStrIter(b)) {
        if (op === '-') return a.idx - b.idx
        if (op === '==') return a.idx === b.idx ? 1 : 0
        if (op === '!=') return a.idx !== b.idx ? 1 : 0
        if (op === '<') return a.idx < b.idx ? 1 : 0
        if (op === '<=') return a.idx <= b.idx ? 1 : 0
        if (op === '>') return a.idx > b.idx ? 1 : 0
        if (op === '>=') return a.idx >= b.idx ? 1 : 0
      }
    }
    if (isArr(a) && !isArr(b) && typeof b !== 'string') {
      if (op === '+') return { iter: a, idx: Math.trunc(toNum(b)) }
    }
    if (typeof a === 'string' && op === '+') {
      let next: string
      if (typeof b === 'string') next = a + b
      else if (rhsChar) next = a + String.fromCharCode(Math.trunc(toNum(b)))
      else next = a + String(toNum(b))
      if (next.length > 10_000) throw new TraceError('Chuỗi quá dài để mô phỏng (tối đa 10000 ký tự).', line)
      return next
    }
    if (typeof a === 'string' && typeof b === 'string') {
      if (op === '==') return a === b ? 1 : 0
      if (op === '!=') return a !== b ? 1 : 0
      if (op === '<') return a < b ? 1 : 0
      if (op === '<=') return a <= b ? 1 : 0
      if (op === '>') return a > b ? 1 : 0
      if (op === '>=') return a >= b ? 1 : 0
    }
    if (typeof a === 'string' || typeof b === 'string' || isArr(a) || isArr(b)) {
      if (op === '==' || op === '!=') return (a === b ? 1 : 0) ^ (op === '!=' ? 1 : 0)
      throw new TraceError(`Phép "${op}" không áp dụng được cho kiểu dữ liệu này.`, line)
    }
    const float = isF(a) || isF(b)
    const x = toNum(a)
    const y = toNum(b)
    switch (op) {
      case '+':
        return float ? { f: x + y } : x + y
      case '-':
        return float ? { f: x - y } : x - y
      case '*':
        return float ? { f: x * y } : x * y
      case '/':
        if (float) {
          if (y === 0) throw new TraceError('Chia cho 0.', line)
          const res = x / y
          if (!Number.isFinite(res)) throw new TraceError('Kết quả chia số thực không hữu hạn.', line)
          return { f: res }
        }
        if (y === 0) throw new TraceError('Chia cho 0.', line)
        return Math.trunc(x / y)
      case '%':
        if (y === 0) throw new TraceError('Chia lấy dư cho 0.', line)
        return x % y
      case '<':
        return x < y ? 1 : 0
      case '>':
        return x > y ? 1 : 0
      case '<=':
        return x <= y ? 1 : 0
      case '>=':
        return x >= y ? 1 : 0
      case '==':
        return x === y ? 1 : 0
      case '!=':
        return x !== y ? 1 : 0
      case '&':
        return x & y
      case '|':
        return x | y
      case '^':
        return x ^ y
      case '<<': {
        if (!Number.isFinite(y) || y < 0 || y > 62) throw new TraceError('Số bit dịch trái không hợp lệ.', line)
        const res = x * 2 ** y
        if (!Number.isFinite(res)) throw new TraceError('Kết quả dịch trái vượt giới hạn số.', line)
        return res
      }
      case '>>': {
        if (!Number.isFinite(y) || y < 0 || y > 62) throw new TraceError('Số bit dịch phải không hợp lệ.', line)
        return Math.floor(x / 2 ** y)
      }
      default:
        throw new TraceError(`Phép toán "${op}" chưa được hỗ trợ.`, line)
    }
  }

  evalBin(e: Extract<Expr, { k: 'bin' }>): Val {
    if (e.op === '&&') return this.truthy(this.evalExpr(e.l)) && this.truthy(this.evalExpr(e.r)) ? 1 : 0
    if (e.op === '||') return this.truthy(this.evalExpr(e.l)) || this.truthy(this.evalExpr(e.r)) ? 1 : 0
    if (e.op === '<<' && (this.isStreamExpr(e.l, 'cout') || this.isStreamExpr(e.l, 'cerr'))) {
      this.evalExpr(e.l)
      const value = this.evalExpr(e.r)
      if (isManip(value)) {
        if (value.manip === 'fixed') this.coutFixed = true
        else if (value.manip === 'precision' && value.value !== undefined) this.coutPrecision = value.value
        return OUTPUT_STREAM as unknown as Val
      }
      if (typeof value === 'string') this.output += value
      else if (isF(value) && this.coutPrecision !== undefined) {
        this.output += this.coutFixed
          ? value.f.toFixed(Math.max(0, Math.min(20, this.coutPrecision)))
          : value.f.toPrecision(Math.max(1, Math.min(21, this.coutPrecision)))
      } else if (isArr(value)) this.output += this.show(value)
      else if (this.isCharExpr(e.r)) this.output += String.fromCharCode(toNum(value))
      else this.output += this.show(value)
      return OUTPUT_STREAM as unknown as Val
    }
    if (e.op === '>>' && this.isStreamExpr(e.l, 'cin')) {
      this.evalExpr(e.l)
      const token = this.inputTokens.shift() ?? '0'
      const target = e.r
      let current: Val = 0
      if (target.k === 'id') {
        const variable = this.lookup(target.name, target.line)
        current = variable.type === 'string' ? token : variable.type === 'char' ? token.charCodeAt(0) : Number(token) || 0
        this.store(target, current)
      } else if (target.k === 'index') {
        if (target.a.k === 'id') {
          const variable = this.lookup(target.a.name, target.line)
          if (variable.type === 'string' || (variable.type === 'array' && (variable.v as Arr).ty === 'char')) {
            this.store(target, token.charCodeAt(0) || 0)
            return INPUT_STREAM as unknown as Val
          }
        }
        this.store(target, Number(token) || 0)
      } else throw new TraceError('Sau cin >> cần là một biến.', e.line)
      return INPUT_STREAM as unknown as Val
    }
    return this.arith(e.op, this.evalExpr(e.l), this.evalExpr(e.r), e.line, this.isCharExpr(e.r))
  }

  arrayOf(e: Expr): Arr {
    const v = this.evalExpr(e)
    if (!isArr(v)) throw new TraceError(`\`${this.srcOf(e)}\` không phải mảng/vector.`, e.line)
    return v
  }

  requireRangeArr(range: { arr?: Arr }, fnName: string, line: number): Arr {
    if (!range.arr) throw new TraceError(`Hàm ${fnName}() yêu cầu iterator của mảng/vector.`, line)
    return range.arr
  }

  requireArgs(e: Extract<Expr, { k: 'call' }>, min: number) {
    if (e.args.length < min) throw new TraceError(`Hàm ${e.f}() cần ít nhất ${min} tham số.`, e.line)
  }

  resolveRange(firstExpr: Expr, secondExpr: Expr | undefined, line: number): { arr?: Arr; strVar?: string; strVal?: string; start: number; end: number } {
    const first = this.evalExpr(firstExpr)
    const second = secondExpr ? this.evalExpr(secondExpr) : undefined
    if (isIter(first)) {
      const start = Math.max(0, Math.min(first.idx, first.iter.data.length))
      const end = isIter(second) ? Math.max(start, Math.min(second.idx, first.iter.data.length)) : first.iter.data.length
      return { arr: first.iter, start, end }
    }
    if (isStrIter(first)) {
      const start = Math.max(0, Math.min(first.idx, first.strIter.length))
      const end = isStrIter(second) ? Math.max(start, Math.min(second.idx, first.strIter.length)) : first.strIter.length
      return { strVar: first.varName, strVal: first.strIter, start, end }
    }
    if (isArr(first)) {
      const end = isIter(second) ? Math.max(0, Math.min(second.idx, first.data.length)) : first.data.length
      return { arr: first, start: 0, end }
    }
    throw new TraceError('Tham số phạm vi phải là mảng, vector hoặc iterator (begin/end).', line)
  }

  evalMember(e: Extract<Expr, { k: 'member' }>): Val {
    const target = this.evalExpr(e.o)
    if (target === (INPUT_STREAM as unknown as Val) || target === (OUTPUT_STREAM as unknown as Val)) {
      if (e.name === 'precision' && e.args.length > 0) this.coutPrecision = Math.max(0, Math.min(21, Math.trunc(toNum(this.evalExpr(e.args[0])))))
      if (e.name === 'tie' || e.name === 'precision' || e.name === 'setf' || e.name === 'width' || e.name === 'fill' || e.name === 'flush' || e.name === 'sync_with_stdio' || e.name === 'ignore' || e.name === 'clear') {
        return 0
      }
      throw new TraceError(`Chưa hỗ trợ hàm stream .${e.name}().`, e.line)
    }
    if (typeof target === 'string') {
      const varName = e.o.k === 'id' ? e.o.name : undefined
      const writeStr = (next: string) => {
        if (next.length > 10_000) throw new TraceError('Chuỗi quá dài để mô phỏng (tối đa 10000 ký tự).', e.line)
        if (varName) {
          const v = this.lookup(varName, e.line)
          v.v = next
        }
      }
      switch (e.name) {
        case 'size':
        case 'length':
          return target.length
        case 'empty':
          return target.length ? 0 : 1
        case 'substr': {
          const pos = Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[0]))))
          const len = e.args[1] ? Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[1])))) : undefined
          return len === undefined ? target.slice(pos) : target.slice(pos, pos + len)
        }
        case 'find': {
          const subVal = this.evalExpr(e.args[0])
          const sub = typeof subVal === 'string' ? subVal : String.fromCharCode(Math.trunc(toNum(subVal)))
          const pos = e.args[1] ? Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[1])))) : 0
          return target.indexOf(sub, pos)
        }
        case 'rfind': {
          const subVal = this.evalExpr(e.args[0])
          const sub = typeof subVal === 'string' ? subVal : String.fromCharCode(Math.trunc(toNum(subVal)))
          return target.lastIndexOf(sub)
        }
        case 'push_back': {
          const v = this.evalExpr(e.args[0])
          const ch = typeof v === 'string' ? v : String.fromCharCode(Math.trunc(toNum(v)))
          writeStr(target + ch)
          return 0
        }
        case 'pop_back':
          writeStr(target.slice(0, -1))
          return 0
        case 'append': {
          const v = this.evalExpr(e.args[0])
          writeStr(target + (typeof v === 'string' ? v : String(toNum(v))))
          return target
        }
        case 'clear':
          writeStr('')
          return 0
        case 'back':
          return target.length ? target.charCodeAt(target.length - 1) : 0
        case 'front':
          return target.length ? target.charCodeAt(0) : 0
        case 'at': {
          const idx = Math.trunc(toNum(this.evalExpr(e.args[0])))
          if (idx < 0 || idx >= target.length) throw new TraceError(`Truy cập ngoài chuỗi tại vị trí ${idx}.`, e.line)
          return target.charCodeAt(idx)
        }
        case 'erase': {
          const pos = Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[0]))))
          const len = e.args[1] ? Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[1])))) : target.length - pos
          const next = target.slice(0, pos) + target.slice(pos + len)
          writeStr(next)
          return next
        }
        case 'insert': {
          if (e.args.length < 2) throw new TraceError('Hàm .insert() trên string cần 2 tham số.', e.line)
          const pos = Math.max(0, Math.min(target.length, Math.trunc(toNum(this.evalExpr(e.args[0])))))
          const sub = String(this.evalExpr(e.args[1]))
          if (target.length + sub.length > 10_000) throw new TraceError('Chuỗi quá dài để mô phỏng (tối đa 10000 ký tự).', e.line)
          const next = target.slice(0, pos) + sub + target.slice(pos)
          writeStr(next)
          return next
        }
        case 'begin':
          return { strIter: target, varName, idx: 0 }
        case 'end':
          return { strIter: target, varName, idx: target.length }
        case 'c_str':
          return target
        default:
          throw new TraceError(`Chưa hỗ trợ hàm string .${e.name}().`, e.line)
      }
    }
    if (!isArr(target)) throw new TraceError(`Không gọi được .${e.name}() trên \`${this.srcOf(e.o)}\`.`, e.line)
    switch (e.name) {
      case 'size':
      case 'length':
        return target.data.length
      case 'empty':
        return target.data.length ? 0 : 1
      case 'push_back':
      case 'emplace_back':
        if (e.args.length < 1) throw new TraceError(`Hàm .${e.name}() cần 1 tham số.`, e.line)
        if (target.data.length >= 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', e.line)
        target.data.push(this.elemIn(target, this.evalExpr(e.args[0])))
        return 0
      case 'pop_back':
        target.data.pop()
        return 0
      case 'back':
        return this.elemOut(target, target.data[target.data.length - 1] ?? 0)
      case 'front':
        return this.elemOut(target, target.data[0] ?? 0)
      case 'at': {
        const idx = Math.trunc(toNum(this.evalExpr(e.args[0])))
        if (idx < 0 || idx >= target.data.length) throw new TraceError(`Truy cập ngoài vector tại vị trí ${idx}.`, e.line)
        return this.elemOut(target, target.data[idx])
      }
      case 'clear':
        target.data.length = 0
        return 0
      case 'reserve':
        return 0
      case 'resize': {
        const n = Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[0]))))
        if (n > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', e.line)
        const fill = e.args[1] ? this.elemIn(target, this.evalExpr(e.args[1])) : 0
        while (target.data.length < n) target.data.push(fill)
        target.data.length = n
        return 0
      }
      case 'assign': {
        const n = Math.max(0, Math.trunc(toNum(this.evalExpr(e.args[0]))))
        if (n > 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', e.line)
        const fill = e.args[1] ? this.elemIn(target, this.evalExpr(e.args[1])) : 0
        target.data = Array.from({ length: n }, () => fill)
        return 0
      }
      case 'insert': {
        if (e.args.length < 2) throw new TraceError('Hàm .insert() cần 2 tham số.', e.line)
        if (target.data.length >= 5000) throw new TraceError('Mảng quá lớn để mô phỏng (tối đa 5000 phần tử).', e.line)
        const pos = Math.max(0, Math.min(target.data.length, Math.trunc(toNum(this.evalExpr(e.args[0])))))
        const val = this.elemIn(target, this.evalExpr(e.args[1]))
        target.data.splice(pos, 0, val)
        return { iter: target, idx: pos }
      }
      case 'erase': {
        const first = Math.max(0, Math.min(target.data.length, Math.trunc(toNum(this.evalExpr(e.args[0])))))
        const last = e.args[1] ? Math.max(first, Math.min(target.data.length, Math.trunc(toNum(this.evalExpr(e.args[1]))))) : first + 1
        target.data.splice(first, Math.max(0, last - first))
        return { iter: target, idx: first }
      }
      case 'swap': {
        const other = this.arrayOf(e.args[0])
        const tmp = target.data
        target.data = other.data
        other.data = tmp
        return 0
      }
      case 'begin':
        return { iter: target, idx: 0 }
      case 'end':
        return { iter: target, idx: target.data.length }
      default:
        throw new TraceError(`Chưa hỗ trợ hàm .${e.name}() trong mô phỏng.`, e.line)
    }
  }

  evalCall(e: Extract<Expr, { k: 'call' }>): Val {
    const user = this.funcs.get(e.f)
    if (user) return this.callUser(user, e)
    const num = (i: number) => toNum(this.evalExpr(e.args[i]))
    switch (e.f) {
      /* Fast I/O, manipulators & system */
      case 'sync_with_stdio':
      case 'freopen':
        return 0
      case 'setprecision':
        this.requireArgs(e, 1)
        return { manip: 'precision', value: Math.max(0, Math.min(21, Math.trunc(num(0)))) }
      case 'setw':
        return { manip: 'noop' }
      case 'exit':
        throw new ExitSignal()

      /* C I/O & getline */
      case 'printf': {
        const fmtVal = this.evalExpr(e.args[0])
        const fmt = typeof fmtVal === 'string' ? fmtVal : String(toNum(fmtVal))
        let argIdx = 1
        let out = ''
        for (let i = 0; i < fmt.length; i++) {
          if (fmt[i] !== '%') {
            out += fmt[i]
            continue
          }
          if (fmt[i + 1] === '%') {
            out += '%'
            i++
            continue
          }
          const match = /^%[-+ 0#]*(\d*)(?:\.(\d+))?(?:ll|l|h)?([diufFeEgGxXcs])/.exec(fmt.slice(i))
          if (!match) {
            out += fmt[i]
            continue
          }
          i += match[0].length - 1
          const prec = match[2] !== undefined ? Number(match[2]) : undefined
          const spec = match[3]
          const val = argIdx < e.args.length ? this.evalExpr(e.args[argIdx++]) : 0
          if (spec === 's') out += typeof val === 'string' ? val : String(toNum(val))
          else if (spec === 'c') out += String.fromCharCode(Math.trunc(toNum(val)))
          else if (spec === 'x') out += Math.trunc(toNum(val)).toString(16)
          else if (spec === 'X') out += Math.trunc(toNum(val)).toString(16).toUpperCase()
          else if (spec === 'f' || spec === 'F' || spec === 'e' || spec === 'E' || spec === 'g' || spec === 'G') {
            out += toNum(val).toFixed(prec ?? 6)
          } else out += String(Math.trunc(toNum(val)))
        }
        this.output += out
        return out.length
      }
      case 'puts': {
        const v = this.evalExpr(e.args[0])
        const text = typeof v === 'string' ? v : String(toNum(v))
        this.output += `${text}\n`
        return 0
      }
      case 'putchar': {
        this.output += String.fromCharCode(Math.trunc(num(0)))
        return 0
      }
      case 'scanf': {
        const fmtVal = this.evalExpr(e.args[0])
        const fmt = typeof fmtVal === 'string' ? fmtVal : ''
        const specs = [...fmt.matchAll(/%(?:ll|l|h)?([diufFcs])/g)]
        let readCount = 0
        for (let i = 0; i < specs.length && i + 1 < e.args.length; i++) {
          const spec = specs[i][1]
          const rawArg = e.args[i + 1]
          const target = rawArg.k === 'addr' ? rawArg.e : rawArg
          const token = this.inputTokens.shift()
          if (token === undefined) break
          readCount++
          if (spec === 's') this.store(target, token)
          else if (spec === 'c') this.store(target, token.charCodeAt(0) || 0)
          else if (spec === 'f' || spec === 'F') this.store(target, { f: Number(token) || 0 })
          else this.store(target, Math.trunc(Number(token) || 0))
        }
        return readCount
      }
      case 'getline': {
        const target = e.args[1]
        if (!target) return 0
        const token = this.inputTokens.shift() ?? ''
        this.store(target, token)
        return token.length > 0 ? 1 : 0
      }

      /* Math & bit functions */
      case 'abs':
      case 'fabs':
      case 'labs':
      case 'llabs': {
        const v = this.evalExpr(e.args[0])
        return isF(v) ? { f: Math.abs(v.f) } : Math.abs(toNum(v))
      }
      case 'min':
      case 'max': {
        const exprs = e.args.length === 1 && e.args[0].k === 'init' ? e.args[0].items : e.args
        const vals = exprs.map((arg) => this.evalExpr(arg))
        return vals.reduce((best, cur) => ((e.f === 'min' ? toNum(cur) < toNum(best) : toNum(cur) > toNum(best)) ? cur : best))
      }
      case 'clamp': {
        const v = this.evalExpr(e.args[0])
        const lo = this.evalExpr(e.args[1])
        const hi = this.evalExpr(e.args[2])
        if (toNum(v) < toNum(lo)) return lo
        if (toNum(v) > toNum(hi)) return hi
        return v
      }
      case 'sqrt':
        return { f: Math.sqrt(num(0)) }
      case 'cbrt':
        return { f: Math.cbrt(num(0)) }
      case 'pow':
        return { f: Math.pow(num(0), num(1)) }
      case 'hypot':
        return { f: Math.hypot(num(0), num(1)) }
      case 'fmod':
        return { f: num(0) % num(1) }
      case 'floor':
        return { f: Math.floor(num(0)) }
      case 'ceil':
        return { f: Math.ceil(num(0)) }
      case 'round':
        return { f: Math.round(num(0)) }
      case 'lround':
      case 'llround':
        return Math.round(num(0))
      case 'trunc':
        return { f: Math.trunc(num(0)) }
      case 'log':
        return { f: Math.log(num(0)) }
      case 'log2':
        return { f: Math.log2(num(0)) }
      case 'log10':
        return { f: Math.log10(num(0)) }
      case 'exp':
        return { f: Math.exp(num(0)) }
      case 'sin':
        return { f: Math.sin(num(0)) }
      case 'cos':
        return { f: Math.cos(num(0)) }
      case 'tan':
        return { f: Math.tan(num(0)) }
      case 'asin':
        return { f: Math.asin(num(0)) }
      case 'acos':
        return { f: Math.acos(num(0)) }
      case 'atan':
        return { f: Math.atan(num(0)) }
      case 'atan2':
        return { f: Math.atan2(num(0), num(1)) }
      case 'gcd':
      case '__gcd': {
        let a = Math.abs(Math.trunc(num(0)))
        let b = Math.abs(Math.trunc(num(1)))
        while (b) [a, b] = [b, a % b]
        return a
      }
      case 'lcm': {
        let a = Math.abs(Math.trunc(num(0)))
        let b = Math.abs(Math.trunc(num(1)))
        if (a === 0 || b === 0) return 0
        let x = a
        let y = b
        while (y) [x, y] = [y, x % y]
        return Math.trunc((a / x) * b)
      }
      case '__lg': {
        const v = Math.trunc(num(0))
        return v <= 0 ? 0 : Math.floor(Math.log2(v))
      }
      case '__builtin_popcount':
      case '__builtin_popcountll': {
        let v = Math.trunc(num(0)) >>> 0
        let c = 0
        while (v) {
          v &= v - 1
          c++
        }
        return c
      }
      case '__builtin_clz':
      case '__builtin_clzll': {
        const v = Math.trunc(num(0)) >>> 0
        return Math.clz32(v)
      }
      case '__builtin_ctz':
      case '__builtin_ctzll': {
        let v = Math.trunc(num(0)) >>> 0
        if (v === 0) return 32
        let c = 0
        while ((v & 1) === 0) {
          v >>>= 1
          c++
        }
        return c
      }

      /* STL algorithms */
      case 'swap': {
        this.requireArgs(e, 2)
        const resolveSlot = (arg: Expr) => {
          if (arg.k === 'index' && arg.a.k === 'id') {
            const variable = this.lookup(arg.a.name, arg.line)
            if (variable.type === 'string') {
              const s = variable.v as string
              const idx = Math.trunc(toNum(this.evalExpr(arg.i)))
              if (idx < 0 || idx >= s.length) throw new TraceError(`Truy cập ngoài chuỗi: ${arg.a.name}[${idx}].`, arg.line)
              return {
                val: s.charCodeAt(idx) as Val,
                write: (nv: Val) => {
                  const cur = variable.v as string
                  const ch = typeof nv === 'string' ? (nv[0] ?? '\0') : String.fromCharCode(Math.trunc(toNum(nv)))
                  variable.v = cur.slice(0, idx) + ch + cur.slice(idx + 1)
                  this.writes++
                },
                arrName: arg.a.name,
                idx,
              }
            }
            const { arr, idx } = this.indexTarget(arg)
            return {
              val: this.elemOut(arr, arr.data[idx]),
              write: (nv: Val) => {
                arr.data[idx] = this.elemIn(arr, nv)
                this.writes++
              },
              arrName: arg.a.name,
              idx,
            }
          }
          if (arg.k === 'index') {
            const { arr, idx } = this.indexTarget(arg)
            return {
              val: this.elemOut(arr, arr.data[idx]),
              write: (nv: Val) => {
                arr.data[idx] = this.elemIn(arr, nv)
                this.writes++
              },
            }
          }
          return {
            val: this.evalExpr(arg),
            write: (nv: Val) => this.store(arg, nv),
          }
        }
        const s0 = resolveSlot(e.args[0])
        const s1 = resolveSlot(e.args[1])
        s0.write(s1.val)
        s1.write(s0.val)
        this.swaps++
        if (s0.arrName && s1.arrName && s0.arrName === s1.arrName && s0.idx !== undefined && s1.idx !== undefined) {
          this.pendingSwap = {
            arrName: s0.arrName,
            swap: { from: s0.idx, to: s1.idx, label: `${this.show(s0.val)} ↔ ${this.show(s1.val)}` },
          }
        }
        return 0
      }
      case 'sort':
      case 'stable_sort':
      case 'reverse': {
        this.requireArgs(e, 2)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        if (range.strVal !== undefined) {
          const chars = [...range.strVal]
          const part = chars.slice(range.start, range.end)
          if (e.f === 'reverse') part.reverse()
          else part.sort()
          chars.splice(range.start, range.end - range.start, ...part)
          if (range.strVar) this.lookup(range.strVar, e.line).v = chars.join('')
          return 0
        }
        const arr = this.requireRangeArr(range, e.f, e.line)
        const part = arr.data.slice(range.start, range.end)
        if (e.f === 'reverse') {
          part.reverse()
        } else {
          const cmpArg = e.args[2]
          if (cmpArg && cmpArg.k === 'id' && this.funcs.has(cmpArg.name)) {
            const cmpFn = this.funcs.get(cmpArg.name)!
            part.sort((x, y) => {
              const fake: Extract<Expr, { k: 'call' }> = {
                k: 'call',
                f: cmpFn.name,
                args: [
                  { k: 'num', v: x, f: false, line: e.line, ps: e.ps, pe: e.pe },
                  { k: 'num', v: y, f: false, line: e.line, ps: e.ps, pe: e.pe },
                ],
                line: e.line,
                ps: e.ps,
                pe: e.pe,
              }
              return this.truthy(this.callUser(cmpFn, fake)) ? -1 : 1
            })
          } else {
            const cmpVal = cmpArg ? this.evalExpr(cmpArg) : undefined
            const desc = isCmp(cmpVal) && cmpVal.cmp === 'gt'
            part.sort((x, y) => (desc ? y - x : x - y))
          }
        }
        arr.data.splice(range.start, range.end - range.start, ...part)
        return 0
      }
      case 'lower_bound':
      case 'upper_bound':
      case 'binary_search': {
        this.requireArgs(e, 3)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const x = toNum(this.evalExpr(e.args[2]))
        let lo = range.start
        let hi = range.end
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          const cond = e.f === 'upper_bound' ? arr.data[mid] <= x : arr.data[mid] < x
          if (cond) lo = mid + 1
          else hi = mid
        }
        if (e.f === 'binary_search') return lo < range.end && arr.data[lo] === x ? 1 : 0
        return { iter: arr, idx: lo }
      }
      case 'find': {
        this.requireArgs(e, 3)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const x = toNum(this.evalExpr(e.args[2]))
        for (let i = range.start; i < range.end; i++) {
          if (arr.data[i] === x) return { iter: arr, idx: i }
        }
        return { iter: arr, idx: range.end }
      }
      case 'count': {
        this.requireArgs(e, 3)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const x = toNum(this.evalExpr(e.args[2]))
        let c = 0
        for (let i = range.start; i < range.end; i++) if (arr.data[i] === x) c++
        return c
      }
      case 'accumulate': {
        this.requireArgs(e, 3)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const init = this.evalExpr(e.args[2])
        let sum = toNum(init)
        for (let i = range.start; i < range.end; i++) sum += arr.data[i]
        return isF(init) ? { f: sum } : sum
      }
      case 'fill': {
        this.requireArgs(e, 3)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const val = this.elemIn(arr, this.evalExpr(e.args[2]))
        for (let i = range.start; i < range.end; i++) arr.data[i] = val
        return 0
      }
      case 'memset': {
        this.requireArgs(e, 2)
        const arr = this.arrayOf(e.args[0])
        const raw = Math.trunc(num(1))
        const fill = raw === 0 ? 0 : raw === -1 ? -1 : raw
        arr.data.fill(fill)
        return 0
      }
      case 'min_element':
      case 'max_element': {
        this.requireArgs(e, 2)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        let best = range.start
        for (let i = range.start + 1; i < range.end; i++) {
          if (e.f === 'min_element' ? arr.data[i] < arr.data[best] : arr.data[i] > arr.data[best]) best = i
        }
        return { iter: arr, idx: best }
      }
      case 'next_permutation':
      case 'prev_permutation': {
        this.requireArgs(e, 2)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        const a = arr.data
        const l = range.start
        const r = range.end
        if (r - l < 2) return 0
        const next = e.f === 'next_permutation'
        let i = r - 2
        while (i >= l && (next ? a[i] >= a[i + 1] : a[i] <= a[i + 1])) i--
        if (i < l) {
          a.splice(l, r - l, ...a.slice(l, r).reverse())
          return 0
        }
        let j = r - 1
        while (next ? a[j] <= a[i] : a[j] >= a[i]) j--
        ;[a[i], a[j]] = [a[j], a[i]]
        a.splice(i + 1, r - i - 1, ...a.slice(i + 1, r).reverse())
        return 1
      }
      case 'unique': {
        this.requireArgs(e, 2)
        const range = this.resolveRange(e.args[0], e.args[1], e.line)
        const arr = this.requireRangeArr(range, e.f, e.line)
        if (range.end <= range.start) return { iter: arr, idx: range.start }
        let write = range.start + 1
        for (let i = range.start + 1; i < range.end; i++) {
          if (arr.data[i] !== arr.data[write - 1]) arr.data[write++] = arr.data[i]
        }
        return { iter: arr, idx: write }
      }

      /* String & char functions */
      case 'to_string':
        return fmtNum(num(0))
      case 'stoi':
      case 'stoll': {
        const v = this.evalExpr(e.args[0])
        const parsed = Number.parseInt(typeof v === 'string' ? v : String(toNum(v)), 10)
        return Number.isFinite(parsed) ? parsed : 0
      }
      case 'stod':
      case 'stof': {
        const v = this.evalExpr(e.args[0])
        const parsed = Number.parseFloat(typeof v === 'string' ? v : String(toNum(v)))
        return { f: Number.isFinite(parsed) ? parsed : 0 }
      }
      case 'strlen': {
        const v = this.evalExpr(e.args[0])
        return typeof v === 'string' ? v.length : isArr(v) ? v.data.length : 0
      }
      case 'tolower':
        return String.fromCharCode(Math.trunc(num(0))).toLowerCase().charCodeAt(0)
      case 'toupper':
        return String.fromCharCode(Math.trunc(num(0))).toUpperCase().charCodeAt(0)
      case 'isdigit': {
        const c = Math.trunc(num(0))
        return c >= 48 && c <= 57 ? 1 : 0
      }
      case 'isalpha': {
        const c = Math.trunc(num(0))
        return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) ? 1 : 0
      }
      case 'isalnum': {
        const c = Math.trunc(num(0))
        return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) ? 1 : 0
      }
      case 'islower': {
        const c = Math.trunc(num(0))
        return c >= 97 && c <= 122 ? 1 : 0
      }
      case 'isupper': {
        const c = Math.trunc(num(0))
        return c >= 65 && c <= 90 ? 1 : 0
      }
      case 'isspace':
        return /\s/.test(String.fromCharCode(Math.trunc(num(0)))) ? 1 : 0
      default:
        throw new TraceError(`Chưa hỗ trợ hàm "${e.f}" (không có trong đoạn code của bạn).`, e.line)
    }
  }

  callUser(fn: Extract<Stmt, { k: 'func' }>, e: Extract<Expr, { k: 'call' }>): Val {
    if (e.args.length !== fn.params.length) throw new TraceError(`Hàm ${fn.name} cần ${fn.params.length} tham số nhưng được gọi với ${e.args.length}.`, e.line)
    if (this.frames.length > MAX_DEPTH) throw new TraceError('Đệ quy quá sâu (có thể thiếu điều kiện dừng).', e.line)
    const scope = new Map<string, Var>()
    const display: string[] = []
    fn.params.forEach((param, i) => {
      const argExpr = e.args[i]
      if (param.ty.ref && !param.isArr && !param.ty.vec && argExpr.k === 'id') {
        const refVar = this.lookup(argExpr.name, argExpr.line)
        scope.set(param.name, refVar)
        display.push(this.show(refVar.v, refVar.type === 'char'))
        return
      }
      const value = this.evalExpr(argExpr)
      if (param.isArr || param.ty.vec) {
        if (!isArr(value)) throw new TraceError(`Tham số ${param.name} cần là mảng/vector.`, e.line)
        const arr = param.ty.vec && !param.ty.ref ? { ...value, data: [...value.data] } : value
        scope.set(param.name, { type: 'array', v: arr })
        display.push(param.name)
      } else {
        const type = param.ty.base === 'auto' ? 'int' : param.ty.base
        const coerced = this.coerce(type, value, e.line)
        scope.set(param.name, { type, v: coerced })
        display.push(this.show(coerced, type === 'char'))
      }
    })
    const id = `c${++this.callCounter}`
    const parent = this.frame.callId
    const label = `${fn.name}(${display.join(', ')})`
    const prevIds = this.callLabelIds.get(label) ?? []
    const isDuplicate = prevIds.length > 0
    prevIds.push(id)
    this.callLabelIds.set(label, prevIds)
    if (isDuplicate) prevIds.forEach((pid) => this.repeatedCalls.add(pid))
    this.callNodes.push({ id, label, parent })
    this.callEntered.push(id)
    this.callStack.push(label)
    this.callsCount++
    if (this.callStack.length > this.maxStackDepth) this.maxStackDepth = this.callStack.length
    this.frames.push({ scopes: [scope], callId: id, name: fn.name })
    this.pendingCallFlow = { from: parent, to: id, kind: 'call', label }
    let result: Val | undefined
    try {
      this.emit(
        fn.line,
        isDuplicate
          ? `Gọi lại ${label} (lần ${prevIds.length}) — bài toán con bị tính lặp!`
          : `Gọi ${label}. Lời gọi này được đẩy vào ngăn xếp.`,
        {
          action: 'call',
          headline: isDuplicate ? `Gọi lặp ${label}` : `Gọi ${label}`,
          reason: isDuplicate
            ? 'Bài toán con này đã từng được gọi trước đó; dùng mảng nhớ (memoization) sẽ tránh tính lặp.'
            : undefined,
        },
      )
      try {
        this.exec(fn.body)
      } catch (error) {
        if (error instanceof ReturnSignal) result = error.value
        else throw error
      }
    } finally {
      this.frames.pop()
      this.callStack.pop()
    }
    if (result === undefined) return fn.ret.base === 'void' ? 0 : this.coerce(fn.ret.base, 0, e.line)
    return fn.ret.base === 'void' || fn.ret.base === 'auto' ? result : this.coerce(fn.ret.base, result, e.line)
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */
export type TraceResult = {
  steps: Step[]
  callNodes?: CallNode[]
  error?: { line: number; message: string }
}

function layoutCalls(nodes: { id: string; label: string; parent?: string }[]): CallNode[] {
  const children = new Map<string, string[]>()
  nodes.forEach((n) => {
    if (n.parent) children.set(n.parent, [...(children.get(n.parent) ?? []), n.id])
  })
  const out = new Map<string, CallNode>()
  let leaf = 0
  const place = (id: string, depth: number): number => {
    const node = nodes.find((n) => n.id === id)!
    const kids = children.get(id) ?? []
    let x: number
    if (!kids.length) x = leaf++ * 1.9
    else {
      const xs = kids.map((kid) => place(kid, depth + 1))
      x = (xs[0] + xs[xs.length - 1]) / 2
    }
    out.set(id, { id, label: node.label, parent: node.parent, x, y: -depth * 2.3 })
    return x
  }
  place('r', 0)
  return nodes.map((n) => out.get(n.id)!)
}

export function traceProgram(source: string, input = ''): TraceResult {
  if (!source.trim()) return { steps: [], error: { line: 1, message: 'Hãy dán code vào ô bên trên.' } }
  let program: Stmt[]
  let parser: Parser
  try {
    parser = new Parser(source)
    program = parser.parseProgram()
  } catch (error) {
    if (error instanceof TraceError) return { steps: [], error: { line: error.line, message: error.message } }
    return { steps: [], error: { line: 1, message: 'Không đọc được đoạn code này.' } }
  }
  const interp = new Interp(source, input, parser.indexNames)
  let error: TraceResult['error']
  try {
    interp.run(program)
  } catch (err) {
    if (err instanceof TraceError) error = { line: err.line, message: err.message }
    else if (err instanceof RangeError) {
      error = {
        line: 1,
        message: /stack|recursion/i.test(err.message)
          ? 'Đệ quy quá sâu (có thể thiếu điều kiện dừng).'
          : `Vượt giới hạn bộ nhớ/giá trị trong mô phỏng: ${err.message}`,
      }
    } else error = { line: 1, message: 'Lỗi không xác định khi chạy mô phỏng.' }
  }
  if (error) {
    const last = interp.steps[interp.steps.length - 1]
    if (last) {
      interp.steps.push({
        ...last,
        line: error.line - 1,
        action: 'done',
        headline: `Lỗi khi chạy (dòng ${error.line})`,
        note: `Lỗi khi chạy: ${error.message}`,
        reason: undefined,
        expr: undefined,
        question: undefined,
        delta: undefined,
      })
    }
  }
  let callNodes: CallNode[] | undefined
  const hasCalls = interp.callNodes.length > 1
  if (hasCalls && interp.callNodes.length <= 60) callNodes = layoutCalls(interp.callNodes)
  if (!callNodes) interp.steps.forEach((s) => delete s.calls)
  return { steps: interp.steps, callNodes, error }
}

export type CodeSnippet = {
  id: string
  title: string
  problem?: string
  code: string
  input?: string
}

export const codeSnippets: CodeSnippet[] = [
  {
    id: 'bsearch',
    title: 'Tìm kiếm nhị phân',
    problem: 'Cho mảng tăng dần a[1..n] và số x. Tìm vị trí của x trong mảng bằng cách chia đôi đoạn tìm kiếm.',
    code: `#include <iostream>
using namespace std;

int main() {
    int n = 8;
    int a[9] = {0, 2, 5, 8, 12, 16, 23, 38, 56}; // chỉ số 1..n
    int x = 23;
    int l = 1, r = n;
    while (l <= r) {
        int mid = (l + r) / 2;
        if (a[mid] == x) {
            cout << "Tim thay o vi tri " << mid;
            break;
        }
        if (a[mid] < x) l = mid + 1;
        else r = mid - 1;
    }
    return 0;
}
`,
  },
  {
    id: 'bubble',
    title: 'Bubble Sort (swap 3D)',
    problem: 'Cho mảng a[1..n] gồm 6 số nguyên. Sắp xếp mảng tăng dần bằng thuật toán nổi bọt và in ra kết quả.',
    code: `#include <iostream>
#include <algorithm>
using namespace std;

int main() {
    int n = 6;
    int a[7] = {0, 29, 10, 14, 37, 13, 6}; // chỉ số 1..n
    for (int i = 1; i <= n - 1; i++) {
        for (int j = 1; j <= n - i; j++) {
            if (a[j] > a[j + 1]) {
                swap(a[j], a[j + 1]);
            }
        }
    }
    for (int i = 1; i <= n; i++) cout << a[i] << " ";
    return 0;
}
`,
  },
  {
    id: 'kadane',
    title: 'Kadane (Đoạn con max)',
    problem: 'Cho dãy 8 số nguyên gồm cả số âm và dương. Tìm tổng lớn nhất của một đoạn con liên tiếp khác rỗng.',
    code: `#include <iostream>
using namespace std;

int main() {
    int n = 8;
    int a[9] = {0, -2, 5, -3, 7, -4, 6, -5, 2}; // chỉ số 1..n
    int cur = a[1], best = a[1];
    for (int i = 2; i <= n; i++) {
        if (cur + a[i] > a[i]) cur = cur + a[i];
        else cur = a[i];
        if (cur > best) best = cur;
    }
    cout << "Tong lon nhat = " << best;
    return 0;
}
`,
  },
  {
    id: 'prefix-dp',
    title: 'Mảng cộng dồn (Prefix)',
    problem: 'Dựng mảng cộng dồn pre[1..n] cho dãy a[1..n] rồi tính nhanh tổng đoạn [l..r] trong O(1).',
    code: `#include <iostream>
using namespace std;

int main() {
    int n = 6;
    int a[7] = {0, 3, 1, 4, 2, 5, 2}; // chỉ số 1..n
    int pre[7] = {0};
    for (int i = 1; i <= n; i++) {
        pre[i] = pre[i - 1] + a[i];
    }
    int l = 2, r = 5;
    int ans = pre[r] - pre[l - 1];
    cout << "Tong [" << l << ".." << r << "] = " << ans;
    return 0;
}
`,
  },
  {
    id: 'fib-rec',
    title: 'Đệ quy Fibonacci',
    problem: 'Tính số Fibonacci thứ 4 bằng hàm đệ quy trực tiếp fib(n) = fib(n-1) + fib(n-2) và quan sát cây gọi hàm 3D.',
    code: `#include <iostream>
using namespace std;

int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

int main() {
    int kq = fib(4);
    cout << "fib(4) = " << kq;
    return 0;
}
`,
  },
]

export const sampleCode = codeSnippets[0].code
