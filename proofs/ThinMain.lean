import Histmap

/-!
# The executable `thin`

`thin <maxZoom> <limit> <bits> <input> <output>`

Each input line has `kx ky importance qid eraMask`, with `kx = floor(x * 2^bits)`. Each output line has the minimum zoom of
the same line. The keep decision is `FastThin.fastKept`, which `fast_mem_iff` proves. The sort and the file code are
not proved; the tiles test compares the result with the Rust code.
-/

open Histmap

/-- The buckets of a mask. -/
def erasOfMask (mask : Nat) : List Nat := (List.range 64).filter fun e => (mask >>> e) % 2 == 1

structure Row where
  input : Thin.Input
  importance : Nat
  key : Nat

def parseLine (index : Nat) (line : String) : Option Row :=
  match line.splitOn " " |>.map String.toNat? with
  | [some kx, some ky, some imp, some qid, some mask] =>
    some ⟨⟨kx, ky, erasOfMask mask, index⟩, imp, qid⟩
  | _ => none

def run (maxZoom limit bits : Nat) (input output : String) : IO Unit := do
  let lines := (← IO.FS.lines input)
  let mut rows : Array Row := Array.mkEmpty lines.size
  for line in lines do
    match parseLine rows.size line with
    | some r => rows := rows.push r
    | none => throw (IO.userError s!"bad line: {line}")
  let sorted := rows.toList.mergeSort fun a b =>
    a.importance > b.importance || (a.importance == b.importance && a.key ≤ b.key)
  let order := sorted.map (·.input)
  let mut result := Array.replicate rows.size maxZoom
  for z in [0:maxZoom] do
    let kept := FastThin.fastKept (Thin.tileOf bits) Thin.Input.eras limit z order
    for i in kept do
      if z < result[i.qid]! then
        result := result.set! i.qid z
  IO.FS.withFile output .write fun h => do
    for z in result do
      h.putStrLn (toString z)

def main : List String → IO UInt32
  | [maxZoom, limit, bits, input, output] => do
    match maxZoom.toNat?, limit.toNat?, bits.toNat? with
    | some m, some l, some b =>
      run m l b input output
      return 0
    | _, _, _ =>
      IO.eprintln "the first three arguments must be numbers"
      return 2
  | _ => do
    IO.eprintln "usage: thin <maxZoom> <limit> <bits> <input> <output>"
    return 2
