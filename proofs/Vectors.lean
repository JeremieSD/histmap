import Histmap

/-!
# Test vectors from the models

`lake exe vectors` writes `vectors/*.json`. Tests in the repository run the real Rust and JS code on these inputs
and compare the results with the model. A proof is about a model; these tests show that the model and the real code
agree on many cases. The generator is deterministic.
-/

open Histmap

/-- A small deterministic random number generator. -/
def next (s : Nat) : Nat := (s * 1103515245 + 12345) % 2147483648

/-- `n` random numbers (with the high bits, as the low bits of this generator are weak). -/
def randoms (seed n : Nat) : List Nat × Nat := Id.run do
  let mut s := seed
  let mut out := #[]
  for _ in [0:n] do
    s := next s
    out := out.push (s / 65536)
  return (out.toList, s)

def jsonList (l : List String) : String := "[" ++ ",".intercalate l ++ "]"

def natList (l : List Nat) : String := jsonList (l.map toString)

/-! ## Thinning -/

structure ThinItem where
  input : Thin.Input
  importance : Nat
  mask : Nat

def erasOfMask (mask : Nat) : List Nat := (List.range 25).filter fun e => (mask >>> e) % 2 == 1

def thinCase (seed : Nat) : String × Nat := Id.run do
  let M := 20
  let (head, s0) := randoms seed 2
  let n := 1 + head[0]! % 40
  let limit := 1 + head[1]! % 4
  let mut s := s0
  let mut items : Array ThinItem := #[]
  for j in [0:n] do
    let (r, s') := randoms s 4
    s := s'
    -- Coordinates near each other, so that items share tiles until a high zoom.
    let kx := (r[0]! % 4) * 2 ^ 17 + r[1]! % 2 ^ 13
    let ky := (r[1]! % 4) * 2 ^ 17 + r[0]! % 2 ^ 13
    let mask := 1 + r[2]! % (2 ^ 25 - 1)
    items := items.push ⟨⟨kx, ky, erasOfMask mask, j + 1⟩, r[3]! % 8, mask⟩
  let sorted := items.toList.mergeSort fun a b =>
    a.importance > b.importance || (a.importance == b.importance && a.input.qid ≤ b.input.qid)
  let order := sorted.map (·.input)
  let maxZoom := 8
  let expected := items.toList.map fun i =>
    ((List.range maxZoom).find? fun z =>
      decide (i.input ∈ Premise.scan (Thin.tileOf M) Thin.Input.eras limit z [] order)).getD maxZoom
  let rows := items.toList.map fun i =>
    jsonList [toString i.input.kx, toString i.input.ky, toString i.importance, toString i.input.qid, toString i.mask]
  return (s!"\{\"bits\":{M},\"limit\":{limit},\"maxZoom\":{maxZoom},\"items\":{jsonList rows},\"expected\":{natList expected}}", s)

/-! ## The range cache -/

def cacheSize (k : Nat) : Nat := if k = 11 then 70 else 1 + (k * 7) % 25

def cacheCase (seed : Nat) : String × Nat := Id.run do
  let maxBytes := 60
  let (ops, s) := randoms seed 200
  let mut st : RangeCache.State Nat := ⟨[], [], [], 0⟩
  let mut fetches := 0
  let mut steps : Array String := #[]
  for r in ops do
    let k := r % 12
    let before := st
    st := RangeCache.apply cacheSize maxBytes st (.request k)
    if k ∈ st.pending ∧ k ∉ before.pending then
      fetches := fetches + 1
      st := RangeCache.apply cacheSize maxBytes st (.settle k)
      st := RangeCache.apply cacheSize maxBytes st (.finish k)
    let kept := (List.range 12).filter (· ∈ st.ranges)
    steps := steps.push (jsonList [toString k, toString st.bytes, toString fetches, natList kept])
  let sizes := natList ((List.range 12).map cacheSize)
  return (s!"\{\"maxBytes\":{maxBytes},\"sizes\":{sizes},\"steps\":{jsonList steps.toList}}", s)

/-! ## The columns of a view -/

def columnCases : List String := Id.run do
  let mut out := #[]
  for z in [0:6] do
    let n := 2 ^ z
    for w in [0:n] do
      for e in [0:n] do
        let e' := if e < w then e + n else e
        let cols := ViewTiles.columns w e' n
        out := out.push (jsonList [toString z, toString w, toString e, natList cols, "0"])
      -- The view ends in its first column, west of its start: it goes around the world. Only the
      -- `columns.length < n` guard stops the loop here.
      out := out.push (jsonList [toString z, toString w, toString w, natList (ViewTiles.columns w (w + n) n), "1"])
  return out.toList

/-! ## The cheapest partition -/

def partitionCase (seed : Nat) : String × Nat := Id.run do
  let (head, s0) := randoms seed 3
  let n := 2 + head[0]! % 6
  let m := 1 + head[1]! % 4
  let (cs, s) := randoms s0 ((n + 1) * (n + 1))
  let cost (a c : Nat) : Nat := cs[a * (n + 1) + c]! % 50
  let required := if head[2]! % 2 == 0 then [] else [1 + head[2]! % (n - 1)]
  let allowed (a c : Nat) : Bool := required.all fun r => !(decide (a < r) && decide (r < c))
  let result := Windows.best cost allowed m n
  let rows := (List.range (n + 1)).map fun a => natList ((List.range (n + 1)).map (cost a))
  let best := match result with
    | some v => toString v
    | none => "null"
  return (s!"\{\"n\":{n},\"m\":{m},\"required\":{natList required},\"costs\":{jsonList rows},\"best\":{best}}", s)

/-! ## Output -/

def manyCases (f : Nat → String × Nat) (seed count : Nat) : List String := Id.run do
  let mut s := seed
  let mut out := #[]
  for _ in [0:count] do
    let (t, s') := f s
    s := s'
    out := out.push t
  return out.toList

def main : IO Unit := do
  IO.FS.createDirAll "vectors"
  IO.FS.writeFile "vectors/thin.json" (jsonList (manyCases thinCase 1 150) ++ "\n")
  IO.FS.writeFile "vectors/range-cache.json" (jsonList (manyCases cacheCase 2 40) ++ "\n")
  IO.FS.writeFile "vectors/partition.json" (jsonList (manyCases partitionCase 3 150) ++ "\n")
  IO.FS.writeFile "vectors/dates.json" Dates.datesJson
  IO.FS.writeFile "vectors/border-store.json" (BorderSwap.storeVectorsJson 40 80)
  IO.FS.writeFile "vectors/columns.json" (jsonList columnCases ++ "\n")
  IO.println "wrote vectors/thin.json, vectors/range-cache.json, vectors/columns.json"
