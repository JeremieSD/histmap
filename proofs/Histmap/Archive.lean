import Histmap.Directory

/-!
# The PMTiles archive: from the writer to the reader

Model of `web/scripts/borders/pmtiles-writer.mjs` (`serializeDirectory`, `layoutTiles`, `buildDirectories`, `writePmtiles`) and of
`web/node_modules/pmtiles/src/index.ts` version 4.5.0 (`findTile`, `readVarint`, `deserializeIndex`, `getZxyAttempt`).

The main result is `archive_correct`: for each id, `getZxy` returns the bytes of the tile with that id, or nothing if there is no
such tile, and it does not throw. `archive_correct_input` starts from the unsorted input.

**Not in the model:**

- `gzipSync`: only `gunzip (gz x) = x` is supposed. The size of its output is not known, so the proof is for each output of the budget loop.
- `zxyToTileId`: the ids are given numbers. Injective ids are a hypothesis. The agreement test checks the real function.
- SHA-1: the key of a tile is its bytes, as in `Directory.lean`.
- The header bytes: `Header` has the values, and the encoding of the 127 bytes is not modelled.
- `z < minZoom` and `z > maxZoom` in `getZxyAttempt`: `tiles.mjs` computes these values from the tiles.
- The gunzip of the tile bytes in `getZxyAttempt`: the model returns the stored bytes. A tile with no bytes does not read back in the real
  library, and the writer does not refuse it (see the agreement test).
- JS numbers: the model has exact integers, with `Lim = 2^53` as a hypothesis. `offset_over_2_53` shows why.
- The cache of the library, `EtagMismatch`, and the network.
-/

set_option linter.deprecated false

namespace Histmap.Archive

open Histmap.Directory

/-! ## 1. `findTile` of the pmtiles library -/

/-- `entries[i]`. The search reads only indices in the range. -/
def entryAt (es : List Entry) (i : Nat) : Entry := es[i]?.getD ⟨0, 0, 0, 0⟩

/-- The two tests after the loop of `findTile`, for `e = entries[n]`. -/
def answer (e : Entry) (q : Nat) : Option Entry :=
  if e.run = 0 then some e else if q - e.id < e.run then some e else none

/-- The code after the loop. `hi` is `n + 1` of the library, so `n >= 0` is `hi ≠ 0`. -/
def afterLoop (es : List Entry) (q hi : Nat) : Option Entry :=
  if hi = 0 then none else answer (entryAt es (hi - 1)) q

/-- The loop of `findTile`. `hi` is `n + 1` of the library, thus `m <= n` is `m < hi`, and
`(n + m) >> 1` is `(hi - 1 + m) / 2`. -/
def findFrom (es : List Entry) (q m hi : Nat) : Option Entry :=
  if _h : m < hi then
    let k := (hi - 1 + m) / 2
    let e := entryAt es k
    if e.id < q then findFrom es q (k + 1) hi
    else if q < e.id then findFrom es q m k
    else some e
  else afterLoop es q hi
termination_by hi - m
decreasing_by all_goals omega

/-- `findTile` of the pmtiles library. -/
def findTile (es : List Entry) (q : Nat) : Option Entry := findFrom es q 0 es.length

/-- A directory with strictly increasing ids. -/
def Ascending (es : List Entry) : Prop := es.Pairwise (fun a b => a.id < b.id)

/-- The last entry with `id ≤ q`. -/
def lastLe (es : List Entry) (q : Nat) : Option Entry := (es.filter (fun e => e.id ≤ q)).getLast?

/-- What `findTile` must do, without a search. -/
def spec (es : List Entry) (q : Nat) : Option Entry := (lastLe es q).bind (answer · q)

theorem entryAt_mem {es : List Entry} {i : Nat} (h : i < es.length) : entryAt es i ∈ es := by
  simp [entryAt, List.getElem?_eq_getElem h, List.getElem_mem]

theorem exists_at {es : List Entry} {e : Entry} (h : e ∈ es) : ∃ i, i < es.length ∧ entryAt es i = e := by
  obtain ⟨i, hi, rfl⟩ := List.mem_iff_getElem.1 h
  exact ⟨i, hi, by simp [entryAt, List.getElem?_eq_getElem hi]⟩

theorem asc_at {es : List Entry} (h : Ascending es) {i j : Nat} (hij : i < j) (hj : j < es.length) :
    (entryAt es i).id < (entryAt es j).id := by
  have := List.pairwise_iff_getElem.1 h i j (by omega) hj hij
  simpa [entryAt, List.getElem?_eq_getElem hj, List.getElem?_eq_getElem (show i < es.length by omega)] using this

/-- `lastLe` from a split point: all below `p` have `id ≤ q`, none from `p` has. -/
theorem lastLe_split {es : List Entry} {q p : Nat} (hp : p ≤ es.length)
    (hL : ∀ i, i < p → (entryAt es i).id ≤ q) (hH : ∀ i, p ≤ i → i < es.length → q < (entryAt es i).id) :
    lastLe es q = if p = 0 then none else some (entryAt es (p - 1)) := by
  have hf : es.filter (fun e => e.id ≤ q) = es.take p := by
    conv => lhs; rw [← List.take_append_drop p es]
    rw [List.filter_append]
    have h1 : (es.take p).filter (fun e => e.id ≤ q) = es.take p := by
      apply List.filter_eq_self.2
      intro e he
      obtain ⟨i, hi, rfl⟩ := List.mem_iff_getElem.1 he
      have hlen : i < p := by simp at hi; omega
      have := hL i hlen
      simp only [List.getElem_take]
      simpa [entryAt, List.getElem?_eq_getElem (show i < es.length by omega)] using this
    have h2 : (es.drop p).filter (fun e => e.id ≤ q) = [] := by
      apply List.filter_eq_nil_iff.2
      intro e he
      obtain ⟨i, hi, rfl⟩ := List.mem_iff_getElem.1 he
      have hlen : p + i < es.length := by simp at hi; omega
      have := hH (p + i) (by omega) hlen
      simp only [List.getElem_drop]
      simp [entryAt, List.getElem?_eq_getElem hlen] at this
      simp; omega
    rw [h1, h2, List.append_nil]
  simp only [lastLe, hf]
  by_cases h0 : p = 0
  · subst h0; simp
  · rw [if_neg h0, List.getLast?_eq_getElem?]
    simp only [List.length_take]
    have : min p es.length = p := by omega
    rw [this, List.getElem?_take]
    have hlt : p - 1 < es.length := by omega
    simp [entryAt, List.getElem?_eq_getElem hlt]
    omega

theorem findFrom_spec {es : List Entry} (hs : Ascending es) (q : Nat) :
    ∀ (d m hi : Nat), hi - m = d → m ≤ hi → hi ≤ es.length →
      (∀ i, i < m → (entryAt es i).id < q) →
      (∀ i, hi ≤ i → i < es.length → q < (entryAt es i).id) →
      findFrom es q m hi = spec es q := by
  intro d
  induction d using Nat.strongRecOn with
  | _ d ih =>
    intro m hi hd hmh hhl hL hH
    rw [findFrom]
    split
    · rename_i hlt
      simp only
      have hk1 : m ≤ (hi - 1 + m) / 2 := by omega
      have hk2 : (hi - 1 + m) / 2 < hi := by omega
      generalize hkk : (hi - 1 + m) / 2 = k at *
      have hkl : k < es.length := by omega
      by_cases c1 : (entryAt es k).id < q
      · rw [if_pos c1]
        apply ih (hi - (k + 1)) (by omega) (k + 1) hi rfl (by omega) hhl _ hH
        intro i hi'
        by_cases hik : i = k
        · subst hik; exact c1
        · have := asc_at hs (show i < k by omega) hkl
          omega
      · rw [if_neg c1]
        by_cases c2 : q < (entryAt es k).id
        · rw [if_pos c2]
          apply ih (k - m) (by omega) m k rfl hk1 (by omega) hL
          intro i hi' hil
          by_cases hik : i = k
          · subst hik; exact c2
          · have := asc_at hs (show k < i by omega) hil
            omega
        · rw [if_neg c2]
          have he : (entryAt es k).id = q := by omega
          have hl : lastLe es q = some (entryAt es k) := by
            rw [lastLe_split (p := k + 1) (by omega)]
            · simp
            · intro i hi'
              by_cases hik : i = k
              · subst hik; omega
              · have := asc_at hs (show i < k by omega) hkl
                omega
            · intro i hi' hil
              have := asc_at hs (show k < i by omega) hil
              omega
          simp only [spec, hl, Option.bind_some, answer]
          split
          · rfl
          · rw [if_pos (by omega)]
    · rename_i hge
      have hmeq : m = hi := by omega
      subst hmeq
      have hl := lastLe_split (es := es) (q := q) (p := m) hhl (fun i hi' => Nat.le_of_lt (hL i hi')) hH
      simp only [afterLoop, spec, hl]
      by_cases h0 : m = 0 <;> simp [h0]

/-- **The binary search is correct.** On strictly increasing ids, `findTile` returns the answer of the last entry
with `id ≤ q`: that entry when it has `runLength` 0 or `q` is inside its run, otherwise nothing. -/
theorem findTile_spec {es : List Entry} (hs : Ascending es) (q : Nat) : findTile es q = spec es q :=
  findFrom_spec hs q _ 0 es.length rfl (Nat.zero_le _) (Nat.le_refl _)
    (fun _ h => absurd h (Nat.not_lt_zero _)) (fun _ h1 h2 => absurd h2 (Nat.not_lt.2 h1))

theorem lookup_eq_head (m : List Entry) (q : Nat) :
    lookup m q = ((m.filter (fun e => e.id ≤ q)).head?).bind
      (fun e => if q < e.id + e.run then some (e.off, e.len) else none) := by
  induction m with
  | nil => rfl
  | cons e r ih =>
    simp only [lookup, List.filter_cons]
    by_cases h : e.id ≤ q
    · simp [h]
    · simp [h, ih]

