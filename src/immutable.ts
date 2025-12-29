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

const addThread = (prog: Inst[], sp: number, list: Thread[], t: Thread): Thread[] => {
  const inst = prog[t.pc]
  switch (inst._tag) {
    case "Jump":
      return addThread(prog, sp, list, { pc: t.pc + inst.offset, matches: t.matches })
    case "Save":
      return addThread(prog, sp, list, {
        pc: t.pc + 1,
        matches: set(t.matches, inst.matchIdx, sp),
      })
    case "Split":
      return addThread(
        prog,
        sp,
        addThread(prog, sp, list, { pc: t.pc + inst.a, matches: t.matches }),
        {
          pc: t.pc + inst.b,
          matches: t.matches,
        }
      )
    default:
      return list.concat(t)
  }
}

const set = <T>(xs: T[], idx: number, x: T): T[] => xs.toSpliced(idx, 1, x)

type OuterLoopState = {
  matches: number[] | null // if a thread has returned a match, the indices
  nlist: Thread[] // the list of threads to process for the next char
  sp: number // index into the string input
}

const outerLoop = (
  prog: Inst[],
  s: string,
  matchType: "partial" | "full",
  state: OuterLoopState
): number[] | null => {
  if (state.sp > s.length) return state.matches

  const next = innerLoop(prog, s, state.sp, {
    idx: 0,
    clist: state.nlist,
    nlist: [],
    matches: null,
  })
  if (matchType === "partial" && next.nlist.length === 0) {
    return next.matches
  }
  return outerLoop(prog, s, matchType, next)
}

type InnerLoopState = {
  idx: number // clist idx
  clist: Thread[] // thread-list for current char
  nlist: Thread[] // thread-list accumulator for next char
  matches: number[] | null
}

const innerLoop = (prog: Inst[], s: string, sp: number, state: InnerLoopState): OuterLoopState => {
  const t = state.clist[state.idx] ?? null
  if (t === null) return { matches: state.matches, nlist: state.nlist, sp: sp + 1 }

  const inst = prog[t.pc]
  switch (inst._tag) {
    case "Pred": {
      const c = s[sp]
      return innerLoop(prog, s, sp, {
        idx: state.idx + 1,
        clist: state.clist,
        nlist: inst.pred(c)
          ? addThread(prog, sp + 1, state.nlist, { pc: t.pc + 1, matches: t.matches })
          : state.nlist,
        matches: state.matches,
      })
    }
    case "Match":
      return innerLoop(prog, s, sp, {
        idx: state.idx + 1,
        clist: [],
        nlist: state.nlist,
        matches: set(t.matches, 1, sp),
      })
    case "Split":
    case "Jump":
    case "Save":
      throw Error(`Unreachable: ${inst._tag}`)
  }
}

const match =
  (matchType: "partial" | "full") =>
  (prog: { insts: Inst[]; saveCount: number }, s: string): number[] | null => {
    const subMatches = Array(prog.saveCount).fill(-1, 0, prog.saveCount)
    const initialClist = addThread(prog.insts, 0, [], { pc: 0, matches: subMatches })
    return outerLoop(prog.insts, s, matchType, {
      matches: null,
      nlist: initialClist,
      sp: 0,
    })
  }

export const matchPartial = match("partial")

export const matchFull = match("full")
