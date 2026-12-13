import Histmap.Thin

/-!
# The premise of histmap, and its optimal solution

**The premise.** A person looks at a part of the globe and a period of time. The site is static, so each tile must
contain, before anyone asks, what any of these people can want to see. A tile cannot hold all its items.

**The promise that this makes exact.** In each tile, for each time bucket, the `k` most important items of that
tile and bucket are in the tile.

Main results:

* `optimal_feasible`, `optimal_necessary`, `optimal_minimum`: the set `S` of all top-`k` items keeps the promise,
  each item of `S` is necessary, and thus no smaller set keeps it. The optimal solution is unique.
* `optimal_monotone`: an item of `S` at a zoom is in `S` at each higher zoom. Thus the optimal solution needs
  NO inheritance rule. A count of all items at each zoom is sufficient.
* `scan_iff`: the one-pass algorithm that `builder/src/thin.rs` uses computes exactly `S`.
* `optimal_size`: a tile has at most `buckets × k` items.
* `window_top_k`: for a window that is a union of buckets, the `k` most important items of the window are in `S`.
* `overlap_iff_touches`: for such a window, the time filter of the site and the buckets agree.
* `old_rule_breaks_promise`: the earlier rule with inheritance does not keep the promise.
* `presets_aligned_new`, `today_not_aligned_old`: the "Today" button was not aligned to the old buckets.
-/

set_option linter.unusedSectionVars false
set_option linter.deprecated false

namespace Histmap.Premise

variable {α β : Type} [DecidableEq α] [DecidableEq β]
variable (tile : Nat → α → β) (eras : α → List Nat) (k : Nat) (order : List α)

/-- The item `j` is in tile `t` and in bucket `b` at zoom `z`. -/
def inB (z : Nat) (t : β) (b : Nat) (j : α) : Bool := decide (tile z j = t ∧ b ∈ eras j)

/-- The `k` most important items of a tile and a bucket. `order` is the order of importance, then QID. -/
def topK (z : Nat) (t : β) (b : Nat) : List α := (order.filter (inB tile eras z t b)).take k

/-- The optimal solution: an item is in `S` if it is in a top-`k` list of its own tile. -/
def S (z : Nat) (i : α) : Prop := ∃ b, b ∈ eras i ∧ i ∈ topK tile eras k order z (tile z i) b

/-- A rule for what a zoom keeps obeys the promise if each top-`k` list is kept. -/
def Keeps (K : α → Prop) (z : Nat) : Prop := ∀ t b j, j ∈ topK tile eras k order z t b → K j

theorem inB_of_mem_topK {z : Nat} {t : β} {b : Nat} {j : α} (h : j ∈ topK tile eras k order z t b) :
    tile z j = t ∧ b ∈ eras j := by
  have := (List.mem_filter.1 (List.mem_of_mem_take h)).2
  simpa [inB] using this

/-- **`S` keeps the promise.** -/
theorem optimal_feasible (z : Nat) : Keeps tile eras k order (S tile eras k order z) z := by
  intro t b j hj
  obtain ⟨ht, hb⟩ := inB_of_mem_topK tile eras k order hj
  subst ht
  exact ⟨b, hb, hj⟩

/-- **Each item of `S` is necessary.** Each rule that keeps the promise keeps `S`. -/
theorem optimal_necessary {K : α → Prop} {z : Nat} (h : Keeps tile eras k order K z) {i : α}
    (hi : S tile eras k order z i) : K i := by
  obtain ⟨b, _, hm⟩ := hi
  exact h _ b i hm

theorem length_le_of_nodup_subset : ∀ {l m : List α}, l.Pairwise (· ≠ ·) → (∀ x, x ∈ l → x ∈ m) →
    l.length ≤ m.length
  | [], _, _, _ => by simp
  | a :: l, m, hn, hs => by
    have hrest := List.pairwise_cons.1 hn
    have hma : a ∈ m := hs a (List.mem_cons_self ..)
    have hsub : ∀ x, x ∈ l → x ∈ m.erase a := by
      intro x hx
      have hne : x ≠ a := fun h => hrest.1 x hx h.symm
      exact (List.mem_erase_of_ne hne).2 (hs x (List.mem_cons_of_mem _ hx))
    have ih := length_le_of_nodup_subset hrest.2 hsub
    rw [List.length_erase_of_mem hma] at ih
    have hpos : 0 < m.length := List.length_pos_of_mem hma
    simp only [List.length_cons]
    omega