/-- **`findTile` equals `lookup` of `Directory.lean`** on a directory of tile entries (all with a run above 0). -/
theorem findTile_eq_lookup {es : List Entry} (hs : Ascending es) (hr : ∀ e, e ∈ es → 0 < e.run) (q : Nat) :
    (findTile es q).map (fun e => (e.off, e.len)) = lookup es.reverse q := by
  rw [findTile_spec hs, lookup_eq_head, List.filter_reverse, List.head?_reverse]
  simp only [spec, lastLe]
  cases hl : (es.filter (fun e => e.id ≤ q)).getLast? with
  | none => rfl
  | some e =>
    have hm : e ∈ es.filter (fun e => e.id ≤ q) := List.mem_of_getLast? hl
    have hmem := List.mem_filter.1 hm
    have hle : e.id ≤ q := by simpa using hmem.2
    have hrun := hr e hmem.1
    simp only [Option.bind_some, answer, if_neg (show ¬ e.run = 0 by omega)]
    by_cases h : q < e.id + e.run
    · rw [if_pos (by omega), if_pos h]; rfl
    · rw [if_neg (by omega), if_neg h]; rfl

/-! ## 2. `readVarint` of the pmtiles library, with its bit operators

The library has one function with a chain of bytes. Here each byte has one function. The operators are those of the
library, on `Nat`. The JS operators work on 32 bits and can give a negative value, and `>>> 0` in `toNum` corrects this:
the accumulators stay below `2^32`, so `Nat` gives the same bits. Reading past the end of the bytes is `none`; the writer
never causes it. -/

/-- `toNum`. -/
def toNum (low high : Nat) : Nat := high * 0x100000000 + low

