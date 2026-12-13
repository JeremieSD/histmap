/-!
# The PMTiles writer: its size tricks do not change the data

Model of `layoutTiles` and `serializeDirectory` in `web/scripts/borders/pmtiles-writer.mjs`.

The writer saves space in four ways:

1. Equal tile bytes are stored once (`dedupe_read_back`). The SHA-1 key is modelled by the bytes themselves,
   thus the proof supposes that SHA-1 has no collision in the archive.
2. Runs of one stored tile share one directory entry (`lookup_build`).
3. An offset that continues the previous entry is written as 0 (`decodeOffsets_encodeOffsets`).
4. Numbers are varints (`decodeVarint_encodeVarint`).

`lookup` follows `findTile` in the pmtiles library: the LAST entry whose id is `≤` the wanted id, then a test
that the id is inside the run. The library does the search as a binary search.
-/

set_option linter.deprecated false

namespace Histmap.Directory

/-- A tile after layout: its id and where its bytes are. -/
structure Tile where
  id : Nat
  off : Nat
  len : Nat
  deriving DecidableEq, Repr

/-- A directory entry. -/
structure Entry where
  id : Nat
  off : Nat
  len : Nat
  run : Nat
  deriving DecidableEq, Repr

/-- One step of `layoutTiles`. The list has the newest entry first. -/
def add (es : List Entry) (t : Tile) : List Entry :=
  match es with
  | e :: r =>
    if e.off = t.off ∧ e.len = t.len ∧ e.id + e.run = t.id
    then { e with run := e.run + 1 } :: r
    else ⟨t.id, t.off, t.len, 1⟩ :: e :: r
  | [] => [⟨t.id, t.off, t.len, 1⟩]

/-- The directory of `tiles`; the head of `tiles` is the tile with the largest id. -/
def build : List Tile → List Entry
  | [] => []
  | t :: ts => add (build ts) t

/-- `findTile`: the newest entry with `id ≤ q`, then the run test. -/
def lookup : List Entry → Nat → Option (Nat × Nat)
  | [], _ => none
  | e :: r, q =>
    if e.id ≤ q then (if q < e.id + e.run then some (e.off, e.len) else none) else lookup r q

/-- The tile with id `q`, read from the full list. This is the result that must not change. -/
def direct : List Tile → Nat → Option (Nat × Nat)
  | [], _ => none
  | t :: ts, q => if t.id = q then some (t.off, t.len) else direct ts q

theorem direct_none {ts : List Tile} {q : Nat} (h : ∀ t, t ∈ ts → t.id < q) : direct ts q = none := by
  induction ts with
  | nil => rfl
  | cons t ts ih =>
    have hne : t.id ≠ q := by
      have := h t (List.mem_cons_self ..)
      omega
    simp only [direct, hne, ↓reduceIte]
    exact ih fun x hx => h x (List.mem_cons_of_mem _ hx)

/-- The head entry of a directory ends just after the newest tile. -/
theorem build_head (t : Tile) (ts : List Tile) :
    ∃ e r, build (t :: ts) = e :: r ∧ e.id + e.run = t.id + 1 ∧ e.id ≤ t.id ∧ e.off = t.off ∧ e.len = t.len := by
  simp only [build]
  cases hb : build ts with
  | nil => exact ⟨⟨t.id, t.off, t.len, 1⟩, [], rfl, rfl, Nat.le_refl _, rfl, rfl⟩
  | cons e r =>
    simp only [add]
    split
    · rename_i h
      exact ⟨{ e with run := e.run + 1 }, r, rfl, by simp only; omega, by simp only; omega, h.1, h.2.1⟩
    · exact ⟨⟨t.id, t.off, t.len, 1⟩, e :: r, rfl, rfl, Nat.le_refl _, rfl, rfl⟩