open Classical in
/-- **No smaller set keeps the promise.** If a list `K` keeps the promise, it has at least as many items as `S`. -/
theorem optimal_minimum (hn : order.Pairwise (· ≠ ·)) {z : Nat} {K : List α}
    (h : Keeps tile eras k order (· ∈ K) z) :
    (order.filter fun i => decide (S tile eras k order z i)).length ≤ K.length := by
  apply length_le_of_nodup_subset (hn.filter _)
  intro x hx
  have hs := (List.mem_filter.1 hx).2
  exact optimal_necessary tile eras k order h (by simpa using hs)

/-! ## Rank: the number of items in front -/

/-- The number of items with `p` in front of the first `i` in the list. -/
def ahead (p : α → Bool) : List α → α → Nat
  | [], _ => 0
  | x :: l, i => if x = i then 0 else (if p x then 1 else 0) + ahead p l i

theorem mem_take_filter_iff (p : α → Bool) (i : α) (hp : p i = true) :
    ∀ (l : List α) (n : Nat), i ∈ (l.filter p).take n ↔ i ∈ l ∧ ahead p l i < n
  | [], n => by simp [ahead]
  | x :: l, n => by
    have ih := mem_take_filter_iff p i hp l
    by_cases hx : x = i
    · subst hx
      cases n with
      | zero => simp [ahead]
      | succ m => simp [ahead, hp]
    · have hne : i ≠ x := fun h => hx h.symm
      have ha : ahead p (x :: l) i = (if p x then 1 else 0) + ahead p l i := by simp [ahead, hx]
      rw [ha]
      by_cases hpx : p x = true
      · rw [List.filter_cons_of_pos hpx, if_pos hpx]
        cases n with
        | zero => simp
        | succ m =>
          have hlt : 1 + ahead p l i < m + 1 ↔ ahead p l i < m := by omega
          simp only [List.take_succ_cons, List.mem_cons, hne, false_or, ih m, hlt]
      · rw [List.filter_cons_of_neg hpx, if_neg hpx, Nat.zero_add]
        simp only [List.mem_cons, hne, false_or]
        exact ih n

theorem ahead_mono {p q : α → Bool} (h : ∀ x, p x = true → q x = true) (i : α) :
    ∀ l : List α, ahead p l i ≤ ahead q l i
  | [] => by simp [ahead]
  | x :: l => by
    have ih := ahead_mono h i l
    simp only [ahead]
    split
    · exact Nat.le_refl _
    · by_cases hp : p x = true
      · rw [if_pos hp, if_pos (h x hp)]
        omega
      · rw [if_neg hp]
        split <;> omega

theorem mem_topK_iff {z : Nat} {b : Nat} {i : α} (hb : b ∈ eras i) :
    i ∈ topK tile eras k order z (tile z i) b ↔
      i ∈ order ∧ ahead (inB tile eras z (tile z i) b) order i < k :=
  mem_take_filter_iff _ i (by simp [inB, hb]) order k

/-- **An item that is optimal at a zoom is optimal at each higher zoom.** A tile at a higher zoom is a part of a
tile at a lower zoom, thus fewer items are in front. The optimal solution needs no inheritance rule. -/
theorem optimal_monotone
    (nested : ∀ z z' i j, z' ≤ z → tile z i = tile z j → tile z' i = tile z' j)
    {z z' : Nat} (hz : z' ≤ z) {i : α} (h : S tile eras k order z' i) : S tile eras k order z i := by
  obtain ⟨b, hb, hm⟩ := h
  refine ⟨b, hb, ?_⟩
  obtain ⟨hmem, hlt⟩ := (mem_topK_iff tile eras k order hb).1 hm
  refine (mem_topK_iff tile eras k order hb).2 ⟨hmem, ?_⟩
  have hle : ahead (inB tile eras z (tile z i) b) order i ≤ ahead (inB tile eras z' (tile z' i) b) order i := by
    apply ahead_mono
    intro x hx
    simp only [inB, decide_eq_true_eq] at hx ⊢
    exact ⟨nested z z' x i hz hx.1, hx.2⟩
  omega