def rem5 (l h : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h' := h ||| ((b &&& 0x01) <<< 31)
    if b < 0x80 then some (toNum l h', r) else none -- the `throw` for more than 10 bytes

def rem4 (l h : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h' := h ||| ((b &&& 0x7f) <<< 24)
    if b < 0x80 then some (toNum l h', r) else rem5 l h' r

def rem3 (l h : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h' := h ||| ((b &&& 0x7f) <<< 17)
    if b < 0x80 then some (toNum l h', r) else rem4 l h' r

def rem2 (l h : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h' := h ||| ((b &&& 0x7f) <<< 10)
    if b < 0x80 then some (toNum l h', r) else rem3 l h' r

def rem1 (l h : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h' := h ||| ((b &&& 0x7f) <<< 3)
    if b < 0x80 then some (toNum l h', r) else rem2 l h' r

/-- `readVarintRemainder`. It reads again the byte that `readVarint` looked at last. -/
def readRemainder (l : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let h := (b &&& 0x70) >>> 4
    if b < 0x80 then some (toNum l h, r) else rem1 l h r

def val4 (v : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r => readRemainder (v ||| ((b &&& 0x0f) <<< 28)) (b :: r)

def val3 (v : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let v' := v ||| ((b &&& 0x7f) <<< 21)
    if b < 0x80 then some (v', r) else val4 v' r

def val2 (v : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let v' := v ||| ((b &&& 0x7f) <<< 14)
    if b < 0x80 then some (v', r) else val3 v' r

def val1 (v : Nat) : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let v' := v ||| ((b &&& 0x7f) <<< 7)
    if b < 0x80 then some (v', r) else val2 v' r

/-- `readVarint`. -/
def readVarint : List Nat → Option (Nat × List Nat)
  | [] => none
  | b :: r =>
    let v := b &&& 0x7f
    if b < 0x80 then some (v, r) else val1 v r

theorem enc_lt {v : Nat} (h : v < 128) : encodeVarint v = [v] := by
  rw [encodeVarint, dif_pos h]

theorem enc_ge {v : Nat} (h : ¬ v < 128) : encodeVarint v = (v % 128 + 128) :: encodeVarint (v / 128) := by
  rw [encodeVarint, dif_neg h]

theorem and7f (b : Nat) : b &&& 0x7f = b % 128 := by
  simpa using Nat.and_two_pow_sub_one_eq_mod b 7

theorem and0f (b : Nat) : b &&& 0x0f = b % 16 := by
  simpa using Nat.and_two_pow_sub_one_eq_mod b 4

theorem and01 (b : Nat) : b &&& 0x01 = b % 2 := by
  simp

set_option maxRecDepth 100000 in
theorem and70 : ∀ b, b < 256 → (b &&& 0x70) >>> 4 = (b / 16) % 8 := by decide

theorem or_shift {a : Nat} (c k : Nat) (h : a < 2 ^ k) : a ||| (c <<< k) = a + c * 2 ^ k := by
  have := Nat.two_pow_add_eq_or_of_lt h c
  rw [Nat.shiftLeft_eq, Nat.or_comm, Nat.mul_comm c, ← this, Nat.add_comm]

theorem rem5_enc (l : Nat) {h x : Nat} (rest : List Nat) (hh : h < 2 ^ 31) (hx : x < 2) :
    rem5 l h (encodeVarint x ++ rest) = some (toNum l (h + x * 2 ^ 31), rest) := by
  rw [enc_lt (by omega)]
  simp only [List.cons_append, List.nil_append, rem5, if_pos (show x < 0x80 by omega), and01, or_shift _ 31 hh]
  rw [Nat.mod_eq_of_lt hx]

theorem rem4_enc (l : Nat) {h x : Nat} (rest : List Nat) (hh : h < 2 ^ 24) (hx : x < 2 ^ 8) :
    rem4 l h (encodeVarint x ++ rest) = some (toNum l (h + x * 2 ^ 24), rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, rem4, if_pos (show x < 0x80 by omega), and7f, or_shift _ 24 hh]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, rem4, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 24 hh]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, rem5_enc l rest (by omega) (by omega)]
    congr 3
    omega

theorem rem3_enc (l : Nat) {h x : Nat} (rest : List Nat) (hh : h < 2 ^ 17) (hx : x < 2 ^ 15) :
    rem3 l h (encodeVarint x ++ rest) = some (toNum l (h + x * 2 ^ 17), rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, rem3, if_pos (show x < 0x80 by omega), and7f, or_shift _ 17 hh]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, rem3, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 17 hh]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, rem4_enc l rest (by omega) (by omega)]
    congr 3
    omega

theorem rem2_enc (l : Nat) {h x : Nat} (rest : List Nat) (hh : h < 2 ^ 10) (hx : x < 2 ^ 22) :
    rem2 l h (encodeVarint x ++ rest) = some (toNum l (h + x * 2 ^ 10), rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, rem2, if_pos (show x < 0x80 by omega), and7f, or_shift _ 10 hh]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, rem2, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 10 hh]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, rem3_enc l rest (by omega) (by omega)]
    congr 3
    omega

theorem rem1_enc (l : Nat) {h x : Nat} (rest : List Nat) (hh : h < 2 ^ 3) (hx : x < 2 ^ 29) :
    rem1 l h (encodeVarint x ++ rest) = some (toNum l (h + x * 2 ^ 3), rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, rem1, if_pos (show x < 0x80 by omega), and7f, or_shift _ 3 hh]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, rem1, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 3 hh]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, rem2_enc l rest (by omega) (by omega)]
    congr 3
    omega

theorem remainder_enc (l : Nat) {x : Nat} (rest : List Nat) (hx : x < 2 ^ 36) :
    readRemainder l (encodeVarint x ++ rest) = some (toNum l (x / 16), rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, readRemainder, if_pos (show x < 0x80 by omega)]
    rw [and70 x (by omega)]
    congr 3
    omega
  · rw [enc_ge c]
    simp only [List.cons_append, readRemainder, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega)]
    rw [and70 _ (by omega), rem1_enc l rest (by omega) (by omega)]
    congr 3
    omega

theorem val4_enc {v x : Nat} (rest : List Nat) (hv : v < 2 ^ 28) (hx : x < 2 ^ 36) :
    val4 v (encodeVarint x ++ rest) = some (v + x * 2 ^ 28, rest) := by
  have hrem : ∀ b, b % 16 = x % 16 → readRemainder (v ||| ((b &&& 0x0f) <<< 28)) (encodeVarint x ++ rest) =
      some (v + x * 2 ^ 28, rest) := by
    intro b hb
    rw [and0f, or_shift _ 28 hv, hb, remainder_enc _ rest hx]
    simp only [toNum]
    congr 2
    omega
  by_cases c : x < 128
  · have := hrem x rfl
    rw [enc_lt c] at this ⊢
    simpa [val4] using this
  · have := hrem (x % 128 + 128) (by omega)
    rw [enc_ge c] at this ⊢
    simpa [val4] using this

theorem val3_enc {v x : Nat} (rest : List Nat) (hv : v < 2 ^ 21) (hx : x < 2 ^ 43) :
    val3 v (encodeVarint x ++ rest) = some (v + x * 2 ^ 21, rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, val3, if_pos (show x < 0x80 by omega), and7f, or_shift _ 21 hv]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, val3, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 21 hv]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, val4_enc rest (by omega) (by omega)]
    congr 2
    omega

theorem val2_enc {v x : Nat} (rest : List Nat) (hv : v < 2 ^ 14) (hx : x < 2 ^ 50) :
    val2 v (encodeVarint x ++ rest) = some (v + x * 2 ^ 14, rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, val2, if_pos (show x < 0x80 by omega), and7f, or_shift _ 14 hv]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, val2, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 14 hv]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, val3_enc rest (by omega) (by omega)]
    congr 2
    omega

theorem val1_enc {v x : Nat} (rest : List Nat) (hv : v < 2 ^ 7) (hx : x < 2 ^ 57) :
    val1 v (encodeVarint x ++ rest) = some (v + x * 2 ^ 7, rest) := by
  by_cases c : x < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, val1, if_pos (show x < 0x80 by omega), and7f, or_shift _ 7 hv]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, val1, if_neg (show ¬ (x % 128 + 128 < 0x80) by omega), and7f, or_shift _ 7 hv]
    have : (x % 128 + 128) % 128 = x % 128 := by omega
    rw [this, val2_enc rest (by omega) (by omega)]
    congr 2
    omega

/-- **The varint reader of the library reads back each value below `2^64`,** also the values above `2^32`, in its
integer bits. The rounding of a JS number starts above `2^53`: see `offset_over_2_53`. -/
theorem readVarint_encode {v : Nat} (rest : List Nat) (hv : v < 2 ^ 64) :
    readVarint (encodeVarint v ++ rest) = some (v, rest) := by
  by_cases c : v < 128
  · rw [enc_lt c]
    simp only [List.cons_append, List.nil_append, readVarint, if_pos (show v < 0x80 by omega), and7f]
    rw [Nat.mod_eq_of_lt c]
  · rw [enc_ge c]
    simp only [List.cons_append, readVarint, if_neg (show ¬ (v % 128 + 128 < 0x80) by omega), and7f]
    have : (v % 128 + 128) % 128 = v % 128 := by omega
    rw [this, val1_enc rest (by omega) (by omega)]
    congr 2
    omega

/-! ## 3. `serializeDirectory` and `deserializeIndex`: the whole directory -/

/-- The first column: the difference from the previous id. The first difference is from 0. -/
def deltas : Nat → List Entry → List Nat
  | _, [] => []
  | last, e :: r => (e.id - last) :: deltas e.id r

/-- `pushVarint` on each number of a column. -/
def varints (vs : List Nat) : List Nat := vs.flatMap encodeVarint

/-- The last column of the writer: 0 when `e.offset === prev.offset + prev.length`, otherwise `e.offset + 1`. -/
def offsetColumn (es : List Entry) : List Nat := encodeOffsets none (es.map fun e => (e.off, e.len))

/-- `serializeDirectory` before `gzipSync`. -/
def serializeRaw (es : List Entry) : List Nat :=
  encodeVarint es.length ++ varints (deltas 0 es) ++ varints (es.map (·.run)) ++ varints (es.map (·.len)) ++
    varints (offsetColumn es)

/-- One loop of `deserializeIndex`: `n` numbers. -/
def readMany : Nat → List Nat → Option (List Nat × List Nat)
  | 0, b => some ([], b)
  | n + 1, b =>
    match readVarint b with
    | none => none
    | some (v, r) =>
      match readMany n r with
      | none => none
      | some (vs, r') => some (v :: vs, r')

/-- `tileId: lastId + v`. -/
def cumulate : Nat → List Nat → List Nat
  | _, [] => []
  | last, v :: r => (last + v) :: cumulate (last + v) r

/-- Puts the four columns in entries. -/
def zipEntries : List Nat → List Nat → List Nat → List Nat → List Entry
  | i :: is, o :: os, l :: ls, r :: rs => ⟨i, o, l, r⟩ :: zipEntries is os ls rs
  | _, _, _, _ => []

/-- `deserializeIndex` after the decompression. `decodeOffsets` of `Directory.lean` is the rule of the library: `v === 0 && i > 0` gives
`prev.offset + prev.length`, otherwise `v - 1`. The one difference: a 0 in the first entry gives -1 in the library and 0 here.
The writer never writes a 0 in the first entry (`first_offset_not_zero`). -/
def deserializeIndex (b : List Nat) : Option (List Entry) :=
  match readVarint b with
  | none => none
  | some (n, r0) =>
    match readMany n r0 with
    | none => none
    | some (ds, r1) =>
      match readMany n r1 with
      | none => none
      | some (rs, r2) =>
        match readMany n r2 with
        | none => none
        | some (ls, r3) =>
          match readMany n r3 with
          | none => none
          | some (os, _) => some (zipEntries (cumulate 0 ds) (decodeOffsets none os ls) ls rs)

/-- The largest exact integer of a JS number is `2^53`, so all numbers of the writer must be below this limit. -/
def Lim : Nat := 2 ^ 53

/-- All numbers that the writer writes for this directory are safe. -/
def Fits (es : List Entry) : Prop :=
  es.length < Lim ∧ ∀ e, e ∈ es → e.id < Lim ∧ e.run < Lim ∧ e.len < Lim ∧ e.off + 1 < Lim

theorem readMany_varints : ∀ (vs rest : List Nat), (∀ v, v ∈ vs → v < 2 ^ 64) →
    readMany vs.length (varints vs ++ rest) = some (vs, rest)
  | [], _, _ => rfl
  | v :: vs, rest, h => by
    have hv := h v (List.mem_cons_self ..)
    have ih := readMany_varints vs rest (fun x hx => h x (List.mem_cons_of_mem _ hx))
    simp only [varints, List.flatMap_cons, List.append_assoc, List.length_cons, readMany] at ih ⊢
    rw [readVarint_encode _ hv]; simp only [ih]

theorem deltas_length : ∀ (l : Nat) (es : List Entry), (deltas l es).length = es.length
  | _, [] => rfl
  | l, e :: r => by simp [deltas, deltas_length]

theorem encodeOffsets_length : ∀ (p : Option Nat) (es : List (Nat × Nat)), (encodeOffsets p es).length = es.length
  | _, [] => rfl
  | p, (o, l) :: r => by simp [encodeOffsets, encodeOffsets_length]

theorem deltas_le : ∀ (l : Nat) (es : List Entry) (x : Nat), x ∈ deltas l es → ∃ e, e ∈ es ∧ x ≤ e.id
  | _, [], _, h => by cases h
  | l, e :: r, x, h => by
    simp only [deltas, List.mem_cons] at h
    rcases h with rfl | h
    · exact ⟨e, List.mem_cons_self .., by omega⟩
    · obtain ⟨e', he, hx⟩ := deltas_le e.id r x h
      exact ⟨e', List.mem_cons_of_mem _ he, hx⟩

theorem offset_le : ∀ (p : Option Nat) (es : List (Nat × Nat)) (x : Nat), x ∈ encodeOffsets p es →
    x = 0 ∨ ∃ e, e ∈ es ∧ x = e.1 + 1
  | _, [], _, h => by cases h
  | p, (o, l) :: r, x, h => by
    simp only [encodeOffsets, List.mem_cons] at h
    rcases h with h | h
    · by_cases hp : p = some o
      · left; simpa [hp] using h
      · right; exact ⟨(o, l), List.mem_cons_self .., by simpa [hp] using h⟩
    · rcases offset_le _ r x h with h0 | ⟨e, he, hx⟩
      · exact Or.inl h0
      · exact Or.inr ⟨e, List.mem_cons_of_mem _ he, hx⟩

theorem cumulate_deltas : ∀ (l : Nat) (es : List Entry), (∀ e, e ∈ es → l ≤ e.id) →
    es.Pairwise (fun a b => a.id < b.id) → cumulate l (deltas l es) = es.map (·.id)
  | _, [], _, _ => rfl
  | l, e :: r, h, hs => by
    have hl := h e (List.mem_cons_self ..)
    have hp := List.pairwise_cons.1 hs
    have ih := cumulate_deltas e.id r (fun x hx => Nat.le_of_lt (hp.1 x hx)) hp.2
    have he : l + (e.id - l) = e.id := by omega
    simp only [deltas, cumulate, List.map_cons, he, ih]

theorem zipEntries_map : ∀ es : List Entry,
    zipEntries (es.map (·.id)) (es.map (·.off)) (es.map (·.len)) (es.map (·.run)) = es
  | [] => rfl
  | e :: r => by simp [zipEntries, zipEntries_map r]

/-- The first offset is never written as 0, so the case `v - 1 = -1` of the library does not occur. -/
theorem first_offset_not_zero (e : Entry) (r : List Entry) : (offsetColumn (e :: r)).head? ≠ some 0 := by
  simp [offsetColumn, encodeOffsets]

/-- **Round trip of a whole directory.** The reader of the library gets back the entries, in all four columns,
for each directory with strictly increasing ids and numbers below `2^53`. This includes a root that has tile entries and
then leaf pointers. The `0` of the offset column gives back the same value, whichever kind of entry is before it. -/
theorem deserialize_serialize {es : List Entry} (hs : Ascending es) (hf : Fits es) :
    deserializeIndex (serializeRaw es) = some es := by
  have hlim : Lim = 2 ^ 53 := rfl
  obtain ⟨hlen, hall⟩ := hf
  have h1 : ∀ v, v ∈ deltas 0 es → v < 2 ^ 64 := by
    intro v hv
    obtain ⟨e, he, hx⟩ := deltas_le 0 es v hv
    have := (hall e he).1
    omega
  have h2 : ∀ v, v ∈ es.map (·.run) → v < 2 ^ 64 := by
    intro v hv
    obtain ⟨e, he, rfl⟩ := List.mem_map.1 hv
    have := (hall e he).2.1
    omega
  have h3 : ∀ v, v ∈ es.map (·.len) → v < 2 ^ 64 := by
    intro v hv
    obtain ⟨e, he, rfl⟩ := List.mem_map.1 hv
    have := (hall e he).2.2.1
    omega
  have h4 : ∀ v, v ∈ offsetColumn es → v < 2 ^ 64 := by
    intro v hv
    rcases offset_le _ _ v hv with rfl | ⟨e, he, hx⟩
    · omega
    · obtain ⟨e', he', rfl⟩ := List.mem_map.1 he
      have := (hall e' he').2.2.2
      simp only at hx
      omega
  have r1 := readMany_varints (deltas 0 es)
    (varints (es.map (·.run)) ++ (varints (es.map (·.len)) ++ varints (offsetColumn es))) h1
  have r2 := readMany_varints (es.map (·.run)) (varints (es.map (·.len)) ++ varints (offsetColumn es)) h2
  have r3 := readMany_varints (es.map (·.len)) (varints (offsetColumn es)) h3
  have r4 := readMany_varints (offsetColumn es) [] h4
  rw [deltas_length] at r1
  rw [List.length_map] at r2 r3
  have l4 : (offsetColumn es).length = es.length := by
    simp [offsetColumn, encodeOffsets_length]
  rw [l4, List.append_nil] at r4
  have hb : serializeRaw es = encodeVarint es.length ++ (varints (deltas 0 es) ++
      (varints (es.map (·.run)) ++ (varints (es.map (·.len)) ++ varints (offsetColumn es)))) := by
    simp [serializeRaw, List.append_assoc]
  rw [hb, deserializeIndex, readVarint_encode _ (by omega)]
  simp only [r1]
  simp only [r2, r3, r4]
  have hdec : decodeOffsets none (offsetColumn es) (es.map (·.len)) = es.map (·.off) := by
    have := decodeOffsets_encodeOffsets none (es.map fun e => (e.off, e.len))
    simpa [offsetColumn, List.map_map, Function.comp_def] using this
  rw [hdec, cumulate_deltas 0 es (fun _ _ => Nat.zero_le _) hs, zipEntries_map]

/-! ## 4. `buildDirectories`: the leaf split -/

/-- `high.slice(i, i + per)` for `i = 0, per, 2 per, …`. The chunk size is `p + 1`, so it is not 0. -/
def chunks (p : Nat) (h : List Entry) : List (List Entry) :=
  if _e : h = [] then [] else h.take (p + 1) :: chunks p (h.drop (p + 1))
termination_by h.length
decreasing_by
  have : 0 < h.length := List.length_pos_iff.2 _e
  simp only [List.length_drop]
  omega

/-- `serializeDirectory`, with `gz` for `gzipSync`. -/
def compress (gz : List Nat → List Nat) (es : List Entry) : List Nat := gz (serializeRaw es)

/-- The pointers of the root: id of the first entry of the leaf, offset in the leaf section, `runLength` 0. -/
def pointers (gz : List Nat → List Nat) : Nat → List (List Entry) → List Entry
  | _, [] => []
  | off, c :: cs =>
    ⟨(entryAt c 0).id, off, (compress gz c).length, 0⟩ :: pointers gz (off + (compress gz c).length) cs

/-- The leaf section. -/
def leafBytes (gz : List Nat → List Nat) (cs : List (List Entry)) : List Nat := cs.flatMap (compress gz)

/-- The `for (per …)` loop. `p + 1` is `per`. -/
def perLoop (gz : List Nat → List Nat) (budget : Nat) (low high : List Entry) (p : Nat) :
    Option (List Nat × List Nat) :=
  let cs := chunks p high
  let root := compress gz (low ++ pointers gz 0 cs)
  if root.length ≤ budget then some (root, leafBytes gz cs)
  else if _h : high.length ≤ p + 1 then none -- the `throw`
  else perLoop gz budget low high (2 * p + 1)
termination_by high.length - p
decreasing_by omega

/-- `buildDirectories`; `none` is the `throw`. -/
def buildDirectories (gz : List Nat → List Nat) (budget first : Nat) (E : List Entry) :
    Option (List Nat × List Nat) :=
  if (compress gz E).length ≤ budget then some (compress gz E, [])
  else
    let low := E.filter (fun e => e.id < first)
    perLoop gz budget low (E.drop low.length) 4095

theorem perLoop_some {gz : List Nat → List Nat} {budget : Nat} {low high : List Entry} :
    ∀ (d p : Nat) {r l : List Nat}, high.length - p = d → perLoop gz budget low high p = some (r, l) →
      ∃ q, r = compress gz (low ++ pointers gz 0 (chunks q high)) ∧ l = leafBytes gz (chunks q high) ∧ r.length ≤ budget := by
  intro d
  induction d using Nat.strongRecOn with
  | _ d ih =>
    intro p r l hd h
    rw [perLoop] at h
    split at h
    · rename_i hb
      injection h with h
      injection h with h1 h2
      exact ⟨p, h1.symm, h2.symm, h1 ▸ hb⟩
    · split at h
      · cases h
      · rename_i hn
        exact ih (high.length - (2 * p + 1)) (by omega) (2 * p + 1) rfl h

theorem chunks_flatten (p : Nat) : ∀ (d : Nat) (h : List Entry), h.length = d → (chunks p h).flatten = h := by
  intro d
  induction d using Nat.strongRecOn with
  | _ d ih =>
    intro h hd
    rw [chunks]
    split
    · rename_i he; simp [he]
    · rename_i he
      have : 0 < h.length := List.length_pos_iff.2 he
      simp only [List.flatten_cons]
      rw [ih (h.drop (p + 1)).length (by simp only [List.length_drop]; omega) _ rfl, List.take_append_drop]

theorem chunks_ne (p : Nat) : ∀ (d : Nat) (h : List Entry), h.length = d → ∀ c, c ∈ chunks p h → c ≠ [] := by
  intro d
  induction d using Nat.strongRecOn with
  | _ d ih =>
    intro h hd c hc
    rw [chunks] at hc
    split at hc
    · cases hc
    · rename_i he
      have hpos : 0 < h.length := List.length_pos_iff.2 he
      rcases List.mem_cons.1 hc with rfl | hc
      · intro h0
        have := congrArg List.length h0
        simp only [List.length_take, List.length_nil] at this
        omega
      · exact ih (h.drop (p + 1)).length (by simp only [List.length_drop]; omega) _ rfl c hc

theorem lastLe_append (a b : List Entry) (q : Nat) : lastLe (a ++ b) q = (lastLe b q).or (lastLe a q) := by
  simp [lastLe, List.filter_append, List.getLast?_append]

theorem lastLe_none {a : List Entry} {q : Nat} (h : ∀ x, x ∈ a → q < x.id) : lastLe a q = none := by
  have : a.filter (fun e => e.id ≤ q) = [] := by
    apply List.filter_eq_nil_iff.2
    intro e he
    have := h e he
    simp; omega
  simp [lastLe, this]

theorem lastLe_mem {a : List Entry} {q : Nat} {e : Entry} (h : lastLe a q = some e) : e ∈ a ∧ e.id ≤ q := by
  have := List.mem_filter.1 (List.mem_of_getLast? h)
  exact ⟨this.1, by simpa using this.2⟩

theorem pointers_mem (gz : List Nat → List Nat) : ∀ (off : Nat) (cs : List (List Entry)) (p : Entry), p ∈ pointers gz off cs →
    p.run = 0 ∧ ∃ c, c ∈ cs ∧ p.id = (entryAt c 0).id
  | _, [], _, h => by cases h
  | off, c :: cs, p, h => by
    simp only [pointers, List.mem_cons] at h
    rcases h with rfl | h
    · exact ⟨rfl, c, List.mem_cons_self .., rfl⟩
    · obtain ⟨h0, c', hc, hi⟩ := pointers_mem gz _ cs p h
      exact ⟨h0, c', List.mem_cons_of_mem _ hc, hi⟩

theorem head_mem {c : List Entry} (h : c ≠ []) : entryAt c 0 ∈ c :=
  entryAt_mem (List.length_pos_iff.2 h)

theorem head_le {c : List Entry} (hs : Ascending c) {e : Entry} (he : e ∈ c) : (entryAt c 0).id ≤ e.id := by
  obtain ⟨i, hi, rfl⟩ := exists_at he
  by_cases h : i = 0
  · subst h; exact Nat.le_refl _
  · exact Nat.le_of_lt (asc_at hs (by omega) hi)

theorem asc_append {a b : List Entry} : Ascending (a ++ b) ↔
    Ascending a ∧ Ascending b ∧ ∀ x, x ∈ a → ∀ y, y ∈ b → x.id < y.id := by
  simp only [Ascending, List.pairwise_append]

theorem pointers_asc (gz : List Nat → List Nat) : ∀ (off : Nat) (cs : List (List Entry)), (∀ c, c ∈ cs → c ≠ []) →
    Ascending cs.flatten → Ascending (pointers gz off cs)
  | _, [], _, _ => List.Pairwise.nil
  | off, c :: cs, hn, hs => by
    rw [List.flatten_cons, asc_append] at hs
    refine List.pairwise_cons.2 ⟨?_, pointers_asc gz _ cs (fun x hx => hn x (List.mem_cons_of_mem _ hx)) hs.2.1⟩
    intro p hp
    obtain ⟨_, c', hc, hi⟩ := pointers_mem gz _ cs p hp
    have hc' : c' ≠ [] := hn c' (List.mem_cons_of_mem _ hc)
    rw [hi]
    exact hs.2.2 _ (head_mem (hn c (List.mem_cons_self ..))) _
      (List.mem_flatten.2 ⟨c', hc, head_mem hc'⟩)

/-- The bytes of the chunk `c` are at the offset of its pointer, and the choice of the leaf is correct: the last pointer
with `id ≤ q` selects the chunk that has the last entry with `id ≤ q`. If no pointer has `id ≤ q`, no entry of a leaf has. -/
theorem pointer_choice (gz : List Nat → List Nat) (q : Nat) (post : List Nat) :
    ∀ (cs : List (List Entry)) (pre : List Nat), (∀ c, c ∈ cs → c ≠ []) → Ascending cs.flatten →
      match lastLe (pointers gz pre.length cs) q with
      | none => ∀ x, x ∈ cs.flatten → q < x.id
      | some p => p.run = 0 ∧ ∃ c, c ∈ cs ∧
          slice (pre ++ leafBytes gz cs ++ post) p.off p.len = compress gz c ∧
          lastLe cs.flatten q = lastLe c q ∧ (lastLe c q).isSome
  | [], _, _, _ => by simp [pointers, lastLe]
  | c :: cs, pre, hn, hs => by
    have hne := hn c (List.mem_cons_self ..)
    have hs0 := hs
    rw [List.flatten_cons, asc_append] at hs
    have hh := head_mem hne
    have ih := pointer_choice gz q post cs (pre ++ compress gz c)
      (fun x hx => hn x (List.mem_cons_of_mem _ hx)) hs.2.1
    have hlen : (pre ++ compress gz c).length = pre.length + (compress gz c).length := by simp
    rw [hlen] at ih
    have hpt : pointers gz pre.length (c :: cs) =
        [(⟨(entryAt c 0).id, pre.length, (compress gz c).length, 0⟩ : Entry)] ++
          pointers gz (pre.length + (compress gz c).length) cs := rfl
    have hb : pre ++ leafBytes gz (c :: cs) ++ post = pre ++ compress gz c ++ leafBytes gz cs ++ post := by
      simp [leafBytes, List.append_assoc]
    rw [hpt, lastLe_append, hb, List.flatten_cons]
    cases hl : lastLe (pointers gz (pre.length + (compress gz c).length) cs) q with
    | some p =>
      rw [hl] at ih
      obtain ⟨h0, c', hc', hsl, hlast, hsome⟩ := ih
      simp only [Option.some_or]
      refine ⟨h0, c', List.mem_cons_of_mem _ hc', hsl, ?_, hsome⟩
      rw [lastLe_append, hlast]
      cases hx : lastLe c' q with
      | none => simp [hx] at hsome
      | some y => rfl
    | none =>
      rw [hl] at ih
      simp only [Option.none_or]
      have hrest : lastLe cs.flatten q = none := lastLe_none ih
      by_cases hq : (entryAt c 0).id ≤ q
      · have : lastLe [(⟨(entryAt c 0).id, pre.length, (compress gz c).length, 0⟩ : Entry)] q =
            some ⟨(entryAt c 0).id, pre.length, (compress gz c).length, 0⟩ := by
          simp [lastLe, hq]
        rw [this]
        refine ⟨rfl, c, List.mem_cons_self .., ?_, ?_, ?_⟩
        · simp [slice, List.append_assoc]
        · rw [lastLe_append, hrest]; rfl
        · have hf : entryAt c 0 ∈ c.filter (fun e => e.id ≤ q) := List.mem_filter.2 ⟨hh, by simpa using hq⟩
          cases hg : lastLe c q with
          | some _ => rfl
          | none =>
            simp only [lastLe, List.getLast?_eq_none_iff] at hg
            rw [hg] at hf
            cases hf
      · have : lastLe [(⟨(entryAt c 0).id, pre.length, (compress gz c).length, 0⟩ : Entry)] q = none := by
          simp [lastLe, hq]
        rw [this]
        intro x hx
        rcases List.mem_append.1 hx with hx | hx
        · have := head_le hs.1 hx
          omega
        · have := hs.2.2 _ hh _ hx
          omega

/-! ## 5. `getZxyAttempt`: root, then leaf, then tile -/

/-- The fields of the header that the reader uses. -/
structure Header where
  rootOff : Nat
  rootLen : Nat
  leafOff : Nat
  dataOff : Nat
  deriving DecidableEq, Repr

/-- `getDirectory` without its test for an empty directory. -/
def readDir (gunzip : List Nat → List Nat) (file : List Nat) (o l : Nat) : Option (List Entry) :=
  deserializeIndex (gunzip (slice file o l))

/-- The `for (depth …)` loop, from the directory that it has. The outer `none` is a `throw`; `some none` is `undefined`.
The inner test is the `directory.length === 0` of `getDirectory`. -/
def walk (gunzip : List Nat → List Nat) (file : List Nat) (hd : Header) (q : Nat) : Nat → List Entry → Option (Option (List Nat))
  | 0, dir =>
    match findTile dir q with
    | none => some none
    | some e => if 0 < e.run then some (some (slice file (hd.dataOff + e.off) e.len)) else none
  | d + 1, dir =>
    match findTile dir q with
    | none => some none
    | some e =>
      if 0 < e.run then some (some (slice file (hd.dataOff + e.off) e.len))
      else
        match readDir gunzip file (hd.leafOff + e.off) e.len with
        | none => none
        | some dir' => if dir' = [] then none else walk gunzip file hd q d dir'

/-- `getZxy`. The library has `depth` 0..3, so the root and 3 more levels. The root has no test for an empty directory,
because the library puts it in its cache when it reads the header. -/
def getZxy (gunzip : List Nat → List Nat) (file : List Nat) (hd : Header) (q : Nat) : Option (Option (List Nat)) :=
  match readDir gunzip file hd.rootOff hd.rootLen with
  | none => none
  | some dir => walk gunzip file hd q 3 dir

/-- What the reader must return for the answer of a directory. -/
def tileBytes (file : List Nat) (hd : Header) (r : Option Entry) : Option (List Nat) :=
  r.map fun e => slice file (hd.dataOff + e.off) e.len

/-- A directory of tile entries only: one level. -/
theorem walk_tiles {gunzip : List Nat → List Nat} {file : List Nat} {hd : Header} {q : Nat} {dir : List Entry}
    (hs : Ascending dir) (hr : ∀ e, e ∈ dir → 0 < e.run) (d : Nat) :
    walk gunzip file hd q d dir = some (tileBytes file hd (spec dir q)) := by
  have hrun : ∀ e, spec dir q = some e → 0 < e.run := by
    intro e he
    simp only [spec] at he
    cases hl : lastLe dir q with
    | none => simp [hl] at he
    | some x =>
      rw [hl] at he
      simp only [Option.bind_some, answer] at he
      have hx := hr x (lastLe_mem hl).1
      split at he
      · omega
      · split at he
        · cases he; exact hx
        · cases he
  cases d <;>
  · simp only [walk, findTile_spec hs]
    cases h : spec dir q with
    | none => rfl
    | some e => simp [hrun e h, tileBytes]

theorem slice_after (a b : List Nat) (o l : Nat) : slice (a ++ b) (a.length + o) l = slice b o l := by
  have h : (a ++ b).drop (a.length + o) = b.drop o := by
    induction a with
    | nil => simp
    | cons x xs ih =>
      rw [List.cons_append, List.length_cons, show xs.length + 1 + o = (xs.length + o) + 1 by omega, List.drop_succ_cons]
      exact ih
  simp only [slice, h]

theorem walk_succ (gunzip : List Nat → List Nat) (file : List Nat) (hd : Header) (q d : Nat) (dir : List Entry) :
    walk gunzip file hd q (d + 1) dir =
      match findTile dir q with
      | none => some none
      | some e =>
        if 0 < e.run then some (some (slice file (hd.dataOff + e.off) e.len))
        else
          match readDir gunzip file (hd.leafOff + e.off) e.len with
          | none => none
          | some dir' => if dir' = [] then none else walk gunzip file hd q d dir' := rfl

theorem asc_of_mem {cs : List (List Entry)} {c : List Entry} (hc : c ∈ cs) (h : Ascending cs.flatten) : Ascending c :=
  List.Pairwise.sublist (List.sublist_flatten_of_mem hc) h

/-- **Two levels.** Root with low tile entries and then leaf pointers, leaves with the other entries. This is the answer of
the single directory `low ++ high`, for each `q`. It includes each edge case: a run of a low entry that crosses the first leaf
id, `q` below the first pointer, a gap at a leaf boundary, `q` above all entries, no low entries. -/
theorem read_two_level {gz gunzip : List Nat → List Nat} (hgz : ∀ x, gunzip (gz x) = x)
    {low : List Entry} {cs : List (List Entry)} (hne : ∀ c, c ∈ cs → c ≠ [])
    (hs : Ascending (low ++ cs.flatten)) (hr : ∀ e, e ∈ low ++ cs.flatten → 0 < e.run)
    (hfc : ∀ c, c ∈ cs → Fits c)
    {file A post : List Nat} {hd : Header} (hfile : file = A ++ (leafBytes gz cs ++ post)) (hleaf : hd.leafOff = A.length)
    (q : Nat) :
    walk gunzip file hd q 3 (low ++ pointers gz 0 cs) = some (tileBytes file hd (spec (low ++ cs.flatten) q)) := by
  have hparts := asc_append.1 hs
  have hasc : Ascending (low ++ pointers gz 0 cs) := by
    refine asc_append.2 ⟨hparts.1, pointers_asc gz 0 cs hne hparts.2.1, ?_⟩
    intro x hx p hp
    obtain ⟨_, c, hc, hi⟩ := pointers_mem gz 0 cs p hp
    rw [hi]
    exact hparts.2.2 x hx _ (List.mem_flatten.2 ⟨c, hc, head_mem (hne c hc)⟩)
  have hch := pointer_choice gz q post cs [] hne hparts.2.1
  simp only [List.length_nil, List.nil_append] at hch
  have hlow : ∀ e, e ∈ low → 0 < e.run := fun e he => hr e (List.mem_append_left _ he)
  have hhi : ∀ e, e ∈ cs.flatten → 0 < e.run := fun e he => hr e (List.mem_append_right _ he)
  rw [show (3 : Nat) = 2 + 1 from rfl, walk_succ, findTile_spec hasc]
  simp only [spec, lastLe_append]
  cases hl : lastLe (pointers gz 0 cs) q with
  | none =>
    rw [hl] at hch
    rw [lastLe_none hch]
    simp only [Option.none_or]
    cases hll : lastLe low q with
    | none => rfl
    | some e =>
      have he := hlow e (lastLe_mem hll).1
      have hne0 : ¬ e.run = 0 := by omega
      simp only [Option.bind_some, answer, hne0, if_false]
      by_cases hin : q - e.id < e.run
      · simp [hin, he, tileBytes]
      · simp [hin, tileBytes]
  | some p =>
    rw [hl] at hch
    obtain ⟨h0, c, hc, hsl, hlast, hsome⟩ := hch
    have hc0 : Ascending c := asc_of_mem hc hparts.2.1
    have hcr : ∀ e, e ∈ c → 0 < e.run := fun e he => hhi e (List.mem_flatten.2 ⟨c, hc, he⟩)
    have hread : readDir gunzip file (hd.leafOff + p.off) p.len = some c := by
      rw [readDir, hleaf, hfile, slice_after, hsl, compress, hgz]
      exact deserialize_serialize hc0 (hfc c hc)
    have hcne := hne c hc
    cases hx : lastLe c q with
    | none => simp [hx] at hsome
    | some y =>
      rw [hx] at hlast
      simp only [Option.some_or, Option.bind_some, hlast]
      have hans : answer p q = some p := by simp [answer, h0]
      have hpos : ¬ 0 < p.run := by omega
      rw [hans]
      simp only [hpos, if_false, hread, hcne]
      rw [walk_tiles hc0 hcr]
      simp only [spec, hx, Option.bind_some, answer]

/-! ## 6. The layout and the whole archive -/

/-- The part of `layoutTiles` before the merge. `ts` is the sorted list of ids with their bytes. The result has the newest tile
first, as `build` of `Directory.lean` wants. -/
def placeAll : Store → List Tile → List (Nat × List Nat) → Store × List Tile
  | s, acc, [] => (s, acc)
  | s, acc, (id, d) :: r =>
    let s' := put s d
    placeAll s' (⟨id, (s'.seen.lookup d).getD 0, d.length⟩ :: acc) r

