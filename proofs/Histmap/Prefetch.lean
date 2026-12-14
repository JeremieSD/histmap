/-!
# The prefetch byte cap

Model of `createPrefetcher` in `web/src/border-prefetch.js`.

A range has a known size, so it is counted before it starts. A task (a glyph PBF or a GeoJSON file) has a size
that is known only after it ends, so it can go over the cap. The code comment says that only the tasks in flight
can do this.

Main results:

* `Inv.bound`: `bytes ≤ maxBytes + limit * S`, if no task is larger than `S`.
* `bound_is_reached`: a real sequence of events reaches `maxBytes - 1 + limit * S`, so the bound is almost exact.
* `ranges_only_cap`: with no tasks, `bytes ≤ maxBytes`.
* `Inv.placeLimit`: at most `limit` requests run at once.
-/

namespace Histmap.Prefetch

/-- The state of one chain. `active` = tasks that passed the cap check and did not end. -/
structure State where
  bytes : Nat
  running : Nat
  active : Nat
  deriving Repr, DecidableEq

/-- An event. Each has the guard of the JS code. -/
inductive Event where
  /-- `range`: admitted if `bytes + length ≤ maxBytes`; it counts at once. -/
  | admitRange (length : Nat)
  /-- A range gets a place. -/
  | placeRange
  /-- A range ends. -/
  | freeRange
  /-- `task`: it gets a place, then it passes the second cap check. -/
  | startTask
  /-- A task ends with `size` bytes (0 if it failed). -/
  | endTask (size : Nat)

/-- The state after an event. An event whose guard is false changes nothing. -/
def apply (limit maxBytes S : Nat) (st : State) : Event → State
  | .admitRange n => if st.bytes + n ≤ maxBytes then { st with bytes := st.bytes + n } else st
  | .placeRange => if st.running < limit then { st with running := st.running + 1 } else st
  | .freeRange => if st.active < st.running then { st with running := st.running - 1 } else st
  | .startTask =>
    if st.running < limit ∧ st.bytes < maxBytes
    then { st with running := st.running + 1, active := st.active + 1 } else st
  | .endTask n =>
    if 0 < st.active ∧ n ≤ S
    then { bytes := st.bytes + n, running := st.running - 1, active := st.active - 1 } else st

/-- The invariant. The term `S * active` is the room that the running tasks can still use. -/
structure Inv (limit maxBytes S : Nat) (st : State) : Prop where
  placeLimit : st.running ≤ limit
  activeInPlace : st.active ≤ st.running
  budget : st.bytes + S * st.active ≤ maxBytes + S * limit

theorem Inv.empty (limit maxBytes S : Nat) : Inv limit maxBytes S ⟨0, 0, 0⟩ :=
  ⟨Nat.zero_le _, Nat.zero_le _, by simp⟩

theorem Inv.step {limit maxBytes S : Nat} {st : State} (h : Inv limit maxBytes S st) (e : Event) :
    Inv limit maxBytes S (apply limit maxBytes S st e) := by
  obtain ⟨hp, ha, hb⟩ := h
  cases e with
  | admitRange n =>
    simp only [apply]
    split
    · refine ⟨hp, ha, ?_⟩
      have hle : S * st.active ≤ S * limit := Nat.mul_le_mul_left S (Nat.le_trans ha hp)
      simp only
      omega
    · exact ⟨hp, ha, hb⟩
  | placeRange =>
    simp only [apply]
    split
    · exact ⟨by simp only; omega, by simp only; omega, hb⟩
    · exact ⟨hp, ha, hb⟩
  | freeRange =>
    simp only [apply]
    split
    · exact ⟨by simp only; omega, by simp only; omega, hb⟩
    · exact ⟨hp, ha, hb⟩
  | startTask =>
    simp only [apply]
    split
    · rename_i hg
      have hlt : st.active + 1 ≤ limit := by omega
      have hle : S * (st.active + 1) ≤ S * limit := Nat.mul_le_mul_left S hlt
      refine ⟨by simp only; omega, by simp only; omega, ?_⟩
      simp only
      omega
    · exact ⟨hp, ha, hb⟩
  | endTask n =>
    simp only [apply]
    split
    · rename_i hg
      obtain ⟨hpos, hn⟩ := hg
      refine ⟨by simp only; omega, by simp only; omega, ?_⟩
      simp only
      obtain ⟨a, ha'⟩ : ∃ a, st.active = a + 1 := ⟨st.active - 1, by omega⟩
      rw [ha'] at hb ⊢
      rw [Nat.mul_add, Nat.mul_one] at hb
      simp only [Nat.add_sub_cancel]
      omega
    · exact ⟨hp, ha, hb⟩

theorem Inv.foldl {limit maxBytes S : Nat} (es : List Event) :
    ∀ {st : State}, Inv limit maxBytes S st → Inv limit maxBytes S (es.foldl (apply limit maxBytes S) st) := by
  induction es with
  | nil => exact fun h => h
  | cons e es ih => exact fun h => ih (h.step e)

/-- **The cap, with its overrun.** Today: `limit = 3`, `maxBytes = 8 MiB`, thus `8 MiB + 3 * S`. -/
theorem Inv.bound {limit maxBytes S : Nat} (es : List Event) :
    (es.foldl (apply limit maxBytes S) ⟨0, 0, 0⟩).bytes ≤ maxBytes + S * limit := by
  have := (Inv.foldl es (Inv.empty limit maxBytes S)).budget
  omega

/-- **At most `limit` requests run at once.** -/
theorem place_limit {limit maxBytes S : Nat} (es : List Event) :
    (es.foldl (apply limit maxBytes S) ⟨0, 0, 0⟩).running ≤ limit :=
  (Inv.foldl es (Inv.empty limit maxBytes S)).placeLimit

/-- The trace that reaches the bound: a range fills the cap up to 1 byte, then `3` tasks start before any ends. -/
theorem bound_is_reached :
    let es := [Event.admitRange 99, .startTask, .startTask, .startTask, .endTask 10, .endTask 10, .endTask 10]
    (es.foldl (apply 3 100 10) ⟨0, 0, 0⟩).bytes = 100 - 1 + 3 * 10 := by
  decide

/-- With ranges only (no task runs), the count of bytes obeys the cap with no overrun. -/
theorem ranges_only_cap {limit maxBytes S : Nat} (ns : List Nat) :
    ((ns.map Event.admitRange).foldl (apply limit maxBytes S) ⟨0, 0, 0⟩).bytes ≤ maxBytes := by
  have : ∀ (ns : List Nat) (st : State), st.bytes ≤ maxBytes →
      ((ns.map Event.admitRange).foldl (apply limit maxBytes S) st).bytes ≤ maxBytes := by
    intro ns
    induction ns with
    | nil => exact fun _ h => h
    | cons n ns ih =>
      intro st h
      simp only [List.map_cons, List.foldl_cons]
      apply ih
      simp only [apply]
      split
      · assumption
      · exact h
  exact this ns _ (Nat.zero_le _)

/-- `workerCountFor` in `web/src/workers.js`. -/
def workerCountFor (hardwareConcurrency : Nat) : Nat := max 1 (min 4 (hardwareConcurrency / 2))

/-- The worker count is always in `1..4`. -/
theorem workerCount_range (c : Nat) : 1 ≤ workerCountFor c ∧ workerCountFor c ≤ 4 := by
  unfold workerCountFor
  omega

end Histmap.Prefetch
