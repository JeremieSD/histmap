/-!
# The room rule of the historical province names (Plan J)

Real code: `web/scripts/historical-provinces/names.mjs` (`fitZooms`, `nameBox`, `shareOnLand`),
`web/src/era-styles/build.js` (`provinceFits`, the layer `historical-province-names`), `web/src/provinces.js`
(`PROVINCE_FIT_ZOOMS`, `PROVINCE_SIZE_BY_ZOOM`, `PROVINCE_LARGE`), `web/scripts/borders/tiles.mjs` (the tile zooms).
Spec: `docs/superpowers/specs/2026-10-26-historical-provinces-design.md`, sections 4 and 6.7.

The spec says: a name shows from the first zoom of 4 to 8 at which at most 5 % of its text box is on the land of another
area. The anti-goal says: no name has more than 5 % of its box on such land *at a zoom where the name shows*.

Results:

* (a) TRUE for the filter. `shownTile_iff`, `shown_stays`, `drawn_stays`: when a name passes the filter of the layer at
  a tile zoom, it passes at each higher zoom, also above the last tile zoom 8.
  FALSE for the map with collisions. `collision_hides_name`: a name that passes the filter can go when a larger
  province starts to show at the next zoom.
* (b) TRUE for the test box. `firstFit_spec`, `fitZoom_spec`: the chosen zoom has room, and a lower tested zoom has none.
  NARROWED in two ways, which the code does: `small_not_shown_at_fit`: a small name with zoom 4 shows first at 5.
  `drawn_box_fails_at_first_zoom`: the box of the test is not the box that MapLibre draws. A smaller box can have
  less room.
* (c) FALSE. `room_later_fails`: a name has room at zoom 4, has none at 5 and 6, and has room at 7 and 8. The province is
  a rectangle with its name at the deepest point (`label_is_deepest`), so a convex province does not prevent this.
  `anti_goal_broken` joins this to the filter.
* (c) TRUE with a hypothesis. `star_room_mono`: if each ray from the point of the name that meets the other land stays on
  it, room at a zoom gives room at each later tested zoom. `straight_coast_star` is an example of this.
* `box_shrinks`, `drawn_le_tested`: the box does get smaller. The statement of `names.mjs` that the box of zoom 4 is the
  largest is true (the land mask is thus large enough), but a larger box is not a safer box.
* `nested_share_bound`: with exact areas the share can grow at most by the ratio of the box areas.
* `stableFit_sound`, `stableFit_least`, `stableFit_eq_first`: a repair. The first zoom after the last zoom without room
  obeys the anti-goal at all tested zooms, it is the lowest zoom that does so, and it is the same as the rule of today
  when room does not go away.

The zoom of a filter is the zoom of the tile (`worker_tile.ts`: `zoom = tileID.overscaledZ`; a vector source takes the
floor of the map zoom, `covering_tiles.ts`), not the map zoom.

What the model does not have: the geometry of the globe and the lower tile zooms of a tilted view, the real shapes of the
polygons, the mask of 0.01 degrees, the floats of the code (`on / 400 <= 0.05` is `on <= 20`; a test checks this), the
real glyph advances (a box is `W`, `H` times the em). `web/scripts/historical-provinces/fit-after.mjs` measures the real
data, and `web/test/unit/historical-provinces-fit-later.test.js` runs the real code.
-/

namespace Histmap.ProvinceFit

/-! ## (a) The filter of the names layer -/

/-- `PROVINCE_FIT_ZOOMS`. -/
def fitZooms : List Nat := [4, 5, 6, 7, 8]

/-- `NO_FIT`: the zoom of a name with no room at a tested zoom. -/
def noFit : Nat := 99

/-- A name in one lettering: its property `fz_*` and its area in km2. -/
structure Name where
  fz : Nat
  area : Nat
  deriving DecidableEq, Repr

/-- `PROVINCE_LARGE`. -/
def large (n : Name) : Bool := decide (40000 ≤ n.area)

/-- `['<=', ['get', fit], zoom]`. -/
def fits (n : Name) (zoom : Nat) : Bool := decide (n.fz ≤ zoom)

