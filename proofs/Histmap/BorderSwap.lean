/-!
# The era change and the double-buffered border swap

Model of `settle`, `showGlobe`, `syncBorders`, `stageBorderTiles`, `setBorderTiles`, `swapBorders`, `keepPlan`
and `borderArchivesOnMap` in `web/src/main.js`, of `keepBorders` in `web/src/border-swap.js`, and of
`createBorderStore` in `web/src/borders.js`.

Each `await` of the real code is a point where other code can run. Thus each continuation after an `await`
is one event, and events can come in any order. A task that an event names is kept in a table by its
generation number, as the local `my` of the JS.

Part 1 models the map and the tasks. Part 2 adds the archive store.

Main results:

* `era_of_last_click`, `era_of_range`, `borders_of_range`: when no live work remains, the map shows the era of the
  last range input. Each role shows the snapshot of that range, or all sources are empty after a failure that the
  page reports (goal a).
* `stale_changes_nothing`: an event of a task that a newer task replaced does not change what the map shows (goal b).
* `MapInv`, `quiet_no_leak`: each source on the map is in a slot or waits to go. When no live work remains, nothing
  waits and each role has one source (goal d).
* `reach_quiet`: with no new input, a finite run of events ends all live work (goal d, no permanent wait).
* `archive_closed_while_shown`: **a counterexample to goal c.** A running `syncBorders` holds an open archive
  that the store can close, because `inUse` does not know of it.
* `shown_archive_open`: goal c holds in each run in which the store evicts no archive that a task holds.
* `pinned_safe`: goal c holds in all runs if the held archives count as in use. This repair is not in the code.

Limits of the model:

* A range (`state.from`, `state.to`) is one number. A source and its layers are one object, so the model does not
  show that the name layers go early, the layer order, or the moves of `swapBorders`.
* MapLibre is not modelled. `setStyle` with a diff is applied at once. The events `styleLoad` and `tilesIn` can come at
  any time, and `reach_quiet` needs them to come: if MapLibre fires no `styledata`, `sourcedata` or `idle`, the JS waits.
* Each `await` of a promise that is already done is still an event, except the `bordersSwapped` with nothing to wait
  for (see `St.finish`). The call of `open` after `await urlOf` is in the step of its task.
* `composeStyle` does not fail. This agrees with the code on a globe with eras: `baseStyle` and the image load catch
  their errors. A throw inside `setStyle` or the apply loop is not modelled.
* A globe without eras has empty border sources in the model. The other syncs (drawings, cities, provinces, the
  prefetch chain except its opens) are not modelled.
-/

set_option linter.unusedSectionVars false
set_option linter.unusedVariables false
set_option linter.deprecated false
set_option linter.unusedSimpArgs false

namespace Histmap.BorderSwap

abbrev Url := Nat

/-- The roles of `BORDER_ROLES`. -/
inductive Role where
  | start | stop | areas
  deriving DecidableEq, Repr

def roles : List Role := [.start, .stop, .areas]

@[simp] theorem role_exists : (∃ _r : Role, True) = True :=
  eq_true ⟨.start, trivial⟩

theorem mem_roles (r : Role) : r ∈ roles := by cases r <;> simp [roles]

/-- The update of a function at one point. -/
def upd {α β : Type} [DecidableEq α] (f : α → β) (k : α) (v : β) : α → β :=
  fun i => if i = k then v else f i

@[simp] theorem upd_same {α β : Type} [DecidableEq α] (f : α → β) (k : α) (v : β) : upd f k v k = v := by
  simp [upd]

theorem upd_other {α β : Type} [DecidableEq α] (f : α → β) {k i : α} (v : β) (h : i ≠ k) :
    upd f k v i = f i := by
  simp [upd, h]

/-- The inputs of the model. `eraOf` is `eraFor(state.to)`. `want e y r` is the snapshot of role `r` for the range
    `y` in a style of era `e`, as its archive URL (`none`: an empty source). `keyOf` is the text `"start,end"`.
    `atlas` is `hasEras`. A range (`state.from`, `state.to`) is one number. -/
structure Params where
  eraOf : Nat → Nat
  want : Nat → Nat → Role → Option Url
  keyOf : Nat → Nat
  atlas : Nat → Bool

/-- A slot of `slots`. -/
structure Slot where
  sid : Nat
  url : Option Url
  parked : Bool

/-- A border source on the map, together with its layers. `tiles` says that `loaded` of `bordersSwapped` is true. -/
structure Src where
  sid : Nat
  role : Role
  url : Option Url
  parked : Bool
  tiles : Bool

def Src.key (s : Src) : Nat × Role := (s.sid, s.role)

/-- The fields that show on the map, and the variables of the swap. -/
structure MapSt where
  /-- False from a `setStyle` without a diff until its style loads. -/
  styleLoaded : Bool
  /-- `suffix`. -/
  suffix : Nat
  slots : Role → Slot
  sources : List Src
  /-- `retire.sources`. The layers of `retire` go with their source. -/
  retire : List (Nat × Role)
  /-- `swapMoves.length > 0`. -/
  moves : Bool
  /-- `bordersShown`. -/
  shown : Role → Option Url
  /-- `bordersFailed`. -/
  failed : Option Nat
  /-- Not in the JS: true from the `catch` of `syncBorders` until the next good load or style. -/
  blanked : Bool

def freshSrcs (n : Nat) (parked : Bool) : List Src :=
  roles.map fun r => ⟨n, r, none, parked, false⟩

/-- The common part of `styleChanged`. -/
def MapSt.newStyle (m : MapSt) (loaded : Bool) (n : Nat) (parked : Bool) (sources : List Src)
    (retire : List (Nat × Role)) : MapSt :=
  { styleLoaded := loaded, suffix := n, slots := fun _ => ⟨n, none, parked⟩, sources, retire, moves := parked,
    shown := fun _ => none, failed := none, blanked := false }

/-- `map.setStyle(style, { diff: false })`: the old style goes and the new one loads later. -/
def MapSt.setStyleFull (m : MapSt) : MapSt :=
  m.newStyle false (m.suffix + 1) false [] []

/-- `keepPlan` and `map.setStyle(plan ? plan.style : style, { diff: true })`. The kept sources are those
    that are not parked and not empty. If the style has not loaded, nothing is kept and the style loads later. -/
def MapSt.setStyleDiff (m : MapSt) : MapSt :=
  let n := m.suffix + 1
  if m.styleLoaded then
    let kept := m.sources.filter fun s => !s.parked && s.url.isSome
    if kept = [] then m.newStyle true n false (freshSrcs n false) []
    else m.newStyle true n true (kept ++ freshSrcs n true) (kept.map Src.key)
  else m.newStyle false n false [] []

/-- The new style has loaded. -/
def MapSt.styleLoad (m : MapSt) : MapSt :=
  if m.styleLoaded then m
  else
    { m with
      styleLoaded := true
      sources := roles.map fun r => ⟨(m.slots r).sid, r, (m.slots r).url, (m.slots r).parked, false⟩ }

/-- `setBorderTiles`: the source is made again with the same id and the same place. -/
def MapSt.setTiles (m : MapSt) (r : Role) (u : Option Url) : MapSt :=
  { m with
    sources := m.sources.map fun s =>
      if s.key = ((m.slots r).sid, r) then { s with url := u, tiles := false } else s
    slots := upd m.slots r { m.slots r with url := u } }

/-- `stageBorderTiles`. -/
def MapSt.stage (m : MapSt) (r : Role) (u : Url) : MapSt :=
  let n := m.suffix + 1
  { m with
    suffix := n
    sources := m.sources ++ [⟨n, r, some u, true, false⟩]
    retire := m.retire ++ [((m.slots r).sid, r)]
    slots := upd m.slots r ⟨n, some u, true⟩
    moves := true }

/-- One turn of the `todo.forEach` of `syncBorders`. -/
def MapSt.roleStep (w : Role → Option Url) (m : MapSt) (r : Role) : MapSt :=
  if w r = m.shown r then m
  else
    let m' := match w r with
      | some u => if (m.shown r).isSome && !(m.slots r).parked then m.stage r u else m.setTiles r (some u)
      | none => m.setTiles r none
    { m' with shown := upd m'.shown r (w r) }

def MapSt.applyWant (w : Role → Option Url) (m : MapSt) : MapSt :=
  m.roleStep w .start |>.roleStep w .stop |>.roleStep w .areas

/-- `setBorderTiles(role, null)` and the empty `bordersShown` of the `catch`. -/
def MapSt.clear (m : MapSt) (r : Role) : MapSt :=
  let m' := m.setTiles r none
  { m' with shown := upd m'.shown r none }

/-- `swapBorders`. -/
def MapSt.swap (m : MapSt) : MapSt :=
  { m with
    sources := (m.sources.filter fun s => !m.retire.contains s.key).map fun s => { s with parked := false }
    slots := fun r => { m.slots r with parked := false }
    retire := []
    moves := false }

/-- The `catch` of `syncBorders` for the current task. -/
def MapSt.blank (m : MapSt) (key : Option Nat) : MapSt :=
  let m1 := m.swap
  let m2 := m1.clear .start |>.clear .stop |>.clear .areas
  { m2 with failed := key, blanked := true }

/-- The end of the `try` of `syncBorders`. -/
def MapSt.good (m : MapSt) : MapSt := { m with failed := none, blanked := false }

/-- The `sourcedata` and `error` handlers and `isSourceLoaded`: the tiles of a source are in. -/
def MapSt.tilesIn (m : MapSt) (k : Nat × Role) : MapSt :=
  { m with sources := m.sources.map fun s => if s.key = k then { s with tiles := true } else s }

/-- `Object.values(slots).every(loaded)` of `bordersSwapped`. -/
def MapSt.allIn (m : MapSt) : Bool :=
  roles.all fun r =>
    !(m.slots r).parked || (m.slots r).url.isNone ||
      m.sources.any fun s => s.key = ((m.slots r).sid, r) && s.tiles

/-! ## The invariant of the map -/

/-- The invariant of the map. -/
structure MapInv (m : MapSt) : Prop where
  slotOn : m.styleLoaded = true → ∀ r, ∃ s ∈ m.sources, s.key = ((m.slots r).sid, r)
  /-- A source in a slot has the URL and the place that the slot says. -/
  slotAgree : ∀ s ∈ m.sources, s.sid = (m.slots s.role).sid →
    s.url = (m.slots s.role).url ∧ s.parked = (m.slots s.role).parked
  /-- **No leak.** Each source is in a slot or waits to go. -/
  tracked : ∀ s ∈ m.sources, s.sid = (m.slots s.role).sid ∨ s.key ∈ m.retire
  /-- A source that waits to go is not parked: it shows until the swap. -/
  retireShown : ∀ s ∈ m.sources, s.key ∈ m.retire → s.parked = false
  /-- A source that waits to go is not in a slot, so the swap keeps the slots. -/
  retireNotSlot : ∀ r, ((m.slots r).sid, r) ∉ m.retire
  /-- A parked source is in a slot. -/
  parkedSlot : ∀ s ∈ m.sources, s.parked = true → s.sid = (m.slots s.role).sid
  nodup : (m.sources.map Src.key).Pairwise (· ≠ ·)
  freshSrc : ∀ s ∈ m.sources, s.sid ≤ m.suffix
  freshSlot : ∀ r, (m.slots r).sid ≤ m.suffix
  freshRetire : ∀ k ∈ m.retire, k.1 ≤ m.suffix
  /-- `swapMoves` is not empty exactly when a slot is parked. -/
  movesIff : m.moves = true ↔ ∃ r, (m.slots r).parked = true
  retireMoves : m.retire ≠ [] → m.moves = true
  /-- While a new style loads, the map has no border sources. -/
  unloaded : m.styleLoaded = false → m.sources = [] ∧ m.retire = [] ∧ m.moves = false ∧
    ∀ r, (m.slots r).url = none ∧ (m.slots r).parked = false
  /-- `bordersShown` is the state of the sources, as the JS comment says. -/
  shownEq : ∀ r, m.shown r = (m.slots r).url
  /-- A failure leaves no swap that waits. -/
  blankClean : m.blanked = true → m.moves = false ∧ ∀ r, m.shown r = none
  failedBlank : m.failed ≠ none → m.blanked = true

theorem keys_map_same (f : Src → Src) (hf : ∀ s, (f s).key = s.key) (l : List Src) :
    (l.map f).map Src.key = l.map Src.key := by
  induction l with
  | nil => rfl
  | cons a l ih => simp [hf, ih]

theorem nodup_map_same (f : Src → Src) (hf : ∀ s, (f s).key = s.key) {l : List Src}
    (h : (l.map Src.key).Pairwise (· ≠ ·)) : ((l.map f).map Src.key).Pairwise (· ≠ ·) := by
  rw [keys_map_same f hf]; exact h

theorem MapInv.setStyleFull {m : MapSt} (h : MapInv m) : MapInv m.setStyleFull := by
  constructor <;> simp [MapSt.setStyleFull, MapSt.newStyle]

theorem MapInv.fresh_srcs {m : MapSt} (h : MapInv m) (n : Nat) (p : Bool) :
    ((freshSrcs n p).map Src.key).Pairwise (· ≠ ·) := by
  simp [freshSrcs, roles, Src.key]

theorem mem_freshSrcs {n : Nat} {p : Bool} {s : Src} (hs : s ∈ freshSrcs n p) :
    s.sid = n ∧ s.url = none ∧ s.parked = p ∧ s.tiles = false := by
  simp only [freshSrcs, List.mem_map] at hs
  obtain ⟨r, -, rfl⟩ := hs
  simp

theorem slot_in_fresh (n : Nat) (p : Bool) (r : Role) : ∃ s ∈ freshSrcs n p, s.key = (n, r) :=
  ⟨⟨n, r, none, p, false⟩, by simp only [freshSrcs, List.mem_map]; exact ⟨r, mem_roles r, rfl⟩, rfl⟩

