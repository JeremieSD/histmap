/-!
# The tile columns of a view

Model of the column loop of `viewTiles` in `web/src/border-prefetch.js`. Here `w` is the west column, in `0..n`, and
`e` is the east column, plus `n` if the view crosses the antimeridian.

Main results: the prefetch asks for each column once (`columns_nodup`), for at most `n` columns
(`columns_length`), and it omits no column of the view (`columns_cover`).
-/

namespace Histmap.ViewTiles

/-- `for (let x = w; x <= e && columns.length < n; x++) columns.push(x % n)`. -/
def columns (w e n : Nat) : List Nat :=
  (List.range' w (min (e + 1 - w) n)).map (· % n)

theorem columns_length (w e n : Nat) : (columns w e n).length ≤ n := by
  simp [columns]
  omega

/-- All columns are real columns. -/
theorem columns_lt {w e n c : Nat} (hn : 0 < n) (h : c ∈ columns w e n) : c < n := by
  simp only [columns, List.mem_map] at h
  obtain ⟨x, _, rfl⟩ := h
  exact Nat.mod_lt _ hn

theorem mod_ne_of_close {a b n : Nat} (hab : a < b) (hb : b < a + n) : a % n ≠ b % n := by
  intro h
  have h0 : (b - a) % n = 0 := Nat.sub_mod_eq_zero_of_mod_eq h.symm
  rw [Nat.mod_eq_of_lt (by omega)] at h0
  omega

/-- **No duplicate requests.** Also when the view crosses the antimeridian or is wider than the world. -/
theorem columns_nodup (w e n : Nat) : (columns w e n).Pairwise (· ≠ ·) := by
  simp only [columns]
  rw [List.pairwise_map]
  have hlt : (List.range' w (min (e + 1 - w) n)).Pairwise (· < ·) := List.pairwise_lt_range'
  refine List.Pairwise.imp_of_mem ?_ hlt
  intro a b ha hb hab
  simp only [List.mem_range'_1] at ha hb
  exact mod_ne_of_close hab (by omega)

/-- **No missing column.** A column between `w` and `e`, directly or after the antimeridian, is in the list. -/
theorem columns_cover {w e n c : Nat} (hw : w < n) (hc : c < n) (h : (w ≤ c ∧ c ≤ e) ∨ c + n ≤ e) :
    c ∈ columns w e n := by
  simp only [columns, List.mem_map, List.mem_range'_1]
  by_cases hwc : w ≤ c
  · have hle : c ≤ e ∨ c + n ≤ e := by omega
    refine ⟨c, ⟨hwc, ?_⟩, Nat.mod_eq_of_lt hc⟩
    omega
  · refine ⟨c + n, ⟨by omega, ?_⟩, ?_⟩
    · have : c + n ≤ e := by omega
      omega
    · simp [Nat.mod_eq_of_lt hc]

/-- The full-world case gives each column once. -/
theorem columns_example : columns 3 6 4 = [3, 0, 1, 2] := by decide

end Histmap.ViewTiles