/-- `writePmtiles`: header, root, metadata, leaves, tile data. The header bytes and metadata bytes are given. `none` is the `throw`
of `buildDirectories`. -/
def writeArchive (gz : List Nat → List Nat) (budget first : Nat) (hdr mdata : List Nat) (ts : List (Nat × List Nat)) :
    Option (List Nat × Header) :=
  let placed := placeAll ⟨[], []⟩ [] ts
  match buildDirectories gz budget first (build placed.2).reverse with
  | none => none
  | some (root, leaves) =>
    let leafOff := hdr.length + root.length + mdata.length
    some (hdr ++ root ++ mdata ++ leaves ++ placed.1.data,
      ⟨hdr.length, root.length, leafOff, leafOff + leaves.length⟩)

theorem put_lookup_stable {s : Store} {x : List Nat} {o : Nat} (d : List Nat) (h : s.seen.lookup x = some o) :
    (put s d).seen.lookup x = some o := by
  unfold put
  cases hl : s.seen.lookup d with
  | some _ => exact h
  | none =>
    simp only [List.lookup_cons]
    by_cases hx : x == d
    · have : x = d := by simpa using hx
      subst this
      rw [hl] at h
      cases h
    · simp only [hx]; exact h

/-- The relation of the tile list and a map from id to bytes. -/
def Rel (s : Store) (l : List Tile) (f : Nat → Option (List Nat)) : Prop :=
  ∀ q, match f q with
    | none => direct l q = none
    | some d => ∃ o, direct l q = some (o, d.length) ∧ s.seen.lookup d = some o

