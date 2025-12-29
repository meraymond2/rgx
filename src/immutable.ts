type Expr = Alt | Concat | Repeat | Capture | Predicate

type Alt = {
  _tag: "Alt"
  left: Expr
  right: Expr
}
export const Alt = (left: Expr, right: Expr): Alt => ({ _tag: "Alt", left, right })
type Concat = {
  _tag: "Concat"
  left: Expr
  right: Expr
}
export const Concat = (left: Expr, right: Expr): Concat => ({ _tag: "Concat", left, right })

type Quantifier = "?" | "*" | "+" | "??" | "+?" | "*?"

type Repeat = {
  _tag: "Repeat"
  expr: Expr
  op: Quantifier
}
export const Repeat = (expr: Expr, op: Quantifier): Repeat => ({ _tag: "Repeat", expr, op })

type Capture = {
  _tag: "Capture"
  expr: Expr
}
export const Capture = (expr: Expr): Capture => ({ _tag: "Capture", expr })

type Predicate = {
  _tag: "Predicate"
  pred: (s: string) => boolean
}
export const Char = (c: string): Predicate => ({ _tag: "Predicate", pred: (s: string) => s === c })
export const Str = (s: string): Expr => {
  const [head, ...tail] = s
  return tail.reduce<Expr>((acc, c) => Concat(acc, Char(c)), Char(head))
}

type Inst = Pred | Jump | Split | Match | Save
type Pred = {
  _tag: "Pred"
  pred: (s: string) => boolean
}
const Pred = (pred: (s: string) => boolean): Pred => ({ _tag: "Pred", pred })
type Jump = {
  _tag: "Jump"
  offset: number
}
const Jump = (offset: number): Jump => ({ _tag: "Jump", offset })
type Split = {
  _tag: "Split"
  a: number
  b: number
}
const Split = (a: number, b: number): Split => ({
  _tag: "Split",
  a,
  b,
})
type Match = {
  _tag: "Match"
}
const Match: Match = { _tag: "Match" }

type Save = {
  _tag: "Save"
  matchIdx: number
}

export const Save = (matchIdx: number): Save => ({
  _tag: "Save",
  matchIdx,
})

export const compile = (ast: Expr): { insts: Inst[]; saveCount: number } => {
  const res = compileNode(ast, 2)
  return {
    insts: [Save(0), ...res.insts, Match, Save(1)],
    saveCount: res.saveCount,
  }
}

const compileNode = (expr: Expr, saveCount: number): { insts: Inst[]; saveCount: number } => {
  switch (expr._tag) {
    case "Alt": {
      const left = compileNode(expr.left, saveCount)
      const right = compileNode(expr.right, left.saveCount)
      return {
        insts: [
          Split(1, left.insts.length + 2),
          ...left.insts,
          Jump(right.insts.length + 1),
          ...right.insts,
        ],
        saveCount: right.saveCount,
      }
    }
    case "Concat": {
      const left = compileNode(expr.left, saveCount)
      const right = compileNode(expr.right, left.saveCount)
      return {
        insts: [...left.insts, ...right.insts],
        saveCount: right.saveCount,
      }
    }
    case "Repeat": {
      const res = compileNode(expr.expr, saveCount)
      const xs = res.insts
      switch (expr.op) {
        case "?": {
          return { insts: [Split(1, xs.length + 1), ...xs], saveCount: res.saveCount }
        }
        case "??": {
          return { insts: [Split(xs.length + 1, 1), ...xs], saveCount: res.saveCount }
        }
        case "+": {
          return { insts: [...xs, Split(0 - xs.length, 1)], saveCount: res.saveCount }
        }
        case "+?": {
          return { insts: [...xs, Split(1, 0 - xs.length)], saveCount: res.saveCount }
        }
        case "*": {
          return {
            insts: [Split(1, xs.length + 2), ...xs, Jump(0 - (xs.length + 1))],
            saveCount: res.saveCount,
          }
        }
        case "*?": {
          return {
            insts: [Split(xs.length + 2, 1), ...xs, Jump(0 - (xs.length + 1))],
            saveCount: res.saveCount,
          }
        }
      }
    }
    case "Predicate":
      return {
        insts: [Pred(expr.pred)],
        saveCount,
      }
    case "Capture": {
      const res = compileNode(expr.expr, saveCount + 2)
      const xs = res.insts

      return {
        insts: [Save(saveCount), ...xs, Save(saveCount + 1)],
        saveCount: res.saveCount,
      }
    }
  }
}

