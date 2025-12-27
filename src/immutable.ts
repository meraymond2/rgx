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
          Split(1, left.insts.length),
          ...left.insts,
          Jump(right.insts.length),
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

type Thread = number

const addThread = (threads: Thread[], pc: number): Thread[] => {
  const existing = threads.find(x => x === pc)
  return existing ? threads : threads.concat(pc)
}

type Thread2 = {
  pc: number
  matches: number[]
}

const addThread2 = (
  threads: Thread2[],
  prog: Inst[],
  pc: number,
  sp: number,
  matches: number[]
): Thread2[] => {
  const inst = prog[pc]
  // console.log("pc", pc, "inst", inst)
  switch (inst._tag) {
    case "Jump":
      return addThread2(threads, prog, pc + inst.offset, sp, matches)
    case "Save":
      return addThread2(threads, prog, pc + 1, sp, set(matches, inst.matchIdx, sp))
    case "Split":
      return addThread2(
        addThread2(threads, prog, pc + inst.a, sp, matches),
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

export const matchImmutable = (input: { insts: Inst[]; saveCount: number }, s: string): boolean => {
  const prog = input.insts
  const subMatches = Array(input.saveCount).fill(-1, 0, input.saveCount)
  const xLoop = (xIdx: number, clist: Thread2[]): boolean => {
    if (xIdx > s.length) return false

    const tLoop = (
      cIdx: number,
      clist: Thread2[],
      nlist: Thread2[]
    ): { matched: boolean; nlist: Thread2[] } => {
      const t = clist[cIdx] ?? null
      if (t === null) return { matched: false, nlist }
      const { pc, matches } = t

      const inst = prog[pc]
      switch (inst._tag) {
        case "Pred": {
          const c = s[xIdx]
          return tLoop(
            cIdx + 1,
            clist,
            inst.pred(c) ? addThread2(nlist, prog, pc + 1, xIdx, matches) : nlist
          )
        }
        case "Match":
          console.log(xIdx)
          const mmmms = set(matches, 1, xIdx)
          const saved = mmmms
          console.log(saved)
          return { matched: true, nlist }
        case "Split":
        case "Jump":
        case "Save":
          throw Error(`Unreachable: ${inst._tag}`)
      }
    }
    const res = tLoop(0, clist, [])
    return res.matched ? true : xLoop(xIdx + 1, res.nlist)
  }
  return xLoop(0, addThread2([], prog, 0, 0, subMatches))
}
