import Histmap.Premise

/-!
# Free slider windows, the limit, the partition, and overlap

`Premise.lean` gives a promise only for a window made of whole eras. This file treats what remains.

* `free_window_guarantee`: the exact rule for ANY window. An item is in the tile if its rank in the window plus the
  foreign items of its bucket is below `k`.
* `free_window_can_miss`: without that condition, the true top of a window can be missing.
* `S_mono_k`: a larger limit only adds items.
* `S_mono_refine`: finer buckets only add items.
* `S_zoom_limit_monotone`, `falling_limit_breaks_monotone`: a limit that changes with the zoom keeps the nesting
  if it never falls, and only then.
* `best_achieved`, `best_minimum`: the dynamic program finds the cheapest partition, with required cuts.
* `visible_top_not_monotone`: a promise about visible markers has no nested solution. Thus such a rule costs items.
-/

set_option linter.unusedSectionVars false
set_option linter.deprecated false

namespace Histmap.Windows

open Histmap.Premise

variable {α β : Type} [DecidableEq α] [DecidableEq β]
variable (tile : Nat → α → β) (eras : α → List Nat) (order : List α)

/-! ## A free window -/

/-- The number of items in front of `i` that have `p` and do not have `q`. -/
def foreign (p q : α → Bool) (l : List α) (i : α) : Nat := ahead (fun x => p x && !q x) l i

theorem ahead_le_add (p q : α → Bool) (i : α) :
    ∀ l : List α, ahead p l i ≤ ahead q l i + foreign p q l i
  | [] => by simp [ahead, foreign]
  | x :: l => by
    have ih := ahead_le_add p q i l
    simp only [foreign] at ih ⊢
    simp only [ahead]
    split
    · simp
    · by_cases hp : p x = true <;> by_cases hq : q x = true <;> simp [hp, hq] <;> omega

/-- **The exact rule for any window.** The window is any test `inWindow`, for example a free position of the slider.
Let `i` be in the window and in bucket `b`. If its rank in the window plus the items of `b` in front of it that are
outside the window is below `k`, then the tile holds it. -/
theorem free_window_guarantee (k z : Nat) (inWindow : α → Bool) {i : α} {b : Nat} (hb : b ∈ eras i) (hi : i ∈ order)
    (h : ahead (fun j => decide (tile z j = tile z i) && inWindow j) order i +
        foreign (inB tile eras z (tile z i) b) (fun j => decide (tile z j = tile z i) && inWindow j) order i < k) :
    S tile eras k order z i := by
  refine ⟨b, hb, (mem_topK_iff tile eras k order hb).2 ⟨hi, ?_⟩⟩
  have := ahead_le_add (inB tile eras z (tile z i) b) (fun j => decide (tile z j = tile z i) && inWindow j) i order
  omega

/-- An item with bucket 1 and a date inside the window `w`, behind an item in bucket 1 that is outside the window. -/
private def oneTile (_ : Nat) (_ : Nat) : Nat := 0
private def eraOne (_ : Nat) : List Nat := [1]

/-- **The promise can fail for a window that ends inside an era.** Item 2 is first in a window that holds only item 2,
but item 1 fills bucket 1 at limit 1. -/
theorem free_window_can_miss :
    (([1, 2] : List Nat).filter fun j => j == 2).take 1 = [2] ∧
      ¬ S oneTile eraOne 1 [1, 2] 0 2 := by
  refine ⟨by decide, ?_⟩
  rintro ⟨b, hb, hm⟩
  have hb1 : b = 1 := by simpa [eraOne] using hb
  subst hb1
  exact absurd hm (by decide)

/-! ## The limit -/

