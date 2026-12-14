import Std.Data.HashMap
import Histmap.Premise

/-!
# The thinning that runs

`Premise.scan` is the proved algorithm, but it counts with lists and is too slow for 1.4 million items. This file has the
fast version with a hash map, and `fast_mem_iff` proves that it keeps exactly the optimal set. The executable `thin`
(`ThinMain.lean`) runs this code, and `builder tiles --verified-thin` uses its result.
-/

set_option linter.deprecated false

namespace Histmap.FastThin

open Std Histmap.Premise

/-- The counts of one zoom, by tile and bucket. -/
abbrev Counts := HashMap ((Nat × Nat) × Nat) Nat

variable {α : Type} [DecidableEq α]
variable (tile : Nat → α → Nat × Nat) (eras : α → List Nat) (k z : Nat)

/-- Adds 1 to each bucket in the list. -/
def bump (m : Counts) (t : Nat × Nat) : List Nat → Counts
  | [] => m
  | b :: r => bump (m.insert (t, b) (m.getD (t, b) 0 + 1)) t r

theorem bump_getD (t t' : Nat × Nat) (b : Nat) : ∀ (l : List Nat) (m : Counts), l.Pairwise (· ≠ ·) →
    (bump m t l).getD (t', b) 0 = m.getD (t', b) 0 + (if t' = t ∧ b ∈ l then 1 else 0)
  | [], m, _ => by simp [bump]
  | x :: r, m, hn => by
    have hr := List.pairwise_cons.1 hn
    simp only [bump]
    rw [bump_getD t t' b r _ hr.2, HashMap.getD_insert]
    by_cases hk : (t, x) == (t', b)
    · have he : (t, x) = (t', b) := by simpa using hk
      obtain ⟨rfl, rfl⟩ := Prod.mk.inj he
      have hnot : x ∉ r := fun h => hr.1 x h rfl
      simp [hnot]
    · simp only [hk, ↓reduceIte]
      have hne : ¬ (t' = t ∧ b = x) := by
        rintro ⟨rfl, rfl⟩
        simp at hk
      by_cases h1 : t' = t
      · have hbx : b ≠ x := fun h => hne ⟨h1, h⟩
        simp [h1, hbx]
      · simp [h1]

/-- One item of the pass. The result list has the newest item first. -/
def step (st : Counts × List α) (i : α) : Counts × List α :=
  let t := tile z i
  let fits := (eras i).any fun b => decide (st.1.getD (t, b) 0 < k)
  (bump st.1 t (eras i), if fits then i :: st.2 else st.2)

/-- The hash map holds the counts that `scan` computes with lists. -/
def Inv (m : Counts) (front : List α) : Prop :=
  ∀ t b, m.getD (t, b) 0 = (front.filter (inB tile eras z t b)).length

theorem Inv.step (hE : ∀ i, (eras i).Pairwise (· ≠ ·)) {m : Counts} {front : List α} (h : Inv tile eras z m front)
    (i : α) : Inv tile eras z (bump m (tile z i) (eras i)) (i :: front) := by
  intro t b
  rw [bump_getD _ _ _ _ _ (hE i), h t b, List.filter_cons]
  by_cases hc : t = tile z i ∧ b ∈ eras i
  · have : inB tile eras z t b i = true := by
      simp [inB, hc.1, hc.2]
    rw [if_pos hc, if_pos this]
    simp
  · have : ¬ inB tile eras z t b i = true := by
      simp only [inB, decide_eq_true_eq]
      exact fun h' => hc ⟨h'.1.symm, h'.2⟩
    rw [if_neg hc, if_neg this]
    simp

/-- **The fast pass gives the result of `scan`.** -/
theorem fast_eq_scan (hE : ∀ i, (eras i).Pairwise (· ≠ ·)) : ∀ (l : List α) (m : Counts) (front acc : List α),
    Inv tile eras z m front →
    (l.foldl (step tile eras k z) (m, acc)).2 = (scan tile eras k z front l).reverse ++ acc := by
  intro l
  induction l with
  | nil => intro m front acc _; simp [scan]
  | cons i r ih =>
    intro m front acc hi
    simp only [List.foldl_cons]
    have hfits : ((eras i).any fun b => decide (m.getD (tile z i, b) 0 < k)) =
        (eras i).any fun b => decide ((front.filter (inB tile eras z (tile z i) b)).length < k) := by
      have hf : (fun b => decide (m.getD (tile z i, b) 0 < k)) =
          fun b => decide ((front.filter (inB tile eras z (tile z i) b)).length < k) := by
        funext b
        rw [hi (tile z i) b]
      rw [hf]
    have hstep : step tile eras k z (m, acc) i = (bump m (tile z i) (eras i),
        if ((eras i).any fun b => decide ((front.filter (inB tile eras z (tile z i) b)).length < k)) then i :: acc
        else acc) := by
      simp only [step, hfits]
    rw [hstep, ih _ (i :: front) _ (hi.step tile eras z hE i)]
    simp only [scan]
    split <;> simp

/-- One zoom of the fast pass. -/
def fastKept (order : List α) : List α :=
  (order.foldl (step tile eras k z) ({}, [])).2

/-- **The code that runs keeps exactly the optimal set.** -/
theorem fast_mem_iff (hE : ∀ i, (eras i).Pairwise (· ≠ ·)) (order : List α) (hn : order.Pairwise (· ≠ ·)) (i : α)
    (hi : i ∈ order) : i ∈ fastKept tile eras k z order ↔ S tile eras k order z i := by
  have h : Inv tile eras z ({} : Counts) ([] : List α) := by
    intro t b
    simp
  unfold fastKept
  rw [fast_eq_scan tile eras k z hE order _ [] [] h]
  simp only [List.append_nil, List.mem_reverse]
  exact scan_iff tile eras k order z hn i hi

end Histmap.FastThin