type Thread = {
  pc: number
  matches: number[]
}

const addThread = (
  threads: Thread[],
  prog: Inst[],
  pc: number,
  sp: number,
  matches: number[]
): Thread[] => {
  const inst = prog[pc]
  switch (inst._tag) {
    case "Jump":
      return addThread(threads, prog, pc + inst.offset, sp, matches)
    case "Save":
      return addThread(threads, prog, pc + 1, sp, set(matches, inst.matchIdx, sp))
    case "Split":
      return addThread(
        addThread(threads, prog, pc + inst.a, sp, matches),
        prog,
        pc + inst.b,
        sp,
        matches
      )
    default:
      // seen check?
      return threads.concat({ pc, matches })
  }
}

const set = <T>(xs: T[], idx: number, x: T): T[] => xs.toSpliced(idx, 1, x)

let matched = false
let saved: number[] = []

type State = {
  matched: boolean
  nlist: Thread[]
  saved: number[] | null
}

const charLoop = (s: string, prog: Inst[], xIdx: number, clist: Thread[], state: State): State => {
  if (xIdx > s.length) return state

  const res = threadLoop(s, prog, xIdx, 0, clist, [], false, null)
  return charLoop(s, prog, xIdx + 1, res.nlist, res)
}
const charLoopPartial = (
  s: string,
  prog: Inst[],
  xIdx: number,
  clist: Thread[],
  state: State
): State => {
  if (xIdx > s.length) return state
  const res = threadLoop(s, prog, xIdx, 0, clist, [], false, null)
  if (res.nlist.length === 0) {
    return res
  }
  return charLoopPartial(s, prog, xIdx + 1, res.nlist, res)
}

const threadLoop = (
  s: string,
  prog: Inst[],
  xIdx: number,
  cIdx: number,
  clist: Thread[],
  nlist: Thread[],
  matched: boolean,
  saved: number[] | null
): State => {
  const t = clist[cIdx] ?? null
  if (t === null) return { matched, nlist, saved }
  const { pc, matches } = t

  const inst = prog[pc]
  switch (inst._tag) {
    case "Pred": {
      const c = s[xIdx]
      return threadLoop(
        s,
        prog,
        xIdx,
        cIdx + 1,
        clist,
        inst.pred(c) ? addThread(nlist, prog, pc + 1, xIdx + 1, matches) : nlist,
        matched,
        saved
      )
    }
    case "Match":
      return threadLoop(s, prog, xIdx, cIdx + 1, [], nlist, true, set(matches, 1, xIdx))
    case "Split":
    case "Jump":
    case "Save":
      throw Error(`Unreachable: ${inst._tag}`)
  }
}

export const matchPartial = (
  prog: { insts: Inst[]; saveCount: number },
  s: string
): boolean | number[] => {
  const subMatches = Array(prog.saveCount).fill(-1, 0, prog.saveCount)
  const res = charLoopPartial(s, prog.insts, 0, addThread([], prog.insts, 0, 0, subMatches), {
    matched: false,
    saved: null,
    nlist: [],
  })
  return res.matched && res.saved ? res.saved : false
}

export const matchFull = (
  prog: { insts: Inst[]; saveCount: number },
  s: string
): boolean | number[] => {
  const subMatches = Array(prog.saveCount).fill(-1, 0, prog.saveCount)
  const res = charLoop(s, prog.insts, 0, addThread([], prog.insts, 0, 0, subMatches), {
    matched: false,
    saved: null,
    nlist: [],
  })
  return res.matched && res.saved ? res.saved : false
}