/-- **Run merging does not change a lookup.** For strictly increasing tile ids, the merged directory gives the
same answer as the full list, for each id, also for ids that have no tile. -/
theorem lookup_build : ∀ (ts : List Tile), ts.Pairwise (fun a b => b.id < a.id) →
    ∀ q, lookup (build ts) q = direct ts q
  | [], _, _ => rfl
  | t :: ts, hp, q => by
    have hrest := List.pairwise_cons.1 hp
    have ih := lookup_build ts hrest.2 q
    have hnone : t.id < q → direct ts q = none :=
      fun h => direct_none fun x hx => Nat.lt_trans (hrest.1 x hx) h
    simp only [build, direct]
    cases hb : build ts with
    | nil =>
      rw [hb] at ih
      simp only [add, lookup]
      by_cases h1 : t.id = q
      · simp [h1]
      · simp only [h1, ↓reduceIte]
        by_cases h2 : t.id ≤ q
        · rw [if_pos h2, if_neg (by omega), hnone (by omega)]
        · rw [if_neg h2, ← ih]; rfl
    | cons e r =>
      rw [hb] at ih
      simp only [add]
      split
      · rename_i hm
        obtain ⟨hoff, hlen, hend⟩ := hm
        simp only [lookup]
        by_cases h1 : t.id = q
        · subst h1
          have he : e.id ≤ t.id := by omega
          simp [he, hoff, hlen]
          omega
        · simp only [h1, ↓reduceIte]
          rw [← ih]
          simp only [lookup]
          by_cases h2 : e.id ≤ q
          · rw [if_pos h2, if_pos h2]
            by_cases h3 : q < t.id
            · rw [if_pos (by omega), if_pos (by omega)]
            · rw [if_neg (by omega), if_neg (by omega)]
          · rw [if_neg h2, if_neg h2]
      · simp only [lookup]
        by_cases h1 : t.id = q
        · simp [h1]
        · simp only [h1, ↓reduceIte]
          by_cases h2 : t.id ≤ q
          · rw [if_pos h2, if_neg (by omega), hnone (by omega)]
          · rw [if_neg h2, ← ih]; rfl

/-- A directory never has more entries than tiles. -/
theorem build_length_le (ts : List Tile) : (build ts).length ≤ ts.length := by
  induction ts with
  | nil => simp [build]
  | cons t ts ih =>
    simp only [build, List.length_cons]
    cases hb : build ts with
    | nil => simp [add]
    | cons e r =>
      rw [hb] at ih
      simp only [add]
      split <;> simp_all <;> omega

/-! ## Equal bytes are stored once -/

/-- The state of the layout: the contents seen with their offsets, and the bytes stored. -/
structure Store where
  seen : List (List Nat × Nat)
  data : List Nat

/-- The bytes at `off`, with the length of `d`. -/
def slice (data : List Nat) (off len : Nat) : List Nat := (data.drop off).take len

/-- Stores `d`, unless the same bytes are there. -/
def put (s : Store) (d : List Nat) : Store :=
  match s.seen.lookup d with
  | some _ => s
  | none => ⟨(d, s.data.length) :: s.seen, s.data ++ d⟩

/-- Each offset that is seen reads back its bytes. -/
def Good (s : Store) : Prop :=
  ∀ d o, s.seen.lookup d = some o → o + d.length ≤ s.data.length ∧ slice s.data o d.length = d

theorem Good.put {s : Store} (h : Good s) (d : List Nat) : Good (put s d) := by
  unfold Histmap.Directory.put
  cases hl : s.seen.lookup d with
  | some _ => exact h
  | none =>
    intro x o hx
    simp only [List.lookup_cons] at hx
    by_cases hxd : x == d
    · have hxd' : x = d := by simpa using hxd
      subst hxd'
      simp only [BEq.rfl, Option.some.injEq] at hx
      subst hx
      simp [slice]
    · simp only [hxd] at hx
      obtain ⟨hle, hs⟩ := h x o hx
      refine ⟨by simp only [List.length_append]; omega, ?_⟩
      simp only [slice] at hs ⊢
      rw [List.drop_append_of_le_length (by omega), List.take_append_of_le_length (by
        simp only [List.length_drop]; omega)]
      exact hs

/-- The layout of all tile contents. -/
def layout (ds : List (List Nat)) : Store := ds.foldl put ⟨[], []⟩

theorem layout_good (ds : List (List Nat)) : Good (layout ds) := by
  have : ∀ (ds : List (List Nat)) (s : Store), Good s → Good (ds.foldl put s) := by
    intro ds
    induction ds with
    | nil => exact fun _ h => h
    | cons d ds ih => exact fun s h => ih _ (h.put d)
  exact this ds _ (by intro d o h; simp at h)

theorem put_lookup_isSome (s : Store) (d x : List Nat) (h : (s.seen.lookup x).isSome) :
    ((put s d).seen.lookup x).isSome := by
  unfold put
  cases hl : s.seen.lookup d with
  | some _ => exact h
  | none =>
    simp only [List.lookup_cons]
    by_cases hx : x == d
    · simp [hx]
    · simp only [hx]; exact h

theorem put_lookup_self (s : Store) (d : List Nat) : ((put s d).seen.lookup d).isSome := by
  unfold put
  cases hl : s.seen.lookup d with
  | some _ => simp [hl]
  | none => simp

theorem foldl_keeps (ds : List (List Nat)) (x : List Nat) :
    ∀ s : Store, (s.seen.lookup x).isSome → ((ds.foldl put s).seen.lookup x).isSome := by
  induction ds with
  | nil => exact fun _ h => h
  | cons d ds ih => exact fun s h => ih _ (put_lookup_isSome s d x h)

