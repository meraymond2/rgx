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

export type VM = {
  pc: number
}

// Add a state to the list. We don't want duplicates because we only need to
// process each state once. Not efficient.
const addThread = (list: Thread[], thread: Thread) => {
  if (!list.find(t => t.pc === thread.pc)) list.push(thread)
}

type Thread = {
  pc: number
  matches: number[]
}

/**
 * Ken Thompson's algorithm, adapted for the VM implementation. Because we don't
 * have backtracking, we know we only need to process each character once.
 * Rather than backtracking, we check all the possibilities for the current
 * character. Any that pass get progressed and will be checked for the next
 * char. If they don't pass, they're just discarded. If we introduce a split,
 * we add both to the current to-process list, and both get checked against the
 * current char.
 *
 * This works, but does not have the expected behaviour for matches, because
 * it's not greedy. If the regex ends on a repetition, it will split, and one
 * thread will be added to check for more chars, but the other will hit the
 * match instruction and finish. The backtracking implementations don't have
 * this problem, because they run each branch to completion before trying the
 * next one, and the greedy branch happens to be first in the split.
 */
export const matchThompson = (prog: Inst[], s: string): number[] | false => {
  // clist is the current set of states that the NFA is in
  let clist: Thread[] = []
  // nlist is the next set of states that the NFA will be in, after processing the current character
  let nlist: Thread[] = []
  addThread(clist, { pc: 0, matches: [].slice() })
  // Need to iterate one more than the string length. If the last char is a
  // matched CharInst, we need to go around one more time to hit the MatchInst.
  for (let sp = 0; sp <= s.length; sp++) {
    const c = s[sp]
    // This has to be a for-loop because the length changes during processing.
    for (let idx = 0; idx < clist.length; idx++) {
      const t = clist[idx]
      const i = prog[t.pc]
      switch (i._tag) {
        case "CharInst":
          if (i.char === c) {
            addThread(nlist, { pc: t.pc + 1, matches: t.matches.slice() })
            break
          } else {
            break
          }
        case "JmpInst":
          addThread(clist, { pc: i.to, matches: t.matches.slice() })
          break
        case "MatchInst":
          t.matches[1] = sp
          return t.matches.filter(_ => _ !== undefined)
        case "SplitInst":
          addThread(clist, { pc: i.to1, matches: t.matches.slice() })
          addThread(clist, { pc: i.to2, matches: t.matches.slice() })
          break
        case "SaveInst":
          t.matches[i.position] = sp
          addThread(clist, { pc: t.pc + 1, matches: t.matches.slice() })
          break
      }
    }
    clist = nlist
    nlist = []
  }
  return false
}
