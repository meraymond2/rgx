export type Node = Alternation | Concatenation | Repetition | Capture | Pred

type Alternation = {
  _tag: "Alternation"
  left: Node
  right: Node
}

type Concatenation = {
  _tag: "Concatenation"
  left: Node
  right: Node
}

type RepetitionOp = "?" | "+" | "*" | "??" | "+?" | "*?"

type Repetition = {
  _tag: "Repetition"
  node: Node
  op: RepetitionOp
}

type Capture = {
  _tag: "Capture"
  node: Node
}

type Pred = {
  _tag: "Pred"
  pred: <T>(x: T) => Boolean
}