theorem foldl_has (x : List Nat) : ∀ (ds : List (List Nat)) (s : Store), x ∈ ds →
    ((ds.foldl put s).seen.lookup x).isSome
  | [], _, h => by cases h
  | d :: ds, s, h => by
    rcases List.mem_cons.1 h with rfl | hr
    · exact foldl_keeps ds _ _ (put_lookup_self s _)
    · exact foldl_has x ds _ hr

/-- **Deduplication loses nothing.** Each tile content has an offset, and that offset reads back its bytes. -/
theorem dedupe_read_back (ds : List (List Nat)) (d : List Nat) (h : d ∈ ds) :
    ∃ o, (layout ds).seen.lookup d = some o ∧ slice (layout ds).data o d.length = d := by
  obtain ⟨o, ho⟩ := Option.isSome_iff_exists.1 (foldl_has d ds ⟨[], []⟩ h)
  exact ⟨o, ho, (layout_good ds d o ho).2⟩

/-- The sum of the lengths of the tiles. -/
def totalLength : List (List Nat) → Nat
  | [] => 0
  | d :: ds => d.length + totalLength ds

theorem foldl_size (ds : List (List Nat)) : ∀ s : Store,
    (ds.foldl put s).data.length ≤ s.data.length + totalLength ds := by
  induction ds with
  | nil => intro s; simp [totalLength]
  | cons d ds ih =>
    intro s
    have h := ih (put s d)
    have hp : (put s d).data.length ≤ s.data.length + d.length := by
      unfold put
      cases s.seen.lookup d <;> simp
    simp only [List.foldl_cons, totalLength]
    omega

/-- **Deduplication never makes the archive larger.** -/
theorem dedupe_size (ds : List (List Nat)) : (layout ds).data.length ≤ totalLength ds := by
  simpa [layout] using foldl_size ds ⟨[], []⟩

/-- Two equal tiles use the bytes of one. -/
theorem dedupe_saves : (layout [[1, 2, 3], [1, 2, 3]]).data.length = 3 := by decide

/-! ## The directory number codes -/

/-- Offsets as the writer stores them: 0 continues the previous entry. The first entry never uses 0. -/
def encodeOffsets : Option Nat → List (Nat × Nat) → List Nat
  | _, [] => []
  | prevEnd, (off, len) :: r =>
    (if prevEnd = some off then 0 else off + 1) :: encodeOffsets (some (off + len)) r

/-- Offsets as the reader gets them back. It knows the lengths from their own column. -/
def decodeOffsets : Option Nat → List Nat → List Nat → List Nat
  | prevEnd, x :: xs, len :: ls =>
    let off := if x = 0 then prevEnd.getD 0 else x - 1
    off :: decodeOffsets (some (off + len)) xs ls
  | _, _, _ => []

theorem decodeOffsets_encodeOffsets : ∀ (p : Option Nat) (es : List (Nat × Nat)),
    decodeOffsets p (encodeOffsets p es) (es.map Prod.snd) = es.map Prod.fst
  | _, [] => by simp [encodeOffsets, decodeOffsets]
  | p, (off, len) :: r => by
    simp only [encodeOffsets, List.map_cons, decodeOffsets]
    have ih := decodeOffsets_encodeOffsets (some (off + len)) r
    by_cases h : p = some off
    · subst h
      simp [ih]
    · simp [h, ih]

/-- `pushVarint`. -/
def encodeVarint (v : Nat) : List Nat :=
  if h : v < 128 then [v] else (v % 128 + 128) :: encodeVarint (v / 128)
decreasing_by omega

/-- The reader of a varint; the list that follows is left. -/
def decodeVarint : List Nat → Nat × List Nat
  | [] => (0, [])
  | b :: r =>
    if b < 128 then (b, r)
    else
      let t := decodeVarint r
      (b - 128 + 128 * t.1, t.2)

/-- **Varints read back.** The next number in the stream is not disturbed. -/
theorem decodeVarint_encodeVarint (v : Nat) (rest : List Nat) :
    decodeVarint (encodeVarint v ++ rest) = (v, rest) := by
  induction v using Nat.strongRecOn with
  | _ v ih =>
    rw [encodeVarint]
    split
    · simp [decodeVarint, *]
    · rename_i h
      have hb : ¬ (v % 128 + 128 < 128) := by omega
      simp only [List.cons_append, decodeVarint, hb, ↓reduceIte, ih (v / 128) (by omega)]
      simp only [Prod.mk.injEq, and_true]
      omega

end Histmap.Directory