/-! ## The one-pass algorithm -/

/-- One zoom of `min_zooms`. `front` holds the items that the pass has seen. An item is kept if it is below `k`
in at least one of its buckets. All items count, also the items that are not kept. -/
def scan (z : Nat) : List α → List α → List α
  | _, [] => []
  | front, i :: rest =>
    let fits := (eras i).any fun b => decide ((front.filter (inB tile eras z (tile z i) b)).length < k)
    (if fits then [i] else []) ++ scan z (i :: front) rest

theorem ahead_append (p : α → Bool) (i : α) (hi : i ∉ (([] : List α))) : ∀ (front rest : List α), i ∉ front →
    ahead p (front.reverse ++ rest) i = (front.filter p).length + ahead p rest i := by
  intro front
  induction front with
  | nil => simp
  | cons x xs ih =>
    intro rest hnot
    have hx : x ≠ i := fun h => hnot (h ▸ List.mem_cons_self ..)
    have hxs : i ∉ xs := fun h => hnot (List.mem_cons_of_mem _ h)
    simp only [List.reverse_cons, List.append_assoc, List.singleton_append]
    rw [ih (x :: rest) hxs]
    simp only [ahead, hx, ↓reduceIte, List.filter_cons]
    split <;> simp <;> omega

theorem ahead_self (p : α → Bool) (i : α) (rest : List α) : ahead p (i :: rest) i = 0 := by
  simp [ahead]

theorem scan_mem_iff (z : Nat) (i : α) : ∀ (rest front : List α),
    i ∉ front → (i :: rest).Pairwise (· ≠ ·) →
    (i ∈ scan tile eras k z front (i :: rest) ↔
      (eras i).any (fun b => decide ((front.filter (inB tile eras z (tile z i) b)).length < k)) = true) := by
  intro rest front _ hn
  have hnot : ∀ (r f : List α), i ∉ r → i ∉ scan tile eras k z f r := by
    intro r
    induction r with
    | nil => intro f _; simp [scan]
    | cons x xs ih =>
      intro f hr h
      have hx : x ≠ i := fun e => hr (e ▸ List.mem_cons_self ..)
      have hxs : i ∉ xs := fun e => hr (List.mem_cons_of_mem _ e)
      simp only [scan, List.mem_append] at h
      rcases h with h | h
      · split at h
        · simp at h; exact hx h.symm
        · simp at h
      · exact ih _ hxs h
  have hrest : i ∉ rest := fun h => (List.pairwise_cons.1 hn).1 i h rfl
  simp only [scan, List.mem_append]
  constructor
  · rintro (h | h)
    · split at h
      · assumption
      · simp at h
    · exact absurd h (hnot _ _ hrest)
  · intro h
    left
    simp [h]