theorem MapInv.setStyleDiff {m : MapSt} (h : MapInv m) : MapInv m.setStyleDiff := by
  unfold MapSt.setStyleDiff
  simp only
  split
  · rename_i hl
    split
    · constructor
      all_goals simp only [MapSt.newStyle]
      · exact fun _ r => slot_in_fresh _ _ r
      · intro s hs _; have := mem_freshSrcs hs; simp [this]
      · intro s hs; exact Or.inl (mem_freshSrcs hs).1
      · simp
      · simp
      · intro s hs hp; exact (mem_freshSrcs hs).1
      · exact h.fresh_srcs _ _
      · intro s hs; exact Nat.le_of_eq (mem_freshSrcs hs).1
      · simp
      · simp
      · simp
      · simp
      · simp
      · simp
      · simp
      · simp
    · rename_i hk
      have hsid : ∀ s ∈ m.sources, s.sid < m.suffix + 1 := fun s hs => Nat.lt_succ_of_le (h.freshSrc s hs)
      have hmem : ∀ s, s ∈ m.sources.filter (fun s => !s.parked && s.url.isSome) → s ∈ m.sources ∧ s.parked = false := by
        intro s hs
        simp only [List.mem_filter, Bool.and_eq_true, Bool.not_eq_true'] at hs
        exact ⟨hs.1, hs.2.1⟩
      constructor
      all_goals simp only [MapSt.newStyle]
      · intro _ r
        obtain ⟨s, hs, hk⟩ := slot_in_fresh (m.suffix + 1) true r
        exact ⟨s, List.mem_append_right _ hs, hk⟩
      · intro s hs he
        rcases List.mem_append.1 hs with hs | hs
        · have := hsid s (hmem s hs).1; omega
        · have := mem_freshSrcs hs; simp [this]
      · intro s hs
        rcases List.mem_append.1 hs with hs | hs
        · exact Or.inr (List.mem_map_of_mem hs)
        · exact Or.inl (mem_freshSrcs hs).1
      · intro s hs hr
        rcases List.mem_append.1 hs with hs | hs
        · exact (hmem s hs).2
        · exfalso
          obtain ⟨t, ht, hte⟩ := List.mem_map.1 hr
          have h1 := hsid t (hmem t ht).1
          have h2 := (mem_freshSrcs hs).1
          have : t.sid = s.sid := congrArg Prod.fst hte
          omega
      · intro r hr
        obtain ⟨t, ht, hte⟩ := List.mem_map.1 hr
        have h1 := hsid t (hmem t ht).1
        have : t.sid = m.suffix + 1 := congrArg Prod.fst hte
        omega
      · intro s hs hp
        rcases List.mem_append.1 hs with hs | hs
        · have := (hmem s hs).2; simp_all
        · exact (mem_freshSrcs hs).1
      · rw [List.map_append]
        refine List.pairwise_append.2 ⟨?_, h.fresh_srcs _ _, ?_⟩
        · have : List.Sublist ((m.sources.filter (fun s => !s.parked && s.url.isSome)).map Src.key) (m.sources.map Src.key) :=
            (List.filter_sublist).map _
          exact h.nodup.sublist this
        · intro a ha b hb he
          obtain ⟨t, ht, rfl⟩ := List.mem_map.1 ha
          obtain ⟨u, hu, rfl⟩ := List.mem_map.1 hb
          have h1 := hsid t (hmem t ht).1
          have h2 := (mem_freshSrcs hu).1
          have : t.sid = u.sid := congrArg Prod.fst he
          omega
      · intro s hs
        rcases List.mem_append.1 hs with hs | hs
        · exact Nat.le_of_lt (hsid s (hmem s hs).1)
        · exact Nat.le_of_eq (mem_freshSrcs hs).1
      · simp
      · intro k hk
        obtain ⟨t, ht, rfl⟩ := List.mem_map.1 hk
        exact Nat.le_of_lt (hsid t (hmem t ht).1)
      · simp
      · simp
      · simp
      · simp
      · simp
      · simp
  · constructor <;> simp [MapSt.newStyle]

theorem MapInv.styleLoad {m : MapSt} (h : MapInv m) : MapInv m.styleLoad := by
  unfold MapSt.styleLoad
  split
  · exact h
  · rename_i hl
    have hu := h.unloaded (by simpa using hl)
    have hmem : ∀ s, s ∈ roles.map (fun r => (⟨(m.slots r).sid, r, (m.slots r).url, (m.slots r).parked, false⟩ : Src)) →
        s.sid = (m.slots s.role).sid ∧ s.url = (m.slots s.role).url ∧ s.parked = (m.slots s.role).parked := by
      intro s hs
      obtain ⟨r, -, rfl⟩ := List.mem_map.1 hs
      simp
    constructor
    all_goals simp only
    · exact fun _ r => ⟨_, List.mem_map_of_mem (mem_roles r), rfl⟩
    · intro s hs _; exact (hmem s hs).2
    · intro s hs; exact Or.inl (hmem s hs).1
    · simp [hu.2.1]
    · intro r; simp [hu.2.1]
    · intro s hs _; exact (hmem s hs).1
    · simp [roles, Src.key]
    · intro s hs; rw [(hmem s hs).1]; exact h.freshSlot _
    · exact h.freshSlot
    · exact h.freshRetire
    · exact h.movesIff
    · exact h.retireMoves
    · simp
    · exact h.shownEq
    · exact h.blankClean
    · exact h.failedBlank

theorem MapInv.good_of_clean {m : MapSt} (h : MapInv m) : MapInv m.good :=
  { slotOn := h.slotOn, slotAgree := h.slotAgree, tracked := h.tracked, retireShown := h.retireShown,
    retireNotSlot := h.retireNotSlot, parkedSlot := h.parkedSlot, nodup := h.nodup, freshSrc := h.freshSrc,
    freshSlot := h.freshSlot, freshRetire := h.freshRetire, movesIff := h.movesIff,
    retireMoves := h.retireMoves, unloaded := h.unloaded, shownEq := h.shownEq,
    blankClean := by simp [MapSt.good], failedBlank := by simp [MapSt.good] }

theorem MapInv.tilesIn {m : MapSt} (h : MapInv m) (k : Nat × Role) : MapInv (m.tilesIn k) := by
  have hmem : ∀ s, s ∈ (m.tilesIn k).sources → ∃ t ∈ m.sources, s.key = t.key ∧ s.sid = t.sid ∧ s.role = t.role ∧
      s.url = t.url ∧ s.parked = t.parked := by
    intro s hs
    simp only [MapSt.tilesIn, List.mem_map] at hs
    obtain ⟨t, ht, rfl⟩ := hs
    refine ⟨t, ht, ?_⟩
    split <;> simp [Src.key]
  refine { slotOn := ?_, slotAgree := ?_, tracked := ?_, retireShown := ?_, retireNotSlot := h.retireNotSlot,
           parkedSlot := ?_, nodup := ?_, freshSrc := ?_, freshSlot := h.freshSlot, freshRetire := h.freshRetire,
           movesIff := h.movesIff, retireMoves := h.retireMoves, unloaded := ?_, shownEq := h.shownEq,
           blankClean := h.blankClean, failedBlank := h.failedBlank }
  · intro hl r
    obtain ⟨s, hs, he⟩ := h.slotOn hl r
    refine ⟨if s.key = k then { s with tiles := true } else s, List.mem_map_of_mem hs, ?_⟩
    split
    · exact he
    · exact he
  · intro s hs he
    obtain ⟨t, ht, -, h1, h2, h3, h4⟩ := hmem s hs
    have hz : (m.tilesIn k).slots = m.slots := rfl
    rw [hz] at *
    have := h.slotAgree t ht (by rw [← h1, ← h2]; exact he)
    rw [h2, h3, h4]; exact this
  · intro s hs
    obtain ⟨t, ht, h0, h1, h2, -, -⟩ := hmem s hs
    have hz : (m.tilesIn k).slots = m.slots := rfl
    have hr : (m.tilesIn k).retire = m.retire := rfl
    rw [hz, hr, h0, h1, h2]; exact h.tracked t ht
  · intro s hs hr
    obtain ⟨t, ht, h0, -, -, -, h4⟩ := hmem s hs
    rw [h4]; exact h.retireShown t ht (h0 ▸ hr)
  · intro s hs hp
    obtain ⟨t, ht, -, h1, h2, -, h4⟩ := hmem s hs
    have hz : (m.tilesIn k).slots = m.slots := rfl
    rw [hz, h1, h2]; exact h.parkedSlot t ht (h4 ▸ hp)
  · exact nodup_map_same _ (by intro s; split <;> rfl) h.nodup
  · intro s hs
    obtain ⟨t, ht, -, h1, -, -, -⟩ := hmem s hs
    rw [h1]; exact h.freshSrc t ht
  · intro hl
    have hu := h.unloaded hl
    have hs : (m.tilesIn k).sources = [] := by simp [MapSt.tilesIn, hu.1]
    exact ⟨hs, hu.2⟩

theorem MapInv.setTiles {m : MapSt} (h : MapInv m) (r : Role) (u : Option Url)
    (hu : m.styleLoaded = false → u = none) (hb : m.blanked = true → u = none) :
    MapInv { m.setTiles r u with shown := upd m.shown r u } := by
  have hmem : ∀ s, s ∈ (m.setTiles r u).sources → ∃ t ∈ m.sources, s.key = t.key ∧ s.sid = t.sid ∧ s.role = t.role ∧
      s.parked = t.parked ∧ (if t.key = ((m.slots r).sid, r) then s.url = u else s.url = t.url) := by
    intro s hs
    simp only [MapSt.setTiles, List.mem_map] at hs
    obtain ⟨t, ht, rfl⟩ := hs
    refine ⟨t, ht, ?_⟩
    by_cases hk : t.key = ((m.slots r).sid, r)
    · simp only [if_pos hk]; simp [Src.key]
    · simp only [if_neg hk]; simp
  have hsl : ∀ i, ((m.setTiles r u).slots i).sid = (m.slots i).sid ∧ ((m.setTiles r u).slots i).parked = (m.slots i).parked := by
    intro i
    by_cases hi : i = r
    · subst hi; simp [MapSt.setTiles]
    · simp [MapSt.setTiles, upd_other _ _ hi]
  refine { slotOn := ?_, slotAgree := ?_, tracked := ?_, retireShown := ?_, retireNotSlot := ?_,
           parkedSlot := ?_, nodup := ?_, freshSrc := ?_, freshSlot := ?_, freshRetire := h.freshRetire,
           movesIff := ?_, retireMoves := h.retireMoves, unloaded := ?_, shownEq := ?_,
           blankClean := ?_, failedBlank := h.failedBlank }
  · intro hl i
    obtain ⟨s, hs, he⟩ := h.slotOn hl i
    refine ⟨if s.key = ((m.slots r).sid, r) then { s with url := u, tiles := false } else s, List.mem_map_of_mem hs, ?_⟩
    have := (hsl i).1
    simp only at this ⊢
    rw [this]
    split
    · exact he
    · exact he
  · intro s hs he
    obtain ⟨t, ht, h0, h1, h2, h3, h4⟩ := hmem s hs
    simp only at he ⊢
    rw [(hsl _).1] at he
    have ha := h.slotAgree t ht (by rw [← h1, ← h2]; exact he)
    constructor
    · by_cases hk : t.key = ((m.slots r).sid, r)
      · rw [if_pos hk] at h4
        have hrr : s.role = r := by rw [h2]; exact congrArg Prod.snd hk
        rw [h4, hrr]; simp [MapSt.setTiles]
      · rw [if_neg hk] at h4
        have hrr : s.role ≠ r := by
          intro hc; apply hk
          simp only [Src.key]; rw [← h1, ← h2, he, hc]
        rw [h4, h2]; simp only [MapSt.setTiles]; rw [upd_other _ _ (by rw [← h2]; exact hrr)]; exact ha.1
    · rw [(hsl _).2, h3, h2]; exact ha.2
  · intro s hs
    obtain ⟨t, ht, h0, h1, h2, -, -⟩ := hmem s hs
    simp only
    rw [(hsl _).1, h0, h1, h2]
    exact h.tracked t ht
  · intro s hs hr
    obtain ⟨t, ht, h0, -, -, h3, -⟩ := hmem s hs
    rw [h3]; exact h.retireShown t ht (h0 ▸ hr)
  · intro i
    simp only
    rw [(hsl i).1]; exact h.retireNotSlot i
  · intro s hs hp
    obtain ⟨t, ht, -, h1, h2, h3, -⟩ := hmem s hs
    simp only
    rw [(hsl _).1, h1, h2]; exact h.parkedSlot t ht (h3 ▸ hp)
  · exact nodup_map_same _ (by intro s; split <;> rfl) h.nodup
  · intro s hs
    obtain ⟨t, ht, -, h1, -, -, -⟩ := hmem s hs
    rw [h1]; exact h.freshSrc t ht
  · intro i
    simp only
    rw [(hsl i).1]; exact h.freshSlot i
  · show m.moves = true ↔ _
    rw [h.movesIff]
    constructor
    · rintro ⟨i, hi⟩; exact ⟨i, (hsl i).2.trans hi⟩
    · rintro ⟨i, hi⟩; exact ⟨i, (hsl i).2.symm.trans hi⟩
  · intro hl
    have hl' : m.styleLoaded = false := hl
    have hun := h.unloaded hl'
    refine ⟨by simp [MapSt.setTiles, hun.1], hun.2.1, hun.2.2.1, ?_⟩
    intro i
    refine ⟨?_, (hsl i).2.trans (hun.2.2.2 i).2⟩
    by_cases hi : i = r
    · subst hi; simp [MapSt.setTiles, hu hl']
    · simp only [MapSt.setTiles]; rw [upd_other _ _ hi]; exact (hun.2.2.2 i).1
  · intro i
    simp only
    by_cases hi : i = r
    · subst hi; simp [MapSt.setTiles]
    · rw [upd_other _ _ hi]; simp only [MapSt.setTiles]; rw [upd_other _ _ hi]; exact h.shownEq i
  · intro hbb
    have hc := h.blankClean hbb
    have hu0 := hb hbb
    refine ⟨hc.1, fun i => ?_⟩
    by_cases hi : i = r
    · subst hi; simp [hu0]
    · simp only; rw [upd_other _ _ hi]; exact hc.2 i

theorem MapInv.stage {m : MapSt} (h : MapInv m) (r : Role) (u : Url) (hl : m.styleLoaded = true)
    (hp : (m.slots r).parked = false) (hb : m.blanked = false) :
    MapInv { m.stage r u with shown := upd m.shown r (some u) } := by
  have hslot : ∀ i, i ≠ r → (m.stage r u).slots i = m.slots i := fun i hi => upd_other _ _ hi
  have hslotr : (m.stage r u).slots r = ⟨m.suffix + 1, some u, true⟩ := upd_same _ _ _
  have hsrc : (m.stage r u).sources = m.sources ++ [⟨m.suffix + 1, r, some u, true, false⟩] := rfl
  have hmem : ∀ s, s ∈ (m.stage r u).sources → s ∈ m.sources ∨ s = ⟨m.suffix + 1, r, some u, true, false⟩ := by
    intro s hs
    rw [hsrc] at hs
    simpa using hs
  have hret : (m.stage r u).retire = m.retire ++ [((m.slots r).sid, r)] := rfl
  have hsuf : (m.stage r u).suffix = m.suffix + 1 := rfl
  refine { slotOn := ?_, slotAgree := ?_, tracked := ?_, retireShown := ?_, retireNotSlot := ?_,
           parkedSlot := ?_, nodup := ?_, freshSrc := ?_, freshSlot := ?_, freshRetire := ?_,
           movesIff := ?_, retireMoves := ?_, unloaded := ?_, shownEq := ?_,
           blankClean := ?_, failedBlank := ?_ }
  · intro _ i
    simp only
    by_cases hi : i = r
    · subst hi
      rw [hslotr, hsrc]
      exact ⟨_, List.mem_append_right _ (List.mem_singleton.2 rfl), rfl⟩
    · rw [hslot i hi, hsrc]
      obtain ⟨s, hs, he⟩ := h.slotOn hl i
      exact ⟨s, List.mem_append_left _ hs, he⟩
  · intro s hs he
    simp only at hs he ⊢
    rcases hmem s hs with hs | rfl
    · have h1 := h.freshSrc s hs
      by_cases hi : s.role = r
      · rw [hi, hslotr] at he; simp only at he; omega
      · rw [hslot _ hi] at he ⊢; exact h.slotAgree s hs he
    · simp [hslotr]
  · intro s hs
    simp only at hs ⊢
    rw [hret]
    rcases hmem s hs with hs | rfl
    · by_cases hi : s.role = r
      · rcases h.tracked s hs with ht | ht
        · right; apply List.mem_append_right; simp [Src.key, ← ht, hi]
          rw [← hi]; exact ht
        · exact Or.inr (List.mem_append_left _ ht)
      · rw [hslot _ hi]
        rcases h.tracked s hs with ht | ht
        · exact Or.inl ht
        · exact Or.inr (List.mem_append_left _ ht)
    · left; simp [hslotr]
  · intro s hs hr
    simp only at hs hr
    rw [hret] at hr
    rcases hmem s hs with hs | rfl
    · rcases List.mem_append.1 hr with hr | hr
      · exact h.retireShown s hs hr
      · have hk : s.key = ((m.slots r).sid, r) := List.mem_singleton.1 hr
        have hs1 : s.sid = (m.slots r).sid := congrArg Prod.fst hk
        have hs2 : s.role = r := congrArg Prod.snd hk
        have ha := h.slotAgree s hs (by rw [hs2]; exact hs1)
        rw [ha.2, hs2]; exact hp
    · exfalso
      rcases List.mem_append.1 hr with hr | hr
      · have := h.freshRetire _ hr; simp only [Src.key] at this; omega
      · have hk := List.mem_singleton.1 hr
        have hs1 : m.suffix + 1 = (m.slots r).sid := congrArg Prod.fst hk
        have := h.freshSlot r; omega
  · intro i hi
    simp only at hi
    rw [hret] at hi
    by_cases hir : i = r
    · subst hir
      rw [hslotr] at hi
      rcases List.mem_append.1 hi with hi | hi
      · have := h.freshRetire _ hi; simp only at this; omega
      · have hs1 : m.suffix + 1 = (m.slots i).sid := congrArg Prod.fst (List.mem_singleton.1 hi)
        have := h.freshSlot i; omega
    · rw [hslot i hir] at hi
      rcases List.mem_append.1 hi with hi | hi
      · exact h.retireNotSlot i hi
      · exact hir (congrArg Prod.snd (List.mem_singleton.1 hi))
  · intro s hs hpp
    simp only at hs hpp ⊢
    rcases hmem s hs with hs | rfl
    · by_cases hi : s.role = r
      · have h1 := h.parkedSlot s hs hpp
        have ha := h.slotAgree s hs h1
        rw [hpp, hi, hp] at ha
        simp at ha
      · rw [hslot _ hi]; exact h.parkedSlot s hs hpp
    · simp [hslotr]
  · simp only
    rw [hsrc, List.map_append]
    refine List.pairwise_append.2 ⟨h.nodup, by simp, ?_⟩
    intro a ha b hb he
    obtain ⟨t, ht, rfl⟩ := List.mem_map.1 ha
    simp only [List.map_cons, List.map_nil, List.mem_singleton] at hb
    subst hb
    have := h.freshSrc t ht
    have hs1 : t.sid = m.suffix + 1 := congrArg Prod.fst he
    omega
  · intro s hs
    simp only at hs ⊢
    rw [hsuf]
    rcases hmem s hs with hs | rfl
    · have := h.freshSrc s hs; omega
    · simp
  · intro i
    simp only
    rw [hsuf]
    by_cases hir : i = r
    · subst hir; rw [hslotr]; simp
    · rw [hslot i hir]; have := h.freshSlot i; omega
  · intro k hk
    simp only at hk ⊢
    rw [hsuf]
    rw [hret] at hk
    rcases List.mem_append.1 hk with hk | hk
    · have := h.freshRetire k hk; omega
    · rw [List.mem_singleton.1 hk]; have := h.freshSlot r; simp; omega
  · show true = true ↔ _
    exact ⟨fun _ => ⟨r, by rw [hslotr]⟩, fun _ => rfl⟩
  · exact fun _ => rfl
  · intro hc
    have hc' : m.styleLoaded = false := hc
    simp [hl] at hc'
  · intro i
    simp only
    by_cases hir : i = r
    · subst hir; rw [hslotr]; simp
    · rw [hslot i hir, upd_other _ _ hir]; exact h.shownEq i
  · intro hc
    have hc' : m.blanked = true := hc
    simp [hb] at hc'
  · intro hc
    have hc' : m.failed ≠ none := hc
    have := h.failedBlank hc'
    simp [hb] at this

/-- One turn of the apply loop keeps the invariant if no failure shows. -/
theorem MapInv.roleStep {m : MapSt} (h : MapInv m) (w : Role → Option Url) (r : Role)
    (hl : m.styleLoaded = true) (hb : m.blanked = false) : MapInv (m.roleStep w r) := by
  unfold MapSt.roleStep
  split
  · exact h
  · simp only
    cases hw : w r with
    | none =>
      exact h.setTiles r none (fun _ => rfl) (fun _ => rfl)
    | some u =>
      simp only
      split
      · rename_i hg
        simp only [Bool.and_eq_true, Bool.not_eq_true'] at hg
        exact h.stage r u hl hg.2 hb
      · exact h.setTiles r (some u) (by simp [hl]) (by simp [hb])

theorem roleStep_fields (m : MapSt) (w : Role → Option Url) (r : Role) :
    (m.roleStep w r).styleLoaded = m.styleLoaded ∧ (m.roleStep w r).blanked = m.blanked ∧
    (m.roleStep w r).failed = m.failed := by
  unfold MapSt.roleStep
  split
  · exact ⟨rfl, rfl, rfl⟩
  · simp only
    cases w r with
    | none => exact ⟨rfl, rfl, rfl⟩
    | some u =>
      simp only
      split <;> exact ⟨rfl, rfl, rfl⟩

theorem roleStep_shown_same (m : MapSt) (w : Role → Option Url) (r : Role) : (m.roleStep w r).shown r = w r := by
  unfold MapSt.roleStep
  split
  · rename_i he; exact he.symm
  · simp

theorem roleStep_shown_other (m : MapSt) (w : Role → Option Url) {r i : Role} (hi : i ≠ r) :
    (m.roleStep w r).shown i = m.shown i := by
  unfold MapSt.roleStep
  split
  · rfl
  · simp only
    rw [upd_other _ _ hi]
    cases w r with
    | none => rfl
    | some u =>
      simp only
      split <;> rfl

/-- After the apply loop, `bordersShown` is the snapshots that the task wants. -/
theorem applyWant_shown (m : MapSt) (w : Role → Option Url) (r : Role) : (m.applyWant w).shown r = w r := by
  unfold MapSt.applyWant
  cases r with
  | areas => exact roleStep_shown_same _ _ _
  | stop =>
    rw [roleStep_shown_other _ _ (by decide)]
    exact roleStep_shown_same _ _ _
  | start =>
    rw [roleStep_shown_other _ _ (by decide), roleStep_shown_other _ _ (by decide)]
    exact roleStep_shown_same _ _ _

/-- A role that is empty gets a set, not a stage. So no swap starts. -/
theorem roleStep_moves (m : MapSt) (w : Role → Option Url) (r : Role) (hm : m.moves = false) (hs : m.shown r = none) :
    (m.roleStep w r).moves = false := by
  unfold MapSt.roleStep
  split
  · exact hm
  · simp only
    cases w r with
    | none => exact hm
    | some u =>
      simp only [hs]
      exact hm

/-- After a failure, all sources are empty, so the next load makes no swap wait. This is why `bordersFailed`
    cannot hide a swap that waits. -/
theorem applyWant_moves (m : MapSt) (w : Role → Option Url) (hm : m.moves = false) (hs : ∀ r, m.shown r = none) :
    (m.applyWant w).moves = false := by
  unfold MapSt.applyWant
  apply roleStep_moves
  · apply roleStep_moves
    · exact roleStep_moves _ _ _ hm (hs _)
    · rw [roleStep_shown_other _ _ (by decide)]; exact hs _
  · rw [roleStep_shown_other _ _ (by decide), roleStep_shown_other _ _ (by decide)]; exact hs _

theorem MapInv.applyWant {m : MapSt} (h : MapInv m) (w : Role → Option Url) (hl : m.styleLoaded = true)
    (hb : m.blanked = false) : MapInv (m.applyWant w) := by
  unfold MapSt.applyWant
  have h1 := h.roleStep w .start hl hb
  have s1 := roleStep_fields m w .start
  have h2 := h1.roleStep w .stop (s1.1.trans hl) (s1.2.1.trans hb)
  have s2 := roleStep_fields (m.roleStep w .start) w .stop
  exact h2.roleStep w .areas (s2.1.trans (s1.1.trans hl)) (s2.2.1.trans (s1.2.1.trans hb))

theorem roleStep_good (m : MapSt) (w : Role → Option Url) (r : Role) :
    (m.roleStep w r).good = m.good.roleStep w r := by
  unfold MapSt.roleStep MapSt.good
  simp only
  split
  · rfl
  · simp only
    cases w r with
    | none => rfl
    | some u =>
      simp only
      split <;> rfl

theorem applyWant_good (m : MapSt) (w : Role → Option Url) : (m.applyWant w).good = m.good.applyWant w := by
  unfold MapSt.applyWant
  rw [roleStep_good, roleStep_good, roleStep_good]

/-- The apply of a load, in the two cases of `bordersSwapped`: nothing waits, or a swap waits. -/
theorem MapInv.finishApply {m : MapSt} (h : MapInv m) (w : Role → Option Url) (hl : m.styleLoaded = true) :
    MapInv (m.applyWant w).good ∧ ((m.applyWant w).moves = true → MapInv (m.applyWant w)) := by
  have hg : MapInv m.good := h.good_of_clean
  have hgw := hg.applyWant w hl rfl
  refine ⟨by rw [applyWant_good]; exact hgw, ?_⟩
  intro hm
  cases hb : m.blanked with
  | false =>
    have hf : m.failed = none := by
      by_cases hc : m.failed = none
      · exact hc
      · have := h.failedBlank hc; simp [hb] at this
    have he : m.good = m := by
      simp only [MapSt.good, ← hf, ← hb]
    rw [he] at hgw
    exact hgw
  | true =>
    have hc := h.blankClean hb
    have := applyWant_moves m w hc.1 hc.2
    simp [this] at hm

theorem MapInv.swap {m : MapSt} (h : MapInv m) : MapInv m.swap := by
  have hmem : ∀ s, s ∈ m.swap.sources → ∃ t ∈ m.sources, t.key ∉ m.retire ∧ s = { t with parked := false } := by
    intro s hs
    simp only [MapSt.swap, List.mem_map, List.mem_filter, Bool.not_eq_true', List.contains_eq_mem] at hs
    obtain ⟨t, ⟨ht, hr⟩, rfl⟩ := hs
    exact ⟨t, ht, by simpa using hr, rfl⟩
  refine { slotOn := ?_, slotAgree := ?_, tracked := ?_, retireShown := ?_, retireNotSlot := ?_,
           parkedSlot := ?_, nodup := ?_, freshSrc := ?_, freshSlot := h.freshSlot, freshRetire := ?_,
           movesIff := ?_, retireMoves := ?_, unloaded := ?_, shownEq := h.shownEq,
           blankClean := fun hb => ⟨rfl, (h.blankClean hb).2⟩, failedBlank := h.failedBlank }
  · intro hl r
    obtain ⟨s, hs, he⟩ := h.slotOn hl r
    refine ⟨{ s with parked := false }, ?_, he⟩
    simp only [MapSt.swap, List.mem_map, List.mem_filter, Bool.not_eq_true', List.contains_eq_mem]
    refine ⟨s, ⟨hs, ?_⟩, rfl⟩
    have := h.retireNotSlot r
    rw [he]; simpa using this
  · intro s hs he
    obtain ⟨t, ht, hr, rfl⟩ := hmem s hs
    have ha := h.slotAgree t ht he
    exact ⟨ha.1, by simp [MapSt.swap]⟩
  · intro s hs
    obtain ⟨t, ht, hr, rfl⟩ := hmem s hs
    rcases h.tracked t ht with h1 | h1
    · exact Or.inl h1
    · exact absurd h1 hr
  · intro s hs hr; simp [MapSt.swap] at hr
  · intro r; simp [MapSt.swap]
  · intro s hs hp
    obtain ⟨t, ht, hr, rfl⟩ := hmem s hs
    simp at hp
  · have hf : (m.swap.sources.map Src.key) = (m.sources.filter fun s => !m.retire.contains s.key).map Src.key := by
      simp only [MapSt.swap]
      exact keys_map_same (fun s => { s with parked := false }) (fun _ => rfl) _
    rw [hf]
    exact h.nodup.sublist ((List.filter_sublist).map _)
  · intro s hs
    obtain ⟨t, ht, hr, rfl⟩ := hmem s hs
    exact h.freshSrc t ht
  · intro k hk; simp [MapSt.swap] at hk
  · simp [MapSt.swap]
  · simp [MapSt.swap]
  · intro hl
    have hl' : m.styleLoaded = false := hl
    have hu := h.unloaded hl'
    exact ⟨by simp [MapSt.swap, hu.1], rfl, rfl, fun r => ⟨(hu.2.2.2 r).1, by simp [MapSt.swap]⟩⟩

theorem MapInv.clear {m : MapSt} (h : MapInv m) (r : Role) : MapInv (m.clear r) :=
  h.setTiles r none (fun _ => rfl) (fun _ => rfl)

theorem clear_shown (m : MapSt) (r i : Role) : (m.clear r).shown i = if i = r then none else m.shown i := rfl

theorem MapInv.blank {m : MapSt} (h : MapInv m) (key : Option Nat) : MapInv (m.blank key) := by
  have h1 : MapInv m.swap := h.swap
  have h2 := ((h1.clear .start).clear .stop).clear .areas
  have hmv : (m.swap.clear .start |>.clear .stop |>.clear .areas).moves = false := rfl
  have hs : ∀ i, (m.swap.clear .start |>.clear .stop |>.clear .areas).shown i = none := by
    intro i; cases i <;> simp [clear_shown]
  exact { slotOn := h2.slotOn, slotAgree := h2.slotAgree, tracked := h2.tracked, retireShown := h2.retireShown,
          retireNotSlot := h2.retireNotSlot, parkedSlot := h2.parkedSlot, nodup := h2.nodup,
          freshSrc := h2.freshSrc, freshSlot := h2.freshSlot, freshRetire := h2.freshRetire,
          movesIff := h2.movesIff, retireMoves := h2.retireMoves, unloaded := h2.unloaded, shownEq := h2.shownEq,
          blankClean := fun _ => ⟨hmv, hs⟩, failedBlank := fun _ => rfl }

/-! ## The tasks and the events -/

/-- The `await` at which a `syncBorders` waits: `borders.years()`, the `Promise.all` of the archives,
    `bordersReady`, `bordersSwapped`. -/
inductive Phase where
  | years | opening | ready | swap
  deriving DecidableEq, Repr

/-- A running `syncBorders`. `year` and `want` are read after `borders.years()`. -/
structure Sync where
  phase : Phase
  year : Nat
  want : Role → Option Url

/-- A running `composeStyle`: it reads the globe and the range when it starts. -/
structure Job where
  globe : Nat
  year : Nat

/-- The state of the page. -/
structure St where
  /-- `state.from`, `state.to`. -/
  to : Nat
  /-- `state.globe`. -/
  globe : Nat
  /-- The timer of `settleSoon` runs. -/
  timer : Bool
  settleGen : Nat
  /-- The `composeStyle` of each `settle`, by its `my`. -/
  composes : Nat → Option Job
  /-- `generation`. -/
  globeGen : Nat
  /-- The `composeStyle` of each `showGlobe`, by its `my`. -/
  loads : Nat → Option Job
  globeLoading : Bool
  /-- `bordersGeneration`. -/
  syncGen : Nat
  /-- Each `syncBorders` that has not returned, by its `my`. -/
  syncs : Nat → Option Sync
  /-- `shownEra`. -/
  era : Option Nat
  m : MapSt

/-- `want` of `syncBorders` for the style on the map. -/
def wantAt (p : Params) (era : Option Nat) (y : Nat) (r : Role) : Option Url :=
  match era with
  | some e => p.want e y r
  | none => none

/-- The first part of `syncBorders`. -/
def St.startSync (s : St) : St :=
  let my := s.syncGen + 1
  { s with syncGen := my, syncs := upd s.syncs my (some ⟨.years, s.to, fun _ => none⟩) }

/-- `settle`, up to its first `await`. -/
def St.settle (p : Params) (s0 : St) : St :=
  let my := s0.settleGen + 1
  let s := { s0 with settleGen := my }
  if s.globeLoading = true ∨ p.atlas s.globe = false then s
  else if some (p.eraOf s.to) ≠ s.era then
    { s with composes := upd s.composes my (some ⟨s.globe, s.to⟩) }
  else s.startSync

def St.drop (s : St) (my : Nat) : St := { s with syncs := upd s.syncs my none }

/-- `bordersSwapped` when nothing waits (with the end of the `try`), or else its wait. why one step: nothing
    runs between the `await` and the return but microtasks; a click or a timer is a macrotask. -/
def St.finish (s : St) (my : Nat) (t : Sync) : St :=
  if s.m.moves = true then { s with syncs := upd s.syncs my (some { t with phase := .swap }) }
  else { (s.drop my) with m := s.m.good }

/-- An event: a click, a timer, or the continuation after one `await`. -/
inductive Event where
  /-- An input of the slider: `state` changes and `settleSoon()` starts the timer. -/
  | drag (y : Nat)
  /-- The release of a handle: `settleSoon.flush()`. -/
  | flush
  /-- The timer of `settleSoon` ends. -/
  | timer
  /-- An era button: `setRange`, then `settleSoon.flush()`, in one task. -/
  | click (y : Nat)
  /-- The globe menu: `showGlobe`, up to its `await`. -/
  | globeClick (g : Nat)
  /-- The `composeStyle` of the `settle` with this `my` ends. -/
  | composeDone (my : Nat)
  /-- The `composeStyle` of the `showGlobe` with this `my` ends. -/
  | globeDone (my : Nat)
  /-- A style set without a diff has loaded. -/
  | styleLoad
  /-- `await borders.years()` of the task `my` gives the years, or fails. -/
  | yearsOk (my : Nat)
  | yearsFail (my : Nat)
  /-- `await Promise.all(archives)` of the task `my` ends, or fails. -/
  | archivesOk (my : Nat)
  | archivesFail (my : Nat)
  /-- A wake of `bordersReady` of the task `my`. -/
  | readyWake (my : Nat)
  /-- A wake of `bordersSwapped` of the task `my`. -/
  | swapWake (my : Nat)
  /-- The tiles of a source are in, or failed. -/
  | tilesIn (k : Nat × Role)

/-- The state after an event. An event with no task to run changes nothing. -/
def St.step (p : Params) (s : St) : Event → St
  | .drag y => { s with to := y, timer := true }
  | .flush => St.settle p { s with timer := false }
  | .timer => if s.timer = true then St.settle p { s with timer := false } else s
  | .click y => St.settle p { s with to := y, timer := false }
  | .globeClick g =>
    { s with
      globe := g, globeLoading := true, globeGen := s.globeGen + 1, syncGen := s.syncGen + 1
      loads := upd s.loads (s.globeGen + 1) (some ⟨g, s.to⟩) }
  | .composeDone my =>
    match s.composes my with
    | none => s
    | some c =>
      let s1 := { s with composes := upd s.composes my none }
      if my ≠ s.settleGen ∨ s.globeLoading = true ∨ s.globe ≠ c.globe then s1
      else St.startSync { s1 with m := s.m.setStyleDiff, era := some (p.eraOf c.year) }
  | .globeDone my =>
    match s.loads my with
    | none => s
    | some j =>
      let s1 := { s with loads := upd s.loads my none }
      if my ≠ s.globeGen then s1
      else
        St.settle p { s1 with
          globeLoading := false
          m := s.m.setStyleFull
          era := if p.atlas j.globe = true then some (p.eraOf j.year) else none }
  | .styleLoad => { s with m := s.m.styleLoad }
  | .tilesIn k => { s with m := s.m.tilesIn k }
  | .yearsOk my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .years then s
      else if my ≠ s.syncGen then s.drop my
      else if s.m.failed = some (p.keyOf s.to) then s.drop my
      else
        let w := wantAt p s.era s.to
        let t' : Sync := ⟨.opening, s.to, w⟩
        if w .start = s.m.shown .start ∧ w .stop = s.m.shown .stop ∧ w .areas = s.m.shown .areas then s.finish my t'
        else { s with syncs := upd s.syncs my (some t') }
    | none => s
  | .yearsFail my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .years then s
      else if my ≠ s.syncGen then s.drop my
      else { (s.drop my) with m := s.m.blank none }
    | none => s
  | .archivesOk my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .opening then s else { s with syncs := upd s.syncs my (some { t with phase := .ready }) }
    | none => s
  | .archivesFail my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .opening then s
      else if my ≠ s.syncGen then s.drop my
      else { (s.drop my) with m := s.m.blank (some (p.keyOf t.year)) }
    | none => s
  | .readyWake my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .ready then s
      else if my ≠ s.syncGen then s.drop my
      else if s.m.styleLoaded = true then St.finish { s with m := s.m.applyWant t.want } my t
      else s
    | none => s
  | .swapWake my =>
    match s.syncs my with
    | some t =>
      if t.phase ≠ .swap then s
      else if my ≠ s.syncGen then s.drop my
      else if s.m.allIn = true then { (s.drop my) with m := s.m.swap.good }
      else s
    | none => s

/-! ## The invariant of the page -/

/-- Work that will change the style or start a new load: the timer, the live `composeStyle` of a `settle`, or a
    `showGlobe`. -/
def Busy (s : St) : Prop := s.timer = true ∨ s.composes s.settleGen ≠ none ∨ s.globeLoading = true

/-- The sources show the snapshots of the range, or a failure emptied them (with the page message). -/
def Correct (p : Params) (s : St) : Prop :=
  s.m.blanked = true ∨ ∀ r, s.m.shown r = wantAt p s.era s.to r

/-- The part of the invariant that a `settle` needs. -/
structure Base (p : Params) (s : St) : Prop where
  map : MapInv s.m
  syncFresh : ∀ k, k > s.syncGen → s.syncs k = none
  composeFresh : ∀ k, k > s.settleGen → s.composes k = none
  /-- No sync starts while a `showGlobe` runs, and the style changes only there or with a new sync. -/
  idleWhileLoading : s.globeLoading = true → s.syncs s.syncGen = none
  loadLive : s.globeLoading = true → ∃ j, s.loads s.globeGen = some j
  loadGlobe : ∀ j, s.loads s.globeGen = some j → j.globe = s.globe ∧ s.globeLoading = true
  taskWant : ∀ t, s.syncs s.syncGen = some t → t.phase ≠ .years → t.want = wantAt p s.era t.year
  taskSwap : ∀ t, s.syncs s.syncGen = some t → t.phase = .swap → ∀ r, s.m.shown r = t.want r

/-- The invariant of the page. -/
structure Inv (p : Params) (s : St) : Prop extends Base p s where
  composeLive : ∀ c, s.composes s.settleGen = some c →
    (c.globe = s.globe ∨ s.globeLoading = true) ∧ (c.year = s.to ∨ s.timer = true)
  eraOk : p.atlas s.globe = true → ¬ Busy s → s.era = some (p.eraOf s.to)
  bordersOk : p.atlas s.globe = true → ¬ Busy s → s.syncs s.syncGen ≠ none ∨ Correct p s
  taskNear : p.atlas s.globe = true → ∀ t, s.syncs s.syncGen = some t → t.phase ≠ .years →
    t.year = s.to ∨ Busy s
  /-- **A swap that waits has a task that will do it.** -/
  swapDue : p.atlas s.globe = true → s.m.moves = true → s.syncs s.syncGen ≠ none ∨ Busy s

theorem Base.settle {p : Params} {s : St} (h : Base p s) : Inv p (St.settle p s) := by
  have hc : s.composes (s.settleGen + 1) = none := h.composeFresh _ (Nat.lt_succ_self _)
  have hs : s.syncs (s.syncGen + 1) = none := h.syncFresh _ (Nat.lt_succ_self _)
  unfold St.settle
  simp only
  split
  · rename_i hg
    refine ⟨⟨h.map, h.syncFresh, ?_, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩,
      ?_, ?_, ?_, ?_, ?_⟩
    · intro k hk; exact h.composeFresh k (by simp only at hk; omega)
    · intro c hcc; simp only at hcc; rw [hc] at hcc; cases hcc
    · intro ha hb
      rcases hg with hg | hg
      · exact absurd (Or.inr (Or.inr hg)) hb
      · simp only at ha; simp [hg] at ha
    · intro ha hb
      rcases hg with hg | hg
      · exact absurd (Or.inr (Or.inr hg)) hb
      · simp only at ha; simp [hg] at ha
    · intro ha t ht hp
      rcases hg with hg | hg
      · exact Or.inr (Or.inr (Or.inr hg))
      · simp only at ha; simp [hg] at ha
    · intro ha _
      rcases hg with hg | hg
      · exact Or.inr (Or.inr (Or.inr hg))
      · simp only at ha; simp [hg] at ha
  · split
    · rename_i hg hne
      refine ⟨⟨h.map, h.syncFresh, ?_, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩,
        ?_, ?_, ?_, ?_, ?_⟩
      · intro k hk
        simp only at hk ⊢
        rw [upd_other _ _ (by omega)]
        exact h.composeFresh k (by omega)
      · intro c hcc
        simp only [upd_same] at hcc
        cases hcc
        exact ⟨Or.inl rfl, Or.inl rfl⟩
      · intro _ hb
        exact absurd (Or.inr (Or.inl (by simp [Busy]))) hb
      · intro _ hb
        exact absurd (Or.inr (Or.inl (by simp [Busy]))) hb
      · intro _ t ht hp
        exact Or.inr (Or.inr (Or.inl (by simp)))
      · intro _ _
        exact Or.inr (Or.inr (Or.inl (by simp)))
    · rename_i hg hne
      have he : some (p.eraOf s.to) = s.era := by simpa using hne
      refine ⟨⟨h.map, ?_, ?_, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, ?_, ?_, ?_, ?_, ?_⟩
      · intro k hk
        simp only [St.startSync] at hk ⊢
        rw [upd_other _ _ (by omega)]
        exact h.syncFresh k (by omega)
      · intro k hk; exact h.composeFresh k (by simp only [St.startSync] at hk; omega)
      · intro hl
        exact absurd (Or.inl hl) hg
      · intro t ht hp
        simp only [St.startSync, upd_same] at ht
        cases ht
        exact absurd rfl hp
      · intro t ht hp
        simp only [St.startSync, upd_same] at ht
        cases ht
        cases hp
      · intro c hcc
        simp only [St.startSync] at hcc
        rw [hc] at hcc; cases hcc
      · intro _ _
        exact he.symm
      · intro _ _
        left; simp [St.startSync]
      · intro _ t ht hp
        simp only [St.startSync, upd_same] at ht
        cases ht
        exact absurd rfl hp
      · intro _ _
        left; simp [St.startSync]

theorem Inv.drop_stale {p : Params} {s : St} (h : Inv p s) {my : Nat} (hm : my ≠ s.syncGen) : Inv p (s.drop my) := by
  have hne : s.syncGen ≠ my := fun e => hm e.symm
  have hx : (s.drop my).syncs s.syncGen = s.syncs s.syncGen := upd_other _ _ hne
  refine ⟨⟨h.map, ?_, h.composeFresh, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, h.composeLive, h.eraOk, ?_, ?_, ?_⟩
  · intro k hk
    by_cases he : k = my
    · subst he; simp [St.drop]
    · simp only [St.drop]; rw [upd_other _ _ he]; exact h.syncFresh k hk
  · intro hl
    show (s.drop my).syncs s.syncGen = none
    rw [hx]; exact h.idleWhileLoading hl
  · intro t ht
    change (s.drop my).syncs s.syncGen = some t at ht
    rw [hx] at ht; exact h.taskWant t ht
  · intro t ht
    change (s.drop my).syncs s.syncGen = some t at ht
    rw [hx] at ht; exact h.taskSwap t ht
  · intro ha hb
    have := h.bordersOk ha hb
    show (s.drop my).syncs s.syncGen ≠ none ∨ _
    rw [hx]; exact this
  · intro ha t ht
    change (s.drop my).syncs s.syncGen = some t at ht
    rw [hx] at ht; exact h.taskNear ha t ht
  · intro ha hmv
    have := h.swapDue ha hmv
    show (s.drop my).syncs s.syncGen ≠ none ∨ _
    rw [hx]; exact this

/-- An event that changes only the map, and not what the invariant reads. -/
theorem Inv.mapOnly {p : Params} {s : St} (h : Inv p s) (m' : MapSt) (hm : MapInv m')
    (hsh : m'.shown = s.m.shown) (hb : m'.blanked = s.m.blanked) (hmv : m'.moves = s.m.moves) :
    Inv p { s with m := m' } := by
  refine ⟨⟨hm, h.syncFresh, h.composeFresh, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, ?_⟩,
    h.composeLive, h.eraOk, ?_, h.taskNear, ?_⟩
  · intro t ht hp r
    show m'.shown r = _
    rw [hsh]; exact h.taskSwap t ht hp r
  · intro ha hbz
    rcases h.bordersOk ha hbz with hh | hh
    · exact Or.inl hh
    · right
      rcases hh with hh | hh
      · left; show m'.blanked = true; rw [hb]; exact hh
      · right; intro r; show m'.shown r = _; rw [hsh]; exact hh r
  · intro ha hm'
    exact h.swapDue ha (hmv ▸ hm')

/-- The live task ended and the sources show `w`, the snapshots of its range. -/
theorem Inv.endLive {p : Params} {s : St} (h : Inv p s) (m' : MapSt) (hm : MapInv m') (t : Sync)
    (hlive : p.atlas s.globe = true → t.year = s.to ∨ Busy s) (hw : ∀ r, m'.shown r = wantAt p s.era t.year r)
    (hmv : m'.moves = false) :
    Inv p { (s.drop s.syncGen) with m := m' } := by
  have hx : (s.drop s.syncGen).syncs s.syncGen = none := by simp [St.drop]
  refine ⟨⟨hm, ?_, h.composeFresh, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, h.composeLive, h.eraOk, ?_, ?_, ?_⟩
  · intro k hk
    have hk' : k > s.syncGen := hk
    simp only [St.drop]
    rw [upd_other _ _ (by omega)]
    exact h.syncFresh k hk
  · intro _; exact hx
  · intro t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro ha hb
    right; right
    intro r
    have hb' : ¬ Busy s := hb
    rcases hlive ha with hl | hl
    · show m'.shown r = wantAt p s.era s.to r
      rw [hw r, hl]
    · exact absurd hl hb'
  · intro _ t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro _ hm'
    have hm2 : m'.moves = true := hm'
    rw [hmv] at hm2; cases hm2

/-- The live task ended with a failure. -/
theorem Inv.endBlank {p : Params} {s : St} (h : Inv p s) (m' : MapSt) (hm : MapInv m') (hb : m'.blanked = true) :
    Inv p { (s.drop s.syncGen) with m := m' } := by
  have hx : (s.drop s.syncGen).syncs s.syncGen = none := by simp [St.drop]
  refine ⟨⟨hm, ?_, h.composeFresh, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, h.composeLive, h.eraOk, ?_, ?_, ?_⟩
  · intro k hk
    have hk' : k > s.syncGen := hk
    simp only [St.drop]
    rw [upd_other _ _ (by omega)]
    exact h.syncFresh k hk
  · intro _; exact hx
  · intro t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro _ _
    exact Or.inr (Or.inl hb)
  · intro _ t' ht
    change (s.drop s.syncGen).syncs s.syncGen = some t' at ht
    rw [hx] at ht; cases ht
  · intro _ hm'
    have hm2 : m'.moves = true := hm'
    have := (hm.blankClean hb).1
    rw [this] at hm2; cases hm2

/-- The live task goes to the wait of `bordersSwapped`, or to a next phase. -/
theorem Inv.setLive {p : Params} {s : St} (h : Inv p s) (m' : MapSt) (hm : MapInv m') (t : Sync)
    (hex : s.syncs s.syncGen ≠ none)
    (hw : t.want = wantAt p s.era t.year) (hn : t.phase ≠ .years) (hy : p.atlas s.globe = true → t.year = s.to ∨ Busy s)
    (hsw : t.phase = .swap → ∀ r, m'.shown r = t.want r) :
    Inv p { s with m := m', syncs := upd s.syncs s.syncGen (some t) } := by
  refine ⟨⟨hm, ?_, h.composeFresh, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, h.composeLive, h.eraOk, ?_, ?_, ?_⟩
  · intro k hk
    have hk' : k > s.syncGen := hk
    simp only
    rw [upd_other _ _ (by omega)]
    exact h.syncFresh k hk
  · intro hl
    exact absurd (h.idleWhileLoading hl) hex
  · intro t' ht
    simp only [upd_same] at ht
    cases ht
    exact fun _ => hw
  · intro t' ht
    simp only [upd_same] at ht
    cases ht
    exact hsw
  · intro _ _
    left; simp
  · intro ha t' ht _
    simp only [upd_same] at ht
    cases ht
    exact hy ha
  · intro _ _
    left; simp

/-- Another phase for a task that a newer task replaced. -/
theorem Inv.setStale {p : Params} {s : St} (h : Inv p s) {my : Nat} {t : Sync} (ht : s.syncs my = some t)
    (hm : my ≠ s.syncGen) (t' : Sync) : Inv p { s with syncs := upd s.syncs my (some t') } := by
  have hne : s.syncGen ≠ my := fun e => hm e.symm
  have hx : upd s.syncs my (some t') s.syncGen = s.syncs s.syncGen := upd_other _ _ hne
  refine ⟨⟨h.map, ?_, h.composeFresh, ?_, h.loadLive, h.loadGlobe, ?_, ?_⟩, h.composeLive, h.eraOk, ?_, ?_, ?_⟩
  · intro k hk
    have hk' : k > s.syncGen := hk
    by_cases he : k = my
    · subst he
      rw [h.syncFresh k hk'] at ht; cases ht
    · simp only; rw [upd_other _ _ he]; exact h.syncFresh k hk
  · intro hl
    show upd s.syncs my (some t') s.syncGen = none
    rw [hx]; exact h.idleWhileLoading hl
  · intro t0 ht0
    change upd s.syncs my (some t') s.syncGen = some t0 at ht0
    rw [hx] at ht0; exact h.taskWant t0 ht0
  · intro t0 ht0
    change upd s.syncs my (some t') s.syncGen = some t0 at ht0
    rw [hx] at ht0; exact h.taskSwap t0 ht0
  · intro ha hb
    have := h.bordersOk ha hb
    show upd s.syncs my (some t') s.syncGen ≠ none ∨ _
    rw [hx]; exact this
  · intro ha t0 ht0
    change upd s.syncs my (some t') s.syncGen = some t0 at ht0
    rw [hx] at ht0; exact h.taskNear ha t0 ht0
  · intro ha hmv
    have := h.swapDue ha hmv
    show upd s.syncs my (some t') s.syncGen ≠ none ∨ _
    rw [hx]; exact this

theorem Inv.base {p : Params} {s : St} (h : Inv p s) : Base p s := h.toBase

/-- The `drop` of the live task when its key has failed, and the end with nothing to change. -/
theorem Inv.finishYears {p : Params} {s : St} (h : Inv p s) (t : Sync) (ht : s.syncs s.syncGen = some t)
    (hne : t.phase = .years)
    (hall : ∀ r, wantAt p s.era s.to r = s.m.shown r) :
    Inv p (s.finish s.syncGen ⟨.opening, s.to, wantAt p s.era s.to⟩) := by
  unfold St.finish
  split
  · have := h.setLive s.m h.map { (⟨.opening, s.to, wantAt p s.era s.to⟩ : Sync) with phase := .swap }
      (by rw [ht]; simp) rfl (by simp) (fun _ => Or.inl rfl) (fun _ r => (hall r).symm)
    exact this
  · exact h.endLive s.m.good h.map.good_of_clean ⟨.opening, s.to, wantAt p s.era s.to⟩ (fun _ => Or.inl rfl)
      (fun r => (hall r).symm) (by rename_i hmv; simpa [MapSt.good] using hmv)

/-- **The invariant holds after each event.** -/
theorem Inv.step {p : Params} {s : St} (h : Inv p s) (e : Event) : Inv p (s.step p e) := by
  cases e with
  | drag y =>
    have hb : Busy { s with to := y, timer := true } := Or.inl rfl
    refine ⟨⟨h.map, h.syncFresh, h.composeFresh, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩,
      ?_, ?_, ?_, ?_, ?_⟩
    · intro c hc
      exact ⟨(h.composeLive c hc).1, Or.inr rfl⟩
    · intro _ hn; exact absurd hb hn
    · intro _ hn; exact absurd hb hn
    · intro _ t _ _; exact Or.inr hb
    · intro _ _; exact Or.inr hb
  | flush =>
    exact Base.settle (s := { s with timer := false })
      ⟨h.map, h.syncFresh, h.composeFresh, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩
  | timer =>
    simp only [St.step]
    split
    · exact Base.settle (s := { s with timer := false })
        ⟨h.map, h.syncFresh, h.composeFresh, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩
    · exact h
  | click y =>
    exact Base.settle (s := { s with to := y, timer := false })
      ⟨h.map, h.syncFresh, h.composeFresh, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩
  | globeClick g =>
    have hl : (s.step p (.globeClick g)).globeLoading = true := rfl
    have hsn : s.syncs (s.syncGen + 1) = none := h.syncFresh _ (Nat.lt_succ_self _)
    refine ⟨⟨h.map, ?_, h.composeFresh, ?_, ?_, ?_, ?_, ?_⟩, ?_, ?_, ?_, ?_, ?_⟩
    · intro k hk
      have hk' : k > s.syncGen + 1 := hk
      exact h.syncFresh k (by omega)
    · intro _; exact hsn
    · intro _; exact ⟨⟨g, s.to⟩, upd_same _ _ _⟩
    · intro j hj
      have hj' : upd s.loads (s.globeGen + 1) (some ⟨g, s.to⟩) (s.globeGen + 1) = some j := hj
      rw [upd_same] at hj'
      cases hj'; exact ⟨rfl, rfl⟩
    · intro t ht
      have ht' : s.syncs (s.syncGen + 1) = some t := ht
      rw [hsn] at ht'; cases ht'
    · intro t ht
      have ht' : s.syncs (s.syncGen + 1) = some t := ht
      rw [hsn] at ht'; cases ht'
    · intro c hc
      exact ⟨Or.inr rfl, (h.composeLive c hc).2⟩
    · intro _ hn; exact absurd (Or.inr (Or.inr hl)) hn
    · intro _ hn; exact absurd (Or.inr (Or.inr hl)) hn
    · intro _ t _ _; exact Or.inr (Or.inr (Or.inr hl))
    · intro _ _; exact Or.inr (Or.inr (Or.inr hl))
  | composeDone my =>
    simp only [St.step]
    cases hc : s.composes my with
    | none => exact h
    | some c =>
      simp only
      split
      · rename_i hg
        by_cases hm : my = s.settleGen
        · subst hm
          have hgl : s.globeLoading = true := by
            rcases hg with hg | hg | hg
            · exact absurd rfl hg
            · exact hg
            · rcases (h.composeLive c hc).1 with h1 | h1
              · exact absurd h1.symm hg
              · exact h1
          have hbz : Busy { s with composes := upd s.composes s.settleGen none } := Or.inr (Or.inr hgl)
          refine ⟨⟨h.map, h.syncFresh, ?_, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩,
            ?_, ?_, ?_, ?_, ?_⟩
          · intro k hk
            have hk' : k > s.settleGen := hk
            simp only
            rw [upd_other _ _ (by omega)]
            exact h.composeFresh k hk
          · intro c' hc'
            simp only [upd_same] at hc'
            cases hc'
          · intro _ hn; exact absurd hbz hn
          · intro _ hn; exact absurd hbz hn
          · intro _ t _ _; exact Or.inr hbz
          · intro _ _; exact Or.inr hbz
        · have hne : s.settleGen ≠ my := fun e => hm e.symm
          have hx : upd s.composes my none s.settleGen = s.composes s.settleGen := upd_other _ _ hne
          refine ⟨⟨h.map, h.syncFresh, ?_, h.idleWhileLoading, h.loadLive, h.loadGlobe, h.taskWant, h.taskSwap⟩,
            ?_, ?_, ?_, ?_, ?_⟩
          · intro k hk
            have hk' : k > s.settleGen := hk
            simp only
            by_cases he : k = my
            · subst he; simp
            · rw [upd_other _ _ he]; exact h.composeFresh k hk
          · intro c' hc'
            have hc2 : upd s.composes my none s.settleGen = some c' := hc'
            rw [hx] at hc2
            exact h.composeLive c' hc2
          · intro ha hn
            apply h.eraOk ha
            intro hb
            apply hn
            rcases hb with hb | hb | hb
            · exact Or.inl hb
            · exact Or.inr (Or.inl (by simpa [hx] using hb))
            · exact Or.inr (Or.inr hb)
          · intro ha hn
            apply h.bordersOk ha
            intro hb
            apply hn
            rcases hb with hb | hb | hb
            · exact Or.inl hb
            · exact Or.inr (Or.inl (by simpa [hx] using hb))
            · exact Or.inr (Or.inr hb)
          · intro ha t ht hp
            rcases h.taskNear ha t ht hp with hy | hb
            · exact Or.inl hy
            · right
              rcases hb with hb | hb | hb
              · exact Or.inl hb
              · exact Or.inr (Or.inl (by simpa [hx] using hb))
              · exact Or.inr (Or.inr hb)
          · intro ha hmv
            rcases h.swapDue ha hmv with hy | hb
            · exact Or.inl hy
            · right
              rcases hb with hb | hb | hb
              · exact Or.inl hb
              · exact Or.inr (Or.inl (by simpa [hx] using hb))
              · exact Or.inr (Or.inr hb)
      · rename_i hg
        have hm : my = s.settleGen := by
          by_cases hc0 : my = s.settleGen
          · exact hc0
          · exact absurd (Or.inl hc0) hg
        have hnl : s.globeLoading ≠ true := fun hl => hg (Or.inr (Or.inl hl))
        have hgc : s.globe = c.globe := by
          by_cases hc0 : s.globe = c.globe
          · exact hc0
          · exact absurd (Or.inr (Or.inr hc0)) hg
        subst hm
        have hsn : s.syncs (s.syncGen + 1) = none := h.syncFresh _ (Nat.lt_succ_self _)
        have hcl := h.composeLive c hc
        refine ⟨⟨h.map.setStyleDiff, ?_, ?_, ?_, ?_, h.loadGlobe, ?_, ?_⟩, ?_, ?_, ?_, ?_, ?_⟩
        · intro k hk
          have hk' : k > s.syncGen + 1 := hk
          simp only [St.startSync]
          rw [upd_other _ _ (by omega)]
          exact h.syncFresh k (by omega)
        · intro k hk
          have hk' : k > s.settleGen := hk
          simp only [St.startSync]
          rw [upd_other _ _ (by omega)]
          exact h.composeFresh k hk
        · intro hl; exact absurd hl hnl
        · intro hl; exact absurd hl hnl
        · intro t ht hp
          simp only [St.startSync, upd_same] at ht
          cases ht
          exact absurd rfl hp
        · intro t ht hp
          simp only [St.startSync, upd_same] at ht
          cases ht
          cases hp
        · intro c' hc'
          simp only [St.startSync, upd_same] at hc'
          cases hc'
        · intro _ hn
          have hy : c.year = s.to := by
            rcases hcl.2 with hy | hy
            · exact hy
            · exact absurd (Or.inl hy) hn
          simp only [St.startSync, hy]
        · intro _ _
          left; simp [St.startSync]
        · intro _ t ht hp
          simp only [St.startSync, upd_same] at ht
          cases ht
          exact absurd rfl hp
        · intro _ _
          left; simp [St.startSync]
  | globeDone my =>
    simp only [St.step]
    cases hj : s.loads my with
    | none => exact h
    | some j =>
      simp only
      split
      · rename_i hm
        have hne : s.globeGen ≠ my := fun e => hm e.symm
        refine ⟨⟨h.map, h.syncFresh, h.composeFresh, h.idleWhileLoading, ?_, ?_, h.taskWant, h.taskSwap⟩,
          h.composeLive, h.eraOk, h.bordersOk, h.taskNear, h.swapDue⟩
        · intro hl
          obtain ⟨j', hj'⟩ := h.loadLive hl
          exact ⟨j', by simpa [upd_other _ _ hne] using hj'⟩
        · intro j' hj'
          have hj2 : upd s.loads my none s.globeGen = some j' := hj'
          rw [upd_other _ _ hne] at hj2
          exact h.loadGlobe j' hj2
      · rename_i hm
        have hmm : my = s.globeGen := by simpa using hm
        subst hmm
        apply Base.settle
        refine ⟨h.map.setStyleFull, h.syncFresh, h.composeFresh, ?_, ?_, ?_, ?_, ?_⟩
        · intro hl; cases hl
        · intro hl; cases hl
        · intro j' hj'
          have hj2 : upd s.loads s.globeGen none s.globeGen = some j' := hj'
          rw [upd_same] at hj2; cases hj2
        · intro t ht
          have hl := (h.loadGlobe j hj).2
          have ht2 : s.syncs s.syncGen = some t := ht
          rw [h.idleWhileLoading hl] at ht2; cases ht2
        · intro t ht
          have hl := (h.loadGlobe j hj).2
          have ht2 : s.syncs s.syncGen = some t := ht
          rw [h.idleWhileLoading hl] at ht2; cases ht2
  | styleLoad =>
    exact h.mapOnly _ h.map.styleLoad (by unfold MapSt.styleLoad; split <;> rfl) (by unfold MapSt.styleLoad; split <;> rfl)
      (by unfold MapSt.styleLoad; split <;> rfl)
  | tilesIn k =>
    exact h.mapOnly _ (h.map.tilesIn k) rfl rfl rfl
  | yearsOk my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · rename_i hp
        have hp' : t.phase = .years := by simpa using hp
        split
        · rename_i hm; exact h.drop_stale hm
        · rename_i hm
          have hmm : my = s.syncGen := by simpa using hm
          subst hmm
          split
          · rename_i hf
            have hbk : s.m.blanked = true := h.map.failedBlank (by rw [hf]; simp)
            exact h.endBlank s.m h.map hbk
          · split
            · rename_i hall
              apply h.finishYears t ht hp'
              intro r
              cases r
              · exact hall.1
              · exact hall.2.1
              · exact hall.2.2
            · have := h.setLive s.m h.map ⟨.opening, s.to, wantAt p s.era s.to⟩ (by rw [ht]; simp) rfl (by simp)
                (fun _ => Or.inl rfl) (by simp)
              exact this
  | yearsFail my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · split
        · rename_i hm; exact h.drop_stale hm
        · rename_i hm
          have hmm : my = s.syncGen := by simpa using hm
          subst hmm
          exact h.endBlank _ (h.map.blank none) rfl
  | archivesOk my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · rename_i hp
        have hp' : t.phase = .opening := by simpa using hp
        by_cases hm : my = s.syncGen
        · subst hm
          have hn : t.phase ≠ .years := by rw [hp']; simp
          exact h.setLive s.m h.map { t with phase := .ready } (by rw [ht]; simp) (h.taskWant t ht hn) (by simp)
            (fun ha => h.taskNear ha t ht hn) (by simp)
        · exact h.setStale ht hm _
  | archivesFail my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · split
        · rename_i hm; exact h.drop_stale hm
        · rename_i hm
          have hmm : my = s.syncGen := by simpa using hm
          subst hmm
          exact h.endBlank _ (h.map.blank _) rfl
  | readyWake my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · rename_i hp
        have hp' : t.phase = .ready := by simpa using hp
        split
        · rename_i hm; exact h.drop_stale hm
        · rename_i hm
          have hmm : my = s.syncGen := by simpa using hm
          subst hmm
          have hn : t.phase ≠ .years := by rw [hp']; simp
          split
          · rename_i hl
            have hf := h.map.finishApply t.want hl
            unfold St.finish
            split
            · rename_i hmv
              exact h.setLive _ (hf.2 hmv) { t with phase := .swap } (by rw [ht]; simp) (h.taskWant t ht hn) (by simp)
                (fun ha => h.taskNear ha t ht hn) (fun _ r => applyWant_shown _ _ _)
            · rename_i hmv
              refine h.endLive _ hf.1 t (fun ha => h.taskNear ha t ht hn) ?_ (by simpa [MapSt.good] using hmv)
              intro r
              have := applyWant_shown s.m t.want r
              rw [← congrFun (h.taskWant t ht hn) r]
              exact this
          · exact h
  | swapWake my =>
    simp only [St.step]
    cases ht : s.syncs my with
    | none => exact h
    | some t =>
      simp only
      split
      · exact h
      · rename_i hp
        have hp' : t.phase = .swap := by simpa using hp
        split
        · rename_i hm; exact h.drop_stale hm
        · rename_i hm
          have hmm : my = s.syncGen := by simpa using hm
          subst hmm
          have hn : t.phase ≠ .years := by rw [hp']; simp
          split
          · refine h.endLive _ h.map.swap.good_of_clean t (fun ha => h.taskNear ha t ht hn) ?_ rfl
            intro r
            rw [← congrFun (h.taskWant t ht hn) r]
            exact h.taskSwap t ht hp' r
          · exact h

/-! ## The results for each run -/

/-- The state after `start()` has called `showGlobe` for the first time. -/
def St.init (g y : Nat) : St where
  to := y
  globe := g
  timer := false
  settleGen := 0
  composes := fun _ => none
  globeGen := 1
  loads := upd (fun _ => none) 1 (some ⟨g, y⟩)
  globeLoading := true
  syncGen := 1
  syncs := fun _ => none
  era := none
  m :=
    { styleLoaded := false, suffix := 0, slots := fun _ => ⟨0, none, false⟩, sources := [], retire := [],
      moves := false, shown := fun _ => none, failed := none, blanked := false }

def St.run (p : Params) (s : St) (es : List Event) : St := es.foldl (St.step p) s

theorem Inv.init (p : Params) (g y : Nat) : Inv p (St.init g y) := by
  have hb : Busy (St.init g y) := Or.inr (Or.inr rfl)
  refine ⟨⟨?_, fun _ _ => rfl, fun _ _ => rfl, fun _ => rfl, fun _ => ⟨⟨g, y⟩, by show upd (fun _ => none) 1 (some (⟨g, y⟩ : Job)) 1 = _; exact upd_same _ _ _⟩, ?_, ?_, ?_⟩,
    ?_, ?_, ?_, ?_, ?_⟩
  · constructor <;> simp [St.init]
  · intro j hj
    have hj' : upd (fun _ => none) 1 (some (⟨g, y⟩ : Job)) 1 = some j := hj
    rw [upd_same] at hj'
    cases hj'
    exact ⟨rfl, rfl⟩
  · intro t ht; cases ht
  · intro t ht; cases ht
  · intro c hc; cases hc
  · intro _ hn; exact absurd hb hn
  · intro _ hn; exact absurd hb hn
  · intro _ t _ _; exact Or.inr hb
  · intro _ _; exact Or.inr hb

theorem Inv.run {p : Params} {s : St} (h : Inv p s) (es : List Event) : Inv p (St.run p s es) := by
  induction es generalizing s with
  | nil => exact h
  | cons e es ih => exact ih (h.step e)

/-- No more live work: no timer, no live `composeStyle`, no `showGlobe`, no live `syncBorders`, and the style has
    loaded. Tasks that a newer task replaced can still wait (`stale_changes_nothing`). -/
structure Quiet (p : Params) (s : St) : Prop where
  atlas : p.atlas s.globe = true
  notBusy : ¬ Busy s
  noTask : s.syncs s.syncGen = none
  loaded : s.m.styleLoaded = true

/-- **Goal (a), the style.** When no live work remains, the map has the style of the era of the range. -/
theorem era_of_range {p : Params} {s : St} (h : Inv p s) (q : Quiet p s) : s.era = some (p.eraOf s.to) :=
  h.eraOk q.atlas q.notBusy

/-- **Goal (a), the borders.** When no live work remains, each role has a source on the map, not parked, with the
    snapshot of the range. The only other result is that all sources are empty after a failure; then the `catch` of
    `syncBorders` has run and the page shows its message. -/
theorem borders_of_range {p : Params} {s : St} (h : Inv p s) (q : Quiet p s) :
    (s.m.blanked = true ∧ ∀ r, s.m.shown r = none) ∨
    ∀ r, ∃ src ∈ s.m.sources, src.role = r ∧ src.url = wantAt p s.era s.to r ∧ src.parked = false := by
  have hmv : s.m.moves = false := by
    cases hm : s.m.moves with
    | false => rfl
    | true =>
      rcases h.swapDue q.atlas hm with h1 | h1
      · exact absurd q.noTask h1
      · exact absurd h1 q.notBusy
  rcases h.bordersOk q.atlas q.notBusy with h1 | h1
  · exact absurd q.noTask h1
  · rcases h1 with hb | hc
    · exact Or.inl ⟨hb, (h.map.blankClean hb).2⟩
    · right
      intro r
      obtain ⟨src, hs, hk⟩ := h.map.slotOn q.loaded r
      have hrole : src.role = r := congrArg Prod.snd hk
      have ha := h.map.slotAgree src hs (by rw [hrole]; exact congrArg Prod.fst hk)
      have hnp : (s.m.slots r).parked = false := by
        cases hp : (s.m.slots r).parked with
        | false => rfl
        | true =>
          have := h.map.movesIff.2 ⟨r, hp⟩
          rw [hmv] at this; cases this
      refine ⟨src, hs, hrole, ?_, ?_⟩
      · rw [ha.1, hrole, ← h.map.shownEq r]; exact hc r
      · rw [ha.2, hrole]; exact hnp

theorem one_per_key {k : Nat × Role} : ∀ {l : List Src}, (l.map Src.key).Pairwise (· ≠ ·) → (∀ x ∈ l, x.key = k) →
    l.length ≤ 1
  | [], _, _ => by simp
  | [_], _, _ => by simp
  | a :: b :: l, hp, ha => by
    exfalso
    simp only [List.map_cons, List.pairwise_cons] at hp
    exact hp.1 _ (List.mem_cons_self) ((ha a (by simp)).trans (ha b (by simp)).symm)

/-- **Goal (d), no leak.** When no live work remains, no swap waits, no source waits to go, nothing is parked, and each
    role has exactly one source. -/
theorem quiet_no_leak {p : Params} {s : St} (h : Inv p s) (q : Quiet p s) :
    s.m.moves = false ∧ s.m.retire = [] ∧ (∀ r, (s.m.slots r).parked = false) ∧
    ∀ r, (s.m.sources.filter (fun x => x.role = r)).length = 1 := by
  have hmv : s.m.moves = false := by
    cases hm : s.m.moves with
    | false => rfl
    | true =>
      rcases h.swapDue q.atlas hm with h1 | h1
      · exact absurd q.noTask h1
      · exact absurd h1 q.notBusy
  have hret : s.m.retire = [] := by
    cases hr : s.m.retire with
    | nil => rfl
    | cons a l =>
      have := h.map.retireMoves (by rw [hr]; simp)
      rw [hmv] at this; cases this
  refine ⟨hmv, hret, ?_, ?_⟩
  · intro r
    cases hp : (s.m.slots r).parked with
    | false => rfl
    | true =>
      have := h.map.movesIff.2 ⟨r, hp⟩
      rw [hmv] at this; cases this
  · intro r
    have hle : (s.m.sources.filter (fun x => x.role = r)).length ≤ 1 := by
      apply one_per_key (k := ((s.m.slots r).sid, r))
      · exact h.map.nodup.sublist ((List.filter_sublist).map _)
      · intro x hx
        obtain ⟨hx1, hx2⟩ := List.mem_filter.1 hx
        have hr : x.role = r := by simpa using hx2
        rcases h.map.tracked x hx1 with ht | ht
        · simp only [Src.key]; rw [ht, hr]
        · rw [hret] at ht; cases ht
    obtain ⟨src, hs, hk⟩ := h.map.slotOn q.loaded r
    have hmem : src ∈ s.m.sources.filter (fun x => x.role = r) :=
      List.mem_filter.2 ⟨hs, decide_eq_true (congrArg Prod.snd hk)⟩
    have hpos : (s.m.sources.filter (fun x => x.role = r)).length > 0 := List.length_pos_of_mem hmem
    omega

/-- A moment of a swap: the shown source of a role stays on the map and not parked until the swap ends. -/
theorem stage_keeps_shown (m : MapSt) (r : Role) (u : Url) (src : Src) (hs : src ∈ m.sources) :
    src ∈ (m.stage r u).sources := List.mem_append_left _ hs

/-- An event of a task or a `composeStyle` that a newer one replaced. -/
def StaleEvent (s : St) : Event → Prop
  | .composeDone my => my ≠ s.settleGen
  | .globeDone my => my ≠ s.globeGen
  | .yearsOk my | .yearsFail my | .archivesOk my | .archivesFail my | .readyWake my | .swapWake my => my ≠ s.syncGen
  | _ => False

/-- **Goal (b).** An event of a replaced task changes nothing that shows, and no generation or input. -/
theorem stale_changes_nothing (p : Params) (s : St) (e : Event) (he : StaleEvent s e) :
    (s.step p e).m = s.m ∧ (s.step p e).era = s.era ∧ (s.step p e).syncGen = s.syncGen ∧
    (s.step p e).settleGen = s.settleGen ∧ (s.step p e).to = s.to ∧ (s.step p e).globeLoading = s.globeLoading := by
  cases e <;> simp only [StaleEvent] at he
  case composeDone my =>
    simp only [St.step]
    cases s.composes my with
    | none => exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
    | some c => simp only; rw [if_pos (Or.inl he)]; exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
  case globeDone my =>
    simp only [St.step]
    cases s.loads my with
    | none => exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
    | some c => simp only; rw [if_pos he]; exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
  all_goals
    simp only [St.step]
    split
    · try simp only
      first
        | (split
           · exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
           · first
             | (rw [if_pos he]; exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩)
             | exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩)
    · exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩

/-! ### The last click -/

/-- An event that changes the range. -/
def Event.isRange : Event → Bool
  | .drag _ | .click _ => true
  | _ => false

theorem settle_fields (p : Params) (s : St) :
    (St.settle p s).to = s.to ∧ (St.settle p s).globe = s.globe ∧ (St.settle p s).timer = s.timer ∧
    (St.settle p s).globeLoading = s.globeLoading := by
  unfold St.settle
  simp only
  split
  · exact ⟨rfl, rfl, rfl, rfl⟩
  · split <;> exact ⟨rfl, rfl, rfl, rfl⟩

theorem step_to (p : Params) (s : St) (e : Event) (he : e.isRange = false) : (s.step p e).to = s.to := by
  cases e with
  | drag y => simp [Event.isRange] at he
  | click y => simp [Event.isRange] at he
  | flush => exact (settle_fields p _).1
  | timer =>
    simp only [St.step]; split
    · exact (settle_fields p _).1
    · rfl
  | globeClick g => rfl
  | composeDone my =>
    simp only [St.step]
    cases s.composes my with
    | none => rfl
    | some c => (try simp only); split <;> rfl
  | globeDone my =>
    simp only [St.step]
    cases s.loads my with
    | none => rfl
    | some c =>
      (try simp only); split
      · rfl
      · exact (settle_fields p _).1
  | styleLoad => rfl
  | tilesIn k => rfl
  | yearsOk my =>
    simp only [St.step]; split
    · (try simp only); split
      · rfl
      · split
        · rfl
        · split
          · rfl
          · (try simp only); split
            · unfold St.finish; split <;> rfl
            · rfl
    · rfl
  | yearsFail my =>
    simp only [St.step]; split
    · (try simp only); split
      · rfl
      · split <;> rfl
    · rfl
  | archivesOk my =>
    simp only [St.step]; split
    · (try simp only); split <;> rfl
    · rfl
  | archivesFail my =>
    simp only [St.step]; split
    · (try simp only); split
      · rfl
      · split <;> rfl
    · rfl
  | readyWake my =>
    simp only [St.step]; split
    · (try simp only); split
      · rfl
      · split
        · rfl
        · split
          · unfold St.finish; split <;> rfl
          · rfl
    · rfl
  | swapWake my =>
    simp only [St.step]; split
    · (try simp only); split
      · rfl
      · split
        · rfl
        · split <;> rfl
    · rfl

theorem run_to (p : Params) (s : St) (es : List Event) (he : ∀ e ∈ es, e.isRange = false) :
    (St.run p s es).to = s.to := by
  induction es generalizing s with
  | nil => rfl
  | cons e es ih =>
    show (St.run p (s.step p e) es).to = s.to
    rw [ih _ (fun x hx => he x (List.mem_cons_of_mem _ hx))]
    exact step_to p s e (he e List.mem_cons_self)

/-- **Goal (a) for any series of clicks.** After any events, with the last range input `click y` (or `drag y`) and any
    events after it, a page with no live work shows the era of `y` and, unless a failure emptied the sources,
    the snapshots of `y`. -/
theorem era_of_last_click (p : Params) (g y0 y : Nat) (pre post : List Event) (e : Event)
    (hl : e = .click y ∨ e = .drag y) (hpost : ∀ x ∈ post, x.isRange = false)
    (q : Quiet p (St.run p (St.init g y0) (pre ++ e :: post))) :
    (St.run p (St.init g y0) (pre ++ e :: post)).era = some (p.eraOf y) ∧
    ((St.run p (St.init g y0) (pre ++ e :: post)).m.blanked = true ∨
      ∀ r, ∃ src ∈ (St.run p (St.init g y0) (pre ++ e :: post)).m.sources, src.role = r ∧
        src.url = wantAt p (some (p.eraOf y)) y r ∧ src.parked = false) := by
  have hinv := (Inv.init p g y0).run (pre ++ e :: post)
  have hto : (St.run p (St.init g y0) (pre ++ e :: post)).to = y := by
    have hsplit : St.run p (St.init g y0) (pre ++ e :: post)
        = St.run p ((St.run p (St.init g y0) pre).step p e) post := by
      simp [St.run, List.foldl_append]
    rw [hsplit, run_to p _ post hpost]
    rcases hl with rfl | rfl
    · exact (settle_fields p _).1
    · rfl
  have hera := era_of_range hinv q
  rw [hto] at hera
  refine ⟨hera, ?_⟩
  rcases borders_of_range hinv q with h1 | h1
  · exact Or.inl h1.1
  · right
    rw [hto, hera] at h1
    exact h1

/-! ## Live work ends

The result is that a finite run reaches a quiet page, from any state and with no new input. Thus no state makes the
page wait for ever, if each `await` of the JS ends at some time. That condition is a limit of the model: the
JS waits for `styledata`, `sourcedata` and `idle`, which MapLibre fires only while it has work. -/

/-- An event that is not an input of the user. -/
def Event.isWork : Event → Bool
  | .drag _ | .click _ | .flush | .globeClick _ => false
  | _ => true

/-- A run of work events goes from `a` to `b`. -/
def Leads (p : Params) (a b : St) : Prop :=
  ∃ es : List Event, (∀ e ∈ es, e.isWork = true) ∧ St.run p a es = b

theorem Leads.refl (p : Params) (a : St) : Leads p a a := ⟨[], by simp, rfl⟩

theorem Leads.trans {p : Params} {a b c : St} (h1 : Leads p a b) (h2 : Leads p b c) : Leads p a c := by
  obtain ⟨e1, w1, r1⟩ := h1
  obtain ⟨e2, w2, r2⟩ := h2
  refine ⟨e1 ++ e2, ?_, ?_⟩
  · intro e he
    rcases List.mem_append.1 he with he | he
    · exact w1 e he
    · exact w2 e he
  · simp only [St.run, List.foldl_append] at *
    rw [r1, r2]

theorem Leads.one (p : Params) (a : St) (e : Event) (he : e.isWork = true) : Leads p a (a.step p e) :=
  ⟨[e], by simpa using he, rfl⟩

/-- A `syncBorders` event changes no input and no other work. -/
def Event.isTask : Event → Bool
  | .styleLoad | .tilesIn _ | .yearsOk _ | .yearsFail _ | .archivesOk _ | .archivesFail _ | .readyWake _
  | .swapWake _ => true
  | _ => false

def Frame (s t : St) : Prop :=
  t.timer = s.timer ∧ t.composes = s.composes ∧ t.settleGen = s.settleGen ∧ t.globeLoading = s.globeLoading ∧
    t.globe = s.globe ∧ t.syncGen = s.syncGen

theorem step_frame (p : Params) (s : St) (e : Event) (he : e.isTask = true) : Frame s (s.step p e) := by
  have hr : Frame s s := ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
  cases e with
  | drag y => simp [Event.isTask] at he
  | click y => simp [Event.isTask] at he
  | flush => simp [Event.isTask] at he
  | timer => simp [Event.isTask] at he
  | globeClick g => simp [Event.isTask] at he
  | composeDone my => simp [Event.isTask] at he
  | globeDone my => simp [Event.isTask] at he
  | styleLoad => exact hr
  | tilesIn k => exact hr
  | yearsOk my =>
    simp only [St.step]; split
    · (try simp only); split
      · exact hr
      · split
        · exact hr
        · split
          · exact hr
          · (try simp only); split
            · unfold St.finish; split <;> exact hr
            · exact hr
    · exact hr
  | yearsFail my =>
    simp only [St.step]; split
    · (try simp only); split
      · exact hr
      · split <;> exact hr
    · exact hr
  | archivesOk my =>
    simp only [St.step]; split
    · (try simp only); split <;> exact hr
    · exact hr
  | archivesFail my =>
    simp only [St.step]; split
    · (try simp only); split
      · exact hr
      · split <;> exact hr
    · exact hr
  | readyWake my =>
    simp only [St.step]; split
    · (try simp only); split
      · exact hr
      · split
        · exact hr
        · split
          · unfold St.finish; split <;> exact hr
          · exact hr
    · exact hr
  | swapWake my =>
    simp only [St.step]; split
    · (try simp only); split
      · exact hr
      · split
        · exact hr
        · split <;> exact hr
    · exact hr

theorem Frame.busy {s t : St} (h : Frame s t) (hb : ¬ Busy s) : ¬ Busy t := by
  intro hc
  apply hb
  obtain ⟨h1, h2, h3, h4, -, -⟩ := h
  rcases hc with hc | hc | hc
  · exact Or.inl (h1 ▸ hc)
  · exact Or.inr (Or.inl (by rw [← h2, ← h3]; exact hc))
  · exact Or.inr (Or.inr (h4 ▸ hc))

/-- What the task stage reaches. -/
def TaskEnds (p : Params) (s : St) : Prop :=
  ∃ t, Leads p s t ∧ ¬ Busy t ∧ t.syncs t.syncGen = none ∧ t.globe = s.globe

theorem TaskEnds.of_step {p : Params} {s : St} (e : Event) (hw : e.isWork = true) (hf : Frame s (s.step p e))
    (h : TaskEnds p (s.step p e)) : TaskEnds p s := by
  obtain ⟨t, hl, hb, hn, hg⟩ := h
  exact ⟨t, (Leads.one p s e hw).trans hl, hb, hn, hg.trans hf.2.2.2.2.1⟩

/-- The tiles of a source are in. -/
def HasTiles (m : MapSt) (k : Nat × Role) : Prop := ∃ s ∈ m.sources, s.key = k ∧ s.tiles = true

theorem tilesIn_has (m : MapSt) {k : Nat × Role} (h : ∃ s ∈ m.sources, s.key = k) : HasTiles (m.tilesIn k) k := by
  obtain ⟨s, hs, he⟩ := h
  refine ⟨{ s with tiles := true }, ?_, he, rfl⟩
  simp only [MapSt.tilesIn, List.mem_map]
  exact ⟨s, hs, by rw [if_pos he]⟩

theorem tilesIn_keep (m : MapSt) {k : Nat × Role} (k' : Nat × Role) (h : HasTiles m k) : HasTiles (m.tilesIn k') k := by
  obtain ⟨s, hs, he, ht⟩ := h
  by_cases hk : s.key = k'
  · refine ⟨{ s with tiles := true }, ?_, he, rfl⟩
    simp only [MapSt.tilesIn, List.mem_map]
    exact ⟨s, hs, by rw [if_pos hk]⟩
  · refine ⟨s, ?_, he, ht⟩
    simp only [MapSt.tilesIn, List.mem_map]
    exact ⟨s, hs, by rw [if_neg hk]⟩

theorem tilesIn_key (m : MapSt) {k : Nat × Role} (k' : Nat × Role) (h : ∃ s ∈ m.sources, s.key = k) :
    ∃ s ∈ (m.tilesIn k').sources, s.key = k := by
  obtain ⟨s, hs, he⟩ := h
  refine ⟨if s.key = k' then { s with tiles := true } else s, List.mem_map_of_mem hs, ?_⟩
  split
  · exact he
  · exact he

theorem allIn_of (m : MapSt) (h : ∀ r, (m.slots r).parked = true → HasTiles m ((m.slots r).sid, r)) :
    m.allIn = true := by
  have one : ∀ r, (!(m.slots r).parked || (m.slots r).url.isNone ||
      m.sources.any fun s => s.key = ((m.slots r).sid, r) && s.tiles) = true := by
    intro r
    cases hp : (m.slots r).parked with
    | false => simp
    | true =>
      obtain ⟨s, hs, he, ht⟩ := h r hp
      have : (m.sources.any fun s => s.key = ((m.slots r).sid, r) && s.tiles) = true :=
        List.any_eq_true.2 ⟨s, hs, by simp [he, ht]⟩
      simp [this]
  unfold MapSt.allIn
  simp only [roles, List.all_cons, List.all_nil, Bool.and_true, Bool.and_eq_true]
  exact ⟨one _, one _, one _⟩

theorem allIn_after_tiles {m : MapSt} (h : MapInv m) :
    (((m.tilesIn ((m.slots .start).sid, .start)).tilesIn ((m.slots .stop).sid, .stop)).tilesIn
      ((m.slots .areas).sid, .areas)).allIn = true := by
  apply allIn_of
  intro r hp
  have hp' : (m.slots r).parked = true := hp
  have hl : m.styleLoaded = true := by
    cases hc : m.styleLoaded with
    | true => rfl
    | false =>
      have := ((h.unloaded hc).2.2.2 r).2
      rw [hp'] at this; cases this
  have hk := h.slotOn hl
  show HasTiles _ ((m.slots r).sid, r)
  cases r with
  | start =>
    exact tilesIn_keep _ _ (tilesIn_keep _ _ (tilesIn_has _ (hk _)))
  | stop =>
    exact tilesIn_keep _ _ (tilesIn_has _ (tilesIn_key _ _ (hk _)))
  | areas =>
    exact tilesIn_has _ (tilesIn_key _ _ (tilesIn_key _ _ (hk _)))

theorem swap_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) {t : Sync}
    (ht : s.syncs s.syncGen = some t) (hp : t.phase = .swap) : TaskEnds p s := by
  let k1 : Event := .tilesIn ((s.m.slots .start).sid, .start)
  let k2 : Event := .tilesIn ((s.m.slots .stop).sid, .stop)
  let k3 : Event := .tilesIn ((s.m.slots .areas).sid, .areas)
  let s3 := ((s.step p k1).step p k2).step p k3
  have hall : s3.m.allIn = true := allIn_after_tiles h.map
  have hl13 : Leads p s s3 :=
    ((Leads.one p s k1 rfl).trans (Leads.one p _ k2 rfl)).trans (Leads.one p _ k3 rfl)
  have hk : s3.syncs s3.syncGen = some t := ht
  have hf : Frame s s3 := ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩
  have hb3 := hf.busy hb
  refine ⟨s3.step p (.swapWake s3.syncGen), hl13.trans (Leads.one p _ _ rfl), ?_, ?_, (step_frame p s3 (.swapWake s3.syncGen) rfl).2.2.2.2.1⟩
  · apply Frame.busy (step_frame p s3 _ rfl) hb3
  · have he : s3.step p (.swapWake s3.syncGen) = { (s3.drop s3.syncGen) with m := s3.m.swap.good } := by
      simp only [St.step, hk, hp]
      simp [hall]
    rw [he]
    simp [St.drop]

theorem ready_loaded_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) {t : Sync}
    (ht : s.syncs s.syncGen = some t) (hp : t.phase = .ready) (hl : s.m.styleLoaded = true) : TaskEnds p s := by
  have hf := step_frame p s (.readyWake s.syncGen) rfl
  have he : s.step p (.readyWake s.syncGen) = St.finish { s with m := s.m.applyWant t.want } s.syncGen t := by
    simp only [St.step, ht, hp]
    simp [hl]
  apply TaskEnds.of_step (.readyWake s.syncGen) rfl hf
  have h' := h.step (.readyWake s.syncGen)
  have hb' := hf.busy hb
  by_cases hm : (s.m.applyWant t.want).moves = true
  · have he2 : s.step p (.readyWake s.syncGen) =
        { s with m := s.m.applyWant t.want, syncs := upd s.syncs s.syncGen (some { t with phase := .swap }) } := by
      rw [he]; exact if_pos hm
    rw [he2] at h' hb' ⊢
    exact swap_ends h' hb' (t := { t with phase := .swap }) (upd_same _ _ _) rfl
  · have he2 : s.step p (.readyWake s.syncGen) =
        { (s.drop s.syncGen) with m := (s.m.applyWant t.want).good } := by
      rw [he]; exact if_neg hm
    rw [he2] at hb' ⊢
    exact ⟨_, Leads.refl _ _, hb', by simp [St.drop], rfl⟩

theorem ready_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) {t : Sync}
    (ht : s.syncs s.syncGen = some t) (hp : t.phase = .ready) : TaskEnds p s := by
  by_cases hl : s.m.styleLoaded = true
  · exact ready_loaded_ends h hb ht hp hl
  · apply TaskEnds.of_step .styleLoad rfl (step_frame p s _ rfl)
    apply ready_loaded_ends (h.step .styleLoad) ((step_frame p s _ rfl).busy hb) (t := t) ht hp
    show s.m.styleLoad.styleLoaded = true
    unfold MapSt.styleLoad
    simp [hl]

theorem opening_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) {t : Sync}
    (ht : s.syncs s.syncGen = some t) (hp : t.phase = .opening) : TaskEnds p s := by
  have hf := step_frame p s (.archivesOk s.syncGen) rfl
  have he : s.step p (.archivesOk s.syncGen) =
      { s with syncs := upd s.syncs s.syncGen (some { t with phase := .ready }) } := by
    simp only [St.step, ht, hp]
    simp
  apply TaskEnds.of_step (.archivesOk s.syncGen) rfl hf
  have h' := h.step (.archivesOk s.syncGen)
  have hb' := hf.busy hb
  rw [he] at h' hb' ⊢
  exact ready_ends h' hb' (t := { t with phase := .ready }) (upd_same _ _ _) rfl

theorem years_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) {t : Sync}
    (ht : s.syncs s.syncGen = some t) (hp : t.phase = .years) : TaskEnds p s := by
  have hf := step_frame p s (.yearsOk s.syncGen) rfl
  apply TaskEnds.of_step (.yearsOk s.syncGen) rfl hf
  have h' := h.step (.yearsOk s.syncGen)
  have hb' := hf.busy hb
  have hd : ∀ q : St, q = s.drop s.syncGen → TaskEnds p q := by
    intro q hq; subst hq
    exact ⟨_, Leads.refl _ _, hb, by simp [St.drop], rfl⟩
  by_cases hk : s.m.failed = some (p.keyOf s.to)
  · apply hd
    simp only [St.step, ht, hp]
    simp [hk]
  · by_cases ha : wantAt p s.era s.to .start = s.m.shown .start ∧ wantAt p s.era s.to .stop = s.m.shown .stop ∧
        wantAt p s.era s.to .areas = s.m.shown .areas
    · have he : s.step p (.yearsOk s.syncGen) = s.finish s.syncGen ⟨.opening, s.to, wantAt p s.era s.to⟩ := by
        simp only [St.step, ht, hp]
        simp [hk, ha]
      by_cases hm : s.m.moves = true
      · have he2 : s.step p (.yearsOk s.syncGen) =
            { s with syncs := upd s.syncs s.syncGen (some { (⟨.opening, s.to, wantAt p s.era s.to⟩ : Sync) with phase := .swap }) } := by
          rw [he]; exact if_pos hm
        rw [he2] at h' hb' ⊢
        exact swap_ends h' hb' (t := { (⟨.opening, s.to, wantAt p s.era s.to⟩ : Sync) with phase := .swap })
          (upd_same _ _ _) rfl
      · have he2 : s.step p (.yearsOk s.syncGen) = { (s.drop s.syncGen) with m := s.m.good } := by
          rw [he]; exact if_neg hm
        rw [he2] at hb' ⊢
        exact ⟨_, Leads.refl _ _, hb', by simp [St.drop], rfl⟩
    · have he : s.step p (.yearsOk s.syncGen) =
          { s with syncs := upd s.syncs s.syncGen (some ⟨.opening, s.to, wantAt p s.era s.to⟩) } := by
        simp only [St.step, ht, hp]
        simp [hk, ha]
      rw [he] at h' hb' ⊢
      exact opening_ends h' hb' (t := ⟨.opening, s.to, wantAt p s.era s.to⟩) (upd_same _ _ _) rfl

theorem task_ends {p : Params} {s : St} (h : Inv p s) (hb : ¬ Busy s) : TaskEnds p s := by
  cases ht : s.syncs s.syncGen with
  | none => exact ⟨s, Leads.refl _ _, hb, ht, rfl⟩
  | some t =>
    cases hp : t.phase with
    | years => exact years_ends h hb ht hp
    | opening => exact opening_ends h hb ht hp
    | ready => exact ready_ends h hb ht hp
    | swap => exact swap_ends h hb ht hp

/-- The stage of the `showGlobe`, the timer and the live `composeStyle`. -/
theorem busy_ends {p : Params} {s : St} (h : Inv p s) :
    ∃ t, Leads p s t ∧ ¬ Busy t ∧ t.globe = s.globe := by
  -- the `showGlobe`
  have h1 : ∃ a, Leads p s a ∧ a.globeLoading = false ∧ a.globe = s.globe := by
    cases hl : s.globeLoading with
    | false => exact ⟨s, Leads.refl _ _, hl, rfl⟩
    | true =>
      obtain ⟨j, hj⟩ := h.loadLive hl
      refine ⟨s.step p (.globeDone s.globeGen), Leads.one _ _ _ rfl, ?_, ?_⟩
      · simp only [St.step, hj]
        simp only [ne_eq, not_true_eq_false, if_false]
        exact (settle_fields p _).2.2.2
      · simp only [St.step, hj]
        simp only [ne_eq, not_true_eq_false, if_false]
        exact (settle_fields p _).2.1
  obtain ⟨a, ha, hal, hag⟩ := h1
  have hia : Inv p a := by
    obtain ⟨es, -, rfl⟩ := ha
    exact h.run es
  -- the timer
  have h2 : ∃ b, Leads p a b ∧ b.globeLoading = false ∧ b.timer = false ∧ b.globe = a.globe := by
    cases ht : a.timer with
    | false => exact ⟨a, Leads.refl _ _, hal, ht, rfl⟩
    | true =>
      refine ⟨a.step p .timer, Leads.one _ _ _ rfl, ?_, ?_, ?_⟩
      · simp only [St.step, ht, if_true]
        rw [(settle_fields p _).2.2.2]; exact hal
      · simp only [St.step, ht, if_true]
        exact (settle_fields p _).2.2.1
      · simp only [St.step, ht, if_true]
        exact (settle_fields p _).2.1
  obtain ⟨b, hb, hbl, hbt, hbg⟩ := h2
  have hib : Inv p b := by
    obtain ⟨es, -, rfl⟩ := hb
    exact hia.run es
  -- the live `composeStyle`
  cases hc : b.composes b.settleGen with
  | none =>
    refine ⟨b, ha.trans hb, ?_, hbg.trans hag⟩
    rintro (h0 | h0 | h0)
    · rw [hbt] at h0; cases h0
    · exact h0 hc
    · rw [hbl] at h0; cases h0
  | some c =>
    have hcg : c.globe = b.globe := by
      rcases (hib.composeLive c hc).1 with h0 | h0
      · exact h0
      · rw [hbl] at h0; cases h0
    have he : b.step p (.composeDone b.settleGen) =
        St.startSync { b with composes := upd b.composes b.settleGen none, m := b.m.setStyleDiff, era := some (p.eraOf c.year) } := by
      simp only [St.step, hc]
      simp [hbl, hcg]
    refine ⟨_, ha.trans (hb.trans (Leads.one p b (.composeDone b.settleGen) rfl)), ?_, ?_⟩
    · rw [he]
      rintro (h0 | h0 | h0)
      · have : b.timer = true := h0
        rw [hbt] at this; cases this
      · simp [St.startSync] at h0
      · have : b.globeLoading = true := h0
        rw [hbl] at this; cases this
    · rw [he]
      exact hbg.trans hag

/-- **Goal (d), no permanent wait, and goal (a) can be met.** With no new input, a finite run of events takes the page
    on a globe with eras to a state with no live work, from each state that the invariant allows. -/
theorem reach_quiet {p : Params} {s : St} (h : Inv p s) (ha : p.atlas s.globe = true) :
    ∃ es : List Event, (∀ e ∈ es, e.isWork = true) ∧ Quiet p (St.run p s es) := by
  obtain ⟨a, hla, hab, hag⟩ := busy_ends h
  have hia : Inv p a := by
    obtain ⟨es, -, rfl⟩ := hla
    exact h.run es
  obtain ⟨b, hlb, hbb, hbn, hbg⟩ := task_ends hia hab
  have hib : Inv p b := by
    obtain ⟨es, -, rfl⟩ := hlb
    exact hia.run es
  obtain ⟨es, hw, hr⟩ := hla.trans hlb
  refine ⟨es ++ [.styleLoad], ?_, ?_⟩
  · intro e he
    rcases List.mem_append.1 he with he | he
    · exact hw e he
    · simp only [List.mem_singleton] at he; subst he; rfl
  · have hs : St.run p s (es ++ [.styleLoad]) = b.step p .styleLoad := by
      simp only [St.run, List.foldl_append] at *
      rw [hr]; rfl
    rw [hs]
    have hf := step_frame p b .styleLoad rfl
    refine ⟨?_, hf.busy hbb, hbn, ?_⟩
    · show p.atlas b.globe = true
      rw [hbg, hag]; exact ha
    · show b.m.styleLoad.styleLoaded = true
      unfold MapSt.styleLoad
      split
      · assumption
      · rfl

/-! ## Part 2: the archive store

Model of `createBorderStore` with `onEvict = closeBorderArchive` and `inUse = borderArchivesOnMap().has`. The list
`opens` has the least recently used archive first, as the JS `Map`. Each entry has the promise `pid` of its open.
`protocol` is the list of archives in `protocol.tiles`. `awaits` is the list of the opens that a running
`syncBorders` holds, from its call of `borders.archive` until it has applied the URLs.

`Config.pin` is not in the JS. With `pin = false` the model is the real code. With `pin = true` the held archives
count as in use: this is the repair that `pinned_safe` proves. -/

structure Config where
  /-- `cacheSize`. -/
  cap : Nat
  pin : Bool

structure Entry where
  url : Url
  pid : Nat
  deriving DecidableEq, Repr

/-- The state of the promise of an open. -/
inductive PSt where
  | pending | ok | failed
  deriving DecidableEq, Repr

structure Store where
  opens : List Entry
  next : Nat
  status : Nat → PSt
  purl : Nat → Url
  /-- The promises with a waiting `then` of `evict`. -/
  dying : List Nat
  protocol : List Url
  /-- `(my, entry)`: the task `my` holds the open `entry`. -/
  awaits : List (Nat × Entry)
  /-- Not in the JS: true after a read of an archive that is not in the protocol. Then pmtiles makes a new instance
      that does not use the range cache. -/
  badRead : Bool
  /-- Not in the JS: true after the store has evicted an archive that a task holds. -/
  heldEvicted : Bool

/-- `borderArchivesOnMap().has(url)`: a source on the map or a slot has the archive. -/
def usedB (m : MapSt) (u : Url) : Bool :=
  m.sources.any (fun s => s.url == some u) || roles.any (fun r => (m.slots r).url == some u)

def heldB (b : Store) (u : Url) : Bool := b.awaits.any fun x => x.2.url == u

/-- The `inUse` of the store. -/
def inUseB (cfg : Config) (m : MapSt) (b : Store) (u : Url) : Bool :=
  usedB m u || (cfg.pin && heldB b u)

/-- The loop of `evict`: the kept entries and the evicted entries. -/
def evictGo (f : Url → Bool) (cap : Nat) : List Entry → Nat → List Entry × List Entry
  | [], _ => ([], [])
  | e :: l, n =>
    if n ≤ cap then (e :: l, [])
    else if f e.url then
      let r := evictGo f cap l n
      (e :: r.1, r.2)
    else
      let r := evictGo f cap l (n - 1)
      (r.1, e :: r.2)

/-- The first part of `open`: a known archive goes last; a new archive starts an open. -/
def Store.touch (b : Store) (u : Url) : Store × Entry :=
  match b.opens.find? (fun e => e.url == u) with
  | some e => ({ b with opens := b.opens.filter (· ≠ e) ++ [e] }, e)
  | none =>
    let e : Entry := ⟨u, b.next⟩
    ({ b with
       opens := b.opens ++ [e], next := b.next + 1, status := upd b.status b.next .pending
       purl := upd b.purl b.next u }, e)

def Store.evictBy (b : Store) (f : Url → Bool) (cap : Nat) : Store :=
  let r := evictGo f cap b.opens b.opens.length
  { b with
    opens := r.1, dying := b.dying ++ r.2.map Entry.pid
    heldEvicted := b.heldEvicted || r.2.any fun e => heldB b e.url }

/-- `open(url)`. `my` is the task that holds the result. -/
def Store.openFor (cfg : Config) (m : MapSt) (my : Option Nat) (b : Store) (u : Url) : Store :=
  let r := b.touch u
  let b2 := match my with
    | some k => { r.1 with awaits := r.1.awaits ++ [(k, r.2)] }
    | none => r.1
  b2.evictBy (inUseB cfg m b2) cfg.cap

/-- The `then` of an open that succeeded: `protocol.add`. -/
def Store.openOk (b : Store) (pid : Nat) : Store :=
  if b.status pid = .pending then
    { b with status := upd b.status pid .ok, protocol := b.protocol ++ [b.purl pid] }
  else b

/-- An open that failed: `opens.delete` if the entry is still this open. -/
def Store.openFail (b : Store) (pid : Nat) : Store :=
  if b.status pid = .pending then
    { b with status := upd b.status pid .failed, opens := b.opens.filter fun e => e.pid ≠ pid }
  else b

/-- The `then` of `evict`: `onEvict(url)` unless the archive opened again. -/
def Store.closeRun (b : Store) (pid : Nat) : Store :=
  if pid ∈ b.dying ∧ b.status pid ≠ .pending then
    let b1 := { b with dying := b.dying.filter (· ≠ pid) }
    if b.status pid = .ok ∧ !(b.opens.any fun e => e.url == b.purl pid) then
      { b1 with protocol := b.protocol.filter (· ≠ b.purl pid) }
    else b1
  else b

/-- The whole system. -/
structure Sys where
  a : St
  b : Store

/-- The events of the system. -/
inductive SysEvent where
  /-- An event of the page. -/
  | page (e : Event)
  /-- An open ends. -/
  | openOk (pid : Nat)
  | openFail (pid : Nat)
  /-- The `then` of `evict` runs. -/
  | closeRun (pid : Nat)
  /-- `borders.archive` of another caller: the prefetch chain (`prefetchOtherEras`) or the first load of the page. -/
  | otherOpen (u : Url)
  /-- MapLibre asks for a tile of an archive on the map. -/
  | tileRead (u : Url)

/-- The URLs of `todo` that are not empty. -/
def todoUrls (w shown : Role → Option Url) : List Url :=
  roles.filterMap fun r => if w r ≠ shown r then w r else none

/-- A task holds its opens while it waits at `Promise.all` and at `bordersReady`. -/
def waits (a : St) (my : Nat) : Bool :=
  match a.syncs my with
  | some t => t.phase == .opening || t.phase == .ready
  | none => false

def Store.release (b : Store) (a : St) : Store := { b with awaits := b.awaits.filter fun x => waits a x.1 }

/-- The opens of a task have all ended well, or one failed. -/
def allOk (b : Store) (my : Nat) : Bool := b.awaits.all fun x => x.1 != my || b.status x.2.pid == .ok
def someFailed (b : Store) (my : Nat) : Bool := b.awaits.any fun x => x.1 == my && b.status x.2.pid == .failed

/-- The `Promise.all` of a task ends only if its opens have ended. -/
def blockedBy (b : Store) : Event → Bool
  | .archivesOk my => !allOk b my
  | .archivesFail my => !someFailed b my
  | _ => false

/-- The task that calls `borders.archive` at this event. -/
def taskOf : Event → Option Nat
  | .yearsOk k => some k
  | _ => none

/-- The archives that this event opens: the `todo` of a task that goes on to `Promise.all`. -/
def urlsOf (a a' : St) : Event → List Url
  | .yearsOk my =>
    match a.syncs my, a'.syncs my with
    | some t0, some t1 => if t0.phase = Phase.years ∧ t1.phase = Phase.opening then todoUrls t1.want a.m.shown else []
    | _, _ => []
  | _ => []

/-- An event of the page in the system. -/
def Sys.page (cfg : Config) (p : Params) (s : Sys) (e : Event) : Sys :=
  if blockedBy s.b e = true then s
  else
    let a' := s.a.step p e
    ⟨a', ((urlsOf s.a a' e).foldl (Store.openFor cfg a'.m (taskOf e)) s.b).release a'⟩

/-- The state after an event. -/
def Sys.step (cfg : Config) (p : Params) (s : Sys) : SysEvent → Sys
  | .page e => s.page cfg p e
  | .openOk pid => { s with b := s.b.openOk pid }
  | .openFail pid => { s with b := s.b.openFail pid }
  | .closeRun pid => { s with b := s.b.closeRun pid }
  | .otherOpen u => { s with b := Store.openFor cfg s.a.m none s.b u }
  | .tileRead u =>
    if usedB s.a.m u = true ∧ u ∉ s.b.protocol then
      { s with b := { s.b with badRead := true, protocol := s.b.protocol ++ [u] } }
    else s

def Store.init : Store :=
  { opens := [], next := 0, status := fun _ => .pending, purl := fun _ => 0, dying := [], protocol := [], awaits := []
    badRead := false, heldEvicted := false }

def Sys.init (g y : Nat) : Sys := ⟨St.init g y, Store.init⟩

def Sys.run (cfg : Config) (p : Params) (s : Sys) (es : List SysEvent) : Sys := es.foldl (Sys.step cfg p) s

/-! ### The counterexample to goal c -/

/-- A page with one era. The range 1 wants the lines 10 and the areas 11. -/
def bugParams : Params where
  eraOf _ := 0
  want _ _ r := match r with
    | .start => none
    | .stop => some 10
    | .areas => some 11
  keyOf _ := 0
  atlas _ := true

/-- The trace, with the cache size 2 (the JS default is 32; then the prefetch or a slow open needs 32 other opens).
    A `syncBorders` opens the lines (promise 0) and the areas (promise 1). The lines open at once; the areas are slow.
    While the task waits, another caller opens 12. The store evicts the lines: they are not on the map yet, so
    `inUse` is false. The `then` of `evict` closes them. The areas open, and the task puts the closed lines
    on the map. -/
def bugTrace : List SysEvent :=
  [ .page (.globeDone 1), .page .styleLoad, .page (.yearsOk 2),
    .openOk 0, .otherOpen 12, .closeRun 0, .openOk 1,
    .page (.archivesOk 2), .page (.readyWake 2),
    .tileRead 10 ]

def bugCfg : Config := ⟨2, false⟩

/-- **Goal (c) is false for the real code.** After the trace the map shows the archive 10, the protocol
    does not have it at the moment that a tile is asked for, and the task finished with no error. -/
theorem archive_closed_while_shown :
    let before := Sys.run bugCfg bugParams (Sys.init 0 1) (bugTrace.take 9)
    let after := Sys.run bugCfg bugParams (Sys.init 0 1) bugTrace
    usedB before.a.m 10 = true ∧ decide (10 ∈ before.b.protocol) = false ∧ before.b.heldEvicted = true ∧
    after.b.badRead = true ∧ after.a.m.failed = none ∧ after.a.m.blanked = false := by
  decide

/-- The repair closes the trace: with `pin`, the same events give no bad read. -/
theorem pinned_trace_good :
    (Sys.run ⟨2, true⟩ bugParams (Sys.init 0 1) bugTrace).b.badRead = false := by
  decide

/-! ### Goal c where it holds

`BInv` is about the store. The results hold in each run in which the store evicts no archive that a task holds:
`heldEvicted = false`. With `pin = true` this flag never becomes true. -/

/-- The archive `u` is on the map, as a proposition. -/
def UsedP (m : MapSt) (u : Url) : Prop :=
  (∃ s ∈ m.sources, s.url = some u) ∨ ∃ r, (m.slots r).url = some u

theorem usedB_iff (m : MapSt) (u : Url) : usedB m u = true ↔ UsedP m u := by
  unfold usedB UsedP
  simp only [Bool.or_eq_true, List.any_eq_true, beq_iff_eq]
  constructor
  · rintro (⟨s, hs, he⟩ | ⟨r, -, he⟩)
    · exact Or.inl ⟨s, hs, he⟩
    · exact Or.inr ⟨r, he⟩
  · rintro (⟨s, hs, he⟩ | ⟨r, he⟩)
    · exact Or.inl ⟨s, hs, he⟩
    · exact Or.inr ⟨r, mem_roles r, he⟩

theorem used_setStyleFull {m : MapSt} {u : Url} (h : UsedP m.setStyleFull u) : False := by
  rcases h with ⟨s, hs, -⟩ | ⟨r, hr⟩
  · simp [MapSt.setStyleFull, MapSt.newStyle] at hs
  · simp [MapSt.setStyleFull, MapSt.newStyle] at hr

theorem used_setStyleDiff {m : MapSt} {u : Url} (h : UsedP m.setStyleDiff u) : UsedP m u := by
  unfold MapSt.setStyleDiff at h
  simp only at h
  split at h
  · split at h
    · rcases h with ⟨s, hs, he⟩ | ⟨r, hr⟩
      · have := (mem_freshSrcs hs).2.1; simp only [MapSt.newStyle] at hs; rw [this] at he; cases he
      · simp [MapSt.newStyle] at hr
    · rcases h with ⟨s, hs, he⟩ | ⟨r, hr⟩
      · rcases List.mem_append.1 hs with hs | hs
        · exact Or.inl ⟨s, (List.mem_filter.1 hs).1, he⟩
        · have := (mem_freshSrcs hs).2.1; rw [this] at he; cases he
      · simp [MapSt.newStyle] at hr
  · rcases h with ⟨s, hs, -⟩ | ⟨r, hr⟩
    · simp [MapSt.newStyle] at hs
    · simp [MapSt.newStyle] at hr

theorem used_styleLoad {m : MapSt} {u : Url} (h : UsedP m.styleLoad u) : UsedP m u := by
  unfold MapSt.styleLoad at h
  split at h
  · exact h
  · rcases h with ⟨s, hs, he⟩ | ⟨r, hr⟩
    · obtain ⟨r, -, rfl⟩ := List.mem_map.1 hs
      exact Or.inr ⟨r, he⟩
    · exact Or.inr ⟨r, hr⟩

theorem used_tilesIn {m : MapSt} {k : Nat × Role} {u : Url} (h : UsedP (m.tilesIn k) u) : UsedP m u := by
  rcases h with ⟨s, hs, he⟩ | ⟨r, hr⟩
  · obtain ⟨t, ht, rfl⟩ := List.mem_map.1 hs
    refine Or.inl ⟨t, ht, ?_⟩
    split at he
    · exact he
    · exact he
  · exact Or.inr ⟨r, hr⟩

theorem used_swap {m : MapSt} {u : Url} (h : UsedP m.swap u) : UsedP m u := by
  rcases h with ⟨s, hs, he⟩ | ⟨r, hr⟩
  · obtain ⟨t, ht, rfl⟩ := List.mem_map.1 hs
    exact Or.inl ⟨t, (List.mem_filter.1 ht).1, he⟩
  · exact Or.inr ⟨r, hr⟩

theorem used_setTiles {m : MapSt} {r : Role} {v : Option Url} {u : Url} (h : UsedP (m.setTiles r v) u) :
    UsedP m u ∨ v = some u := by
  rcases h with ⟨s, hs, he⟩ | ⟨i, hi⟩
  · obtain ⟨t, ht, rfl⟩ := List.mem_map.1 hs
    split at he
    · exact Or.inr he
    · exact Or.inl (Or.inl ⟨t, ht, he⟩)
  · by_cases hir : i = r
    · subst hir
      right
      simpa [MapSt.setTiles] using hi
    · left; right
      refine ⟨i, ?_⟩
      simp only [MapSt.setTiles] at hi
      rwa [upd_other _ _ hir] at hi

theorem used_stage {m : MapSt} {r : Role} {v : Url} {u : Url} (h : UsedP (m.stage r v) u) :
    UsedP m u ∨ some v = some u := by
  rcases h with ⟨s, hs, he⟩ | ⟨i, hi⟩
  · rcases List.mem_append.1 hs with hs | hs
    · exact Or.inl (Or.inl ⟨s, hs, he⟩)
    · rw [List.mem_singleton.1 hs] at he; exact Or.inr he
  · by_cases hir : i = r
    · subst hir
      right
      simpa [MapSt.stage] using hi
    · left; right
      refine ⟨i, ?_⟩
      simp only [MapSt.stage] at hi
      rwa [upd_other _ _ hir] at hi

theorem used_clear {m : MapSt} {r : Role} {u : Url} (h : UsedP (m.clear r) u) : UsedP m u := by
  rcases used_setTiles (r := r) (v := none) h with h | h
  · exact h
  · cases h

theorem used_blank {m : MapSt} {k : Option Nat} {u : Url} (h : UsedP (m.blank k) u) : UsedP m u :=
  used_swap (used_clear (used_clear (used_clear (m := (m.swap.clear .start).clear .stop) h)))

theorem used_roleStep {m : MapSt} {w : Role → Option Url} {r : Role} {u : Url} (h : UsedP (m.roleStep w r) u) :
    UsedP m u ∨ (w r = some u ∧ w r ≠ m.shown r) := by
  unfold MapSt.roleStep at h
  split at h
  · exact Or.inl h
  · rename_i hne
    simp only at h
    cases hw : w r with
    | none =>
      rw [hw] at h
      rcases used_setTiles (r := r) (v := none) h with h | h
      · exact Or.inl h
      · cases h
    | some v =>
      rw [hw] at h hne
      simp only at h
      split at h
      · rcases used_stage h with h | h
        · exact Or.inl h
        · cases h; exact Or.inr ⟨rfl, hne⟩
      · rcases used_setTiles (r := r) (v := some v) h with h | h
        · exact Or.inl h
        · cases h; exact Or.inr ⟨rfl, hne⟩

theorem used_applyWant {m : MapSt} {w : Role → Option Url} {u : Url} (h : UsedP (m.applyWant w) u) :
    UsedP m u ∨ ∃ r, w r = some u ∧ w r ≠ m.shown r := by
  unfold MapSt.applyWant at h
  rcases used_roleStep h with h | ⟨h1, h2⟩
  · rcases used_roleStep h with h | ⟨h1, h2⟩
    · rcases used_roleStep h with h | ⟨h1, h2⟩
      · exact Or.inl h
      · exact Or.inr ⟨.start, h1, h2⟩
    · rw [roleStep_shown_other _ _ (by decide)] at h2
      exact Or.inr ⟨.stop, h1, h2⟩
  · rw [roleStep_shown_other _ _ (by decide), roleStep_shown_other _ _ (by decide)] at h2
    exact Or.inr ⟨.areas, h1, h2⟩

theorem settle_m (p : Params) (s : St) : (St.settle p s).m = s.m := by
  unfold St.settle
  simp only
  split
  · rfl
  · split <;> rfl

/-- **What can put an archive on the map.** Only the apply of the live task, with a URL it opened. -/
theorem step_used (p : Params) (a : St) (e : Event) (u : Url) (h : UsedP (a.step p e).m u) :
    UsedP a.m u ∨ ∃ t, e = .readyWake a.syncGen ∧ a.syncs a.syncGen = some t ∧ t.phase = .ready ∧
      ∃ r, t.want r = some u ∧ t.want r ≠ a.m.shown r := by
  cases e with
  | drag y => exact Or.inl h
  | flush => rw [St.step, settle_m] at h; exact Or.inl h
  | click y => rw [St.step, settle_m] at h; exact Or.inl h
  | timer =>
    simp only [St.step] at h
    split at h
    · rw [settle_m] at h; exact Or.inl h
    · exact Or.inl h
  | globeClick g => exact Or.inl h
  | composeDone my =>
    simp only [St.step] at h
    split at h
    · exact Or.inl h
    · split at h
      · exact Or.inl h
      · exact Or.inl (used_setStyleDiff h)
  | globeDone my =>
    simp only [St.step] at h
    split at h
    · exact Or.inl h
    · split at h
      · exact Or.inl h
      · rw [settle_m] at h; exact (used_setStyleFull h).elim
  | styleLoad => exact Or.inl (used_styleLoad h)
  | tilesIn k => exact Or.inl (used_tilesIn h)
  | yearsOk my =>
    simp only [St.step] at h
    split at h
    · split at h
      · exact Or.inl h
      · split at h
        · exact Or.inl h
        · split at h
          · exact Or.inl h
          · split at h
            · unfold St.finish at h
              split at h
              · exact Or.inl h
              · exact Or.inl h
            · exact Or.inl h
    · exact Or.inl h
  | yearsFail my =>
    simp only [St.step] at h
    split at h
    · split at h
      · exact Or.inl h
      · split at h
        · exact Or.inl h
        · exact Or.inl (used_blank h)
    · exact Or.inl h
  | archivesOk my =>
    simp only [St.step] at h
    split at h
    · split at h <;> exact Or.inl h
    · exact Or.inl h
  | archivesFail my =>
    simp only [St.step] at h
    split at h
    · split at h
      · exact Or.inl h
      · split at h
        · exact Or.inl h
        · exact Or.inl (used_blank h)
    · exact Or.inl h
  | readyWake my =>
    simp only [St.step] at h
    split at h
    · rename_i t ht
      split at h
      · exact Or.inl h
      · rename_i hp
        split at h
        · exact Or.inl h
        · rename_i hm
          have hmm : my = a.syncGen := by simpa using hm
          subst hmm
          split at h
          · have h2 : UsedP (a.m.applyWant t.want) u := by
              unfold St.finish at h
              split at h
              · exact h
              · exact h
            rcases used_applyWant h2 with h3 | h3
            · exact Or.inl h3
            · exact Or.inr ⟨t, rfl, ht, by simpa using hp, h3⟩
          · exact Or.inl h
    · exact Or.inl h
  | swapWake my =>
    simp only [St.step] at h
    split at h
    · split at h
      · exact Or.inl h
      · split at h
        · exact Or.inl h
        · split at h
          · exact Or.inl (used_swap h)
          · exact Or.inl h
    · exact Or.inl h

/-- The invariant of the store. `m` is the map. -/
structure BInv (m : MapSt) (b : Store) : Prop where
  entryOk : ∀ e ∈ b.opens, b.status e.pid = .ok → e.url ∈ b.protocol
  purlOk : ∀ e ∈ b.opens, b.purl e.pid = e.url
  freshOpens : ∀ e ∈ b.opens, e.pid < b.next
  freshAwaits : ∀ x ∈ b.awaits, x.2.pid < b.next
  /-- An archive on the map has an open that ended well and is in the cache. -/
  used : b.heldEvicted = false → ∀ u, UsedP m u → ∃ e ∈ b.opens, e.url = u ∧ b.status e.pid = .ok
  /-- An open that a task holds stays in the cache, or it failed. -/
  held : b.heldEvicted = false → ∀ x ∈ b.awaits, x.2 ∈ b.opens ∨ b.status x.2.pid = .failed
  clean : b.heldEvicted = false → b.badRead = false

theorem evictGo_parts (f : Url → Bool) (cap : Nat) : ∀ (l : List Entry) (n : Nat),
    (∀ x ∈ l, x ∈ (evictGo f cap l n).1 ∨ x ∈ (evictGo f cap l n).2) ∧
    (∀ x ∈ (evictGo f cap l n).1, x ∈ l) ∧
    (∀ x ∈ (evictGo f cap l n).2, x ∈ l ∧ f x.url = false)
  | [], _ => by simp [evictGo]
  | e :: l, n => by
    unfold evictGo
    split
    · simp
    · split
      · rename_i hf
        have ih := evictGo_parts f cap l n
        simp only
        refine ⟨?_, ?_, ?_⟩
        · intro x hx
          rcases List.mem_cons.1 hx with rfl | hx
          · exact Or.inl List.mem_cons_self
          · rcases ih.1 x hx with h | h
            · exact Or.inl (List.mem_cons_of_mem _ h)
            · exact Or.inr h
        · intro x hx
          rcases List.mem_cons.1 hx with rfl | hx
          · exact List.mem_cons_self
          · exact List.mem_cons_of_mem _ (ih.2.1 x hx)
        · intro x hx
          exact ⟨List.mem_cons_of_mem _ (ih.2.2 x hx).1, (ih.2.2 x hx).2⟩
      · rename_i hf
        have ih := evictGo_parts f cap l (n - 1)
        simp only
        refine ⟨?_, ?_, ?_⟩
        · intro x hx
          rcases List.mem_cons.1 hx with rfl | hx
          · exact Or.inr List.mem_cons_self
          · rcases ih.1 x hx with h | h
            · exact Or.inl h
            · exact Or.inr (List.mem_cons_of_mem _ h)
        · intro x hx
          exact List.mem_cons_of_mem _ (ih.2.1 x hx)
        · intro x hx
          rcases List.mem_cons.1 hx with rfl | hx
          · exact ⟨List.mem_cons_self, by simpa using hf⟩
          · exact ⟨List.mem_cons_of_mem _ (ih.2.2 x hx).1, (ih.2.2 x hx).2⟩

/-- `heldB` in terms of the list. -/
theorem heldB_of_mem {b : Store} {x : Nat × Entry} (hx : x ∈ b.awaits) : heldB b x.2.url = true := by
  unfold heldB
  exact List.any_eq_true.2 ⟨x, hx, by simp⟩

/-- The eviction of `open` keeps the invariant, for the `inUse` of the page. -/
theorem BInv.evictBy {cfg : Config} {m : MapSt} {b : Store} (h : BInv m b) :
    BInv m (b.evictBy (inUseB cfg m b) cfg.cap) := by
  have hp := evictGo_parts (inUseB cfg m b) cfg.cap b.opens b.opens.length
  have hsub : ∀ x, x ∈ (b.evictBy (inUseB cfg m b) cfg.cap).opens → x ∈ b.opens := hp.2.1
  have hflag : (b.evictBy (inUseB cfg m b) cfg.cap).heldEvicted = false →
      b.heldEvicted = false ∧ ∀ e ∈ (evictGo (inUseB cfg m b) cfg.cap b.opens b.opens.length).2, heldB b e.url = false := by
    intro hf
    simp only [Store.evictBy, Bool.or_eq_false_iff] at hf
    refine ⟨hf.1, ?_⟩
    intro e he
    cases hh : heldB b e.url with
    | false => rfl
    | true =>
      have : (evictGo (inUseB cfg m b) cfg.cap b.opens b.opens.length).2.any (fun e => heldB b e.url) = true :=
        List.any_eq_true.2 ⟨e, he, hh⟩
      rw [this] at hf
      cases hf.2
  refine ⟨?_, ?_, ?_, h.freshAwaits, ?_, ?_, ?_⟩
  · intro e he; exact h.entryOk e (hsub e he)
  · intro e he; exact h.purlOk e (hsub e he)
  · intro e he; exact h.freshOpens e (hsub e he)
  · intro hf u hu
    obtain ⟨e, he, heu, hes⟩ := h.used (hflag hf).1 u hu
    refine ⟨e, ?_, heu, hes⟩
    rcases hp.1 e he with h1 | h1
    · exact h1
    · have := (hp.2.2 e h1).2
      have hin : inUseB cfg m b e.url = true := by
        unfold inUseB
        rw [heu, (usedB_iff m u).2 hu]; rfl
      rw [hin] at this; cases this
  · intro hf x hx
    rcases h.held (hflag hf).1 x hx with h1 | h1
    · rcases hp.1 _ h1 with h2 | h2
      · exact Or.inl h2
      · have := (hflag hf).2 _ h2
        rw [heldB_of_mem (b := b) hx] at this; cases this
    · exact Or.inr h1
  · intro hf; exact h.clean (hflag hf).1

theorem find_mem {l : List Entry} {u : Url} {e : Entry} (h : l.find? (fun e => e.url == u) = some e) :
    e ∈ l ∧ e.url = u := by
  have h1 := List.mem_of_find?_eq_some h
  have h2 := List.find?_some h
  exact ⟨h1, by simpa using h2⟩

theorem find_filter_append {l : List Entry} {e x : Entry} (he : e ∈ l) :
    x ∈ l.filter (· ≠ e) ++ [e] ↔ x ∈ l := by
  simp only [List.mem_append, List.mem_filter, List.mem_singleton]
  constructor
  · rintro (h | rfl)
    · exact h.1
    · exact he
  · intro hx
    by_cases hc : x = e
    · exact Or.inr hc
    · exact Or.inl ⟨hx, by simpa using hc⟩

/-- `touch` keeps the invariant, and the result is in the cache. -/
theorem BInv.touch {m : MapSt} {b : Store} (h : BInv m b) (u : Url) :
    BInv m (b.touch u).1 ∧ (b.touch u).2 ∈ (b.touch u).1.opens ∧ (b.touch u).2.url = u ∧
    (b.touch u).1.awaits = b.awaits ∧ b.next ≤ (b.touch u).1.next ∧
    (∀ q, q < b.next → (b.touch u).1.status q = b.status q) ∧ (b.touch u).1.heldEvicted = b.heldEvicted := by
  unfold Store.touch
  split
  · rename_i e he
    obtain ⟨hm, hu⟩ := find_mem he
    have hiff := fun x => find_filter_append (l := b.opens) (x := x) hm
    refine ⟨⟨?_, ?_, ?_, h.freshAwaits, ?_, ?_, h.clean⟩, ?_, hu, rfl, Nat.le_refl _, fun _ _ => rfl, rfl⟩
    · intro x hx; exact h.entryOk x ((hiff x).1 hx)
    · intro x hx; exact h.purlOk x ((hiff x).1 hx)
    · intro x hx; exact h.freshOpens x ((hiff x).1 hx)
    · intro hf v hv
      obtain ⟨x, hx, h1, h2⟩ := h.used hf v hv
      exact ⟨x, (hiff x).2 hx, h1, h2⟩
    · intro hf x hx
      rcases h.held hf x hx with h1 | h1
      · exact Or.inl ((hiff _).2 h1)
      · exact Or.inr h1
    · exact (hiff e).2 hm
  · have hsame : ∀ q, q < b.next → upd b.status b.next PSt.pending q = b.status q :=
      fun q hq => upd_other _ _ (by omega)
    have hpsame : ∀ q, q < b.next → upd b.purl b.next u q = b.purl q :=
      fun q hq => upd_other _ _ (by omega)
    have hmem : ∀ x, x ∈ b.opens ++ [(⟨u, b.next⟩ : Entry)] → x ∈ b.opens ∨ x = ⟨u, b.next⟩ := by
      intro x hx; simpa using hx
    refine ⟨⟨?_, ?_, ?_, ?_, ?_, ?_, h.clean⟩, by simp, rfl, rfl, by simp, hsame, rfl⟩
    · intro x hx hs
      rcases hmem x hx with hx | rfl
      · apply h.entryOk x hx
        rw [← hsame _ (h.freshOpens x hx)]; exact hs
      · have hs' : upd b.status b.next PSt.pending b.next = .ok := hs
        rw [upd_same] at hs'; cases hs'
    · intro x hx
      rcases hmem x hx with hx | rfl
      · show upd b.purl b.next u x.pid = x.url
        rw [hpsame _ (h.freshOpens x hx)]; exact h.purlOk x hx
      · exact upd_same _ _ _
    · intro x hx
      show x.pid < b.next + 1
      rcases hmem x hx with hx | rfl
      · have := h.freshOpens x hx; omega
      · simp
    · intro x hx
      have : x.2.pid < b.next := h.freshAwaits x hx
      show x.2.pid < b.next + 1
      omega
    · intro hf v hv
      obtain ⟨x, hx, h1, h2⟩ := h.used hf v hv
      refine ⟨x, List.mem_append_left _ hx, h1, ?_⟩
      show upd b.status b.next PSt.pending x.pid = .ok
      rw [hsame _ (h.freshOpens x hx)]; exact h2
    · intro hf x hx
      rcases h.held hf x hx with h1 | h1
      · exact Or.inl (List.mem_append_left _ h1)
      · right
        show upd b.status b.next PSt.pending x.2.pid = .failed
        rw [hsame _ (h.freshAwaits x hx)]; exact h1

/-- What `openFor` keeps: the older awaits and their status. -/
structure OpenKeeps (b b' : Store) : Prop where
  awaits : ∀ x ∈ b.awaits, x ∈ b'.awaits
  next : b.next ≤ b'.next
  status : ∀ q, q < b.next → b'.status q = b.status q
  flag : b'.heldEvicted = false → b.heldEvicted = false

theorem OpenKeeps.refl (b : Store) : OpenKeeps b b := ⟨fun _ h => h, Nat.le_refl _, fun _ _ => rfl, fun h => h⟩

theorem OpenKeeps.trans {a b c : Store} (h1 : OpenKeeps a b) (h2 : OpenKeeps b c) : OpenKeeps a c :=
  ⟨fun x hx => h2.awaits x (h1.awaits x hx), Nat.le_trans h1.next h2.next,
   fun q hq => (h2.status q (Nat.lt_of_lt_of_le hq h1.next)).trans (h1.status q hq),
   fun h => h1.flag (h2.flag h)⟩

theorem BInv.openFor {cfg : Config} {m : MapSt} {b : Store} (h : BInv m b) (my : Option Nat) (u : Url) :
    BInv m (Store.openFor cfg m my b u) ∧ OpenKeeps b (Store.openFor cfg m my b u) ∧
    ∀ k, my = some k → ∃ e, (k, e) ∈ (Store.openFor cfg m my b u).awaits ∧ e.url = u := by
  obtain ⟨h1, hm, hu, ha, hn, hs, hfl⟩ := h.touch u
  unfold Store.openFor
  simp only
  cases my with
  | none =>
    simp only
    refine ⟨h1.evictBy, ⟨?_, hn, hs, ?_⟩, ?_⟩
    · intro x hx
      show x ∈ (b.touch u).1.awaits
      rw [ha]; exact hx
    · intro hf
      simp only [Store.evictBy, Bool.or_eq_false_iff] at hf
      rw [← hfl]; exact hf.1
    · intro k hk; cases hk
  | some k =>
    simp only
    have h2 : BInv m { (b.touch u).1 with awaits := (b.touch u).1.awaits ++ [(k, (b.touch u).2)] } := by
      refine ⟨h1.entryOk, h1.purlOk, h1.freshOpens, ?_, h1.used, ?_, h1.clean⟩
      · intro x hx
        rcases List.mem_append.1 hx with hx | hx
        · exact h1.freshAwaits x hx
        · rw [List.mem_singleton.1 hx]
          exact h1.freshOpens _ hm
      · intro hf x hx
        rcases List.mem_append.1 hx with hx | hx
        · exact h1.held hf x hx
        · rw [List.mem_singleton.1 hx]
          exact Or.inl hm
    refine ⟨h2.evictBy, ⟨?_, hn, hs, ?_⟩, ?_⟩
    · intro x hx
      show x ∈ (b.touch u).1.awaits ++ [(k, (b.touch u).2)]
      rw [ha]; exact List.mem_append_left _ hx
    · intro hf
      simp only [Store.evictBy, Bool.or_eq_false_iff] at hf
      rw [← hfl]; exact hf.1
    · intro k' hk'
      cases hk'
      refine ⟨(b.touch u).2, ?_, hu⟩
      show (k, (b.touch u).2) ∈ (b.touch u).1.awaits ++ [(k, (b.touch u).2)]
      exact List.mem_append_right _ (List.mem_singleton.2 rfl)

theorem BInv.openMany {cfg : Config} {m : MapSt} (my : Option Nat) (urls : List Url) :
    ∀ {b : Store}, BInv m b →
    BInv m (urls.foldl (Store.openFor cfg m my) b) ∧ OpenKeeps b (urls.foldl (Store.openFor cfg m my) b) ∧
    ∀ k, my = some k → ∀ u ∈ urls, ∃ e, (k, e) ∈ (urls.foldl (Store.openFor cfg m my) b).awaits ∧ e.url = u := by
  induction urls with
  | nil =>
    intro b h
    exact ⟨h, OpenKeeps.refl b, by simp⟩
  | cons v vs ih =>
    intro b h
    obtain ⟨h1, k1, a1⟩ := h.openFor (cfg := cfg) my v
    obtain ⟨h2, k2, a2⟩ := ih h1
    refine ⟨h2, k1.trans k2, ?_⟩
    intro k hk u hu
    rcases List.mem_cons.1 hu with rfl | hu
    · obtain ⟨e, he, heu⟩ := a1 k hk
      exact ⟨e, k2.awaits _ he, heu⟩
    · exact a2 k hk u hu

theorem BInv.release {m : MapSt} {b : Store} (h : BInv m b) (a : St) : BInv m (b.release a) := by
  have hsub : ∀ x, x ∈ (b.release a).awaits → x ∈ b.awaits := fun x hx => (List.mem_filter.1 hx).1
  exact ⟨h.entryOk, h.purlOk, h.freshOpens, fun x hx => h.freshAwaits x (hsub x hx), h.used,
    fun hf x hx => h.held hf x (hsub x hx), h.clean⟩

theorem BInv.openOk {m : MapSt} {b : Store} (h : BInv m b) (pid : Nat) : BInv m (b.openOk pid) := by
  unfold Store.openOk
  split
  · rename_i hp
    have hne : ∀ q, b.status q = .ok → q ≠ pid := by
      intro q hq he; subst he; rw [hp] at hq; cases hq
    have hne2 : ∀ q, b.status q = .failed → q ≠ pid := by
      intro q hq he; subst he; rw [hp] at hq; cases hq
    refine ⟨?_, h.purlOk, h.freshOpens, h.freshAwaits, ?_, ?_, h.clean⟩
    · intro e he hs
      apply List.mem_append.2
      by_cases hq : e.pid = pid
      · right
        rw [List.mem_singleton, ← hq, h.purlOk e he]
      · left
        apply h.entryOk e he
        have hs' : upd b.status pid PSt.ok e.pid = .ok := hs
        rwa [upd_other _ _ hq] at hs'
    · intro hf u hu
      obtain ⟨e, he, h1, h2⟩ := h.used hf u hu
      refine ⟨e, he, h1, ?_⟩
      show upd b.status pid PSt.ok e.pid = .ok
      rw [upd_other _ _ (hne _ h2)]; exact h2
    · intro hf x hx
      rcases h.held hf x hx with h1 | h1
      · exact Or.inl h1
      · right
        show upd b.status pid PSt.ok x.2.pid = .failed
        rw [upd_other _ _ (hne2 _ h1)]; exact h1
  · exact h

theorem BInv.openFail {m : MapSt} {b : Store} (h : BInv m b) (pid : Nat) : BInv m (b.openFail pid) := by
  unfold Store.openFail
  split
  · rename_i hp
    have hsub : ∀ e, e ∈ b.opens.filter (fun e => e.pid ≠ pid) → e ∈ b.opens ∧ e.pid ≠ pid := by
      intro e he
      have := List.mem_filter.1 he
      exact ⟨this.1, by simpa using this.2⟩
    have hne : ∀ q, b.status q = .ok → q ≠ pid := by
      intro q hq he; subst he; rw [hp] at hq; cases hq
    refine ⟨?_, ?_, ?_, h.freshAwaits, ?_, ?_, h.clean⟩
    · intro e he hs
      obtain ⟨h1, h2⟩ := hsub e he
      apply h.entryOk e h1
      have hs' : upd b.status pid PSt.failed e.pid = .ok := hs
      rwa [upd_other _ _ h2] at hs'
    · intro e he; exact h.purlOk e (hsub e he).1
    · intro e he; exact h.freshOpens e (hsub e he).1
    · intro hf u hu
      obtain ⟨e, he, h1, h2⟩ := h.used hf u hu
      have hq := hne _ h2
      refine ⟨e, List.mem_filter.2 ⟨he, by simpa using hq⟩, h1, ?_⟩
      show upd b.status pid PSt.failed e.pid = .ok
      rw [upd_other _ _ hq]; exact h2
    · intro hf x hx
      by_cases hq : x.2.pid = pid
      · right
        show upd b.status pid PSt.failed x.2.pid = .failed
        rw [hq]; exact upd_same _ _ _
      · rcases h.held hf x hx with h1 | h1
        · exact Or.inl (List.mem_filter.2 ⟨h1, by simpa using hq⟩)
        · right
          show upd b.status pid PSt.failed x.2.pid = .failed
          rw [upd_other _ _ hq]; exact h1
  · exact h

theorem BInv.closeRun {m : MapSt} {b : Store} (h : BInv m b) (pid : Nat) : BInv m (b.closeRun pid) := by
  unfold Store.closeRun
  split
  · simp only
    split
    · rename_i hc
      have hany : ∀ e ∈ b.opens, e.url ≠ b.purl pid := by
        intro e he heq
        have : (b.opens.any fun e => e.url == b.purl pid) = true :=
          List.any_eq_true.2 ⟨e, he, by simp [heq]⟩
        rw [this] at hc
        simp at hc
      refine ⟨?_, h.purlOk, h.freshOpens, h.freshAwaits, h.used, h.held, h.clean⟩
      intro e he hs
      exact List.mem_filter.2 ⟨h.entryOk e he hs, by simpa using hany e he⟩
    · exact ⟨h.entryOk, h.purlOk, h.freshOpens, h.freshAwaits, h.used, h.held, h.clean⟩
  · exact h

/-- **Safe.** The invariant of the system. -/
structure Safe (s : Sys) : Prop extends BInv s.a.m s.b where
  /-- The live task holds an open for each archive it will show. -/
  task : s.b.heldEvicted = false → ∀ t, s.a.syncs s.a.syncGen = some t → (t.phase = .opening ∨ t.phase = .ready) →
    ∀ r u, t.want r = some u → t.want r ≠ s.a.m.shown r → ∃ e, (s.a.syncGen, e) ∈ s.b.awaits ∧ e.url = u
  /-- At `bordersReady` all opens of the live task have ended well. -/
  ready : ∀ t, s.a.syncs s.a.syncGen = some t → t.phase = .ready → ∀ x ∈ s.b.awaits, x.1 = s.a.syncGen →
    s.b.status x.2.pid = .ok

/-- The live task after a page event. -/
def LiveSame (a a' : St) : Prop :=
  a'.syncGen = a.syncGen ∧ a'.syncs a'.syncGen = a.syncs a.syncGen ∧ a'.m.shown = a.m.shown

def NoWait (a : St) : Prop :=
  ∀ t, a.syncs a.syncGen = some t → t.phase ≠ .opening ∧ t.phase ≠ .ready

theorem settle_live (p : Params) (s : St) : LiveSame s (St.settle p s) ∨ NoWait (St.settle p s) := by
  unfold St.settle
  simp only
  split
  · exact Or.inl ⟨rfl, rfl, rfl⟩
  · split
    · exact Or.inl ⟨rfl, rfl, rfl⟩
    · right
      intro t ht
      simp only [St.startSync, upd_same] at ht
      cases ht
      simp

theorem drop_stale_live {a : St} {my : Nat} (hm : my ≠ a.syncGen) : LiveSame a (a.drop my) :=
  ⟨rfl, upd_other _ _ (fun e => hm e.symm), rfl⟩

theorem drop_live_nowait (a : St) (m' : MapSt) : NoWait { (a.drop a.syncGen) with m := m' } := by
  intro t ht
  have : upd a.syncs a.syncGen none a.syncGen = some t := ht
  rw [upd_same] at this; cases this

theorem finish_live (a : St) (t : Sync) : NoWait (a.finish a.syncGen t) := by
  unfold St.finish
  split
  · intro t' ht
    have : upd a.syncs a.syncGen (some { t with phase := .swap }) a.syncGen = some t' := ht
    rw [upd_same] at this; cases this
    simp
  · exact drop_live_nowait a _

/-- The cases of the live task. -/
theorem live_cases {p : Params} {a : St} (h : Inv p a) (e : Event) :
    LiveSame a (a.step p e) ∨ NoWait (a.step p e) ∨
    (e = .archivesOk a.syncGen ∧ (a.step p e).syncGen = a.syncGen ∧ (a.step p e).m = a.m ∧
      ∃ t, a.syncs a.syncGen = some t ∧ t.phase = .opening ∧ (a.step p e).syncs a.syncGen = some { t with phase := .ready }) ∨
    (e = .yearsOk a.syncGen ∧ (a.step p e).syncGen = a.syncGen ∧ (a.step p e).m = a.m ∧
      ∃ t, a.syncs a.syncGen = some t ∧ t.phase = .years ∧
        (a.step p e).syncs a.syncGen = some ⟨.opening, a.to, wantAt p a.era a.to⟩) := by
  cases e with
  | drag y => exact Or.inl ⟨rfl, rfl, rfl⟩
  | flush =>
    rcases settle_live p { a with timer := false } with h1 | h1
    · exact Or.inl h1
    · exact Or.inr (Or.inl h1)
  | click y =>
    rcases settle_live p { a with to := y, timer := false } with h1 | h1
    · exact Or.inl h1
    · exact Or.inr (Or.inl h1)
  | timer =>
    simp only [St.step]
    split
    · rcases settle_live p { a with timer := false } with h1 | h1
      · exact Or.inl h1
      · exact Or.inr (Or.inl h1)
    · exact Or.inl ⟨rfl, rfl, rfl⟩
  | globeClick g =>
    right; left
    intro t ht
    have ht' : a.syncs (a.syncGen + 1) = some t := ht
    rw [h.syncFresh _ (Nat.lt_succ_self _)] at ht'
    cases ht'
  | composeDone my =>
    simp only [St.step]
    split
    · exact Or.inl ⟨rfl, rfl, rfl⟩
    · split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · right; left
        intro t ht
        simp only [St.startSync, upd_same] at ht
        cases ht
        simp
  | globeDone my =>
    simp only [St.step]
    split
    · exact Or.inl ⟨rfl, rfl, rfl⟩
    · rename_i j hj
      split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · rename_i hm
        have hmm : my = a.globeGen := by simpa using hm
        subst hmm
        have hn : a.syncs a.syncGen = none := h.idleWhileLoading (h.loadGlobe j hj).2
        rcases settle_live p { a with
            loads := upd a.loads a.globeGen none, globeLoading := false, m := a.m.setStyleFull
            era := if p.atlas j.globe = true then some (p.eraOf j.year) else none } with h1 | h1
        · right; left
          intro t ht
          rw [h1.2.1] at ht
          have ht' : a.syncs a.syncGen = some t := ht
          rw [hn] at ht'; cases ht'
        · exact Or.inr (Or.inl h1)
  | styleLoad =>
    refine Or.inl ⟨rfl, rfl, ?_⟩
    show a.m.styleLoad.shown = _
    unfold MapSt.styleLoad
    split <;> rfl
  | tilesIn k => exact Or.inl ⟨rfl, rfl, rfl⟩
  | yearsOk my =>
    by_cases hm : my = a.syncGen
    · subst hm
      cases ht : a.syncs a.syncGen with
      | none =>
        left
        simp only [St.step, ht]
        exact ⟨rfl, rfl, rfl⟩
      | some t =>
        by_cases hp : t.phase = .years
        · by_cases hk : a.m.failed = some (p.keyOf a.to)
          · right; left
            have he : a.step p (.yearsOk a.syncGen) = a.drop a.syncGen := by
              simp only [St.step, ht, hp]
              simp [hk]
            rw [he]
            exact drop_live_nowait a a.m
          · by_cases ha : wantAt p a.era a.to .start = a.m.shown .start ∧ wantAt p a.era a.to .stop = a.m.shown .stop ∧
                wantAt p a.era a.to .areas = a.m.shown .areas
            · right; left
              have he : a.step p (.yearsOk a.syncGen) = a.finish a.syncGen ⟨.opening, a.to, wantAt p a.era a.to⟩ := by
                simp only [St.step, ht, hp]
                simp [hk, ha]
              rw [he]
              exact finish_live a _
            · right; right; right
              have he : a.step p (.yearsOk a.syncGen) =
                  { a with syncs := upd a.syncs a.syncGen (some ⟨.opening, a.to, wantAt p a.era a.to⟩) } := by
                simp only [St.step, ht, hp]
                simp [hk, ha]
              rw [he]
              exact ⟨rfl, rfl, rfl, t, rfl, hp, upd_same _ _ _⟩
        · left
          simp only [St.step, ht]
          rw [if_pos (by simpa using hp)]
          exact ⟨rfl, rfl, rfl⟩
    · left
      simp only [St.step]
      split
      · try simp only
        split
        · exact ⟨rfl, rfl, rfl⟩
        · first
            | exact drop_stale_live hm
            | (rw [if_pos hm]; exact drop_stale_live hm)
      · exact ⟨rfl, rfl, rfl⟩
  | yearsFail my =>
    simp only [St.step]
    split
    · try simp only
      split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · split
        · rename_i hm; exact Or.inl (drop_stale_live hm)
        · rename_i hm
          have hmm : my = a.syncGen := by simpa using hm
          subst hmm
          exact Or.inr (Or.inl (drop_live_nowait a _))
    · exact Or.inl ⟨rfl, rfl, rfl⟩
  | archivesOk my =>
    by_cases hm : my = a.syncGen
    · subst hm
      cases ht : a.syncs a.syncGen with
      | none =>
        left
        simp only [St.step, ht]
        exact ⟨rfl, rfl, rfl⟩
      | some t =>
        by_cases hp : t.phase = .opening
        · right; right; left
          have he : a.step p (.archivesOk a.syncGen) =
              { a with syncs := upd a.syncs a.syncGen (some { t with phase := .ready }) } := by
            simp only [St.step, ht, hp]
            simp
          rw [he]
          exact ⟨rfl, rfl, rfl, t, rfl, hp, upd_same _ _ _⟩
        · left
          simp only [St.step, ht]
          rw [if_pos (by simpa using hp)]
          exact ⟨rfl, rfl, rfl⟩
    · left
      simp only [St.step]
      split
      · try simp only
        split
        · exact ⟨rfl, rfl, rfl⟩
        · exact ⟨rfl, upd_other _ _ (fun e => hm e.symm), rfl⟩
      · exact ⟨rfl, rfl, rfl⟩
  | archivesFail my =>
    simp only [St.step]
    split
    · try simp only
      split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · split
        · rename_i hm; exact Or.inl (drop_stale_live hm)
        · rename_i hm
          have hmm : my = a.syncGen := by simpa using hm
          subst hmm
          exact Or.inr (Or.inl (drop_live_nowait a _))
    · exact Or.inl ⟨rfl, rfl, rfl⟩
  | readyWake my =>
    simp only [St.step]
    split
    · try simp only
      split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · split
        · rename_i hm; exact Or.inl (drop_stale_live hm)
        · rename_i hm
          have hmm : my = a.syncGen := by simpa using hm
          subst hmm
          split
          · exact Or.inr (Or.inl (finish_live _ _))
          · exact Or.inl ⟨rfl, rfl, rfl⟩
    · exact Or.inl ⟨rfl, rfl, rfl⟩
  | swapWake my =>
    simp only [St.step]
    split
    · try simp only
      split
      · exact Or.inl ⟨rfl, rfl, rfl⟩
      · split
        · rename_i hm; exact Or.inl (drop_stale_live hm)
        · rename_i hm
          have hmm : my = a.syncGen := by simpa using hm
          subst hmm
          split
          · exact Or.inr (Or.inl (drop_live_nowait a _))
          · exact Or.inl ⟨rfl, rfl, rfl⟩
    · exact Or.inl ⟨rfl, rfl, rfl⟩

/-- `used` with a new map: each archive on the new map was on the old one, or the live task applied it. -/
theorem BInv.newMap {m m' : MapSt} {b : Store} (h : BInv m b)
    (hu : b.heldEvicted = false → ∀ u, UsedP m' u → ∃ e ∈ b.opens, e.url = u ∧ b.status e.pid = .ok) : BInv m' b :=
  ⟨h.entryOk, h.purlOk, h.freshOpens, h.freshAwaits, hu, h.held, h.clean⟩

theorem waits_of {a : St} {my : Nat} {t : Sync} (ht : a.syncs my = some t) (hp : t.phase = .opening ∨ t.phase = .ready) :
    waits a my = true := by
  unfold waits
  rw [ht]
  rcases hp with hp | hp <;> simp [hp]

theorem mem_todoUrls {w shown : Role → Option Url} {r : Role} {u : Url} (h1 : w r = some u) (h2 : w r ≠ shown r) :
    u ∈ todoUrls w shown := by
  unfold todoUrls
  exact List.mem_filterMap.2 ⟨r, mem_roles r, by rw [if_pos h2]; exact h1⟩

theorem release_mem {b : Store} {a : St} {x : Nat × Entry} (hx : x ∈ b.awaits) (hw : waits a x.1 = true) :
    x ∈ (b.release a).awaits := List.mem_filter.2 ⟨hx, hw⟩

theorem urlsOf_cases (p : Params) (a : St) (e : Event) (hne : urlsOf a (a.step p e) e ≠ []) :
    e = .yearsOk a.syncGen ∧ ∃ t, (a.step p e).syncs a.syncGen = some t ∧ t.phase = .opening := by
  cases e with
  | yearsOk my =>
    simp only [urlsOf] at hne
    cases h0 : a.syncs my with
    | none => simp [h0] at hne
    | some t0 =>
      cases h1 : (a.step p (.yearsOk my)).syncs my with
      | none => simp [h0, h1] at hne
      | some t1 =>
        simp only [h0, h1] at hne
        split at hne
        · rename_i hg
          by_cases hm : my = a.syncGen
          · subst hm
            exact ⟨rfl, t1, h1, hg.2⟩
          · exfalso
            have hd : a.step p (.yearsOk my) = a.drop my := by
              simp only [St.step, h0]
              simp [hg.1, hm]
            rw [hd] at h1
            simp [St.drop] at h1
        · exact absurd rfl hne
  | _ => exact absurd rfl hne

/-- **The invariant of the system holds after each event of the page.** -/
theorem Safe.page {cfg : Config} {p : Params} {s : Sys} (h : Safe s) (hinv : Inv p s.a) (e : Event) :
    Safe (s.page cfg p e) := by
  unfold Sys.page
  split
  · exact h
  · rename_i hblock
    have hb := h.toBInv
    have hused : s.b.heldEvicted = false → ∀ u, UsedP (s.a.step p e).m u →
        ∃ x ∈ s.b.opens, x.url = u ∧ s.b.status x.pid = .ok := by
      intro hf u hu
      rcases step_used p s.a e u hu with h1 | ⟨t, he, ht, hp, r, h1, h2⟩
      · exact hb.used hf u h1
      · obtain ⟨x, hx, hxu⟩ := h.task hf t ht (Or.inr hp) r u h1 h2
        have hok := h.ready t ht hp _ hx rfl
        rcases hb.held hf _ hx with h3 | h3
        · exact ⟨x, h3, hxu, hok⟩
        · simp only at h3 hok
          rw [hok] at h3; cases h3
    have hb1 : BInv (s.a.step p e).m s.b := hb.newMap hused
    obtain ⟨hb2, hk, ha⟩ := BInv.openMany (cfg := cfg) (m := (s.a.step p e).m) (taskOf e)
      (urlsOf s.a (s.a.step p e) e) hb1
    have hb3 := hb2.release (s.a.step p e)
    have hcases := live_cases hinv e
    refine { toBInv := hb3, task := ?_, ready := ?_ }
    · intro hf t' ht' hp' r u h1 h2
      have hf0 : s.b.heldEvicted = false := hk.flag hf
      have hput : ∀ x, (s.a.syncGen, x) ∈ s.b.awaits → (s.a.step p e).syncGen = s.a.syncGen →
          (s.a.syncGen, x) ∈ (((urlsOf s.a (s.a.step p e) e).foldl (Store.openFor cfg (s.a.step p e).m (taskOf e)) s.b).release (s.a.step p e)).awaits := by
        intro x hx hg
        apply release_mem (hk.awaits _ hx)
        have ht2 : (s.a.step p e).syncs (s.a.step p e).syncGen = some t' := ht'
        rw [hg] at ht2
        exact waits_of ht2 hp'
      change ∃ x, ((s.a.step p e).syncGen, x) ∈ (((urlsOf s.a (s.a.step p e) e).foldl (Store.openFor cfg (s.a.step p e).m (taskOf e)) s.b).release (s.a.step p e)).awaits ∧ x.url = u
      change (s.a.step p e).syncs (s.a.step p e).syncGen = some t' at ht'
      rcases hcases with hc | hc | hc | hc
      · have ht2 : s.a.syncs s.a.syncGen = some t' := hc.2.1.symm.trans ht'
        have h2' : t'.want r ≠ s.a.m.shown r := by
          intro he; apply h2
          show t'.want r = (s.a.step p e).m.shown r
          rw [hc.2.2]; exact he
        obtain ⟨x, hx, hxu⟩ := h.task hf0 t' ht2 hp' r u h1 h2'
        rw [hc.1]
        exact ⟨x, hput x hx hc.1, hxu⟩
      · exact absurd hp' (by rcases hc t' ht' with ⟨h3, h4⟩; rintro (h5 | h5); exact h3 h5; exact h4 h5)
      · obtain ⟨he, hg, hm, t, ht, hpt, hst⟩ := hc
        rw [hg] at ht' ⊢
        have ht2 : t' = { t with phase := .ready } := by
          have : (s.a.step p e).syncs s.a.syncGen = some t' := ht'
          rw [hst] at this
          exact (Option.some.inj this).symm
        subst ht2
        have h2' : t.want r ≠ s.a.m.shown r := by
          intro he2; apply h2
          show t.want r = (s.a.step p e).m.shown r
          rw [hm]; exact he2
        obtain ⟨x, hx, hxu⟩ := h.task hf0 t ht (Or.inl hpt) r u h1 h2'
        exact ⟨x, hput x hx hg, hxu⟩
      · obtain ⟨he, hg, hm, t, ht, hpt, hst⟩ := hc
        rw [hg] at ht' ⊢
        have ht2 : t' = ⟨.opening, s.a.to, wantAt p s.a.era s.a.to⟩ := by
          have : (s.a.step p e).syncs s.a.syncGen = some t' := ht'
          rw [hst] at this
          exact (Option.some.inj this).symm
        have h2' : t'.want r ≠ s.a.m.shown r := by
          intro he2; apply h2
          show t'.want r = (s.a.step p e).m.shown r
          rw [hm]; exact he2
        have hmem : u ∈ urlsOf s.a (s.a.step p e) e := by
          have hu : urlsOf s.a (s.a.step p e) e = todoUrls t'.want s.a.m.shown := by
            rw [he, ← he]
            subst he
            simp only [urlsOf, ht, hst, hpt]
            rw [ht2]
            simp
          rw [hu]
          exact mem_todoUrls h1 h2'
        obtain ⟨x, hx, hxu⟩ := ha s.a.syncGen (by rw [he]; rfl) u hmem
        refine ⟨x, release_mem hx ?_, hxu⟩
        have ht3 : (s.a.step p e).syncs s.a.syncGen = some t' := ht'
        exact waits_of ht3 (by rw [ht2]; exact Or.inl rfl)
    · intro t' ht' hp' x hx hx1
      change (s.a.step p e).syncs (s.a.step p e).syncGen = some t' at ht'
      change x.1 = (s.a.step p e).syncGen at hx1
      change ((urlsOf s.a (s.a.step p e) e).foldl (Store.openFor cfg (s.a.step p e).m (taskOf e)) s.b).status x.2.pid = .ok
      have hg0 : (s.a.step p e).syncGen = s.a.syncGen ∨ NoWait (s.a.step p e) := by
        rcases hcases with hc | hc | hc | hc
        · exact Or.inl hc.1
        · exact Or.inr hc
        · exact Or.inl hc.2.1
        · exact Or.inl hc.2.1
      rcases hg0 with hg | hg
      · have hx0 := (List.mem_filter.1 hx).1
        by_cases hu : urlsOf s.a (s.a.step p e) e = []
        · rw [hu] at hx0 ⊢
          have hx1' : x.1 = s.a.syncGen := hx1.trans hg
          show s.b.status x.2.pid = .ok
          rcases hcases with hc | hc | hc | hc
          · exact h.ready t' (hc.2.1.symm.trans ht') hp' x hx0 hx1'
          · exact absurd hp' (hc t' ht').2
          · obtain ⟨he, -, -, -, -, -, -⟩ := hc
            subst he
            have hok : allOk s.b s.a.syncGen = true := by
              simpa [blockedBy] using hblock
            have := List.all_eq_true.1 hok x hx0
            simpa [hx1'] using this
          · obtain ⟨he, hg2, -, t, -, -, hst⟩ := hc
            exfalso
            have ht2 : (s.a.step p e).syncs s.a.syncGen = some t' := by rw [← hg2]; exact ht'
            rw [hst] at ht2
            have := Option.some.inj ht2
            rw [← this] at hp'
            cases hp'
        · obtain ⟨he, t, hst, hpt⟩ := urlsOf_cases p s.a e hu
          exfalso
          have ht2 : (s.a.step p e).syncs s.a.syncGen = some t' := by rw [← hg]; exact ht'
          rw [hst] at ht2
          have := Option.some.inj ht2
          rw [← this, hpt] at hp'
          cases hp'
      · exact absurd hp' (hg t' ht').2

/-- `openFor` for another caller does not change the awaits. -/
theorem openFor_none_awaits (cfg : Config) (m : MapSt) (b : Store) (u : Url) :
    (Store.openFor cfg m none b u).awaits = b.awaits := by
  unfold Store.openFor Store.touch Store.evictBy
  simp only
  split <;> rfl

/-- **The invariant of the system holds after each event.** -/
theorem Safe.step {cfg : Config} {p : Params} {s : Sys} (h : Safe s) (hinv : Inv p s.a) (e : SysEvent) :
    Safe (s.step cfg p e) := by
  have hb := h.toBInv
  cases e with
  | page e => exact h.page hinv e
  | openOk pid =>
    refine { toBInv := hb.openOk pid, task := ?_, ready := ?_ }
    · intro hf t ht hp r u h1 h2
      have hsame : (s.b.openOk pid).awaits = s.b.awaits ∧ (s.b.openOk pid).heldEvicted = s.b.heldEvicted := by
        unfold Store.openOk; split <;> exact ⟨rfl, rfl⟩
      have hf0 : s.b.heldEvicted = false := hsame.2 ▸ hf
      show ∃ x, (s.a.syncGen, x) ∈ (s.b.openOk pid).awaits ∧ _
      rw [hsame.1]
      exact h.task hf0 t ht hp r u h1 h2
    · intro t ht hp x hx hx1
      show (s.b.openOk pid).status x.2.pid = .ok
      have hx' : x ∈ s.b.awaits := by
        have : x ∈ (s.b.openOk pid).awaits := hx
        unfold Store.openOk at this
        split at this <;> exact this
      have hok := h.ready t ht hp x hx' hx1
      unfold Store.openOk
      split
      · rename_i hpp
        show upd s.b.status pid PSt.ok x.2.pid = .ok
        rw [upd_other]
        · exact hok
        · intro he; rw [he, hpp] at hok; cases hok
      · exact hok
  | openFail pid =>
    refine { toBInv := hb.openFail pid, task := ?_, ready := ?_ }
    · intro hf t ht hp r u h1 h2
      have hsame : (s.b.openFail pid).awaits = s.b.awaits ∧ (s.b.openFail pid).heldEvicted = s.b.heldEvicted := by
        unfold Store.openFail; split <;> exact ⟨rfl, rfl⟩
      have hf0 : s.b.heldEvicted = false := hsame.2 ▸ hf
      show ∃ x, (s.a.syncGen, x) ∈ (s.b.openFail pid).awaits ∧ _
      rw [hsame.1]
      exact h.task hf0 t ht hp r u h1 h2
    · intro t ht hp x hx hx1
      show (s.b.openFail pid).status x.2.pid = .ok
      have hx' : x ∈ s.b.awaits := by
        have : x ∈ (s.b.openFail pid).awaits := hx
        unfold Store.openFail at this
        split at this <;> exact this
      have hok := h.ready t ht hp x hx' hx1
      unfold Store.openFail
      split
      · rename_i hpp
        show upd s.b.status pid PSt.failed x.2.pid = .ok
        rw [upd_other]
        · exact hok
        · intro he; rw [he, hpp] at hok; cases hok
      · exact hok
  | closeRun pid =>
    have hsame : (s.b.closeRun pid).awaits = s.b.awaits ∧ (s.b.closeRun pid).heldEvicted = s.b.heldEvicted ∧
        (s.b.closeRun pid).status = s.b.status := by
      unfold Store.closeRun
      split
      · simp only
        split <;> exact ⟨rfl, rfl, rfl⟩
      · exact ⟨rfl, rfl, rfl⟩
    refine { toBInv := hb.closeRun pid, task := ?_, ready := ?_ }
    · intro hf t ht hp r u h1 h2
      have hf0 : s.b.heldEvicted = false := hsame.2.1 ▸ hf
      show ∃ x, (s.a.syncGen, x) ∈ (s.b.closeRun pid).awaits ∧ _
      rw [hsame.1]
      exact h.task hf0 t ht hp r u h1 h2
    · intro t ht hp x hx hx1
      show (s.b.closeRun pid).status x.2.pid = .ok
      have hx' : x ∈ s.b.awaits := by
        have : x ∈ (s.b.closeRun pid).awaits := hx
        rwa [hsame.1] at this
      rw [hsame.2.2]
      exact h.ready t ht hp x hx' hx1
  | otherOpen u =>
    obtain ⟨h1, hk, -⟩ := hb.openFor (cfg := cfg) none u
    refine { toBInv := h1, task := ?_, ready := ?_ }
    · intro hf t ht hp r v h2 h3
      obtain ⟨x, hx, hxu⟩ := h.task (hk.flag hf) t ht hp r v h2 h3
      exact ⟨x, hk.awaits _ hx, hxu⟩
    · intro t ht hp x hx hx1
      have hx' : x ∈ s.b.awaits := by
        have : x ∈ (Store.openFor cfg s.a.m none s.b u).awaits := hx
        rwa [openFor_none_awaits] at this
      show (Store.openFor cfg s.a.m none s.b u).status x.2.pid = .ok
      rw [hk.status _ (hb.freshAwaits x hx')]
      exact h.ready t ht hp x hx' hx1
  | tileRead u =>
    simp only [Sys.step]
    split
    · rename_i hg
      refine { toBInv := ⟨?_, hb.purlOk, hb.freshOpens, hb.freshAwaits, hb.used, hb.held, ?_⟩, task := h.task, ready := h.ready }
      · intro e he hs
        exact List.mem_append_left _ (hb.entryOk e he hs)
      · intro hf
        exfalso
        obtain ⟨e, he, heu, hes⟩ := hb.used hf u ((usedB_iff _ _).1 hg.1)
        have := hb.entryOk e he hes
        rw [heu] at this
        exact hg.2 this
    · exact h

theorem Inv.sysStep {cfg : Config} {p : Params} {s : Sys} (h : Inv p s.a) (e : SysEvent) :
    Inv p (s.step cfg p e).a := by
  cases e with
  | page e =>
    show Inv p (s.page cfg p e).a
    unfold Sys.page
    split
    · exact h
    · exact h.step e
  | openOk pid => exact h
  | openFail pid => exact h
  | closeRun pid => exact h
  | otherOpen u => exact h
  | tileRead u =>
    simp only [Sys.step]
    split <;> exact h

theorem Safe.init (g y : Nat) : Safe (Sys.init g y) := by
  refine { toBInv := ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_⟩, task := ?_, ready := ?_ }
  · intro e he; cases he
  · intro e he; cases he
  · intro e he; cases he
  · intro e he; cases he
  · intro _ u hu
    rcases hu with ⟨s, hs, -⟩ | ⟨r, hr⟩
    · cases hs
    · cases hr
  · intro _ x hx; cases hx
  · intro _; rfl
  · intro _ t ht; cases ht
  · intro t ht; cases ht

/-- Both invariants after each sequence of events from the start of the page. -/
theorem sys_run (cfg : Config) (p : Params) (g y : Nat) (es : List SysEvent) :
    Inv p (Sys.run cfg p (Sys.init g y) es).a ∧ Safe (Sys.run cfg p (Sys.init g y) es) := by
  have hg : ∀ (es : List SysEvent) (s : Sys), Inv p s.a → Safe s →
      Inv p (Sys.run cfg p s es).a ∧ Safe (Sys.run cfg p s es) := by
    intro es
    induction es with
    | nil => exact fun _ h1 h2 => ⟨h1, h2⟩
    | cons e es ih => exact fun s h1 h2 => ih _ (h1.sysStep e) (h2.step h1 e)
  exact hg es _ (Inv.init p g y) (Safe.init g y)

/-- **Goal (c), narrowed: it holds in each run in which the store evicts no archive that a task holds.** Then each
    archive on the map is in the protocol, and no read finds a closed archive. The trace `bugTrace` shows that
    the condition is necessary for the real code. -/
theorem shown_archive_open (cfg : Config) (p : Params) (g y : Nat) (es : List SysEvent)
    (hf : (Sys.run cfg p (Sys.init g y) es).b.heldEvicted = false) :
    (∀ u, usedB (Sys.run cfg p (Sys.init g y) es).a.m u = true → u ∈ (Sys.run cfg p (Sys.init g y) es).b.protocol) ∧
    (Sys.run cfg p (Sys.init g y) es).b.badRead = false := by
  have h := (sys_run cfg p g y es).2
  refine ⟨?_, h.clean hf⟩
  intro u hu
  obtain ⟨e, he, heu, hes⟩ := h.used hf u ((usedB_iff _ _).1 hu)
  rw [← heu]
  exact h.entryOk e he hes

/-- With `pin`, the eviction takes no archive that a task holds. -/
theorem pin_flag_evict {m : MapSt} {b : Store} {cap : Nat} (cfg : Config) (hp : cfg.pin = true) (hf : b.heldEvicted = false) :
    (b.evictBy (inUseB cfg m b) cap).heldEvicted = false := by
  simp only [Store.evictBy, Bool.or_eq_false_iff]
  refine ⟨hf, ?_⟩
  cases hc : (evictGo (inUseB cfg m b) cap b.opens b.opens.length).2.any (fun e => heldB b e.url) with
  | false => rfl
  | true =>
    obtain ⟨e, he, hh⟩ := List.any_eq_true.1 hc
    have := ((evictGo_parts (inUseB cfg m b) cap b.opens b.opens.length).2.2 e he).2
    simp [inUseB, hp, hh] at this

theorem pin_flag_open {m : MapSt} {b : Store} (cfg : Config) (hp : cfg.pin = true) (my : Option Nat) (u : Url)
    (hf : b.heldEvicted = false) : (Store.openFor cfg m my b u).heldEvicted = false := by
  have ht : (b.touch u).1.heldEvicted = b.heldEvicted := by
    unfold Store.touch
    split <;> rfl
  unfold Store.openFor
  simp only
  cases my with
  | none => exact pin_flag_evict cfg hp (ht.trans hf)
  | some k => exact pin_flag_evict (b := { (b.touch u).1 with awaits := _ }) cfg hp (ht.trans hf)

theorem pin_flag_many {m : MapSt} (cfg : Config) (hp : cfg.pin = true) (my : Option Nat) (urls : List Url) :
    ∀ {b : Store}, b.heldEvicted = false → (urls.foldl (Store.openFor cfg m my) b).heldEvicted = false := by
  induction urls with
  | nil => exact fun h => h
  | cons v vs ih => exact fun h => ih (pin_flag_open cfg hp my v h)

theorem pin_flag_step (cfg : Config) (hp : cfg.pin = true) (p : Params) {s : Sys} (hf : s.b.heldEvicted = false)
    (e : SysEvent) : (s.step cfg p e).b.heldEvicted = false := by
  cases e with
  | page e =>
    show (s.page cfg p e).b.heldEvicted = false
    unfold Sys.page
    split
    · exact hf
    · exact pin_flag_many cfg hp _ _ hf
  | openOk pid =>
    show (s.b.openOk pid).heldEvicted = false
    unfold Store.openOk; split <;> exact hf
  | openFail pid =>
    show (s.b.openFail pid).heldEvicted = false
    unfold Store.openFail; split <;> exact hf
  | closeRun pid =>
    show (s.b.closeRun pid).heldEvicted = false
    unfold Store.closeRun
    split
    · simp only
      split <;> exact hf
    · exact hf
  | otherOpen u => exact pin_flag_open cfg hp _ _ hf
  | tileRead u =>
    simp only [Sys.step]
    split
    · exact hf
    · exact hf

/-- **Goal (c) for the repair.** If `inUse` also counts the archives that a running task holds, then in each run each
    archive on the map is open and no read finds a closed archive. This is not the real code today. -/
theorem pinned_safe (cfg : Config) (hp : cfg.pin = true) (p : Params) (g y : Nat) (es : List SysEvent) :
    (∀ u, usedB (Sys.run cfg p (Sys.init g y) es).a.m u = true → u ∈ (Sys.run cfg p (Sys.init g y) es).b.protocol) ∧
    (Sys.run cfg p (Sys.init g y) es).b.badRead = false := by
  apply shown_archive_open
  have hg : ∀ (es : List SysEvent) (s : Sys), s.b.heldEvicted = false →
      (Sys.run cfg p s es).b.heldEvicted = false := by
    intro es
    induction es with
    | nil => exact fun _ h => h
    | cons e es ih => exact fun s h => ih _ (pin_flag_step cfg hp p h e)
  exact hg es _ rfl

/-- At the moment of its decision, the store never evicts an archive that is on the map. -/
theorem evict_skips_used (cfg : Config) (m : MapSt) (b : Store) (e : Entry)
    (he : e ∈ (evictGo (inUseB cfg m b) cfg.cap b.opens b.opens.length).2) : usedB m e.url = false := by
  have := ((evictGo_parts (inUseB cfg m b) cfg.cap b.opens b.opens.length).2.2 e he).2
  simp only [inUseB, Bool.or_eq_false_iff] at this
  exact this.1

/-! ## Example traces

These traces show that the invariants are not empty: the swap really runs in the model. -/

/-- A page with an era per ten years. The era 1 has areas. -/
def demoParams : Params where
  eraOf y := y / 10
  want e y r := match r with
    | .start => none
    | .stop => some (100 + y)
    | .areas => if e = 1 then some (200 + y) else none
  keyOf y := y
  atlas _ := true

def demoStart : List Event :=
  [.globeDone 1, .styleLoad, .yearsOk 2, .archivesOk 2, .readyWake 2]

/-- Two fast clicks with the first `composeStyle` last: the stale one does nothing, the kept borders show until the
    tiles are in, and then the swap leaves the sources of the last click and nothing else. -/
theorem two_clicks_trace :
    let s0 := St.run demoParams (St.init 0 1) (demoStart ++ [.click 11, .click 21, .composeDone 3, .yearsOk 3, .archivesOk 3])
    let waiting := St.run demoParams s0 [.composeDone 2, .readyWake 3]
    let done := St.run demoParams waiting [.tilesIn (2, .stop), .swapWake 3]
    -- while the swap waits: the old lines stay on the map, not parked, and wait to go
    waiting.m.moves = true ∧ waiting.m.retire = [(1, .stop)] ∧
      (waiting.m.sources.filter fun x => x.url == some 101 && !x.parked).length = 1 ∧
    -- after the swap
    done.era = some 2 ∧ done.m.moves = false ∧ done.m.retire = [] ∧ done.m.shown .stop = some 121 ∧
      done.m.sources.length = 3 ∧ (done.m.sources.filter fun x => x.url == some 121 && !x.parked).length = 1 := by
  decide

/-- A newer click drops the swap of the older task: the older task does nothing and the newer one swaps. -/
theorem newer_task_swaps :
    let s0 := St.run demoParams (St.init 0 1) (demoStart ++ [.click 2, .yearsOk 3, .archivesOk 3, .readyWake 3])
    let s1 := St.run demoParams s0 [.click 1, .swapWake 3, .yearsOk 4]
    s0.m.moves = true ∧ s1.m.moves = true ∧ (s1.syncs 3).isNone = true ∧
      s1.m.shown .stop = some 102 := by
  decide

/-- **A limit of goal (a), which the JS comment states.** One failed open empties the borders. A later click on
    the same snapshots does not try again (`key === bordersFailed`), so the sources stay empty until the snapshots or the
    style change. -/
theorem failure_stays_for_the_same_key :
    let s0 := St.run demoParams (St.init 0 1) (demoStart ++ [.click 2, .yearsOk 3, .archivesFail 3])
    let again := St.run demoParams s0 [.click 2, .yearsOk 4]
    let other := St.run demoParams again [.click 3, .yearsOk 5, .archivesOk 5, .readyWake 5]
    again.m.blanked = true ∧ again.m.shown .stop = none ∧ (again.syncs 4).isNone = true ∧
      other.m.blanked = false ∧ other.m.shown .stop = some 103 := by
  decide

/-! ## Vectors for the agreement test

Each case runs the real `createBorderStore` in `web/test/unit/lean-border-swap.test.js`. A step is
`[op, arg, opens, evicted]`: the operation, then the number of `openArchive` calls so far and all `onEvict` URLs so far.
The operations: 0 `archive(arg)`, 1 the open number `arg` ends, 2 the open number `arg` fails, 3 the set of archives in use
is the bit mask `arg`. -/

structure VecState where
  b : Store
  use : Nat
  evicted : List Url
  seed : Nat

def lcg (x : Nat) : Nat := (x * 1103515245 + 12345) % 2147483648

/-- All `then` handlers of `evict` whose promise has ended, in the order of the JS. -/
def drain (v : VecState) : VecState :=
  v.b.dying.foldl (fun v pid =>
    if v.b.status pid = .pending then v
    else
      let closes := v.b.status pid = .ok ∧ !(v.b.opens.any fun e => e.url == v.b.purl pid)
      { v with
        b := v.b.closeRun pid
        evicted := if closes then v.evicted ++ [v.b.purl pid] else v.evicted }) v

def vecOp (cap : Nat) (v : VecState) (op arg : Nat) : VecState :=
  let f (u : Url) : Bool := (v.use >>> u) % 2 == 1
  let v1 : VecState := match op with
    | 0 =>
      let r := v.b.touch arg
      { v with b := r.1.evictBy f cap }
    | 1 => { v with b := v.b.openOk arg }
    | 2 => { v with b := v.b.openFail arg }
    | _ => { v with use := arg }
  drain v1

/-- One step, chosen from the seed. An open ends or fails only if it runs. -/
def vecStep (cap : Nat) (acc : VecState × List String) (_ : Nat) : VecState × List String :=
  let v := acc.1
  let s1 := lcg v.seed
  let s2 := lcg s1
  let pending := (List.range v.b.next).filter fun q => v.b.status q = .pending
  let kind := (s1 >>> 16) % 10
  let pick := (s2 >>> 16)
  let (op, arg) :=
    if kind < 5 || pending.isEmpty then
      if kind == 9 then (3, pick % 256) else (0, pick % 8)
    else if kind < 8 then (1, pending[pick % pending.length]!)
    else (2, pending[pick % pending.length]!)
  let v2 := vecOp cap { v with seed := s2 } op arg
  (v2, acc.2 ++ [s!"[{op},{arg},{v2.b.next},{v2.evicted}]"])

/-- The JSON text of the vectors. -/
def storeVectorsJson (cases steps : Nat) : String :=
  let one (i : Nat) : String :=
    let cap := 1 + i % 4
    let start : VecState := ⟨Store.init, 0, [], i * 7919 + 1⟩
    let r := (List.range steps).foldl (vecStep cap) (start, [])
    s!"\{\"cap\":{cap},\"steps\":[{",".intercalate r.2}]}"
  s!"[{",".intercalate ((List.range cases).map one)}]\n"

end Histmap.BorderSwap
