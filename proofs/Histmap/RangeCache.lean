/-!
# The byte-range cache

Model of `createRangeCache` in `web/src/archive-cache.js`. The list `ranges` has the least recently used key
first, as the JS `Map`. A key has one size, because the archive bytes do not change during a page load.

A load has three states: not started, `pending` (the fetch runs), and `settled` (`keep` is done but `finally`
has not yet removed the promise from `loads`). In JS, other code can run between `then` and `finally`.

Main results:

* `Inv.step`: each event keeps these true: `bytes` is the sum of the sizes, `bytes ≤ maxBytes`, no key is
  twice in the cache, and no key has two fetches (`single flight`).
* `keep_retains`: a new range that fits survives its own eviction.
* `evict_only_oldest`: eviction removes only a run of the oldest ranges.
* `double_keep_breaks_count`: `keep` needs a new key. The invariant on `pending` supplies this.
-/

set_option linter.unusedSectionVars false
set_option linter.deprecated false

namespace Histmap.RangeCache

variable {κ : Type} [DecidableEq κ] (size : κ → Nat)

/-- The sum of the sizes. -/
def sum : List κ → Nat
  | [] => 0
  | k :: l => size k + sum l

theorem sum_append (a b : List κ) : sum size (a ++ b) = sum size a + sum size b := by
  induction a with
  | nil => simp [sum]
  | cons x xs ih => simp only [List.cons_append, sum, ih]; omega

/-- The eviction loop of `keep`. Returns the remaining list and the remaining byte count. -/
def evict (maxBytes : Nat) : List κ → Nat → List κ × Nat
  | [], b => ([], b)
  | k :: l, b => if b ≤ maxBytes then (k :: l, b) else evict maxBytes l (b - size k)

/-- `keep(key, value)`. -/
def keep (maxBytes : Nat) (ranges : List κ) (bytes : Nat) (k : κ) : List κ × Nat :=
  if size k > maxBytes then (ranges, bytes) else evict size maxBytes (ranges ++ [k]) (bytes + size k)

theorem evict_spec (maxBytes : Nat) : ∀ (l : List κ) (b : Nat), b = sum size l →
    (evict size maxBytes l b).2 = sum size (evict size maxBytes l b).1 ∧
    (evict size maxBytes l b).2 ≤ maxBytes ∧
    (evict size maxBytes l b).1 <:+ l
  | [], b, h => by simp_all [evict, sum]
  | k :: l, b, h => by
    unfold evict
    split
    · exact ⟨h, by assumption, List.suffix_refl _⟩
    · have hs : b - size k = sum size l := by simp only [sum] at h; omega
      have ih := evict_spec maxBytes l (b - size k) hs
      exact ⟨ih.1, ih.2.1, ih.2.2.trans (List.suffix_cons _ _)⟩

/-- **Eviction removes only the oldest ranges**: the result is a suffix of the old list plus the new key. -/
theorem evict_only_oldest (maxBytes : Nat) (l : List κ) (b : Nat) (h : b = sum size l) :
    (evict size maxBytes l b).1 <:+ l :=
  (evict_spec size maxBytes l b h).2.2

theorem evict_keeps_last (maxBytes : Nat) (k : κ) (hk : size k ≤ maxBytes) :
    ∀ (l : List κ) (b : Nat), b = sum size (l ++ [k]) → k ∈ (evict size maxBytes (l ++ [k]) b).1
  | [], b, h => by
    have : b ≤ maxBytes := by simp only [List.nil_append, sum] at h; omega
    simp [evict, this]
  | x :: l, b, h => by
    simp only [List.cons_append, evict]
    split
    · simp
    · apply evict_keeps_last maxBytes k hk l
      simp only [List.cons_append, sum] at h
      omega

/-- **A new range that fits stays.** The eviction cannot remove the range that it makes room for. -/
theorem keep_retains (maxBytes : Nat) (ranges : List κ) (k : κ) (hk : size k ≤ maxBytes) :
    k ∈ (keep size maxBytes ranges (sum size ranges) k).1 := by
  unfold keep
  rw [if_neg (by omega)]
  apply evict_keeps_last size maxBytes k hk
  rw [sum_append]
  simp [sum]