/-- Each placed tile has a place in the store. -/
def Placed (s : Store) (l : List Tile) : Prop :=
  ∀ t, t ∈ l → ∃ d, t.len = d.length ∧ s.seen.lookup d = some t.off

theorem Rel.put {s : Store} {l : List Tile} {f : Nat → Option (List Nat)} (h : Rel s l f) (d : List Nat) : Rel (put s d) l f := by
  intro q
  have := h q
  cases hf : f q with
  | none => rw [hf] at this; exact this
  | some x =>
    rw [hf] at this
    obtain ⟨o, h1, h2⟩ := this
    exact ⟨o, h1, put_lookup_stable d h2⟩

theorem place_spec : ∀ (ts : List (Nat × List Nat)) (s : Store) (acc : List Tile) (f : Nat → Option (List Nat)),
    ts.Pairwise (fun a b => a.1 < b.1) → (∀ x, x ∈ ts → f x.1 = none) → Good s → Rel s acc f → Placed s acc →
    let R := placeAll s acc ts
    Good R.1 ∧ Rel R.1 R.2 (fun q => (ts.lookup q).or (f q)) ∧ Placed R.1 R.2
  | [], s, acc, f, _, _, hg, hr, hp => by
    simp only [placeAll]
    refine ⟨hg, ?_, hp⟩
    simpa [Rel] using hr
  | (id, d) :: r, s, acc, f, hs, hf, hg, hrel, hp => by
    simp only [placeAll]
    have hsome : ((Histmap.Directory.put s d).seen.lookup d).isSome := put_lookup_self s d
    obtain ⟨o, ho⟩ := Option.isSome_iff_exists.1 hsome
    rw [ho]
    simp only [Option.getD_some]
    have hsp := List.pairwise_cons.1 hs
    let f' : Nat → Option (List Nat) := fun q => if q = id then some d else f q
    have hfid : f id = none := hf (id, d) (List.mem_cons_self ..)
    have hrel' : Rel (Histmap.Directory.put s d) (⟨id, o, d.length⟩ :: acc) f' := by
      intro q
      by_cases hq : q = id
      · subst hq
        simp only [f', if_true]
        exact ⟨o, by simp [direct], ho⟩
      · have hne : id ≠ q := fun h => hq h.symm
        have := hrel.put d q
        simp only [f', hq, if_false]
        cases hx : f q with
        | none => rw [hx] at this; simpa [direct, hne] using this
        | some y =>
          rw [hx] at this
          simpa [direct, hne] using this
    have hp' : Placed (Histmap.Directory.put s d) (⟨id, o, d.length⟩ :: acc) := by
      intro t ht
      rcases List.mem_cons.1 ht with rfl | ht
      · exact ⟨d, rfl, ho⟩
      · obtain ⟨x, h1, h2⟩ := hp t ht
        exact ⟨x, h1, put_lookup_stable d h2⟩
    have hfr : ∀ x, x ∈ r → f' x.1 = none := by
      intro x hx
      have hlt := hsp.1 x hx
      have hxne : x.1 ≠ id := by simp only at hlt; omega
      simp only [f', hxne, if_false]
      exact hf x (List.mem_cons_of_mem _ hx)
    have ih := place_spec r _ _ f' hsp.2 hfr (hg.put d) hrel' hp'
    simp only at ih
    refine ⟨ih.1, ?_, ih.2.2⟩
    have hfun : (fun q => (((id, d) :: r).lookup q).or (f q)) = (fun q => (r.lookup q).or (f' q)) := by
      funext q
      by_cases hq : q = id
      · subst hq
        have hnone : r.lookup q = none := by
          have : ∀ (r : List (Nat × List Nat)), (∀ x, x ∈ r → q < x.1) → r.lookup q = none := by
            intro r
            induction r with
            | nil => intro _; rfl
            | cons y ys ih =>
              obtain ⟨k, v⟩ := y
              intro hy
              have hlt : q < k := hy (k, v) (List.mem_cons_self ..)
              have hbne : (q == k) = false := by simp; omega
              simp only [List.lookup_cons, hbne]
              exact ih (fun x hx => hy x (List.mem_cons_of_mem _ hx))
          exact this r hsp.1
        simp [f', hnone]
      · have hbne : (q == id) = false := by simpa using hq
        simp [f', List.lookup_cons, hbne, hq]
    rw [hfun]
    exact ih.2.1

theorem placeAll_ids : ∀ (ts : List (Nat × List Nat)) (s : Store) (acc : List Tile),
    (placeAll s acc ts).2.map (·.id) = (ts.map (·.1)).reverse ++ acc.map (·.id)
  | [], _, _ => by simp [placeAll]
  | (id, d) :: r, s, acc => by
    simp only [placeAll]
    rw [placeAll_ids r]
    simp

/-- The facts on a merged directory that the two-level proof uses. -/
theorem build_props : ∀ ts : List Tile, ts.Pairwise (fun a b => b.id < a.id) →
    (build ts).Pairwise (fun a b => b.id + b.run ≤ a.id) ∧
    ∀ e, e ∈ build ts → 0 < e.run ∧ ∃ t, t ∈ ts ∧ e.id + e.run = t.id + 1 ∧ e.off = t.off ∧ e.len = t.len
  | [], _ => by simp [build]
  | t :: ts, hp => by
    have hrest := List.pairwise_cons.1 hp
    obtain ⟨ih1, ih2⟩ := build_props ts hrest.2
    simp only [build]
    cases hb : build ts with
    | nil =>
      simp only [add, List.pairwise_cons, List.not_mem_nil, false_imp_iff, implies_true, List.Pairwise.nil, and_self, List.mem_singleton, true_and, forall_eq]
      exact ⟨by omega, t, List.mem_cons_self .., rfl, rfl, rfl⟩
    | cons e r =>
      rw [hb] at ih1 ih2
      simp only [add]
      split
      · rename_i hm
        obtain ⟨hoff, hlen, hend⟩ := hm
        have hp1 := List.pairwise_cons.1 ih1
        refine ⟨List.pairwise_cons.2 ⟨fun x hx => hp1.1 x hx, hp1.2⟩, ?_⟩
        intro x hx
        rcases List.mem_cons.1 hx with rfl | hx
        · exact ⟨by simp, t, List.mem_cons_self .., by simp only; omega, hoff, hlen⟩
        · obtain ⟨h1, y, hy, h2⟩ := ih2 x (List.mem_cons_of_mem _ hx)
          exact ⟨h1, y, List.mem_cons_of_mem _ hy, h2⟩
      · refine ⟨List.pairwise_cons.2 ⟨?_, ih1⟩, ?_⟩
        · intro x hx
          obtain ⟨_, y, hy, h2, _⟩ := ih2 x hx
          have := hrest.1 y hy
          simp only
          omega
        · intro x hx
          rcases List.mem_cons.1 hx with rfl | hx
          · exact ⟨by simp, t, List.mem_cons_self .., rfl, rfl, rfl⟩
          · obtain ⟨h1, y, hy, h2⟩ := ih2 x hx
            exact ⟨h1, y, List.mem_cons_of_mem _ hy, h2⟩

/-- **`entries.slice(low.length)` is correct when the ids are sorted:** `low` and `high` together are all entries. -/
theorem filter_drop {E : List Entry} (first : Nat) (hs : Ascending E) :
    let low := E.filter (fun e => e.id < first)
    low ++ E.drop low.length = E := by
  induction E with
  | nil => rfl
  | cons e r ih =>
    have hp := List.pairwise_cons.1 hs
    have ih := ih hp.2
    simp only at ih ⊢
    by_cases he : e.id < first
    · simp only [List.filter_cons, he, decide_true, if_true, List.length_cons, List.drop_succ_cons, List.cons_append, ih]
    · have hnone : r.filter (fun e => e.id < first) = [] := by
        apply List.filter_eq_nil_iff.2
        intro x hx
        have := hp.1 x hx
        simp; omega
      simp [he, hnone]

theorem pointers_bound (gz : List Nat → List Nat) : ∀ (off : Nat) (cs : List (List Entry)) (p : Entry), p ∈ pointers gz off cs →
    p.off + p.len ≤ off + (leafBytes gz cs).length
  | _, [], _, h => by cases h
  | off, c :: cs, p, h => by
    simp only [pointers, List.mem_cons] at h
    simp only [leafBytes, List.flatMap_cons, List.length_append] at *
    rcases h with rfl | h
    · simp only; omega
    · have := pointers_bound gz _ cs p h
      simp only [leafBytes] at this
      omega

theorem pointers_length (gz : List Nat → List Nat) : ∀ (off : Nat) (cs : List (List Entry)), (∀ c, c ∈ cs → c ≠ []) →
    (pointers gz off cs).length ≤ cs.flatten.length
  | _, [], _ => by simp [pointers]
  | off, c :: cs, hn => by
    have ih := pointers_length gz (off + (compress gz c).length) cs (fun x hx => hn x (List.mem_cons_of_mem _ hx))
    have : 0 < c.length := List.length_pos_iff.2 (hn c (List.mem_cons_self ..))
    simp only [pointers, List.length_cons, List.flatten_cons, List.length_append]
    omega

theorem good_bound {s : Store} (hg : Good s) {l : List Tile} (hp : Placed s l) {t : Tile} (ht : t ∈ l) :
    t.off + t.len ≤ s.data.length := by
  obtain ⟨d, h1, h2⟩ := hp t ht
  rw [h1]
  exact (hg d t.off h2).1

/-- **The end-to-end result.** `ts` is the sorted input of `layoutTiles`, with strictly increasing ids. If `writePmtiles` does not throw,
`getZxy` returns the bytes of the tile for each id that has a tile, and `undefined` for every other id. It never throws.
The limits are: ids, the number of tiles, and the file size below `2^53`. `gunzip` undoes `gz`. -/
theorem archive_correct {gz gunzip : List Nat → List Nat} (hgz : ∀ x, gunzip (gz x) = x)
    {budget first : Nat} {hdr mdata : List Nat} {ts : List (Nat × List Nat)}
    (hts : ts.Pairwise (fun a b => a.1 < b.1))
    (hid : ∀ x, x ∈ ts → x.1 + 1 < Lim) (hcount : ts.length < Lim)
    {file : List Nat} {hd : Header} (hw : writeArchive gz budget first hdr mdata ts = some (file, hd))
    (hsize : file.length + 1 < Lim) (q : Nat) :
    getZxy gunzip file hd q = some (ts.lookup q) := by
  simp only [writeArchive] at hw
  generalize hpl : placeAll ⟨[], []⟩ [] ts = placed at hw
  have hplace := place_spec ts ⟨[], []⟩ [] (fun _ => none) hts (fun _ _ => rfl)
    (by intro d o h; simp at h) (by intro q; rfl) (by intro t ht; cases ht)
  simp only [hpl] at hplace
  obtain ⟨hgood, hrel, hplaced⟩ := hplace
  have hids : placed.2.map (·.id) = (ts.map (·.1)).reverse := by
    have := placeAll_ids ts ⟨[], []⟩ []
    rw [hpl] at this
    simpa using this
  have hpair : placed.2.Pairwise (fun a b => b.id < a.id) := by
    have h1 : (placed.2.map (·.id)).Pairwise (fun a b => b < a) := by
      rw [hids, List.pairwise_reverse, List.pairwise_map]
      exact hts
    exact List.pairwise_map.1 h1
  have hmemt : ∀ t, t ∈ placed.2 → t.id + 1 < Lim := by
    intro t ht
    have h1 : t.id ∈ placed.2.map (·.id) := List.mem_map.2 ⟨t, ht, rfl⟩
    rw [hids, List.mem_reverse] at h1
    obtain ⟨x, hx, hxe⟩ := List.mem_map.1 h1
    have := hid x hx
    omega
  obtain ⟨hb1, hb2⟩ := build_props placed.2 hpair
  generalize hE : (build placed.2).reverse = E at hw
  have hEmem : ∀ e, e ∈ E → e ∈ build placed.2 := by
    intro e he; rw [← hE] at he; exact List.mem_reverse.1 he
  have hEasc : Ascending E := by
    rw [← hE]
    refine List.pairwise_reverse.2 ?_
    refine List.Pairwise.imp_of_mem ?_ hb1
    intro a b _ hb hab
    have := (hb2 b hb).1
    omega
  have hEr : ∀ e, e ∈ E → 0 < e.run := fun e he => (hb2 e (hEmem e he)).1
  have hElen : E.length ≤ ts.length := by
    have h1 : placed.2.length = ts.length := by
      have := congrArg List.length hids
      simpa using this
    rw [← hE, List.length_reverse, ← h1]
    exact build_length_le _
  cases hbd : buildDirectories gz budget first E with
  | none => rw [hbd] at hw; cases hw
  | some rl =>
    obtain ⟨root, leaves⟩ := rl
    rw [hbd] at hw
    simp only [Option.some.injEq, Prod.mk.injEq] at hw
    obtain ⟨hf, hh⟩ := hw
    have hfl : file.length = hdr.length + root.length + mdata.length + leaves.length + placed.1.data.length := by
      rw [← hf]; simp only [List.length_append]
    have hdataSlice : ∀ o l, slice file (hd.dataOff + o) l = slice placed.1.data o l := by
      intro o l
      have h1 : hd.dataOff = (hdr ++ root ++ mdata ++ leaves).length := by
        rw [← hh]; simp only [List.length_append]
      rw [h1, ← hf, slice_after]
    have hrootSlice : slice file hd.rootOff hd.rootLen = root := by
      rw [← hh, ← hf]
      simp [slice, List.append_assoc]
    -- the numbers of the tile entries are safe
    have hEfit : ∀ e, e ∈ E → e.id < Lim ∧ e.run < Lim ∧ e.len < Lim ∧ e.off + 1 < Lim := by
      intro e he
      obtain ⟨h0, t, ht, h1, h2, h3⟩ := hb2 e (hEmem e he)
      have h4 := hmemt t ht
      have h5 := good_bound hgood hplaced ht
      refine ⟨by omega, by omega, by omega, by omega⟩
    have hEf : Fits E := ⟨by omega, hEfit⟩
    -- the final answer in the terms of the input
    have hanswer : tileBytes file hd (spec E q) = ts.lookup q := by
      have h1 := findTile_eq_lookup hEasc hEr q
      rw [findTile_spec hEasc, ← hE, List.reverse_reverse, lookup_build _ hpair, hE] at h1
      have hr := hrel q
      simp only [Option.or_none] at hr
      unfold tileBytes
      cases hs : spec E q with
      | none =>
        rw [hs] at h1
        cases hl : ts.lookup q with
        | none => rfl
        | some d =>
          rw [hl] at hr
          obtain ⟨o, h2, _⟩ := hr
          rw [h2] at h1
          cases h1
      | some e =>
        rw [hs] at h1
        cases hl : ts.lookup q with
        | none =>
          rw [hl] at hr
          rw [hr] at h1
          cases h1
        | some d =>
          rw [hl] at hr
          obtain ⟨o, h2, h3⟩ := hr
          rw [h2] at h1
          simp only [Option.map_some, Option.some.injEq, Prod.mk.injEq] at h1
          simp only [Option.map_some, Option.some.injEq]
          rw [hdataSlice, h1.1, h1.2]
          exact (hgood d o h3).2
    rw [← hanswer]
    simp only [buildDirectories] at hbd
    split at hbd
    · -- one directory
      simp only [Option.some.injEq, Prod.mk.injEq] at hbd
      obtain ⟨h1, _⟩ := hbd
      have hdir : readDir gunzip file hd.rootOff hd.rootLen = some E := by
        rw [readDir, hrootSlice, ← h1, compress, hgz]
        exact deserialize_serialize hEasc hEf
      simp only [getZxy, hdir]
      exact walk_tiles hEasc hEr 3
    · -- root and leaves
      obtain ⟨p, hroot, hleaves, _⟩ := perLoop_some _ _ rfl hbd
      have hsplit := filter_drop first hEasc
      simp only at hsplit
      generalize hlow : E.filter (fun e => e.id < first) = low at hsplit hroot hleaves
      generalize hhigh : E.drop low.length = high at hsplit hroot hleaves
      have hflat : (chunks p high).flatten = high := chunks_flatten p _ high rfl
      have hcne := chunks_ne p _ high rfl
      generalize hcs : chunks p high = cs at hroot hleaves hflat hcne
      subst hflat
      have hEmemc : ∀ c, c ∈ cs → ∀ e, e ∈ c → e ∈ E := by
        intro c hc e he
        rw [← hsplit]
        exact List.mem_append_right _ (List.mem_flatten.2 ⟨c, hc, he⟩)
      have hfr : Fits (low ++ pointers gz 0 cs) := by
        constructor
        · have h1 := pointers_length gz 0 cs hcne
          have h2 := congrArg List.length hsplit
          simp only [List.length_append] at h1 h2 ⊢
          omega
        · intro e he
          rcases List.mem_append.1 he with he | he
          · exact hEfit e (by rw [← hsplit]; exact List.mem_append_left _ he)
          · obtain ⟨h0, c, hc, hi⟩ := pointers_mem gz 0 cs e he
            have h1 := hEfit _ (hEmemc c hc _ (head_mem (hcne c hc)))
            have h2 := pointers_bound gz 0 cs e he
            rw [← hleaves] at h2
            refine ⟨by omega, by omega, by omega, by omega⟩
      have hfc : ∀ c, c ∈ cs → Fits c := by
        intro c hc
        constructor
        · have h1 : c.length ≤ cs.flatten.length :=
            (List.sublist_flatten_of_mem hc).length_le
          have h2 := congrArg List.length hsplit
          simp only [List.length_append] at h2
          omega
        · exact fun e he => hEfit e (hEmemc c hc e he)
      have hdir : readDir gunzip file hd.rootOff hd.rootLen = some (low ++ pointers gz 0 cs) := by
        rw [readDir, hrootSlice, hroot, compress, hgz]
        apply deserialize_serialize _ hfr
        have h := asc_append.1 (hsplit ▸ hEasc)
        refine asc_append.2 ⟨h.1, pointers_asc gz 0 cs hcne h.2.1, ?_⟩
        intro x hx y hy
        obtain ⟨_, c, hc, hi⟩ := pointers_mem gz 0 cs y hy
        rw [hi]
        exact h.2.2 x hx _ (List.mem_flatten.2 ⟨c, hc, head_mem (hcne c hc)⟩)
      simp only [getZxy, hdir]
      have hfile2 : file = (hdr ++ root ++ mdata) ++ (leafBytes gz cs ++ placed.1.data) := by
        rw [← hf, hleaves]; simp [List.append_assoc]
      have hleafoff : hd.leafOff = (hdr ++ root ++ mdata).length := by
        rw [← hh]; simp only [List.length_append]
      have := read_two_level hgz hcne (hsplit ▸ hEasc) (hsplit ▸ hEr) hfc hfile2 hleafoff q
      rw [hsplit] at this
      exact this

/-! ## 7. What the writer assumes -/

/-- **The sort gives strictly increasing ids if the ids are injective.** `sorted` is a permutation of the input with `≤` order. -/
theorem sort_strict {raw sorted : List (Nat × List Nat)} (hp : sorted.Perm raw) (hn : (raw.map (·.1)).Nodup)
    (hs : sorted.Pairwise (fun a b => a.1 ≤ b.1)) : sorted.Pairwise (fun a b => a.1 < b.1) := by
  have h1 : (sorted.map (·.1)).Nodup := (hp.map _).nodup_iff.2 hn
  have h2 : sorted.Pairwise (fun a b => a.1 ≠ b.1) := by
    simpa [List.Nodup, List.pairwise_map] using h1
  exact (hs.and h2).imp (fun h => by have := h.1; have := h.2; omega)

theorem lookup_iff : ∀ {ts : List (Nat × List Nat)}, ts.Pairwise (fun a b => a.1 < b.1) → ∀ q d,
    ts.lookup q = some d ↔ (q, d) ∈ ts
  | [], _, q, d => by simp
  | (i, x) :: r, hs, q, d => by
    have hp := List.pairwise_cons.1 hs
    have ih := lookup_iff hp.2 q d
    by_cases hq : q = i
    · subst hq
      have hnot : (q, d) ∉ r := fun hm => by
        have := hp.1 _ hm
        simp only at this
        omega
      simp only [List.lookup_cons, beq_self_eq_true, Option.some.injEq, List.mem_cons, Prod.mk.injEq, true_and, hnot, or_false]
      exact eq_comm
    · have hb : (q == i) = false := by simpa using hq
      simp [List.lookup_cons, hb, hq, ih]

/-- **From an unsorted input.** With injective ids, the sort of `layoutTiles` gives the condition of `archive_correct`,
so the archive returns exactly the tiles of the input. -/
theorem archive_correct_input {gz gunzip : List Nat → List Nat} (hgz : ∀ x, gunzip (gz x) = x)
    {budget first : Nat} {hdr mdata : List Nat} {raw sorted : List (Nat × List Nat)}
    (hp : sorted.Perm raw) (hn : (raw.map (·.1)).Nodup) (hs : sorted.Pairwise (fun a b => a.1 ≤ b.1))
    (hid : ∀ x, x ∈ raw → x.1 + 1 < Lim) (hcount : raw.length < Lim)
    {file : List Nat} {hd : Header} (hw : writeArchive gz budget first hdr mdata sorted = some (file, hd))
    (hsize : file.length + 1 < Lim) (q : Nat) (d : List Nat) :
    getZxy gunzip file hd q = some (some d) ↔ (q, d) ∈ raw := by
  have hst := sort_strict hp hn hs
  rw [archive_correct hgz hst (fun x hx => hid x (hp.mem_iff.1 hx)) (by rw [hp.length_eq]; exact hcount) hw hsize q]
  rw [Option.some.injEq, lookup_iff hst, hp.mem_iff]

/-- **The root obeys its budget.** The writer gives a root only if it fits. This is why the first read of 16 KB of the library
has all of the root: the writer sets `budget = 16384 - 127 - metadata bytes`. -/
theorem root_within_budget {gz : List Nat → List Nat} {budget first : Nat} {E : List Entry} {r l : List Nat}
    (h : buildDirectories gz budget first E = some (r, l)) : r.length ≤ budget := by
  simp only [buildDirectories] at h
  split at h
  · rename_i hb
    simp only [Option.some.injEq, Prod.mk.injEq] at h
    exact h.1 ▸ hb
  · obtain ⟨_, _, _, hb⟩ := perLoop_some _ _ rfl h
    exact hb

/-! ## 8. Examples of the edge cases. The general proof is `read_two_level`. -/

/-- A run that starts below `firstLeafId` (here 21) and crosses it stays one low entry in the root, before the first pointer. An id of
the run above 21 finds it there, with no leaf read. -/
theorem crossing_run_found :
    findTile [⟨19, 0, 3, 4⟩, ⟨30, 0, 9, 0⟩] 22 = some ⟨19, 0, 3, 4⟩ := by
  simp [findTile, findFrom, entryAt, afterLoop, answer]

/-- An id after the crossing run and before the first pointer has no tile. -/
theorem gap_before_first_pointer : findTile [⟨19, 0, 3, 4⟩, ⟨30, 0, 9, 0⟩] 25 = none := by
  simp [findTile, findFrom, entryAt, afterLoop, answer]

/-- An id below the first pointer, with no low entries, has no tile. -/
theorem below_first_pointer : findTile [⟨30, 0, 9, 0⟩] 3 = none := by
  simp [findTile, findFrom, entryAt, afterLoop]

/-- An id in the gap at a leaf boundary goes to the previous leaf, which says none. -/
theorem gap_at_leaf_boundary :
    findTile [⟨30, 0, 9, 0⟩, ⟨50, 9, 9, 0⟩] 45 = some ⟨30, 0, 9, 0⟩ ∧ findTile [⟨30, 7, 2, 1⟩, ⟨40, 9, 2, 1⟩] 45 = none := by
  constructor <;> simp [findTile, findFrom, entryAt, afterLoop, answer]

/-! ## 9. Counterexamples and limits: each one is a limit of the writer or of the library -/

/-- **Injective ids are necessary.** Two entries with one id: the search finds the first and the last-entry rule finds the second. The
writer accepts this input with no error, and one tile is lost. See the test on the real code. -/
theorem duplicate_id_loses_tile :
    findTile [⟨5, 0, 1, 1⟩, ⟨5, 1, 1, 1⟩] 5 = some ⟨5, 0, 1, 1⟩ ∧
    spec [⟨5, 0, 1, 1⟩, ⟨5, 1, 1, 1⟩] 5 = some ⟨5, 1, 1, 1⟩ := by
  constructor
  · simp [findTile, findFrom, entryAt]
  · simp [spec, lastLe, answer]

/-- **`entries.slice(low.length)` needs sorted entries.** One entry is lost and one has two places. -/
theorem slice_needs_sorted :
    let E : List Entry := [⟨9, 0, 1, 1⟩, ⟨1, 1, 1, 1⟩]
    let low := E.filter (fun e => e.id < 5)
    low ++ E.drop low.length ≠ E := by decide

/-- **`runLength` 0 is not `lookup`.** At a gap above a pointer, `findTile` returns the pointer and `lookup` says none. So
`findTile_eq_lookup` is only for tile entries, and the root needs `read_two_level`. -/
theorem pointer_differs_from_lookup :
    findTile [⟨5, 0, 7, 0⟩] 9 = some ⟨5, 0, 7, 0⟩ ∧ lookup [⟨5, 0, 7, 0⟩] 9 = none := by
  constructor
  · simp [findTile, findFrom, entryAt, afterLoop, answer]
  · simp [lookup]

/-- A first leaf pointer has offset 0, so it gets the code 0 only if the tile entry before it ends at 0: an empty tile at
offset 0. In all other cases its code is 1. The other pointers follow a pointer. -/
theorem first_pointer_code (prevEnd len : Nat) :
    encodeOffsets (some prevEnd) [(0, len)] = [if prevEnd = 0 then 0 else 1] := by
  by_cases h : prevEnd = 0
  · simp [encodeOffsets, h]
  · simp [encodeOffsets, h]

/-- **The coincidence is harmless.** The code 0 after an empty tile at offset 0 reads back as offset 0. The general
result is `deserialize_serialize`: the rule looks at the value only, not at the kind of the entry. -/
theorem pointer_zero_harmless (t p : Entry) (h : t.off + t.len = p.off) :
    decodeOffsets none (offsetColumn [t, p]) [t.len, p.len] = [t.off, p.off] := by
  have hc : offsetColumn [t, p] = [t.off + 1, 0] := by
    simp [offsetColumn, encodeOffsets, h]
  rw [hc]
  simp [decodeOffsets, h]

/-- **Over `2^64` the reader of the library silently gives a wrong value:** the tenth byte keeps only its low bit. -/
theorem varint_over_2_64 : readVarint (encodeVarint (2 ^ 64)) = some (0, []) := by
  have h : encodeVarint (2 ^ 64) = [128, 128, 128, 128, 128, 128, 128, 128, 128, 2] := by
    rw [enc_ge (by decide), enc_ge (by decide), enc_ge (by decide), enc_ge (by decide), enc_ge (by decide),
      enc_ge (by decide), enc_ge (by decide), enc_ge (by decide), enc_ge (by decide), enc_lt (by decide)]
  rw [h]
  decide

/-- A JS number between `2^53` and `2^54`: an odd integer goes to the nearest multiple of 4. -/
def jsNumber (n : Nat) : Nat :=
  if n < 2 ^ 53 ∨ n % 2 = 0 then n else if n % 4 = 1 then n - 1 else n + 1

/-- **Over `2^53` the writer is wrong.** `e.offset + 1` rounds in JS, so the offset `2^53` reads back as `2^53 - 1`. The ids cannot
reach this (`tile_ids_safe`), and the file size must be 8 PB for an offset. This is why the limit in `Fits` is `2^53`. -/
theorem offset_over_2_53 : jsNumber (2 ^ 53 + 1) - 1 = 2 ^ 53 - 1 := by decide

/-- **The ids are safe.** At the largest zoom that `zxyToTileId` accepts (26), the largest id is below `2^53` by a margin, and it is above
`2^32`. The ids of zoom `z` are `(4^z - 1) / 3` to `(4^(z+1) - 1) / 3 - 1`. -/
theorem tile_ids_safe : ∀ z, z ≤ 26 → (4 ^ (z + 1) - 1) / 3 < Lim := by decide

end Histmap.Archive
