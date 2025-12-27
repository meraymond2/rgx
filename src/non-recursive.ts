export type Inst = CharInst | MatchInst | JmpInst | SaveInst | SplitInst

type CharInst = {
  _tag: "CharInst"
  char: string
}

export const CharInst = (char: string): CharInst => ({
  _tag: "CharInst",
  char,
})

type MatchInst = { _tag: "MatchInst" }

export const MatchInst = (): MatchInst => ({ _tag: "MatchInst" })

type JmpInst = {
  _tag: "JmpInst"
  to: number
}

export const JmpInst = (to: number): JmpInst => ({
  _tag: "JmpInst",
  to,
})

type SaveInst = {
  _tag: "SaveInst"
  position: number
}

export const SaveInst = (position: number): SaveInst => ({
  _tag: "SaveInst",
  position,
})

type SplitInst = {
  _tag: "SplitInst"
  to1: number
  to2: number
}

export const SplitInst = (to1: number, to2: number): SplitInst => ({
  _tag: "SplitInst",
  to1,
  to2,
})

type Thread = {
  pc: number
  sp: number
  matches: number[]
}

const Thread = (pc: number, sp: number, matches: number[]): Thread => ({
  pc,
  sp,
  matches,
})

/**
 * Non-recursive version, but still backtracking. The advantage of this version
 * is that it doesn't rely on the application stack, so we can return an error
 * value rather blowing up.
 */
export const matchNonRecursive = (
  prog: Inst[],
  s: string
): number[] | false | "overflow" => {
  const threadLimit = 1000
  let ready: Thread[] = []
  ready.push(Thread(0, 0, [].slice()))
  while (ready.length > 0) {
    let { pc, sp, matches } = ready.pop() as Thread
    let threadMatches = true
    while (threadMatches) {
      const i = prog[pc]
      const c = s[sp]
      switch (i._tag) {
        case "CharInst":
          if (i.char === c) {
            pc++
            sp++
            break
          } else {
            threadMatches = false
            break
          }
        case "JmpInst":
          pc = i.to
          break
        case "MatchInst":
          matches[1] = sp
          return matches.filter(_ => _ !== undefined)
        case "SplitInst":
          if (ready.length > threadLimit) return "overflow"
          ready.push(Thread(i.to2, sp, matches.slice()))
          pc = i.to1
          break
        case "SaveInst":
          matches[i.position] = sp
          pc++
          break
      }
    }
  }
  return false
}