/-- `keep` with a key that the cache has already counts the bytes twice. JS `Map.set` keeps one entry. -/
theorem double_keep_breaks_count :
    let size : Nat → Nat := fun _ => 1
    let r := keep size 8 [7] (sum size [7]) 7
    -- The count says 2 bytes, but only one key of 1 byte exists.
    r.2 = 2 ∧ r.1.eraseDups = [7] := by
  decide

/-! ## All events of a page load -/

/-- The state of the cache. -/
structure State (κ : Type) where
  ranges : List κ
  pending : List κ
  settled : List κ
  bytes : Nat

/-- `load`: a hit moves the key to the end; a load that runs is shared; otherwise a fetch starts. -/
def request (st : State κ) (k : κ) : State κ :=
  if k ∈ st.ranges then { st with ranges := st.ranges.filter (· ≠ k) ++ [k] }
  else if k ∈ st.pending ∨ k ∈ st.settled then st
  else { st with pending := k :: st.pending }

/-- The `then` of the fetch: `keep` runs. -/
def settle (maxBytes : Nat) (st : State κ) (k : κ) : State κ :=
  let r := keep size maxBytes st.ranges st.bytes k
  { ranges := r.1, bytes := r.2, pending := st.pending.filter (· ≠ k), settled := k :: st.settled }

/-- The `finally` of a fetch that succeeded. -/
def finish (st : State κ) (k : κ) : State κ := { st with settled := st.settled.filter (· ≠ k) }

/-- A fetch that failed: nothing goes into the cache. -/
def fail (st : State κ) (k : κ) : State κ := { st with pending := st.pending.filter (· ≠ k) }

/-- An event of the cache. -/
inductive Event (κ : Type) where
  | request (k : κ)
  | settle (k : κ)
  | finish (k : κ)
  | fail (k : κ)

/-- The state after an event. A fetch can settle only if it is pending. -/
def apply (maxBytes : Nat) (st : State κ) : Event κ → State κ
  | .request k => request st k
  | .settle k => if k ∈ st.pending then settle size maxBytes st k else st
  | .finish k => finish st k
  | .fail k => if k ∈ st.pending then fail st k else st

/-- The invariant of the cache. -/
structure Inv (maxBytes : Nat) (st : State κ) : Prop where
  count : st.bytes = sum size st.ranges
  cap : st.bytes ≤ maxBytes
  nodup : st.ranges.Pairwise (· ≠ ·)
  singleFlight : st.pending.Pairwise (· ≠ ·)
  fresh : ∀ k, k ∈ st.pending → k ∉ st.ranges

theorem Inv.empty (maxBytes : Nat) : Inv size maxBytes (⟨[], [], [], 0⟩ : State κ) :=
  ⟨rfl, Nat.zero_le _, List.Pairwise.nil, List.Pairwise.nil, by simp⟩

theorem sum_filter_add (k : κ) : ∀ l : List κ, l.Pairwise (· ≠ ·) → k ∈ l →
    sum size (l.filter (· ≠ k)) + size k = sum size l
  | [], _, h => by cases h
  | x :: l, hp, hm => by
    have hrest := (List.pairwise_cons.1 hp)
    rcases List.mem_cons.1 hm with rfl | hl
    · have hf : l.filter (· ≠ k) = l := by
        apply List.filter_eq_self.2
        intro a ha
        have := hrest.1 a ha
        simp only [ne_eq, decide_eq_true_eq]
        exact fun h => this h.symm
      rw [List.filter_cons_of_neg (by simp), hf]
      simp only [sum]
      omega
    · have hne : x ≠ k := hrest.1 k hl
      have ih := sum_filter_add k l hrest.2 hl
      rw [List.filter_cons_of_pos (by simpa using hne)]
      simp only [sum]
      omega