/-- The expression `step` of MapLibre on stops in ascending order: the value of the last stop at or below `z`. -/
def step {β : Type} (acc : β) : List (Nat × β) → Nat → β
  | [], _ => acc
  | (s, v) :: r, z => if s ≤ z then step v r z else acc

/-- The stops of `provinceFits`: the first stop also needs a large province. -/
def stops (n : Name) : List (Nat × Bool) :=
  fitZooms.zipIdx.map fun (zoom, i) => (zoom, if i = 0 then large n && fits n zoom else fits n zoom)

/-- `provinceFits`, with default `false`. -/
def nameFilter (n : Name) (z : Nat) : Bool := step false (stops n) z

theorem stops_eq (n : Name) : stops n =
    [(4, large n && fits n 4), (5, fits n 5), (6, fits n 6), (7, fits n 7), (8, fits n 8)] := rfl

/-- The filter at a tile zoom (above zoom 8 the last stop holds). -/
theorem nameFilter_eq (n : Name) (z : Nat) : nameFilter n z =
    if z < 4 then false else if z < 5 then (large n && fits n 4) else fits n (min z 8) := by
  have hc : z < 4 ∨ z = 4 ∨ z = 5 ∨ z = 6 ∨ z = 7 ∨ 8 ≤ z := by omega
  unfold nameFilter
  rw [stops_eq]
  rcases hc with h | h | h | h | h | h
  · have h4 : ¬ 4 ≤ z := by omega
    simp [step, h4, h]
  · subst h; simp [step]
  · subst h; simp [step]
  · subst h; simp [step]
  · subst h; simp [step]
  · have h1 : 4 ≤ z := by omega
    have h2 : 5 ≤ z := by omega
    have h3 : 6 ≤ z := by omega
    have h5 : 7 ≤ z := by omega
    have h6 : ¬ z < 4 := by omega
    have h7 : ¬ z < 5 := by omega
    have h8 : min z 8 = 8 := by omega
    simp [step, h, h1, h2, h3, h5, h6, h7, h8]

/-- The layer draws at tile zoom `z`: `minzoom: 4` of the layer (`isHidden`) and the filter. -/
def shownTile (n : Name) (z : Nat) : Prop := 4 ≤ z ∧ nameFilter n z = true

/-- The first tile zoom of a name: its zoom, but at least 4, and at least 5 for a small province. -/
def showFrom (n : Name) : Nat := if large n = true then max n.fz 4 else max n.fz 5

/-- **Exactly when a name passes the layer.** A name with a zoom above 8 (99) never does. -/
theorem shownTile_iff (n : Name) (z : Nat) : shownTile n z ↔ n.fz ≤ 8 ∧ showFrom n ≤ z := by
  unfold shownTile showFrom
  rw [nameFilter_eq]
  by_cases hl : large n = true
  · have hc : z < 4 ∨ z = 4 ∨ (5 ≤ z ∧ z < 8) ∨ 8 ≤ z := by omega
    rcases hc with h | h | ⟨h, h'⟩ | h
    · simp only [hl, ite_true]
      constructor
      · rintro ⟨h1, _⟩; omega
      · rintro ⟨_, h2⟩; omega
    · subst h
      simp only [hl, ite_true, fits, Bool.true_and]
      simp
      omega
    · have a : ¬ z < 4 := by omega
      have b : ¬ z < 5 := by omega
      have c : min z 8 = z := by omega
      simp only [hl, ite_true, a, b, c, ite_false, fits, decide_eq_true_eq]
      omega
    · have a : ¬ z < 4 := by omega
      have b : ¬ z < 5 := by omega
      have c : min z 8 = 8 := by omega
      simp only [hl, ite_true, a, b, c, ite_false, fits, decide_eq_true_eq]
      omega
  · have hc : z < 4 ∨ z = 4 ∨ (5 ≤ z ∧ z < 8) ∨ 8 ≤ z := by omega
    have hf : large n = false := by simpa using hl
    rcases hc with h | h | ⟨h, h'⟩ | h
    · simp only [hf, Bool.false_eq_true, ite_false]
      constructor
      · rintro ⟨h1, _⟩; omega
      · rintro ⟨_, h2⟩; omega
    · subst h
      simp [hf]
      omega
    · have a : ¬ z < 4 := by omega
      have b : ¬ z < 5 := by omega
      have c : min z 8 = z := by omega
      simp only [hf, a, b, c, ite_false, fits, decide_eq_true_eq, Bool.false_eq_true]
      omega
    · have a : ¬ z < 4 := by omega
      have b : ¬ z < 5 := by omega
      have c : min z 8 = 8 := by omega
      simp only [hf, a, b, c, ite_false, fits, decide_eq_true_eq, Bool.false_eq_true]
      omega

