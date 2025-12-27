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
  matches: number[]
}

const addThread = (
  list: Thread[],
  pc: number,
  sp: number,
  prog: Inst[],
  matches: number[],
  seen: Record<number, true>
): void => {
  const inst = prog[pc]
  switch (inst._tag) {
    case "JmpInst":
      addThread(list, inst.to, sp, prog, matches, seen)
      break
    case "SaveInst":
      const matchesCopy = matches.slice()
      matchesCopy[inst.position] = sp
      addThread(list, pc + 1, sp, prog, matchesCopy, seen)
      break
    case "SplitInst":
      addThread(list, inst.to1, sp, prog, matches, seen)
      addThread(list, inst.to2, sp, prog, matches, seen)
      break
    default:
      if (!seen[pc]) {
        seen[pc] = true
        list.push({ pc, matches })
      }
  }
}

const emptyMatches = (prog: Inst[]): number[] => {
  const count = prog.reduce((acc, inst) => (inst._tag === "SaveInst" ? acc + 1 : acc), 0)
  return Array(count).fill(undefined, 0, count)
}

/**
 * Ken Thompson's algorithm, adapted for the VM implementation. Because we don't
 * have backtracking, we know we only need to process each character once.
 * Rather than backtracking, we check all the possibilities for the current
 * character. Any that pass get progressed and will be checked for the next
 * char. If they don't pass, they're just discarded. When we add the next
 * instruction to the to-process list, we recursively resolve any ‘control’
 * instructions. That way the thread-priority is preserved, which might not
 * happen if we interleaved them with the threads in the main loop.
 */
export const matchThompson = (prog: Inst[], s: string): number[] | false => {
  let matched = false
  // clist is the current set of states that the NFA is in.
  let clist: Thread[] = []
  // nlist is the next set of states that the NFA will be in, after processing the current character.
  let nlist: Thread[] = []
  addThread(clist, 0, 0, prog, emptyMatches(prog), {})
  // Need to iterate one more than the string length. If the last char is a
  // matched CharInst, we need to go around one more time to hit the MatchInst.
  let saved: number[] = []
  for (let sp = 0; sp <= s.length; sp++) {
    let seen: Record<number, true> = {}
    const c = s[sp]
    // This has to be a for-loop because the length changes during processing.
    for (let idx = 0; idx < clist.length; idx++) {
      const t = clist[idx]
      const i = prog[t.pc]
      switch (i._tag) {
        case "CharInst":
          if (i.char === c) addThread(nlist, t.pc + 1, sp + 1, prog, t.matches, seen)
          break
        case "MatchInst":
          t.matches = t.matches.slice()
          t.matches[1] = sp
          matched = true
          saved = t.matches
          // If a thread matches, we want to skip the rest of the lower-priority
          // threads. For lazy quantifiers, this would mean that we would stop
          // on having matched, and not continue with the greedier branch.
          clist = []
          break
        case "JmpInst":
        case "SaveInst":
        case "SplitInst":
          throw Error(`Unreachable: ${i._tag}`)
      }
    }
    clist = nlist
    nlist = []
  }
  return matched ? saved : false
}