theorem Inv.request {maxBytes : Nat} {st : State κ} (h : Inv size maxBytes st) (k : κ) :
    Inv size maxBytes (request st k) := by
  unfold Histmap.RangeCache.request
  split
  · rename_i hk
    have hs := sum_filter_add size k st.ranges h.nodup hk
    refine ⟨?_, ?_, ?_, h.singleFlight, ?_⟩
    · simp only [sum_append, sum]
      have := h.count
      omega
    · have := h.count
      have := h.cap
      simp only
      omega
    · simp only
      refine List.pairwise_append.2 ⟨h.nodup.filter _, List.pairwise_singleton _ _, ?_⟩
      intro a ha b hb
      simp only [List.mem_singleton] at hb
      subst hb
      simpa using (List.mem_filter.1 ha).2
    · intro p hp hpr
      simp only [List.mem_append, List.mem_filter, List.mem_singleton] at hpr
      rcases hpr with hpr | rfl
      · exact h.fresh p hp hpr.1
      · exact h.fresh p hp hk
  · split
    · exact h
    · rename_i hk hn
      refine ⟨h.count, h.cap, h.nodup, ?_, ?_⟩
      · refine List.pairwise_cons.2 ⟨?_, h.singleFlight⟩
        intro a ha heq
        exact hn (Or.inl (heq ▸ ha))
      · intro p hp
        rcases List.mem_cons.1 hp with rfl | hl
        · exact hk
        · exact h.fresh p hl

theorem Inv.settle {maxBytes : Nat} {st : State κ} (h : Inv size maxBytes st) {k : κ} (hp : k ∈ st.pending) :
    Inv size maxBytes (settle size maxBytes st k) := by
  have hfresh := h.fresh k hp
  have hpend : ∀ p, p ∈ st.pending.filter (· ≠ k) → p ∈ st.pending ∧ p ≠ k := by
    intro p hq
    simpa using List.mem_filter.1 hq
  unfold Histmap.RangeCache.settle keep
  split
  · exact ⟨h.count, h.cap, h.nodup, h.singleFlight.filter _,
      fun p hq => h.fresh p (hpend p hq).1⟩
  · have hsum : st.bytes + size k = sum size (st.ranges ++ [k]) := by
      rw [sum_append]; simp [sum, h.count]
    have hs := evict_spec size maxBytes (st.ranges ++ [k]) _ hsum
    have hnd : (st.ranges ++ [k]).Pairwise (· ≠ ·) := by
      refine List.pairwise_append.2 ⟨h.nodup, List.pairwise_singleton _ _, ?_⟩
      intro a ha b hb
      simp only [List.mem_singleton] at hb
      subst hb
      exact fun heq => hfresh (heq ▸ ha)
    refine ⟨hs.1, hs.2.1, hnd.sublist hs.2.2.sublist, h.singleFlight.filter _, ?_⟩
    intro p hq hmem
    have hp2 := hpend p hq
    have := hs.2.2.subset hmem
    simp only [List.mem_append, List.mem_singleton] at this
    rcases this with h1 | h1
    · exact h.fresh p hp2.1 h1
    · exact hp2.2 h1

/-- **The invariant holds after each event.** -/
theorem Inv.step {maxBytes : Nat} {st : State κ} (h : Inv size maxBytes st) (e : Event κ) :
    Inv size maxBytes (apply size maxBytes st e) := by
  cases e with
  | request k => exact h.request size k
  | settle k =>
    simp only [apply]
    split
    · exact h.settle size (by assumption)
    · exact h
  | finish k => exact ⟨h.count, h.cap, h.nodup, h.singleFlight, h.fresh⟩
  | fail k =>
    simp only [apply]
    split
    · refine ⟨h.count, h.cap, h.nodup, h.singleFlight.filter _, ?_⟩
      intro p hq
      exact h.fresh p (List.mem_filter.1 hq).1
    · exact h

/-- **The cap holds for each sequence of events.** The cache never holds more than `maxBytes`. -/
theorem cap_after_events (maxBytes : Nat) (events : List (Event κ)) :
    let st := events.foldl (apply size maxBytes) (⟨[], [], [], 0⟩ : State κ)
    Inv size maxBytes st := by
  have : ∀ (es : List (Event κ)) (s : State κ), Inv size maxBytes s →
      Inv size maxBytes (es.foldl (apply size maxBytes) s) := by
    intro es
    induction es with
    | nil => exact fun _ h => h
    | cons e es ih => exact fun s h => ih _ (h.step size e)
  exact this events _ (Inv.empty size maxBytes)

end Histmap.RangeCache
