import { expect, test } from "vitest"
import { Alt, Capture, Char, compile, Concat, matchImmutable, Repeat, Str } from "../src/immutable"
import { describe } from "node:test"

describe("concat", () => {
  test("a + (b + c)", () => {
    const r = Concat(Char("a"), Concat(Char("b"), Char("c")))
    const prog = compile(r)

    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "abc")).toEqual([0, 3])
  })

  test("(a + b) + c", () => {
    const r = Concat(Concat(Char("a"), Char("b")), Char("c"))
    const prog = compile(r)

    expect(matchImmutable(prog, "abc")).toEqual([0, 3])
  })

  test("with quanitifiers", () => {
    const r = Concat(Repeat(Char("a"), "+"), Repeat(Char("b"), "+"))
    const prog = compile(r)

    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "abc")).toEqual(false)
    expect(matchImmutable(prog, "a")).toEqual(false)
    expect(matchImmutable(prog, "b")).toEqual(false)
    expect(matchImmutable(prog, "ba")).toEqual(false)
    expect(matchImmutable(prog, "ab")).toEqual([0, 2])
    expect(matchImmutable(prog, "aaaaab")).toEqual([0, 6])
    expect(matchImmutable(prog, "abbbbb")).toEqual([0, 6])
    expect(matchImmutable(prog, "aaabbb")).toEqual([0, 6])
    expect(matchImmutable(prog, "aaabbbc")).toEqual(false)
  })
})

describe("alternate", () => {
  test("a | (b | c)", () => {
    const r = Alt(Char("a"), Alt(Char("b"), Char("c")))
    const prog = compile(r)

    expect(matchImmutable(prog, "a")).toEqual([0, 1])
    expect(matchImmutable(prog, "b")).toEqual([0, 1])
    expect(matchImmutable(prog, "c")).toEqual([0, 1])
    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "d")).toEqual(false)
    expect(matchImmutable(prog, "ab")).toEqual(false)
    expect(matchImmutable(prog, "bc")).toEqual(false)
    expect(matchImmutable(prog, "ac")).toEqual(false)
  })

  test("(a | b) | c", () => {
    const r = Alt(Alt(Char("a"), Char("b")), Char("c"))
    const prog = compile(r)

    expect(matchImmutable(prog, "a")).toEqual([0, 1])
    expect(matchImmutable(prog, "b")).toEqual([0, 1])
    expect(matchImmutable(prog, "c")).toEqual([0, 1])
    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "d")).toEqual(false)
    expect(matchImmutable(prog, "ab")).toEqual(false)
    expect(matchImmutable(prog, "bc")).toEqual(false)
    expect(matchImmutable(prog, "ac")).toEqual(false)
  })

  test("with quanitifiers", () => {
    const r = Alt(Repeat(Char("a"), "+"), Repeat(Char("b"), "+"))
    const prog = compile(r)

    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "abc")).toEqual(false)
    expect(matchImmutable(prog, "aaaaab")).toEqual(false)
    expect(matchImmutable(prog, "abbbbb")).toEqual(false)
    expect(matchImmutable(prog, "aaabbb")).toEqual(false)
    expect(matchImmutable(prog, "aaabbbc")).toEqual(false)
    expect(matchImmutable(prog, "a")).toEqual([0, 1])
    expect(matchImmutable(prog, "b")).toEqual([0, 1])
    expect(matchImmutable(prog, "aaaa")).toEqual([0, 4])
    expect(matchImmutable(prog, "bbbb")).toEqual([0, 4])
  })
})

describe("capture", () => {
  test("(a)(b)", () => {
    const r = Concat(Capture(Char("a")), Capture(Char("b")))
    const prog = compile(r)

    expect(matchImmutable(prog, "")).toEqual(false)
    expect(matchImmutable(prog, "a")).toEqual(false)
    expect(matchImmutable(prog, "b")).toEqual(false)
    expect(matchImmutable(prog, "ab")).toEqual([0, 2, 0, 1, 1, 2])
  })

  test("(a?)(b?)", () => {
    const r = Concat(Capture(Repeat(Char("a"), "?")), Capture(Repeat(Char("b"), "?")))
    const prog = compile(r)

    // This one is a bit odd at first, the second capture technically
    // matches the empty string, so returns a 0-width match.
    expect(matchImmutable(prog, "a")).toEqual([0, 1, 0, 1, 1, 1])
    // Same here, the first capture matches an empty string occuring
    // at index 0.
    expect(matchImmutable(prog, "b")).toEqual([0, 1, 0, 0, 0, 1])
    // And this one matches all empty strings.
    expect(matchImmutable(prog, "")).toEqual([0, 0, 0, 0, 0, 0])
    expect(matchImmutable(prog, "ab")).toEqual([0, 2, 0, 1, 1, 2])
    expect(matchImmutable(prog, "abc")).toEqual(false)
    expect(matchImmutable(prog, "ba")).toEqual(false)
    expect(matchImmutable(prog, "ac")).toEqual(false)
    expect(matchImmutable(prog, "c")).toEqual(false)
  })

  test("(cas|cat)!", () => {
    const r = Concat(Capture(Alt(Str("cas"), Str("cat"))), Char("!"))
    const prog = compile(r)

    expect(matchImmutable(prog, "cas!")).toEqual([0, 4, 0, 3])
    expect(matchImmutable(prog, "cat!")).toEqual([0, 4, 0, 3])
    expect(matchImmutable(prog, "cascat!")).toEqual(false)
  })
})

describe("partial", () => {
  test("c", () => {
    const r = Str("c")
    const prog = compile(r)

    expect(matchImmutable(prog, "ca", "full")).toEqual(false)
    expect(matchImmutable(prog, "ca", "partial")).toEqual([0, 1])
    expect(matchImmutable(prog, "cat!", "partial")).toEqual([0, 1])
    expect(matchImmutable(prog, "cascat!", "partial")).toEqual([0, 1])
  })

  test("a+ | b+", () => {
    const r = Alt(Capture(Repeat(Char("a"), "+")), Capture(Repeat(Char("b"), "+")))
    const prog = compile(r)

    expect(matchImmutable(prog, "aaaa", "full")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchImmutable(prog, "aaaa", "partial")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchImmutable(prog, "aaaabbbb", "partial")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchImmutable(prog, "bbbb", "partial")).toEqual([0, 4, -1, -1, 0, 4])
    expect(matchImmutable(prog, "bbbbaaaa", "partial")).toEqual([0, 4, -1, -1, 0, 4])
    expect(matchImmutable(prog, "aaaacccc", "partial")).toEqual([0, 4, 0, 4, -1, -1])
    expect(matchImmutable(prog, "ccccaaaa", "partial")).toEqual(false)
    expect(
      matchImmutable(prog, "a really long text that doesn't really go anywhere", "partial")
    ).toEqual([0, 1, 0, 1, -1, -1])
    expect(
      matchImmutable(prog, "a really long text that doesn't really go anywhere", "full")
    ).toEqual(false)
  })
})