/-- **(a) for tile zooms.** A name that passes the layer at a tile zoom passes at each higher tile zoom. -/
theorem shown_stays {n : Name} {z z' : Nat} (hz : z ≤ z') (h : shownTile n z) : shownTile n z' := by
  rw [shownTile_iff] at h ⊢
  exact ⟨h.1, by omega⟩

/-- The tile zoom of a map zoom in hundredths: the floor (a vector source does not round). -/
def tileZoom (m : Nat) : Nat := m / 100

/-- A name passes at map zoom `m` (in hundredths). `archive z`: the tile of zoom `z` holds the point of the name;
above zoom 8 (`maxzoom` of the source, `maxZoom` of the tiler) MapLibre reads the tile of zoom 8 again at the zoom of
the view, so the filter sees the higher zoom. -/
def drawn (archive : Nat → Bool) (n : Name) (m : Nat) : Prop :=
  archive (min (tileZoom m) 8) = true ∧ shownTile n (tileZoom m)

/-- **(a) for map zooms.** The hypothesis on `archive` says that `tiles.mjs` keeps each point at each zoom to 8; the
script `fit-after.mjs` checks this on the real archives, because the model does not have the tiler. -/
theorem drawn_stays {archive : Nat → Bool} (ha : ∀ z, z ≤ 8 → archive z = true) {n : Name} {m m' : Nat}
    (hm : m ≤ m') (h : drawn archive n m) : drawn archive n m' := by
  refine ⟨ha _ (by omega), shown_stays ?_ h.2⟩
  exact Nat.div_le_div_right hm

/-- A name with no room at a tested zoom never shows. -/
theorem noFit_never (n : Name) (h : n.fz = noFit) (z : Nat) : ¬ shownTile n z := by
  rw [shownTile_iff]
  simp only [noFit] at h
  omega

/-! ### (a) on the map: collisions

The filter does not decide what is on the map. A symbol that collides with a symbol placed before it does not show
(`text-allow-overlap` is off), and the larger provinces are first (`symbol-sort-key`). -/

/-- The names that a greedy placement keeps, in the given order: `clash` tells which two cannot both show. -/
def place (clash : Name → Name → Bool) (z : Nat) : List Name → List Name → List Name
  | kept, [] => kept.reverse
  | kept, x :: r =>
    if nameFilter x z && !kept.any (clash x) then place clash z (x :: kept) r else place clash z kept r

/-- **(a) is false with collisions.** A province of 50,000 km2 has room from zoom 5, and one of 100,000 km2 next to it
from zoom 6. At zoom 5 only the first shows. At zoom 6 the larger takes the place and the first goes, although it passes
the filter. The script measures how often this occurs, in a simple placement. -/
theorem collision_hides_name :
    let a : Name := ⟨5, 50000⟩
    let b : Name := ⟨6, 100000⟩
    let order := [b, a]
    let clash : Name → Name → Bool := fun _ _ => true
    a ∈ place clash 5 [] order ∧ shownTile a 6 ∧ a ∉ place clash 6 [] order := by
  intro a b order clash
  refine ⟨by decide, ⟨by decide, by decide⟩, by decide⟩

/-! ## (b) The rule picks the first tested zoom with room -/

/-- `PROVINCE_FIT_ZOOMS.findIndex(room)`, with `NO_FIT` when there is none. -/
def firstFit (room : Nat → Bool) : List Nat → Nat
  | [] => noFit
  | z :: r => if room z = true then z else firstFit room r

/-- **The stated meaning of the rule**, for any ascending list of zooms. Either no zoom has room and the result is
`noFit`, or the result has room and no lower zoom of the list has it. -/
theorem firstFit_spec (room : Nat → Bool) : ∀ zs : List Nat, zs.Pairwise (· < ·) →
    (firstFit room zs = noFit ∧ ∀ z, z ∈ zs → room z = false) ∨
    (firstFit room zs ∈ zs ∧ room (firstFit room zs) = true ∧
      ∀ z, z ∈ zs → z < firstFit room zs → room z = false)
  | [], _ => Or.inl ⟨rfl, by simp⟩
  | a :: r, h => by
    have hp := List.pairwise_cons.1 h
    by_cases ha : room a = true
    · refine Or.inr ?_
      have e : firstFit room (a :: r) = a := by simp [firstFit, ha]
      rw [e]
      refine ⟨List.mem_cons_self .., ha, ?_⟩
      intro z hz hlt
      rcases List.mem_cons.1 hz with e | e
      · omega
      · have := hp.1 z e; omega
    · have hf : room a = false := by simpa using ha
      have ih := firstFit_spec room r hp.2
      simp only [firstFit, hf, Bool.false_eq_true, ite_false]
      rcases ih with ⟨h1, h2⟩ | ⟨h1, h2, h3⟩
      · refine Or.inl ⟨h1, ?_⟩
        intro z hz
        rcases List.mem_cons.1 hz with e | e
        · rw [e]; exact hf
        · exact h2 z e
      · refine Or.inr ⟨List.mem_cons_of_mem _ h1, h2, ?_⟩
        intro z hz hlt
        rcases List.mem_cons.1 hz with e | e
        · rw [e]; exact hf
        · exact h3 z e hlt

theorem fitZooms_sorted : fitZooms.Pairwise (· < ·) := by decide

/-- **(b).** The chosen zoom has room, a lower tested zoom has none, and 99 means no room at all. "Room" is about the box of
the test (see `drawn_box_fails_at_first_zoom`). -/
theorem fitZoom_spec (room : Nat → Bool) :
    (firstFit room fitZooms = noFit ∧ ∀ z, z ∈ fitZooms → room z = false) ∨
    (firstFit room fitZooms ∈ fitZooms ∧ room (firstFit room fitZooms) = true ∧
      ∀ z, z ∈ fitZooms → z < firstFit room fitZooms → room z = false) :=
  firstFit_spec room fitZooms fitZooms_sorted

/-- **(b) is narrower for a small province.** Zoom 4 is its first zoom with room, but it does not show at 4. It shows first
at 5, and the rule has tested nothing at 5. -/
theorem small_not_shown_at_fit : let n : Name := ⟨4, 39999⟩; ¬ shownTile n 4 ∧ shownTile n 5 := by
  intro n
  exact ⟨fun h => absurd h.2 (by decide), ⟨by decide, by decide⟩⟩

/-- A name that does show at its chosen zoom: a large one, or a zoom from 5 on. -/
theorem shown_at_fit {n : Name} (h8 : n.fz ≤ 8) (h4 : 4 ≤ n.fz) (h : large n = true ∨ 5 ≤ n.fz) : shownTile n n.fz := by
  rw [shownTile_iff]
  refine ⟨h8, ?_⟩
  unfold showFrom
  split
  · omega
  · rcases h with h | h
    · contradiction
    · omega

/-! ## (c) Does room at a zoom give room at the next zoom? -/

/-! ### The box

The factor of `PROVINCE_SIZE_BY_ZOOM` at the whole zooms, in 30ths: 0.9 at zoom 4, 1 at 5, 1.4 at 8 and above, linear
between. The scale of zoom `z` is `2^-z`, here in 256ths of the scale of zoom 0. -/

/-- The factor of the size at a whole zoom, in 30ths. -/
def size30 (z : Nat) : Nat :=
  if z ≤ 4 then 27 else if z = 5 then 30 else if z = 6 then 34 else if z = 7 then 38 else 42

/-- The em of the test box of `nameBox` at zoom `z` (4 to 8), in a common unit: the size of zoom `z + 1` at the scale of
zoom `z`. -/
def emTest (z : Nat) : Nat := size30 (z + 1) * 2 ^ (8 - z)

theorem emTest_values : fitZooms.map emTest = [480, 272, 152, 84, 42] := by decide

/-- **The box gets smaller at each step**, so the box of zoom 4 is the largest. This is what the land mask of
`fitZooms` needs. The factor of a step is 0.5 to 0.57. -/
theorem box_shrinks : ∀ z, z ∈ fitZooms → ∀ z', z' ∈ fitZooms → z < z' → emTest z' < emTest z := by decide

/-- The factor of the size at a map zoom in hundredths, in 3000ths: `interpolate` of `nameSize`. -/
def sizeAt (m : Nat) : Nat :=
  if m ≤ 400 then 2700 else if m ≤ 500 then 2700 + 3 * (m - 400) else if m ≤ 800 then 3000 + 4 * (m - 500) else 4200

theorem sizeAt_stops : [400, 500, 600, 700, 800, 900].map sizeAt = [27, 30, 34, 38, 42, 42].map (· * 100) := by decide

theorem sizeAt_mono {m m' : Nat} (h : m ≤ m') : sizeAt m ≤ sizeAt m' := by
  unfold sizeAt
  repeat' split
  all_goals omega

/-- **The test box bounds the drawn box in its step.** At a map zoom `m` in the tile zoom `z`, the size is at most the size
of zoom `z + 1`, and the scale `s` is at most the scale `S` of zoom `z`. Above zoom 8 the size stays. -/
theorem drawn_le_tested {z m s S : Nat} (hm : m < (z + 1) * 100) (hs : s ≤ S) :
    sizeAt m * s ≤ sizeAt ((z + 1) * 100) * S :=
  Nat.mul_le_mul (sizeAt_mono (by omega)) hs

/-- `sizeAt` above zoom 8. -/
theorem sizeAt_high {m : Nat} (h : 800 ≤ m) : sizeAt m = 4200 := by
  unfold sizeAt
  repeat' split
  all_goals omega

/-! ### The test

`shareOnLand` tests 40 x 10 points, the centres of a regular grid over the box. A point has the offset
`hx * (2a - 39) / 40` east and `hy * (9 - 2c) / 10` north of the name. The model counts offsets in those units, and
`land` is the land of other areas as seen from the point of the name. -/

/-- The offsets of the 400 sample points of `shareOnLand`. -/
def samples : List (Int × Int) :=
  (List.range 40).flatMap fun (a : Nat) => (List.range 10).map fun (c : Nat) => ((2 * (a : Int) - 39), (9 - 2 * (c : Int)))

/-- The number of sample points on land for a box with half sizes `hx`, `hy`. -/
def onCount (land : Int → Int → Bool) (hx hy : Int) : Nat :=
  (samples.filter fun o => land (hx * o.1) (hy * o.2)).length

/-- At most 5 % of 400 points: `on / 400 <= FIT_SHARE`. -/
def hasRoom (land : Int → Int → Bool) (hx hy : Int) : Bool := decide (onCount land hx hy ≤ 20)

/-- The room of the test at zoom `z` for a text with half sizes `W`, `H` in em. -/
def roomAt (land : Int → Int → Bool) (W H : Int) (z : Nat) : Bool :=
  hasRoom land (W * (emTest z : Int)) (H * (emTest z : Int))

/-! ### The counterexample -/

/-- The land of another area: a strip along the coast east of a province. East of the strip is the sea. -/
def strip (x _y : Int) : Bool := decide (30000 ≤ x) && decide (x ≤ 48000)

/-- The province of the counterexample: a rectangle, thus convex. In the units of `onCount` a unit north is 4 units
east (the steps are 1/10 and 1/40 of a half size). The strip touches it on the east. -/
def inProvince (x y : Int) : Prop := -30000 < x ∧ x < 30000 ∧ -7500 < y ∧ y < 7500

/-- The depth of a point: the distance to the nearest edge of the rectangle, in units east. -/
def depth (x y : Int) : Int := min (min (30000 - x) (30000 + x)) (min (4 * (7500 - y)) (4 * (7500 + y)))

/-- **The name is where the build puts it.** The centre of the rectangle is the deepest point of the province (step 7
of the spec: the cell farthest from the edge). -/
theorem label_is_deepest (x y : Int) : depth x y ≤ depth 0 0 := by
  simp only [depth]
  omega

theorem label_in_province : inProvince 0 0 := by
  simp only [inProvince]
  omega

/-- The half sizes of the text in the counterexample are 2 em by 0.6 em, times 5: a name of 4 em on one line. -/
def textW : Int := 10
def textH : Int := 3

/-- **(c) is false.** The name has room at zoom 4 (5.0 %), none at 5 (7.5 %) and 6 (15 %), and room at 7 and 8. The land
under the box does not grow. The box gets smaller round the same land, so the share grows, and then the box leaves the
strip. A convex province does not prevent this. -/
theorem room_later_fails :
    fitZooms.map (roomAt strip textW textH) = [true, false, false, true, true] ∧
    fitZooms.map (fun z => onCount strip (textW * (emTest z : Int)) (textH * (emTest z : Int))) = [20, 30, 60, 20, 0] := by
  decide +kernel

/-- The room as a function of the zoom in this example, and the zoom that the rule gives. -/
def stripRoom : Nat → Bool := roomAt strip textW textH

theorem stripRoom_values :
    stripRoom 4 = true ∧ stripRoom 5 = false ∧ stripRoom 6 = false ∧ stripRoom 7 = true ∧ stripRoom 8 = true := by
  decide +kernel

theorem strip_fit : firstFit stripRoom fitZooms = 4 := by decide +kernel

/-- **The anti-goal of the spec is broken in this model.** A large province with this name shows at zoom 5 and 6, and at
these zooms it has no room. -/
theorem anti_goal_broken :
    let n : Name := ⟨firstFit stripRoom fitZooms, 50000⟩
    shownTile n 5 ∧ stripRoom 5 = false ∧ shownTile n 6 ∧ stripRoom 6 = false := by
  intro n
  have hn : n = ⟨4, 50000⟩ := by simp only [n, strip_fit]
  rw [hn]
  exact ⟨⟨by decide, by decide⟩, stripRoom_values.2.1, ⟨by decide, by decide⟩, stripRoom_values.2.2.1⟩

/-- **A small province is the same, at its first zoom.** It shows first at zoom 5, a zoom that has no room. -/
theorem small_first_shown_no_room :
    let n : Name := ⟨firstFit stripRoom fitZooms, 30000⟩
    ¬ shownTile n 4 ∧ shownTile n 5 ∧ stripRoom 5 = false := by
  intro n
  have hn : n = ⟨4, 30000⟩ := by simp only [n, strip_fit]
  rw [hn]
  exact ⟨fun h => absurd h.2 (by decide), ⟨by decide, by decide⟩, stripRoom_values.2.1⟩

/-- **(b) is about the test box, not about the box on the map.** At map zoom 4 the size is that of zoom 4, thus the drawn
box is 0.9 of the test box (`size30 4 * 2^4 = 432`, not 480). In the same example it has no room, also at the first zoom
of the name. Thus a larger box is not a safer box. -/
theorem drawn_box_fails_at_first_zoom :
    roomAt strip textW textH 4 = true ∧ size30 4 * 2 ^ 4 = 432 ∧
      hasRoom strip (textW * 432) (textH * 432) = false := by
  decide +kernel

/-! ### When room does stay -/

/-- The land seen from the point of the name is such that a ray that meets it stays on it (the free land and sea are
star-shaped about the point). This is true when the free land round the point is convex with no land behind it. -/
def Star (land : Int → Int → Bool) : Prop :=
  ∀ s S x y : Int, 0 ≤ s → s ≤ S → land (s * x) (s * y) = true → land (S * x) (S * y) = true

theorem length_filter_mono {α : Type} {p q : α → Bool} (h : ∀ x, p x = true → q x = true) :
    ∀ l : List α, (l.filter p).length ≤ (l.filter q).length
  | [] => by simp
  | x :: l => by
    have ih := length_filter_mono h l
    by_cases hp : p x = true
    · rw [List.filter_cons_of_pos hp, List.filter_cons_of_pos (h x hp)]
      simp only [List.length_cons]
      omega
    · rw [List.filter_cons_of_neg hp]
      by_cases hq : q x = true
      · rw [List.filter_cons_of_pos hq]
        simp only [List.length_cons]
        omega
      · rw [List.filter_cons_of_neg hq]
        exact ih

/-- **(c) with the hypothesis.** Each sample point of the smaller box that is on land has its partner in the larger box, the
same sample point, on the same ray, and that is on land too. Thus the count does not grow. `W`, `H` are not negative in the
code; the proof does not need this. -/
theorem star_room_mono {land : Int → Int → Bool} (h : Star land) (W H : Int) :
    ∀ z, z ∈ fitZooms → ∀ z', z' ∈ fitZooms → z ≤ z' → roomAt land W H z = true → roomAt land W H z' = true := by
  intro z hz z' hz' hle hr
  have hem : (emTest z' : Int) ≤ (emTest z : Int) := by
    rcases Nat.lt_or_eq_of_le hle with hlt | he
    · have := box_shrinks z hz z' hz' hlt; omega
    · rw [he]; exact Int.le_refl _
  have hcount : onCount land (W * (emTest z' : Int)) (H * (emTest z' : Int)) ≤
      onCount land (W * (emTest z : Int)) (H * (emTest z : Int)) := by
    apply length_filter_mono
    intro o ho
    have e1 : ∀ E : Int, W * E * o.1 = E * (W * o.1) := fun E => by
      rw [Int.mul_comm W E, Int.mul_assoc]
    have e2 : ∀ E : Int, H * E * o.2 = E * (H * o.2) := fun E => by
      rw [Int.mul_comm H E, Int.mul_assoc]
    rw [e1, e2] at ho ⊢
    exact h _ _ _ _ (by omega) hem ho
  simp only [roomAt, hasRoom, decide_eq_true_eq] at hr ⊢
  omega

/-- A straight border or coast east of the point of the name (a half-plane of other land, at a distance from the point)
obeys the hypothesis. -/
theorem straight_coast_star {c : Int} (hc : 0 < c) : Star (fun x _ => decide (c ≤ x)) := by
  intro s S x y hs hS h
  simp only [decide_eq_true_eq] at h ⊢
  have hx : 0 ≤ x := by
    apply Int.le_of_not_gt
    intro hneg
    have : s * x ≤ 0 := Int.mul_nonpos_of_nonneg_of_nonpos hs (by omega)
    omega
  have := Int.mul_le_mul_of_nonneg_right hS hx
  omega

/-- The strip does not obey the hypothesis, and this is the reason for `room_later_fails`. -/
theorem strip_not_star : ¬ Star strip := by
  intro h
  have := h 1 2 30000 0 (by decide) (by decide) (by decide +kernel)
  revert this
  decide +kernel

/-! ### What is true without a hypothesis, with exact areas

With exact areas (all cells of the box, not 400 points) a smaller box about the same point has no more land cells than a
larger box. So the share can grow at most by the ratio of the two areas. A step has a ratio of 3.1 to 4, thus at
most 15.6 % to 20 % after 5 %. The ratio from zoom 4 to zoom 8 is about 130, so there is then no limit. With 400 points
there is not even this limit, because the two sets of points are different. -/

/-- **The limit on a step.** `small` is a part of `big` in the order of the cells (rows of a sub-box), `big` has room, and
`big` has at most `r` times the cells of `small`. Then at most `r` times 5 % of `small` is on land. -/
theorem nested_share_bound {α : Type} (land : α → Bool) {small big : List α} (hs : small.Sublist big)
    (hroom : 20 * (big.filter land).length ≤ big.length) {r : Nat} (hr : big.length ≤ r * small.length) :
    20 * (small.filter land).length ≤ r * small.length := by
  have := (hs.filter land).length_le
  omega

/-- The ratio of the box areas of each step, as the shares after 5 %, rounded up in tenths of a percent: 15.6, 16.0, 16.4,
20.0 (below in hundredths of a percent). -/
theorem step_ratios :
    [(4, 5), (5, 6), (6, 7), (7, 8)].map (fun (p : Nat × Nat) => (500 * emTest p.1 ^ 2 + emTest p.2 ^ 2 - 1) / emTest p.2 ^ 2) =
      [1558, 1602, 1638, 2000] := by
  decide

/-! ## A repair -/

/-- The first zoom after the last zoom without room: a zoom with room at itself and all later tested zooms. -/
def stableFit (room : Nat → Bool) (zs : List Nat) : Nat :=
  firstFit (fun z => zs.all fun y => decide (y < z) || room y) zs

/-- **Sound.** With this zoom a name has room at each tested zoom from its zoom on: the anti-goal on the test box. -/
theorem stableFit_sound (room : Nat → Bool) {zs : List Nat} (hs : zs.Pairwise (· < ·))
    (hn : stableFit room zs ≠ noFit) : ∀ y, y ∈ zs → stableFit room zs ≤ y → room y = true := by
  intro y hy hle
  unfold stableFit at hn hle
  rcases firstFit_spec (fun z => zs.all fun y => decide (y < z) || room y) zs hs with ⟨h1, _⟩ | ⟨_, h2, _⟩
  · exact absurd h1 hn
  · have := List.all_eq_true.1 h2 y hy
    simp only [Bool.or_eq_true, decide_eq_true_eq] at this
    rcases this with h | h
    · omega
    · exact h

/-- **Least.** A lower tested zoom has a later zoom without room, so no zoom below this one obeys the anti-goal. -/
theorem stableFit_least (room : Nat → Bool) {zs : List Nat} (hs : zs.Pairwise (· < ·)) {z : Nat}
    (hz : z ∈ zs) (hlt : z < stableFit room zs) : ∃ y, y ∈ zs ∧ z ≤ y ∧ room y = false := by
  unfold stableFit at hlt
  have hf : (zs.all fun y => decide (y < z) || room y) = false := by
    rcases firstFit_spec (fun z => zs.all fun y => decide (y < z) || room y) zs hs with ⟨_, h⟩ | ⟨_, _, h⟩
    · exact h z hz
    · exact h z hz hlt
  have : ¬ ∀ y, y ∈ zs → (decide (y < z) || room y) = true := fun h => by
    rw [List.all_eq_true.2 h] at hf
    contradiction
  simp only [Classical.not_forall] at this
  obtain ⟨y, hy, hn⟩ := this
  simp only [Bool.or_eq_true, decide_eq_true_eq, not_or] at hn
  exact ⟨y, hy, by omega, by simpa using hn.2⟩

/-- **The same as the rule of today when room stays.** So the repair changes only the names that break the anti-goal. -/
theorem stableFit_eq_first (room : Nat → Bool) (hup : ∀ z, z ∈ fitZooms → ∀ y, y ∈ fitZooms → z ≤ y → room z = true → room y = true) :
    stableFit room fitZooms = firstFit room fitZooms := by
  have key : ∀ z, z ∈ fitZooms → ((fitZooms.all fun y => decide (y < z) || room y) = true ↔ room z = true) := by
    intro z hz
    constructor
    · intro h
      have := List.all_eq_true.1 h z hz
      simpa using this
    · intro h
      apply List.all_eq_true.2
      intro y hy
      by_cases hl : y < z
      · simp [hl]
      · simp [hup z hz y hy (by omega) h]
  have gen : ∀ zs : List Nat, (∀ z, z ∈ zs → z ∈ fitZooms) →
      firstFit (fun z => fitZooms.all fun y => decide (y < z) || room y) zs = firstFit room zs := by
    intro zs
    induction zs with
    | nil => intro _; rfl
    | cons a r ih =>
      intro hm
      have ha := key a (hm a (List.mem_cons_self ..))
      have ih' := ih (fun z hz => hm z (List.mem_cons_of_mem _ hz))
      simp only [firstFit, ih', ha]
  exact gen fitZooms (fun _ h => h)

/-- In the counterexample the repair gives zoom 7. -/
theorem strip_stable : stableFit stripRoom fitZooms = 7 := by decide +kernel

end Histmap.ProvinceFit