/-- **A larger limit only adds items.** -/
theorem S_mono_k {k k' z : Nat} (h : k ≤ k') {i : α} (hs : S tile eras k order z i) : S tile eras k' order z i := by
  obtain ⟨b, hb, hm⟩ := hs
  obtain ⟨hmem, hlt⟩ := (mem_topK_iff tile eras k order hb).1 hm
  exact ⟨b, hb, (mem_topK_iff tile eras k' order hb).2 ⟨hmem, by omega⟩⟩

/-- **A limit that rises with the zoom keeps the nesting.** -/
theorem S_zoom_limit_monotone
    (nested : ∀ z z' i j, z' ≤ z → tile z i = tile z j → tile z' i = tile z' j)
    (kAt : Nat → Nat) (hk : ∀ a b, a ≤ b → kAt a ≤ kAt b) {z z' : Nat} (hz : z' ≤ z) {i : α}
    (h : S tile eras (kAt z') order z' i) : S tile eras (kAt z) order z i :=
  S_mono_k tile eras order (hk z' z hz) (optimal_monotone tile eras (kAt z') order nested hz h)

/-- **A limit that falls breaks the nesting.** With one tile, an item in the top 2 at zoom 0 is not in the top 1 at zoom
1. MapLibre would then lose a marker on zoom in. -/
theorem falling_limit_breaks_monotone :
    S oneTile eraOne 2 [1, 2] 0 2 ∧ ¬ S oneTile eraOne 1 [1, 2] 1 2 := by
  refine ⟨⟨1, by decide, by decide⟩, ?_⟩
  rintro ⟨b, hb, hm⟩
  have hb1 : b = 1 := by simpa [eraOne] using hb
  subst hb1
  exact absurd hm (by decide)

/-! ## Finer buckets -/

/-- **Finer buckets only add items.** Each fine bucket lies in a coarse bucket (`parent`), and an item has a fine
bucket inside each of its coarse buckets. -/
theorem S_mono_refine (k z : Nat) (fine coarse : α → List Nat) (parent : Nat → Nat)
    (hUp : ∀ j f, f ∈ fine j → parent f ∈ coarse j)
    (hDown : ∀ j c, c ∈ coarse j → ∃ f, f ∈ fine j ∧ parent f = c)
    {i : α} (h : S tile coarse k order z i) : S tile fine k order z i := by
  obtain ⟨c, hc, hm⟩ := h
  obtain ⟨hmem, hlt⟩ := (mem_topK_iff tile coarse k order hc).1 hm
  obtain ⟨f, hf, rfl⟩ := hDown i c hc
  refine ⟨f, hf, (mem_topK_iff tile fine k order hf).2 ⟨hmem, ?_⟩⟩
  have hle : ahead (inB tile fine z (tile z i) f) order i ≤
      ahead (inB tile coarse z (tile z i) (parent f)) order i := by
    apply ahead_mono
    intro x hx
    simp only [inB, decide_eq_true_eq] at hx ⊢
    exact ⟨hx.1, hUp x f hx.2⟩
  omega

/-! ## The cheapest partition -/

section Partition

variable (cost : Nat → Nat → Nat) (allowed : Nat → Nat → Bool)

/-- A partition of `0..c` in `j` buckets with total cost `v`. The test `allowed a c` refuses a bucket `[a, c)` with
a required cut inside it. -/
inductive Path : Nat → Nat → Nat → Prop
  | nil : Path 0 0 0
  | step {j a c v : Nat} : Path j a v → a < c → allowed a c = true → Path (j + 1) c (v + cost a c)

/-- The smaller of two optional costs. -/
def omin : Option Nat → Option Nat → Option Nat
  | none, y => y
  | x, none => x
  | some x, some y => some (min x y)

/-- The dynamic program. -/
def best : Nat → Nat → Option Nat
  | 0, c => if c = 0 then some 0 else none
  | j + 1, c =>
    (List.range c).foldr (fun a acc =>
      omin (if allowed a c then (best j a).map (· + cost a c) else none) acc) none

theorem foldr_omin_none {γ : Type} (f : γ → Option Nat) (l : List γ) (v : Nat)
    (h : l.foldr (fun a acc => omin (f a) acc) none = some v) : ∃ a, a ∈ l ∧ f a = some v := by
  induction l generalizing v with
  | nil => simp at h
  | cons x xs ih =>
    simp only [List.foldr_cons] at h
    cases hf : f x with
    | none =>
      rw [hf] at h
      obtain ⟨a, ha, hv⟩ := ih v (by simpa [omin] using h)
      exact ⟨a, List.mem_cons_of_mem _ ha, hv⟩
    | some w =>
      rw [hf] at h
      cases hr : xs.foldr (fun a acc => omin (f a) acc) none with
      | none =>
        rw [hr] at h
        simp only [omin, Option.some.injEq] at h
        exact ⟨x, List.mem_cons_self .., by rw [hf, h]⟩
      | some u =>
        rw [hr] at h
        simp only [omin, Option.some.injEq] at h
        by_cases hle : w ≤ u
        · refine ⟨x, List.mem_cons_self .., ?_⟩
          rw [hf, ← h]
          simp [Nat.min_eq_left hle]
        · obtain ⟨a, ha, hv⟩ := ih u hr
          refine ⟨a, List.mem_cons_of_mem _ ha, ?_⟩
          rw [hv, ← h]
          simp [Nat.min_eq_right (by omega : u ≤ w)]

theorem foldr_omin_le {γ : Type} (f : γ → Option Nat) (l : List γ) {a : γ} {w : Nat} (ha : a ∈ l)
    (hf : f a = some w) : ∃ v, l.foldr (fun a acc => omin (f a) acc) none = some v ∧ v ≤ w := by
  induction l with
  | nil => cases ha
  | cons x xs ih =>
    simp only [List.foldr_cons]
    rcases List.mem_cons.1 ha with rfl | hm
    · rw [hf]
      cases xs.foldr (fun a acc => omin (f a) acc) none with
      | none => exact ⟨w, rfl, Nat.le_refl _⟩
      | some u => exact ⟨min w u, rfl, by omega⟩
    · obtain ⟨v, hv, hle⟩ := ih hm
      rw [hv]
      cases f x with
      | none => exact ⟨v, rfl, hle⟩
      | some u => exact ⟨min u v, rfl, by omega⟩

/-- **The result of the program is a real partition.** -/
theorem best_achieved : ∀ (j c v : Nat), best cost allowed j c = some v → Path cost allowed j c v
  | 0, c, v, h => by
    simp only [best] at h
    split at h
    · rename_i hc
      simp only [Option.some.injEq] at h
      subst hc h
      exact Path.nil
    · simp at h
  | j + 1, c, v, h => by
    simp only [best] at h
    obtain ⟨a, ha, hv⟩ := foldr_omin_none _ _ _ h
    split at hv
    · rename_i hal
      cases hb : best cost allowed j a with
      | none => simp [hb] at hv
      | some u =>
        simp only [hb, Option.map_some, Option.some.injEq] at hv
        subst hv
        exact Path.step (best_achieved j a u hb) (List.mem_range.1 ha) hal
    · simp at hv

/-- **No partition is cheaper than the result of the program.** -/
theorem best_minimum {j c w : Nat} (h : Path cost allowed j c w) :
    ∃ v, best cost allowed j c = some v ∧ v ≤ w := by
  induction h with
  | nil => exact ⟨0, by simp [best], Nat.le_refl _⟩
  | @step j a c u _ hlt hal ih =>
    obtain ⟨v, hv, hle⟩ := ih
    simp only [best]
    obtain ⟨r, hr, hrle⟩ := foldr_omin_le
      (fun a => if allowed a c = true then (best cost allowed j a).map (· + cost a c) else none)
      (List.range c) (List.mem_range.2 hlt) (w := v + cost a c) (by simp [hal, hv])
    exact ⟨r, hr, by omega⟩

end Partition

/-! ## Visible markers -/

/-- The first item in each cell of a grid is the visible item of that cell. -/
def visible (cell : Nat → α → β) (z : Nat) (l : List α) : List α :=
  (l.foldl (fun (acc : List α) i => if acc.any (fun j => cell z j == cell z i) then acc else acc ++ [i]) [])

/-- The top `k` visible items of a tile, with one tile. -/
def visibleTop (cell : Nat → α → β) (k z : Nat) (l : List α) : List α := (visible cell z l).take k

/-- Items 1 and 2 share a cell at zoom 0 and separate at zoom 1. Item 3 is alone. -/
private def cellOf (z i : Nat) : Nat := if z = 0 then (if i = 3 then 1 else 0) else i

/-- **A promise about visible markers has no nested solution.** At limit 2, item 3 is in the visible top at zoom 0. At
zoom 1 item 2 becomes visible, in front of it, and item 3 is out. A kept marker cannot leave on zoom in, so a rule with
this promise must keep more than the top `k` at higher zooms. The counting promise of `Premise.lean` does not have
this cost. -/
theorem visible_top_not_monotone :
    3 ∈ visibleTop cellOf 2 0 [1, 2, 3] ∧ 3 ∉ visibleTop cellOf 2 1 [1, 2, 3] := by
  decide

end Histmap.Windows
