/-!
# The EARLIER thinning rule (inheritance), and the tile formula

This is the rule that `builder/src/thin.rs` used before 2026-11-01. `Premise.lean` proves that it breaks the promise,
and it has the rule that replaces it. This file stays for that proof and for `dyadic_nested`.

The Rust code keeps a hash map of counts. Here, a count is computed from the list of kept items. The
list has the most recent item first. An item goes on the list only if at least one of its eras is below
`limit` in its tile.

Main results:

* `tile_size_bound`: below the maximum zoom, a tile has at most `eras × limit` items.
* `dyadic_nested`: the tile formula of `project.rs` obeys the nesting that the bound needs.
* `era_limit_can_be_exceeded`: the count of one era CAN go above `limit`. The limit is not a limit for
  each era, thus the bound above is the correct statement.
* `not_kept_means_full`: an item is left out only if all its eras are full in its tile.
-/

set_option linter.unusedSectionVars false
set_option linter.deprecated false

namespace Histmap.Thin

variable {α β : Type} [DecidableEq α] [DecidableEq β]

/-- The number of items in `kept` that are in tile `t` at zoom `z` and that have era `e`. -/
def count (tile : Nat → α → β) (eras : α → List Nat) (z : Nat) (t : β) (e : Nat) (kept : List α) : Nat :=
  (kept.filter fun j => decide (tile z j = t ∧ e ∈ eras j)).length