/-- **The algorithm computes exactly `S`.** The list `order` has no duplicates and `i` is in it. -/
theorem scan_iff (z : Nat) (hn : order.Pairwise (· ≠ ·)) (i : α) (hi : i ∈ order) :
    i ∈ scan tile eras k z [] order ↔ S tile eras k order z i := by
  -- The general form: `order = front.reverse ++ l`.
  have gen : ∀ (l front : List α), (front.reverse ++ l).Pairwise (· ≠ ·) → i ∈ l → i ∉ front →
      (i ∈ scan tile eras k z front l ↔ ∃ b, b ∈ eras i ∧
        ahead (inB tile eras z (tile z i) b) (front.reverse ++ l) i < k) := by
    intro l
    induction l with
    | nil => intro _ _ h; cases h
    | cons x xs ih =>
      intro front hp hm hf
      have hsuffix : (x :: xs).Pairwise (· ≠ ·) := (List.pairwise_append.1 hp).2.1
      by_cases hx : x = i
      · subst hx
        rw [scan_mem_iff tile eras k z x xs front hf hsuffix]
        simp only [List.any_eq_true, decide_eq_true_eq]
        constructor
        · rintro ⟨b, hb, hlt⟩
          refine ⟨b, hb, ?_⟩
          rw [ahead_append _ _ (by simp) _ _ hf, ahead_self]
          omega
        · rintro ⟨b, hb, hlt⟩
          refine ⟨b, hb, ?_⟩
          rw [ahead_append _ _ (by simp) _ _ hf, ahead_self] at hlt
          omega
      · have hxs : i ∈ xs := by
          rcases List.mem_cons.1 hm with h | h
          · exact absurd h.symm hx
          · exact h
        have heq : front.reverse ++ x :: xs = (x :: front).reverse ++ xs := by simp
        have hf' : i ∉ x :: front := by
          intro h
          rcases List.mem_cons.1 h with h | h
          · exact hx h.symm
          · exact hf h
        rw [heq] at hp ⊢
        have ih' := ih (x :: front) hp hxs hf'
        simp only [scan, List.mem_append]
        constructor
        · rintro (h | h)
          · split at h
            · simp at h; exact absurd h.symm hx
            · simp at h
          · exact ih'.1 h
        · intro h
          exact Or.inr (ih'.2 h)
  have h0 := gen order [] (by simpa using hn) hi (by simp)
  simp only [List.reverse_nil, List.nil_append] at h0
  rw [h0]
  constructor
  · rintro ⟨b, hb, hlt⟩
    exact ⟨b, hb, (mem_topK_iff tile eras k order hb).2 ⟨hi, hlt⟩⟩
  · rintro ⟨b, hb, hm⟩
    exact ⟨b, hb, ((mem_topK_iff tile eras k order hb).1 hm).2⟩

/-! ## The size of a tile -/

theorem length_flatMap_le {γ : Type} (E : List γ) (f : γ → List α) (c : Nat) (h : ∀ b, (f b).length ≤ c) :
    (E.flatMap f).length ≤ E.length * c := by
  induction E with
  | nil => simp
  | cons a as ih =>
    have := h a
    simp only [List.flatMap_cons, List.length_append, List.length_cons, Nat.add_mul]
    omega

/-- **The bound on a tile.** All items of `S` in tile `t` are in the union of `E.length` lists of at most `k`
items. Today: 26 buckets and `k = 60`, thus 1560. -/
theorem optimal_size (hn : order.Pairwise (· ≠ ·)) {E : List Nat} (hE : ∀ i, ∀ b, b ∈ eras i → b ∈ E)
    (z : Nat) (t : β) (T : List α) (hT : T.Pairwise (· ≠ ·))
    (hmem : ∀ j, j ∈ T → tile z j = t ∧ S tile eras k order z j) :
    T.length ≤ E.length * k := by
  have hsub : ∀ j, j ∈ T → j ∈ E.flatMap (topK tile eras k order z t) := by
    intro j hj
    obtain ⟨ht, b, hb, hm⟩ := hmem j hj
    rw [ht] at hm
    exact List.mem_flatMap.2 ⟨b, hE j b hb, hm⟩
  have h1 := length_le_of_nodup_subset hT hsub
  have h2 := length_flatMap_le E (topK tile eras k order z t) k (fun b => by simp [topK]; omega)
  omega

/-! ## Windows of time -/

/-- The item `j` is in tile `t` and in a bucket of the window `B`. -/
def inW (z : Nat) (t : β) (B : List Nat) (j : α) : Bool := decide (tile z j = t ∧ ∃ b, b ∈ B ∧ b ∈ eras j)

/-- **Any window made of buckets shows its true top `k`.** The tile holds them, thus the filter of the site
finds them. Different windows do not need different tiles. -/
theorem window_top_k {z : Nat} {t : β} {B : List Nat} {i : α}
    (h : i ∈ (order.filter (inW tile eras z t B)).take k) : S tile eras k order z i := by
  have hp := (List.mem_filter.1 (List.mem_of_mem_take h)).2
  simp only [inW, decide_eq_true_eq] at hp
  obtain ⟨ht, b, hbB, hb⟩ := hp
  subst ht
  have hw := (mem_take_filter_iff _ i (by simp [inW]; exact ⟨b, hbB, hb⟩) order k).1 h
  refine ⟨b, hb, (mem_topK_iff tile eras k order hb).2 ⟨hw.1, ?_⟩⟩
  have hle : ahead (inB tile eras z (tile z i) b) order i ≤ ahead (inW tile eras z (tile z i) B) order i := by
    apply ahead_mono
    intro x hx
    simp only [inB, inW, decide_eq_true_eq] at hx ⊢
    exact ⟨hx.1, b, hbB, hx.2⟩
  omega

/-- A list of buckets that fills `[f, t]` with no gap: the check of a window against a partition. -/
def chain : Int → List (Int × Int) → Int → Bool
  | _, [], _ => false
  | f, [(a, b)], t => a == f && b == t
  | f, (a, b) :: r, t => a == f && chain (b + 1) r t

theorem chain_inside : ∀ (l : List (Int × Int)) (f t : Int), chain f l t = true → (∀ p, p ∈ l → p.1 ≤ p.2) →
    ∀ p, p ∈ l → f ≤ p.1 ∧ p.2 ≤ t
  | [], _, _, h, _, _, _ => by simp [chain] at h
  | [(a, b)], f, t, h, hv, p, hp => by
    simp only [chain, Bool.and_eq_true, beq_iff_eq] at h
    simp only [List.mem_singleton] at hp
    subst hp
    simp only
    omega
  | (a, b) :: c :: r, f, t, h, hv, p, hp => by
    simp only [chain, Bool.and_eq_true, beq_iff_eq] at h
    have hab := hv (a, b) (List.mem_cons_self ..)
    simp only at hab
    have ih := chain_inside (c :: r) (b + 1) t h.2 (fun q hq => hv q (List.mem_cons_of_mem _ hq))
    rcases List.mem_cons.1 hp with rfl | hq
    · have hc := ih c (List.mem_cons_self ..)
      have hcv := hv c (List.mem_cons_of_mem _ (List.mem_cons_self ..))
      simp only
      omega
    · have := ih p hq
      omega

theorem chain_cover : ∀ (l : List (Int × Int)) (f t : Int), chain f l t = true → ∀ y, f ≤ y → y ≤ t →
    ∃ p, p ∈ l ∧ p.1 ≤ y ∧ y ≤ p.2
  | [], _, _, h, _, _, _ => by simp [chain] at h
  | [(a, b)], f, t, h, y, h1, h2 => by
    simp only [chain, Bool.and_eq_true, beq_iff_eq] at h
    exact ⟨(a, b), List.mem_singleton.2 rfl, by simp only; omega, by simp only; omega⟩
  | (a, b) :: c :: r, f, t, h, y, h1, h2 => by
    simp only [chain, Bool.and_eq_true, beq_iff_eq] at h
    by_cases hy : y ≤ b
    · exact ⟨(a, b), List.mem_cons_self .., by simp only; omega, hy⟩
    · obtain ⟨p, hp, hq⟩ := chain_cover (c :: r) (b + 1) t h.2 y (by omega) h2
      exact ⟨p, List.mem_cons_of_mem _ hp, hq⟩

/-- `lo <= b && hi >= a` in `era_mask`. -/
def touches (s e : Int) (p : Int × Int) : Prop := s ≤ p.2 ∧ p.1 ≤ e

/-- **The time filter and the buckets agree.** If the buckets `l` fill the window `[f, t]`, an item with the dates
`[s, e]` overlaps the window exactly if it touches a bucket of `l`. -/
theorem overlap_iff_touches (l : List (Int × Int)) {f t s e : Int} (hse : s ≤ e) (hft : f ≤ t) (hc : chain f l t = true)
    (hv : ∀ p, p ∈ l → p.1 ≤ p.2) : (s ≤ t ∧ f ≤ e) ↔ ∃ p, p ∈ l ∧ touches s e p := by
  constructor
  · rintro ⟨h1, h2⟩
    obtain ⟨p, hp, hq⟩ := chain_cover l f t hc (max s f) (by omega) (by omega)
    exact ⟨p, hp, by omega, by omega⟩
  · rintro ⟨p, hp, h1, h2⟩
    have := chain_inside l f t hc hv p hp
    have := hv p hp
    constructor <;> omega

/-! ## The buckets that the site needs -/

/-- Stands for "no limit" at the ends of the time scale: the first handle at its minimum, the last at today. -/
def inf : Int := 1000000000

/-- The eight eras of the first version. -/
def oldEras : List (Int × Int) :=
  [(-inf, -500), (-499, 499), (500, 999), (1000, 1499), (1500, 1799), (1800, 1899), (1900, 1949), (1950, inf)]

/-- The boundaries that the ticks of the slider and the buttons need. -/
def requiredEras : List (Int × Int) :=
  [(-inf, -500), (-499, 499), (500, 999), (1000, 1499), (1500, 1799), (1800, 1899), (1900, 1949), (1950, 1999),
    (2000, inf)]

/-- The eras of `builder/src/eras.rs`: the required boundaries, and the cheapest cuts for the real data. -/
def newEras : List (Int × Int) :=
  [(-inf, -1501), (-1500, -500), (-499, 499), (500, 999), (1000, 1149), (1150, 1329), (1330, 1499), (1500, 1619), (1620, 1729), (1730, 1799), (1800, 1829), (1830, 1849), (1850, 1866), (1867, 1884), (1885, 1899), (1900, 1919), (1920, 1934), (1935, 1949), (1950, 1962), (1963, 1974), (1975, 1987), (1988, 1999), (2000, 2011), (2012, inf)]

/-- `eraPresets` in `web/src/timescale.js`, without "All". -/
def presets : List (Int × Int) :=
  [(-inf, 499), (500, 1499), (1500, 1799), (1800, 1899), (1900, 1999), (2000, inf)]

/-- The buckets of `l` that are inside a window. -/
def within (l : List (Int × Int)) (w : Int × Int) : List (Int × Int) :=
  l.filter fun p => decide (w.1 ≤ p.1) && decide (p.2 ≤ w.2)

/-- The window is a union of buckets of `l`. -/
def aligned (l : List (Int × Int)) (w : Int × Int) : Bool := chain w.1 (within l w) w.2

/-- **All buttons are aligned to the new eras, and also the button "All".** -/
theorem presets_aligned_new : (((-inf, inf) :: presets).all (aligned newEras)) = true := by decide

theorem each_slider_window_aligned_new : requiredEras.all (aligned newEras) = true := by decide

/-- **The old eras did not have the button "Today".** The top `k` of 2000-today was not promised. -/
theorem today_not_aligned_old : aligned oldEras (2000, inf) = false := by decide

/-- The windows between the tick marks of the slider, and the buttons. -/
def declared : List (Int × Int) := requiredEras ++ presets

/-- The partition with neighbours `n` and `n + 1` merged. -/
def merged (n : Nat) : List (Int × Int) :=
  requiredEras.take n ++ [((requiredEras.getD n (0, 0)).1, (requiredEras.getD (n + 1) (0, 0)).2)] ++ requiredEras.drop (n + 2)

/-- **The required eras keep all declared windows, and no bucket is extra.** If two neighbours merge, a declared window
is lost. The declared windows include the eras, so this says only that the slider ticks and the buttons need
these boundaries. -/
theorem no_bucket_is_extra :
    declared.all (aligned requiredEras) = true ∧
      (List.range 8).all (fun n => !(declared.all (aligned (merged n)))) = true := by
  decide

/-! ## The earlier rule -/

open Histmap.Thin in
/-- **The earlier rule with inheritance does not keep the promise.** The test case of `thin.rs`, limit 2. In tile
(0, 0) at zoom 1, era 8 has the items N, P, M in this order. The top 2 are N and P, but the earlier rule keeps
N and M, the least important of the three. It shows P only at zoom 2. -/
theorem old_rule_breaks_promise :
    let n : Input := ⟨0, 0, [8], 1⟩
    let q : Input := ⟨3, 3, [8], 2⟩
    let p : Input := ⟨1, 1, [8], 3⟩
    let m : Input := ⟨0, 1, [7, 8], 4⟩
    let order := [n, q, p, m]
    p ∈ topK (tileOf 2) Input.eras 2 order 1 (0, 0) 8 ∧
      p ∉ keptThrough (tileOf 2) Input.eras 2 order 1 ∧
      m ∈ keptThrough (tileOf 2) Input.eras 2 order 1 := by
  decide

end Histmap.Premise
