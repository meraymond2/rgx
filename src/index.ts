import { compile } from "./compile.ts"
import { parse } from "./parser.ts"
import { matchRecursive } from "./recusive.ts"
import { matchNonRecursive } from "./non-recursive.ts"
import { matchThompson } from "./vm.ts"
import * as imm from "./immutable.ts"

const r = compile(parse("a+b+"))
const rAst = imm.Concat(imm.Repeat(imm.Char("a"), "+"), imm.Repeat(imm.Char("b"), "+"))
const r2 = compile(parse("(a+)|(b+)"))
const r2Ast = imm.Alt(
  imm.Capture(imm.Repeat(imm.Char("a"), "+")),
  imm.Capture(imm.Repeat(imm.Char("b"), "+"))
)
// const r2Ast = imm.Alt(
//   imm.Capture(imm.Repeat(imm.Char("a"), "+")),
//   imm.Capture(imm.Repeat(imm.Char("b"), "+"))
// )

// console.log("Recursive")
// console.log(matchRecursive(r, "aaabb"))
// console.log(matchRecursive(r, "aabbbc"))
// console.log(matchRecursive(r, "bbaaa"))
// console.log(matchRecursive(r, "ab"))
// console.log(matchRecursive(r, "a"))
// console.log(matchRecursive(r2, "aabbbc"))
// console.log(matchRecursive(r2, "bbb"))

// console.log("Non-Recursive")
// console.log(matchNonRecursive(r, "aaabb"))
// console.log(matchNonRecursive(r, "aabbbc"))
// console.log(matchNonRecursive(r, "bbaaa"))
// console.log(matchNonRecursive(r, "ab"))
// console.log(matchNonRecursive(r, "a"))
// console.log(matchNonRecursive(r2, "aabbbc"))
// console.log(matchNonRecursive(r2, "bbb"))

// console.log("Thompson")
// console.log(matchThompson(r, "aaabb"))
// console.log(matchThompson(r, "aabbbc"))
// console.log(matchThompson(r, "bbaaa"))
// console.log(matchThompson(r, "ab"))
// console.log(matchThompson(r, "a"))
// console.log(matchThompson(r2, "aabbbc"))
// console.log(matchThompson(r2, "bbb"))

// console.log("Immutable")
// // console.log(imm.compile(rAst))
// console.log("aaabb", imm.matchImmutable(imm.compile(rAst), "aaabb"))
// console.log("aabbbc", imm.matchImmutable(imm.compile(rAst), "aabbbc"))
// console.log("bbaaa", imm.matchImmutable(imm.compile(rAst), "bbaaa"))
// console.log("ab", imm.matchImmutable(imm.compile(rAst), "ab"))
// console.log("a", imm.matchImmutable(imm.compile(rAst), "a"))
// console.log("aabbbc", imm.matchImmutable(imm.compile(r2Ast), "aabbbc"))
console.log("bbb", imm.matchImmutable(imm.compile(r2Ast), "bbb"))
// console.log(imm.compile(r2Ast))
