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

type Predicate = {
  _tag: "Predicate"
  pred: (s: string) => boolean
}
export const Char = (c: string): Predicate => ({ _tag: "Predicate", pred: (s: string) => s === c })

type Inst = Pred | Jump | Split | Match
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
const Match = (): Match => ({ _tag: "Match" })

export const compile = (ast: Expr): Inst[] => compileNode(ast).concat(Match())

const compileNode = (expr: Expr): Inst[] => {
  switch (expr._tag) {
    case "Alt": {
      const left = compileNode(expr.left)
      const right = compileNode(expr.right)
      return [Split(0, left.length), ...left, Jump(right.length), ...right]
    }
    case "Concat": {
      const left = compileNode(expr.left)
      const right = compileNode(expr.right)
      return [...left, ...right]
    }
    case "Repeat": {
      const xs = compileNode(expr.expr)
      switch (expr.op) {
        case "?": {
          return [Split(1, xs.length + 1), ...xs]
        }
        case "??": {
          return [Split(xs.length + 1, 1), ...xs]
        }
        case "+": {
          return [...xs, Split(0 - xs.length, 1)]
        }
        case "+?": {
          return [...xs, Split(1, 0 - xs.length)]
        }
        case "*": {
          return [Split(1, xs.length + 2), ...xs, Jump(0 - (xs.length + 1))]
        }
        case "*?": {
          return [Split(xs.length + 2, 1), ...xs, Jump(0 - (xs.length + 1))]
        }
      }
    }
    case "Predicate":
      return [Pred(expr.pred)]

    case "Capture":
      throw Error("todo!")
  }
}

type Thread = number

const addThread = (threads: Thread[], pc: number): Thread[] => {
  const existing = threads.find(x => x === pc)
  return existing ? threads : threads.concat(pc)
}

export const matchImmutable = (prog: Inst[], s: string): boolean => {
  const xLoop = (xIdx: number, clist: Thread[]): boolean => {
    if (xIdx > s.length) return false

    const tLoop = (
      cIdx: number,
      clist: Thread[],
      nlist: Thread[]
    ): { matched: boolean; nlist: Thread[] } => {
      const pc = clist[cIdx] ?? null
      if (pc === null) return { matched: false, nlist }

      const inst = prog[pc]
      switch (inst._tag) {
        case "Pred": {
          const c = s[xIdx]
          return tLoop(cIdx + 1, clist, inst.pred(c) ? addThread(nlist, pc + 1) : nlist)
        }
        case "Jump":
          return tLoop(cIdx + 1, addThread(clist, pc + inst.offset), nlist)
        case "Split":
          return tLoop(cIdx + 1, addThread(addThread(clist, pc + inst.a), pc + inst.b), nlist)
        case "Match":
          return { matched: true, nlist }
      }
    }
    const res = tLoop(0, clist, [])
    return res.matched ? true : xLoop(xIdx + 1, res.nlist)
  }
  return xLoop(0, [0])
}
