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
          Split(0, left.insts.length),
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
  list: Thread2[],
  pc: number,
  sp: number,
  prog: Inst[],
  matches: number[],
  seen: Record<number, true>
): void => {
  // const inst = prog[pc]
  // switch (inst._tag) {
  //   case "JmpInst":
  //     addThread(list, inst.to, sp, prog, matches, seen)
  //     break
  //   case "SaveInst":
  //     const matchesCopy = matches.slice()
  //     matchesCopy[inst.position] = sp
  //     addThread(list, pc + 1, sp, prog, matchesCopy, seen)
  //     break
  //   case "SplitInst":
  //     addThread(list, inst.to1, sp, prog, matches, seen)
  //     addThread(list, inst.to2, sp, prog, matches, seen)
  //     break
  //   default:
  //     if (!seen[pc]) {
  //       seen[pc] = true
  //       list.push({ pc, matches })
  //     }
  // }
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
        case "Save":
          throw Error(`Unreachable: ${inst._tag}`)

        /*
            case "CharInst":
          if (i.char === c)
            addThread(nlist, t.pc + 1, sp + 1, prog, t.matches, seen)
          break
        case "MatchInst":
          t.matches = t.matches.slice()
          t.matches[1] = sp
          matched = true
          saved = t.matches.filter(_ => _ !== undefined)
          // If a thread matches, we want to skip the rest of the lower-priority
          // threads. For lazy quantifiers, this would mean that we would stop
          // on having matched, and not continue with the greedier branch.
          clist = []
          break
        case "JmpInst":
        case "SaveInst":
        case "SplitInst":
          throw Error(`Unreachable: ${i._tag}`)
          */
      }
    }
    const res = tLoop(0, clist, [])
    return res.matched ? true : xLoop(xIdx + 1, res.nlist)
  }
  return xLoop(0, [0])
}
