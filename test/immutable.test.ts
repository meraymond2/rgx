import { expect, test } from "vitest"
import {
  Alt,
  Capture,
  Char,
  compile,
  Concat,
  matchFull,
  matchPartial,
  Repeat,
  Str,
} from "../src/immutable"
import { describe } from "node:test"

describe("concat", () => {
  test("a + (b + c)", () => {
    const r = Concat(Char("a"), Concat(Char("b"), Char("c")))
    const prog = compile(r)

    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "abc")).toEqual([0, 3])
  })

  test("(a + b) + c", () => {
    const r = Concat(Concat(Char("a"), Char("b")), Char("c"))
    const prog = compile(r)

    expect(matchFull(prog, "abc")).toEqual([0, 3])
  })

  test("with quanitifiers", () => {
    const r = Concat(Repeat(Char("a"), "+"), Repeat(Char("b"), "+"))
    const prog = compile(r)

    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "abc")).toEqual(false)
    expect(matchFull(prog, "a")).toEqual(false)
    expect(matchFull(prog, "b")).toEqual(false)
    expect(matchFull(prog, "ba")).toEqual(false)
    expect(matchFull(prog, "ab")).toEqual([0, 2])
    expect(matchFull(prog, "aaaaab")).toEqual([0, 6])
    expect(matchFull(prog, "abbbbb")).toEqual([0, 6])
    expect(matchFull(prog, "aaabbb")).toEqual([0, 6])
    expect(matchFull(prog, "aaabbbc")).toEqual(false)
  })
})

describe("alternate", () => {
  test("a | (b | c)", () => {
    const r = Alt(Char("a"), Alt(Char("b"), Char("c")))
    const prog = compile(r)

    expect(matchFull(prog, "a")).toEqual([0, 1])
    expect(matchFull(prog, "b")).toEqual([0, 1])
    expect(matchFull(prog, "c")).toEqual([0, 1])
    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "d")).toEqual(false)
    expect(matchFull(prog, "ab")).toEqual(false)
    expect(matchFull(prog, "bc")).toEqual(false)
    expect(matchFull(prog, "ac")).toEqual(false)
  })

  test("(a | b) | c", () => {
    const r = Alt(Alt(Char("a"), Char("b")), Char("c"))
    const prog = compile(r)

    expect(matchFull(prog, "a")).toEqual([0, 1])
    expect(matchFull(prog, "b")).toEqual([0, 1])
    expect(matchFull(prog, "c")).toEqual([0, 1])
    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "d")).toEqual(false)
    expect(matchFull(prog, "ab")).toEqual(false)
    expect(matchFull(prog, "bc")).toEqual(false)
    expect(matchFull(prog, "ac")).toEqual(false)
  })

  test("with quanitifiers", () => {
    const r = Alt(Repeat(Char("a"), "+"), Repeat(Char("b"), "+"))
    const prog = compile(r)

    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "abc")).toEqual(false)
    expect(matchFull(prog, "aaaaab")).toEqual(false)
    expect(matchFull(prog, "abbbbb")).toEqual(false)
    expect(matchFull(prog, "aaabbb")).toEqual(false)
    expect(matchFull(prog, "aaabbbc")).toEqual(false)
    expect(matchFull(prog, "a")).toEqual([0, 1])
    expect(matchFull(prog, "b")).toEqual([0, 1])
    expect(matchFull(prog, "aaaa")).toEqual([0, 4])
    expect(matchFull(prog, "bbbb")).toEqual([0, 4])
  })
})

describe("capture", () => {
  test("(a)(b)", () => {
    const r = Concat(Capture(Char("a")), Capture(Char("b")))
    const prog = compile(r)

    expect(matchFull(prog, "")).toEqual(false)
    expect(matchFull(prog, "a")).toEqual(false)
    expect(matchFull(prog, "b")).toEqual(false)
    expect(matchFull(prog, "ab")).toEqual([0, 2, 0, 1, 1, 2])
  })

  test("(a?)(b?)", () => {
    const r = Concat(Capture(Repeat(Char("a"), "?")), Capture(Repeat(Char("b"), "?")))
    const prog = compile(r)

    // This one is a bit odd at first, the second capture technically
    // matches the empty string, so returns a 0-width match.
    expect(matchFull(prog, "a")).toEqual([0, 1, 0, 1, 1, 1])
    // Same here, the first capture matches an empty string occuring
    // at index 0.
    expect(matchFull(prog, "b")).toEqual([0, 1, 0, 0, 0, 1])
    // And this one matches all empty strings.
    expect(matchFull(prog, "")).toEqual([0, 0, 0, 0, 0, 0])
    expect(matchFull(prog, "ab")).toEqual([0, 2, 0, 1, 1, 2])
    expect(matchFull(prog, "abc")).toEqual(false)
    expect(matchFull(prog, "ba")).toEqual(false)
    expect(matchFull(prog, "ac")).toEqual(false)
    expect(matchFull(prog, "c")).toEqual(false)
  })

  test("(cas|cat)!", () => {
    const r = Concat(Capture(Alt(Str("cas"), Str("cat"))), Char("!"))
    const prog = compile(r)

    expect(matchFull(prog, "cas!")).toEqual([0, 4, 0, 3])
    expect(matchFull(prog, "cat!")).toEqual([0, 4, 0, 3])
    expect(matchFull(prog, "cascat!")).toEqual(false)
  })
})

describe("partial", () => {
  test("c", () => {
    const r = Str("c")
    const prog = compile(r)

    expect(matchFull(prog, "ca")).toEqual(false)
    expect(matchPartial(prog, "ca")).toEqual([0, 1])
    expect(matchPartial(prog, "cat!")).toEqual([0, 1])
    expect(matchPartial(prog, "cascat!")).toEqual([0, 1])
  })

  test("a+ | b+", () => {
    const r = Alt(Capture(Repeat(Char("a"), "+")), Capture(Repeat(Char("b"), "+")))
    const prog = compile(r)

    expect(matchFull(prog, "aaaa")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchPartial(prog, "aaaa")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchPartial(prog, "aaaabbbb")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchPartial(prog, "bbbb")).toEqual([0, 4, -1, -1, 0, 4])
    expect(matchPartial(prog, "bbbbaaaa")).toEqual([0, 4, -1, -1, 0, 4])
    expect(matchPartial(prog, "aaaacccc")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchPartial(prog, "ccccaaaa")).toEqual(false)
    expect(matchPartial(prog, "a really long text that doesn't really go anywhere")).toEqual([
      0, 1, 0, 1, -1, -1,
    ])
    expect(matchFull(prog, "a really long text that doesn't really go anywhere")).toEqual(false)
  })
})