/-- `eras_of(..).any(|e| count < limit)` in `thin.rs`. -/
def fits (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (kept : List α) (i : α) : Bool :=
  (eras i).any fun e => decide (count tile eras z (tile z i) e kept < limit)

/-- One pass of the second loop in `thin.rs`, for one item. -/
def stepItem (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (kept : List α) (i : α) : List α :=
  if i ∈ kept then kept else if fits tile eras limit z kept i then i :: kept else kept

/-- All items at one zoom, in the order of importance. -/
def stepZoom (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (kept order : List α) : List α :=
  order.foldl (stepItem tile eras limit z) kept

/-- The items that are kept after zoom `z`. -/
def keptThrough (tile : Nat → α → β) (eras : α → List Nat) (limit : Nat) (order : List α) : Nat → List α
  | 0 => stepZoom tile eras limit 0 [] order
  | z + 1 => stepZoom tile eras limit (z + 1) (keptThrough tile eras limit order z) order

/-- The value of `min_zoom[i]`: the first zoom that keeps `i`; if no zoom keeps it, `maxZoom`. -/
def minZoom (tile : Nat → α → β) (eras : α → List Nat) (limit : Nat) (order : List α) (maxZoom : Nat) (i : α) :
    Nat :=
  ((List.range maxZoom).find? fun z => decide (i ∈ keptThrough tile eras limit order z)).getD maxZoom

/-! ## Each kept item has a reason -/

/-- Each item in the list had, when it was added, an era below `limit` at some zoom `≤ z`. -/
def Charged (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) : List α → Prop
  | [] => True
  | i :: rest => Charged tile eras limit z rest ∧
      ∃ z', z' ≤ z ∧ ∃ e, e ∈ eras i ∧ count tile eras z' (tile z' i) e rest < limit

theorem Charged.mono {tile : Nat → α → β} {eras : α → List Nat} {limit z z' : Nat} (h : z ≤ z') :
    ∀ {l : List α}, Charged tile eras limit z l → Charged tile eras limit z' l
  | [], _ => trivial
  | _ :: _, ⟨hr, zz, hz, rest⟩ => ⟨Charged.mono h hr, zz, Nat.le_trans hz h, rest⟩

theorem charged_stepItem {tile : Nat → α → β} {eras : α → List Nat} {limit z : Nat} {kept : List α} {i : α}
    (h : Charged tile eras limit z kept) : Charged tile eras limit z (stepItem tile eras limit z kept i) := by
  unfold stepItem
  split
  · exact h
  · split
    · rename_i hf
      refine ⟨h, z, Nat.le_refl _, ?_⟩
      simp only [fits, List.any_eq_true, decide_eq_true_eq] at hf
      exact hf
    · exact h

theorem charged_stepZoom {tile : Nat → α → β} {eras : α → List Nat} {limit z : Nat} (order : List α) :
    ∀ {kept : List α}, Charged tile eras limit z kept →
      Charged tile eras limit z (stepZoom tile eras limit z kept order) := by
  induction order with
  | nil => exact fun h => h
  | cons a as ih => exact fun h => ih (charged_stepItem h)

theorem charged_keptThrough {tile : Nat → α → β} {eras : α → List Nat} {limit : Nat} (order : List α) :
    ∀ z, Charged tile eras limit z (keptThrough tile eras limit order z)
  | 0 => charged_stepZoom order (z := 0) trivial
  | z + 1 => charged_stepZoom order
      (Charged.mono (Nat.le_succ z) (charged_keptThrough order z))

/-! ## The counting argument -/

theorem count_cons (tile : Nat → α → β) (eras : α → List Nat) (z : Nat) (t : β) (e : Nat) (i : α) (l : List α) :
    count tile eras z t e (i :: l) = (if tile z i = t ∧ e ∈ eras i then 1 else 0) + count tile eras z t e l := by
  simp only [count, List.filter_cons, decide_eq_true_eq]
  split <;> simp <;> omega

/-- The sum of `f` over `E`. -/
def total (E : List Nat) (f : Nat → Nat) : Nat := (E.map f).foldr (· + ·) 0

theorem total_mono {E : List Nat} {f g : Nat → Nat} (h : ∀ e, f e ≤ g e) : total E f ≤ total E g := by
  induction E with
  | nil => simp [total]
  | cons a as ih =>
    have := h a
    simp only [total, List.map_cons, List.foldr_cons] at ih ⊢
    omega

theorem total_lt {E : List Nat} {f g : Nat → Nat} (h : ∀ e, f e ≤ g e) {e : Nat} (he : e ∈ E) (hlt : f e < g e) :
    total E f < total E g := by
  induction E with
  | nil => cases he
  | cons a as ih =>
    have hm : total as f ≤ total as g := total_mono h
    have ha := h a
    simp only [total, List.map_cons, List.foldr_cons] at ih hm ⊢
    rcases List.mem_cons.1 he with rfl | hmem
    · omega
    · have := ih hmem
      omega

theorem total_le_mul {E : List Nat} {f : Nat → Nat} {c : Nat} (h : ∀ e, f e ≤ c) : total E f ≤ E.length * c := by
  induction E with
  | nil => simp [total]
  | cons a as ih =>
    have := h a
    simp only [total, List.map_cons, List.foldr_cons, List.length_cons, Nat.add_mul] at ih ⊢
    omega

/-- An item in tile `T` at zoom `z` shares its tile at the lower zoom `z'`. Thus the count at the lower zoom
is at least the count at `z`. -/
theorem count_le_of_nested {tile : Nat → α → β} {eras : α → List Nat}
    (nested : ∀ z z' i j, z' ≤ z → tile z i = tile z j → tile z' i = tile z' j)
    {z z' : Nat} (hz : z' ≤ z) {i : α} {e : Nat} (l : List α) :
    count tile eras z (tile z i) e l ≤ count tile eras z' (tile z' i) e l := by
  induction l with
  | nil => simp [count]
  | cons a as ih =>
    rw [count_cons, count_cons]
    by_cases h : tile z a = tile z i ∧ e ∈ eras a
    · have ht := nested z z' a i hz h.1
      rw [if_pos h, if_pos ⟨ht, h.2⟩]
      omega
    · rw [if_neg h]
      split <;> omega

/-- The number of list items in tile `t` at zoom `z`. -/
def inTile (tile : Nat → α → β) (z : Nat) (t : β) (l : List α) : Nat :=
  (l.filter fun j => decide (tile z j = t)).length

/-- The core argument. Each item in the tile adds at least 1 to `Σ min(limit, count of era e)`. That sum is
at most `eras × limit`. -/
theorem inTile_le_potential {tile : Nat → α → β} {eras : α → List Nat} {limit z : Nat} {E : List Nat}
    (nested : ∀ z z' i j, z' ≤ z → tile z i = tile z j → tile z' i = tile z' j)
    (hE : ∀ i, ∀ e, e ∈ eras i → e ∈ E) (t : β) :
    ∀ l : List α, Charged tile eras limit z l →
      inTile tile z t l ≤ total E fun e => min limit (count tile eras z t e l)
  | [], _ => by simp [inTile]
  | i :: rest, ⟨hr, z', hz', e, he, hlt⟩ => by
    have ih := inTile_le_potential nested hE t rest hr
    have hweak : ∀ x, min limit (count tile eras z t x rest) ≤ min limit (count tile eras z t x (i :: rest)) := by
      intro x
      rw [count_cons]
      omega
    by_cases hi : tile z i = t
    · subst hi
      have hstrict : min limit (count tile eras z (tile z i) e rest) <
          min limit (count tile eras z (tile z i) e (i :: rest)) := by
        have hle := count_le_of_nested (eras := eras) (i := i) (e := e) nested hz' rest
        rw [count_cons, if_pos ⟨rfl, he⟩]
        omega
      have hsum := total_lt hweak (hE i e he) hstrict
      simp only [inTile, List.filter_cons, decide_true, if_true, List.length_cons] at ih ⊢
      omega
    · have hsum := total_mono (E := E) hweak
      simp only [inTile, List.filter_cons, decide_eq_true_eq, if_neg hi] at ih ⊢
      omega

/-- **The bound on the kept list.** After zoom `z`, tile `t` holds at most `E.length * limit` kept items. -/
theorem kept_in_tile_bound {tile : Nat → α → β} {eras : α → List Nat} {limit : Nat} {E : List Nat}
    (nested : ∀ z z' i j, z' ≤ z → tile z i = tile z j → tile z' i = tile z' j)
    (hE : ∀ i, ∀ e, e ∈ eras i → e ∈ E) (order : List α) (z : Nat) (t : β) :
    inTile tile z t (keptThrough tile eras limit order z) ≤ E.length * limit := by
  have h := inTile_le_potential nested hE t _ (charged_keptThrough (limit := limit) order z)
  have hb : total E (fun e => min limit (count tile eras z t e (keptThrough tile eras limit order z))) ≤
      E.length * limit := total_le_mul fun _ => by omega
  omega

/-! ## Growth: an item that is kept stays kept -/

theorem suffix_stepItem (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (kept : List α) (i : α) :
    kept <:+ stepItem tile eras limit z kept i := by
  unfold stepItem
  split
  · exact List.suffix_refl _
  · split
    · exact List.suffix_cons _ _
    · exact List.suffix_refl _

theorem suffix_stepZoom (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (order : List α) :
    ∀ kept : List α, kept <:+ stepZoom tile eras limit z kept order := by
  induction order with
  | nil => exact fun _ => List.suffix_refl _
  | cons a as ih => exact fun kept => (suffix_stepItem tile eras limit z kept a).trans (ih _)

theorem kept_mono (tile : Nat → α → β) (eras : α → List Nat) (limit : Nat) (order : List α) {i : α} {z z' : Nat}
    (hz : z ≤ z') (h : i ∈ keptThrough tile eras limit order z) : i ∈ keptThrough tile eras limit order z' := by
  induction hz with
  | refl => exact h
  | step _ ih => exact (suffix_stepZoom tile eras limit _ order _).subset ih

/-- `min_zoom[i] <= z` in `tiles.rs` is the same as "kept after zoom `z`". Thus a tile holds what the theorem
above counts, for each zoom below the maximum zoom. -/
theorem minZoom_le_iff (tile : Nat → α → β) (eras : α → List Nat) (limit : Nat) (order : List α) {maxZoom z : Nat}
    (hz : z < maxZoom) (i : α) :
    minZoom tile eras limit order maxZoom i ≤ z ↔ i ∈ keptThrough tile eras limit order z := by
  unfold minZoom
  cases hf : (List.range maxZoom).find? (fun z => decide (i ∈ keptThrough tile eras limit order z)) with
  | none =>
    simp only [Option.getD_none]
    have hno := List.find?_eq_none.1 hf z (List.mem_range.2 hz)
    simp only [decide_eq_true_eq] at hno
    constructor
    · intro h; omega
    · intro h; exact absurd h hno
  | some w =>
    simp only [Option.getD_some]
    have hw : i ∈ keptThrough tile eras limit order w := by
      simpa using List.find?_some hf
    have hwr : w ∈ List.range maxZoom := List.mem_of_find?_eq_some hf
    constructor
    · intro h; exact kept_mono tile eras limit order h hw
    · intro h
      by_cases hle : w ≤ z
      · exact hle
      · exfalso
        have hzw : z < w := by omega
        rw [List.find?_eq_some_iff_append] at hf
        obtain ⟨_, as, bs, hsplit, hbefore⟩ := hf
        -- `range` is increasing, so `z < w` puts `z` before `w`.
        have hzmem : z ∈ List.range maxZoom := List.mem_range.2 hz
        rw [hsplit] at hzmem
        rcases List.mem_append.1 hzmem with hl | hr
        · have := hbefore z hl
          simp only [Bool.not_eq_eq_eq_not, Bool.not_true, decide_eq_false_iff_not] at this
          exact this h
        · have hpw : List.Pairwise (· < ·) (as ++ w :: bs) := by
            rw [← hsplit]; exact List.pairwise_lt_range
          rcases List.mem_cons.1 hr with rfl | hbs
          · omega
          · have hp := (List.pairwise_append.1 hpw).2.1
            have := (List.pairwise_cons.1 hp).1 z hbs
            omega

/-! ## Maximality: no item is left out without a reason -/

theorem count_mono_suffix (tile : Nat → α → β) (eras : α → List Nat) (z : Nat) (t : β) (e : Nat) {l m : List α}
    (h : l <:+ m) : count tile eras z t e l ≤ count tile eras z t e m := by
  obtain ⟨p, rfl⟩ := h
  simp [count, List.filter_append]

/-- If `i` is in `order` and the zoom pass does not keep it, then each era of `i` is full in the tile of `i`. -/
theorem not_kept_means_full (tile : Nat → α → β) (eras : α → List Nat) (limit z : Nat) (i : α) (order : List α) :
    ∀ kept : List α, i ∈ order → i ∉ stepZoom tile eras limit z kept order →
      ∀ e, e ∈ eras i → limit ≤ count tile eras z (tile z i) e (stepZoom tile eras limit z kept order) := by
  induction order with
  | nil => intro _ h; cases h
  | cons a as ih =>
    intro kept hmem hnot e he
    simp only [stepZoom, List.foldl_cons] at hnot ⊢
    change i ∉ stepZoom tile eras limit z _ as at hnot
    change limit ≤ count tile eras z (tile z i) e (stepZoom tile eras limit z _ as)
    rcases List.mem_cons.1 hmem with rfl | hrest
    · have hnotStep : i ∉ stepItem tile eras limit z kept i :=
        fun h => hnot ((suffix_stepZoom tile eras limit z as _).subset h)
      have hnk : i ∉ kept := fun h => hnotStep ((suffix_stepItem tile eras limit z kept i).subset h)
      have hnf : fits tile eras limit z kept i = false := by
        cases hfit : fits tile eras limit z kept i with
        | false => rfl
        | true => exact absurd (by simp [stepItem, hnk, hfit]) hnotStep
      simp only [fits, List.any_eq_false, decide_eq_true_eq, Nat.not_lt] at hnf
      have hk : count tile eras z (tile z i) e kept ≤
          count tile eras z (tile z i) e (stepZoom tile eras limit z (stepItem tile eras limit z kept i) as) :=
        count_mono_suffix tile eras z _ e
          ((suffix_stepItem tile eras limit z kept i).trans (suffix_stepZoom tile eras limit z as _))
      have := hnf e he
      omega
    · exact ih _ hrest hnot e he

/-! ## The tile formula -/

/-- `tile_of` for a coordinate `x = k / 2^M`. Each finite `f64` has this form, and `x * 2^z` is exact when it
does not leave the normal range. The Rust `as u32` is the floor for values in `[0, 2^22)`. -/
def dyadicTile (M k z : Nat) : Nat := k * 2 ^ z / 2 ^ M

theorem dyadic_parent (M k z d : Nat) : dyadicTile M k (z + d) / 2 ^ d = dyadicTile M k z := by
  unfold dyadicTile
  have hdpos : 0 < 2 ^ d := Nat.two_pow_pos d
  rw [Nat.div_div_eq_div_mul, Nat.pow_add, ← Nat.mul_assoc, Nat.mul_div_mul_right _ _ hdpos]

/-- **Nesting of the tile formula.** Two points in one tile are in one tile at each lower zoom. -/
theorem dyadic_nested (M kx ky kx' ky' : Nat) {z z' : Nat} (hz : z' ≤ z)
    (h : (dyadicTile M kx z, dyadicTile M ky z) = (dyadicTile M kx' z, dyadicTile M ky' z)) :
    (dyadicTile M kx z', dyadicTile M ky z') = (dyadicTile M kx' z', dyadicTile M ky' z') := by
  obtain ⟨d, rfl⟩ := Nat.exists_eq_add_of_le hz
  simp only [Prod.mk.injEq] at h ⊢
  rw [← dyadic_parent M kx z' d, ← dyadic_parent M ky z' d, ← dyadic_parent M kx' z' d, ← dyadic_parent M ky' z' d,
    h.1, h.2]
  exact ⟨rfl, rfl⟩

/-! ## The final statement, for the real item shape -/

/-- An item as `ThinInput` has it, with fixed-point coordinates in `2^-M`. The `qid` makes each item distinct,
as its index does in Rust. -/
structure Input where
  kx : Nat
  ky : Nat
  eras : List Nat
  qid : Nat
  deriving DecidableEq, Repr

/-- `tile_of` for an `Input`. -/
def tileOf (M z : Nat) (i : Input) : Nat × Nat := (dyadicTile M i.kx z, dyadicTile M i.ky z)

/-- **Tile size bound for `min_zooms`.** If each era is in `E`, then at each zoom below `maxZoom` the number of
items in a tile is at most `E.length * limit`. Today: `ERA_COUNT = 9`, `DEFAULT_ERA_LIMIT = 60`, thus 540. -/
theorem tile_size_bound (M limit : Nat) (E : List Nat) (hE : ∀ i : Input, ∀ e, e ∈ i.eras → e ∈ E)
    (order : List Input) (z : Nat) (t : Nat × Nat) :
    inTile (fun z i => tileOf M z i) z t
      (keptThrough (fun z i => tileOf M z i) Input.eras limit order z) ≤ E.length * limit :=
  kept_in_tile_bound (fun _ _ i j hz h => dyadic_nested M i.kx i.ky j.kx j.ky hz h) hE order z t

/-! ## The limit is not a limit for each era -/

private def n : Input := ⟨0, 0, [8], 1⟩
private def q : Input := ⟨3, 3, [8], 2⟩
private def p : Input := ⟨1, 1, [8], 3⟩
private def m : Input := ⟨0, 1, [7, 8], 4⟩

/-- `inherited_items_count_first` in `thin.rs`, with 2-bit coordinates and limit 2. -/
private def rustOrder : List Input := [n, q, p, m]

/-- The item `m` fits by era 7, and it also adds to era 8, which is full. Era 8 then has 3 items at limit 2. -/
theorem era_limit_can_be_exceeded :
    count (tileOf 2) Input.eras 0 (0, 0) 8 (keptThrough (tileOf 2) Input.eras 2 rustOrder 0) = 3 := by
  decide

/-- The model gives the result that the Rust test asserts (`vec![0, 0, 2, 0]`). -/
theorem rust_test_inherited_items_count_first :
    rustOrder.map (minZoom (tileOf 2) Input.eras 2 rustOrder 12) = [0, 0, 2, 0] := by
  decide

end Histmap.Thin
