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
  idx: number
}
const Jump = (idx: number): Jump => ({ _tag: "Jump", idx })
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

export const compile = (ast: Expr): Inst[] => compileNode(ast)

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
          return [Split(0, xs.length), ...xs]
        }
        case "??": {
          return [Split(xs.length, 0), ...xs]
        }
        case "+": {
          return [...xs, Split(0 - xs.length, 0)]
        }
        case "+?": {
          return [...xs, Split(0, 0 - xs.length)]
        }
        case "*": {
          return [Split(0, xs.length + 1), ...xs, Jump(0 - xs.length + 1)]
        }
        case "*?": {
          return [Split(xs.length + 1, 0), ...xs, Jump(0 - xs.length + 1)]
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
  const xLoop = (xIdx: number, clist: Thread[], nlist: Thread[]): boolean => {
    if (xIdx < s.length) {
      const tLoop = (
        cIdx: number,
        remaining: Thread[],
        nextNlist: Thread[]
      ): { matched: boolean; nlist: Thread[] } => {
        const pc = remaining[cIdx] ?? null
        if (pc === null) return { matched: false, nlist: nextNlist }

        const inst = prog[pc]
        switch (inst._tag) {
          case "Pred": {
            const c = s[xIdx]
            return tLoop(
              cIdx + 1,
              remaining,
              inst.pred(c) ? addThread(nextNlist, pc + 1) : nextNlist
            )
          }
          case "Jump":
            return tLoop(cIdx + 1, addThread(remaining, pc + inst.idx), nextNlist)
          case "Split":
            return tLoop(cIdx + 1, addThread(addThread(remaining, pc + inst.a), pc + inst.b), nextNlist)
          case "Match":
            return { matched: true, nlist: nextNlist }
        }
      }
      const res = tLoop(0, clist, [])
      return res.matched ? true : xLoop(xIdx + 1, res.nlist, [])
    } else return false
  }
  return xLoop(0, [0], [])
}
