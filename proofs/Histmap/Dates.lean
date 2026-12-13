import Histmap.Premise

/-!
# The path of a date: from the dump to the screen

Real code: `builder/src/dates.rs`, `builder/src/eras.rs`, `web/src/years.js`, `web/src/filters.js`,
`web/src/timescale.js`.

The file has four parts:

1. **The calendar.** The conversion of a dump year agrees with a separate definition (BCE `n` = `1 − n`). It has no gap
   and no off-by-one at the BCE/CE boundary. `formatYear` gives back the same historical year.
2. **The filter.** A small evaluator of MapLibre expressions, with its runtime errors. An item shows if and only if its
   dates overlap the window. The file shows the limits of this statement with Lean-checked counterexamples.
3. **The slider.** Exact arithmetic on all positions `0..1000`. The file says which round trips hold and which do not.
4. **The eras.** `era_mask` and the filter agree. The file says where they do not agree.

Statements that are false in the real code, each with a counterexample:

* `no_lower_limit_is_false`: "the first handle at its minimum means no lower limit" fails below −1000000.
* `future_item_hidden`, `century21_hidden`: an item of the 21st century has the year 2050. No window shows it.
* `tick_500_bce_is_wrong`: the tick "500 BCE" is at a position whose year is 501 BCE.
* `presets_not_reachable`, `touch_moves_preset`: three limits of the buttons cannot be reached with the slider. A touch
  on one handle moves the year of the other handle.
-/

set_option linter.unusedSectionVars false
set_option linter.deprecated false
set_option linter.unusedSimpArgs false
set_option maxRecDepth 100000

namespace Histmap.Dates

open Histmap.Premise (touches chain chain_cover overlap_iff_touches)

/-! ## 1. The calendar -/

/-- A historical year, in a definition that does not use the code: BCE `n` or CE `n`, with `n ≥ 1`. -/
inductive Hist where
  | bce (n : Nat)
  | ce (n : Nat)
  deriving DecidableEq, Repr

namespace Hist

def valid : Hist → Prop
  | bce n => 1 ≤ n
  | ce n => 1 ≤ n

/-- The stated definition of astronomical numbering. -/
def astro : Hist → Int
  | bce n => 1 - (n : Int)
  | ce n => n

/-- The number that the Wikidata dump writes. It has no year 0. -/
def dump : Hist → Int
  | bce n => -(n : Int)
  | ce n => n

/-- The next year of the calendar, with no arithmetic on signs: 1 BCE comes immediately before 1 CE. -/
def next : Hist → Hist
  | bce 0 => ce 1
  | bce 1 => ce 1
  | bce (n + 2) => bce (n + 1)
  | ce n => ce (n + 1)

end Hist

/-- `to_astronomical` in `dates.rs`. -/
def toAstronomical (h : Int) : Int := if h < 0 then h + 1 else h

/-- **The conversion is correct.** It agrees with the stated definition for each valid year. -/
theorem toAstronomical_dump {x : Hist} (hx : x.valid) : toAstronomical x.dump = x.astro := by
  cases x with
  | bce n =>
    simp only [Hist.valid] at hx
    show toAstronomical (-(n : Int)) = 1 - (n : Int)
    unfold toAstronomical
    split <;> omega
  | ce n =>
    show toAstronomical (n : Int) = (n : Int)
    unfold toAstronomical
    split <;> omega

/-- Two different historical years have two different numbers. -/
theorem astro_injective {x y : Hist} (hx : x.valid) (hy : y.valid) (h : x.astro = y.astro) : x = y := by
  cases x <;> cases y <;> simp only [Hist.valid, Hist.astro] at hx hy h <;> first
    | (congr 1; omega)
    | omega

/-- Each astronomical year is a historical year. -/
def fromAstro (y : Int) : Hist := if y ≤ 0 then .bce (1 - y).toNat else .ce y.toNat

theorem fromAstro_valid (y : Int) : (fromAstro y).valid := by
  unfold fromAstro
  split <;> simp only [Hist.valid] <;> omega

theorem astro_fromAstro (y : Int) : (fromAstro y).astro = y := by
  unfold fromAstro
  split <;> simp only [Hist.astro] <;> omega

/-- **No year is lost and no year is added at the boundary.** The next year of the calendar has the next number. -/
theorem astro_next {x : Hist} (hx : x.valid) : x.next.astro = x.astro + 1 ∧ x.next.valid := by
  match x, hx with
  | .bce 0, h => simp [Hist.valid] at h
  | .bce 1, _ => simp [Hist.next, Hist.astro, Hist.valid]
  | .bce (n + 2), _ =>
    simp only [Hist.next, Hist.astro, Hist.valid]
    omega
  | .ce n, _ =>
    simp only [Hist.next, Hist.astro, Hist.valid]
    omega

/-- The conversion is injective on dump years, because the dump has no year 0. With 0 it is not injective. This is
why `year_of` refuses 0. -/
theorem toAstronomical_injective {a b : Int} (ha : a ≠ 0) (hb : b ≠ 0) (h : toAstronomical a = toAstronomical b) :
    a = b := by
  simp only [toAstronomical] at h
  split at h <;> split at h <;> omega

theorem toAstronomical_zero_collides : toAstronomical 0 = toAstronomical (-1) := by decide

/-! ### The parser -/

/-- `is_ascii_digit`. -/
def isD (c : Char) : Bool := 48 ≤ c.toNat && c.toNat ≤ 57

def dc (d : Nat) : Char := Char.ofNat (48 + d)

def step (acc : Nat) (c : Char) : Nat := acc * 10 + (c.toNat - 48)

/-- The value of a list of digits. -/
def val (ds : List Char) : Nat := ds.foldl step 0

/-- The decimal digits of a number, in a definition that does not use the parser. -/
def digitsOf (n : Nat) : List Char :=
  if _h : n < 10 then [dc n] else digitsOf (n / 10) ++ [dc (n % 10)]
decreasing_by omega

theorem dc_props : ∀ d, d < 10 → (dc d).toNat = 48 + d ∧ isD (dc d) = true := by decide

theorem val_digitsOf (n : Nat) : val (digitsOf n) = n := by
  induction n using Nat.strongRecOn with
  | _ n ih =>
    unfold digitsOf
    split
    · rename_i h
      simp only [val, List.foldl, step]
      have := (dc_props n h).1
      omega
    · rename_i h
      have h1 := ih (n / 10) (by omega)
      have h2 := (dc_props (n % 10) (by omega)).1
      simp only [val, List.foldl_append, List.foldl, step] at h1 ⊢
      rw [h1]
      omega

theorem digitsOf_digits (n : Nat) : ∀ c, c ∈ digitsOf n → isD c = true := by
  induction n using Nat.strongRecOn with
  | _ n ih =>
    intro c hc
    unfold digitsOf at hc
    split at hc
    · rename_i h
      simp only [List.mem_singleton] at hc
      subst hc
      exact (dc_props n h).2
    · rw [List.mem_append] at hc
      rcases hc with hc | hc
      · exact ih (n / 10) (by omega) c hc
      · simp only [List.mem_singleton] at hc
        subst hc
        exact (dc_props _ (by omega)).2

theorem digitsOf_ne (n : Nat) : digitsOf n ≠ [] := by
  unfold digitsOf
  split <;> simp

theorem val_zeros (k : Nat) (ds : List Char) : val (List.replicate k (dc 0) ++ ds) = val ds := by
  induction k with
  | zero => simp
  | succ k ih =>
    have h0 : step 0 (dc 0) = 0 := by decide
    simp only [List.replicate_succ, List.cons_append, val, List.foldl_cons, h0] at ih ⊢
    exact ih

def splitDash : List Char → Option (List Char × List Char)
  | [] => none
  | c :: r =>
    if c = '-' then some ([], r) else (splitDash r).map fun q => (c :: q.1, q.2)

theorem splitDash_append (ds rest : List Char) (h : ∀ c, c ∈ ds → isD c = true) :
    splitDash (ds ++ '-' :: rest) = some (ds, rest) := by
  induction ds with
  | nil => simp [splitDash]
  | cons c r ih =>
    have hc : c ≠ '-' := by
      intro e
      have := h c (List.mem_cons_self ..)
      rw [e] at this
      exact absurd this (by decide)
    simp [splitDash, hc, ih (fun x hx => h x (List.mem_cons_of_mem _ hx))]

def i64max : Nat := 9223372036854775807

def parseBody (sg : Int) (r : List Char) : Option Int :=
  match splitDash r with
  | none => none
  | some (ds, _) =>
    if ds.isEmpty || !ds.all isD then none
    else if val ds ≤ i64max then some (sg * (val ds : Int)) else none

/-- `parse_hist_year` in `dates.rs`: the regular expression `^([+-]\d+)-`. -/
def parseHist : List Char → Option Int
  | [] => none
  | c :: r => if c = '+' then parseBody 1 r else if c = '-' then parseBody (-1) r else none

/-- A dump string for a year, with any number of leading zeros and any text after the year. -/
def render (neg : Bool) (pad n : Nat) (rest : List Char) : List Char :=
  (if neg then '-' else '+') :: ((List.replicate pad (dc 0) ++ digitsOf n) ++ '-' :: rest)

/-- **The parser reads back each dump string.** The padding and the month and day have no effect. -/
theorem parse_render (neg : Bool) (pad n : Nat) (rest : List Char) (hn : n ≤ i64max) :
    parseHist (render neg pad n rest) = some ((if neg then -1 else 1) * (n : Int)) := by
  have hd : ∀ c, c ∈ List.replicate pad (dc 0) ++ digitsOf n → isD c = true := by
    intro c hc
    rw [List.mem_append] at hc
    rcases hc with hc | hc
    · rw [List.eq_of_mem_replicate hc]
      exact (dc_props 0 (by decide)).2
    · exact digitsOf_digits n c hc
  have hval : val (List.replicate pad (dc 0) ++ digitsOf n) = n := by rw [val_zeros, val_digitsOf]
  have hne : (List.replicate pad (dc 0) ++ digitsOf n).isEmpty = false := by
    have := digitsOf_ne n
    cases hq : digitsOf n with
    | nil => exact absurd hq this
    | cons a b => simp
  have hall : (List.replicate pad (dc 0) ++ digitsOf n).all isD = true := List.all_eq_true.2 hd
  have hbody : ∀ sg, parseBody sg ((List.replicate pad (dc 0) ++ digitsOf n) ++ '-' :: rest) = some (sg * (n : Int)) := by
    intro sg
    simp only [parseBody, splitDash_append _ _ hd, hne, hall, hval, hn]
    simp
  cases neg with
  | false => simpa [render, parseHist] using hbody 1
  | true => simpa [render, parseHist] using hbody (-1)

/-! ### Precision and the middle year -/

/-- The result of `year_of`. -/
inductive YearOf where
  | year (y : Int)
  | tooCoarse
  | bad
  deriving DecidableEq, Repr

def i32min : Int := -2147483648
def i32max : Int := 2147483647

/-- The middle year rule of spec 3.5 on `a = |h|`. -/
def middle (p a : Nat) : Nat :=
  match p with
  | 8 => a / 10 * 10 + 5
  | 7 => (a - 1) / 100 * 100 + 50
  | 6 => (a - 1) / 1000 * 1000 + 500
  | _ => a

/-- The second half of `year_of`, after the parse. -/
def yearOfH (p : Nat) (h : Int) : YearOf :=
  if h = 0 then .bad
  else
    let m : Int := middle p h.natAbs
    let y := toAstronomical (if h < 0 then -m else m)
    if i32min ≤ y ∧ y ≤ i32max then .year y else .bad

/-- `year_of` in `dates.rs`. The order of the tests is the order in the code. -/
def yearOf (p : Nat) (t : List Char) : YearOf :=
  if 14 < p then .bad
  else if p < 6 then .tooCoarse
  else match parseHist t with
    | none => .bad
    | some h => yearOfH p h

theorem middle_fine {p : Nat} (a : Nat) (h6 : p ≠ 6) (h7 : p ≠ 7) (h8 : p ≠ 8) : middle p a = a := by
  unfold middle
  split <;> simp_all

/-- **The decade rule.** `m` is in the same decade as `a`, also in the first decade, which has only the years 1..9.
It is the upper one of the two middle years of a decade of ten years. -/
theorem middle_decade (a : Nat) (ha : 1 ≤ a) :
    let k := a / 10
    let lo := max 1 (k * 10)
    let hi := k * 10 + 9
    let m := middle 8 a
    (lo ≤ a ∧ a ≤ hi) ∧ (lo ≤ m ∧ m ≤ hi) ∧ lo + hi ≤ 2 * m ∧ 2 * m ≤ lo + hi + 1 := by
  simp only [middle]
  omega

/-- **The century rule.** Century `k + 1` is `100k + 1 .. 100k + 100`. So `+1800` is in the 18th century. -/
theorem middle_century (a : Nat) (ha : 1 ≤ a) :
    let lo := (a - 1) / 100 * 100 + 1
    let hi := lo + 99
    let m := middle 7 a
    (lo ≤ a ∧ a ≤ hi) ∧ (lo ≤ m ∧ m ≤ hi) ∧ 2 * m + 1 = lo + hi := by
  simp only [middle]
  omega

/-- **The millennium rule.** -/
theorem middle_millennium (a : Nat) (ha : 1 ≤ a) :
    let lo := (a - 1) / 1000 * 1000 + 1
    let hi := lo + 999
    let m := middle 6 a
    (lo ≤ a ∧ a ≤ hi) ∧ (lo ≤ m ∧ m ≤ hi) ∧ 2 * m + 1 = lo + hi := by
  simp only [middle]
  omega

/-- The middle year is never 0, so the sign of the year stays and the result does not jump over the boundary. -/
theorem middle_pos (p : Nat) {a : Nat} (ha : 1 ≤ a) : 1 ≤ middle p a := by
  unfold middle
  split <;> omega

/-- The rule adds at most 999 years. So it has no overflow in `i64` below `i64max − 999`. -/
theorem middle_le (p a : Nat) : middle p a ≤ a + 999 := by
  unfold middle
  split <;> omega

/-- **BUG. The rule overflows `i64` at the top of the range that the parser accepts.** `year_of` panics in a debug build.
In a release build the value wraps and is then out of `i32`, so the result is `Bad`, as in this model. -/
theorem middle_overflows_i64 :
    9223372036854775807 ≤ i64max ∧ i64max < middle 7 9223372036854775807 ∧ middle 7 9223372036854775801 = 9223372036854775850 := by
  decide +kernel

/-- The middle of a middle is the same year. -/
theorem middle_idem (p : Nat) {a : Nat} (ha : 1 ≤ a) : middle p (middle p a) = middle p a := by
  unfold middle
  split <;> simp only <;> omega

/-- **Year precision and finer, end to end.** A dump string of a valid year gives the stated astronomical year. -/
theorem yearOf_fine {x : Hist} (hx : x.valid) {p : Nat} (h9 : 9 ≤ p) (h14 : p ≤ 14) (pad : Nat) (rest : List Char)
    (hr : i32min ≤ x.astro ∧ x.astro ≤ i32max) (hn : x.dump.natAbs ≤ i64max) :
    yearOf p (render (decide (x.dump < 0)) pad x.dump.natAbs rest) = .year x.astro := by
  have hp : parseHist (render (decide (x.dump < 0)) pad x.dump.natAbs rest) = some x.dump := by
    rw [parse_render _ _ _ _ hn]
    congr 1
    by_cases h : x.dump < 0
    · simp only [h, decide_true, if_true]
      omega
    · simp only [h, decide_false, Bool.false_eq_true, if_false]
      omega
  have hconv := toAstronomical_dump hx
  have hne : x.dump ≠ 0 := by
    cases x <;> simp only [Hist.valid, Hist.dump] at hx ⊢ <;> omega
  have hm : ((middle p x.dump.natAbs : Nat) : Int) = (x.dump.natAbs : Int) :=
    congrArg _ (middle_fine _ (by omega) (by omega) (by omega))
  have hsign : (if x.dump < 0 then -((middle p x.dump.natAbs : Nat) : Int) else ((middle p x.dump.natAbs : Nat) : Int))
      = x.dump := by
    rw [hm]
    split <;> omega
  unfold yearOf
  rw [if_neg (by omega), if_neg (by omega), hp]
  simp only [yearOfH, hne, if_false, hsign, hconv, hr, and_self, if_true]

/-- **The middle year rule of a BCE year.** The rule works on the BCE number and then converts it: the result is the
stated year "BCE m". -/
theorem yearOfH_bce {n p : Nat} (hn : 1 ≤ n) (hr : i32min ≤ (Hist.bce (middle p n)).astro) :
    yearOfH p (Hist.bce n).dump = .year (Hist.bce (middle p n)).astro := by
  have hm := middle_pos p hn
  have hu : (Hist.bce (middle p n)).astro ≤ i32max := by
    simp only [Hist.astro, i32max]
    omega
  have hna : (-(n : Int)).natAbs = n := by omega
  have h0 : ¬ (-(n : Int) = 0) := by omega
  have h1 : -(n : Int) < 0 := by omega
  have hc := toAstronomical_dump (x := .bce (middle p n)) hm
  simp only [Hist.dump] at hc
  simp only [yearOfH, Hist.dump, hna, h0, h1, ↓reduceIte]
  rw [hc, if_pos ⟨hr, hu⟩]

/-- **The middle year rule of a CE year.** -/
theorem yearOfH_ce {n p : Nat} (hn : 1 ≤ n) (hr : (Hist.ce (middle p n)).astro ≤ i32max) :
    yearOfH p (Hist.ce n).dump = .year (Hist.ce (middle p n)).astro := by
  have hm := middle_pos p hn
  have hl : i32min ≤ (Hist.ce (middle p n)).astro := by
    simp only [Hist.astro, i32min]
    omega
  have hna : ((n : Int)).natAbs = n := by omega
  have h0 : ¬ ((n : Int) = 0) := by omega
  have h1 : ¬ ((n : Int) < 0) := by omega
  have hc := toAstronomical_dump (x := .ce (middle p n)) hm
  simp only [Hist.dump] at hc
  simp only [yearOfH, Hist.dump, hna, h0, h1, ↓reduceIte]
  rw [hc, if_pos ⟨hl, hr⟩]

/-- **Year precision and finer: injective.** Two dump years that give the same year are the same year. -/
theorem yearOfH_injective {p : Nat} (h6 : p ≠ 6) (h7 : p ≠ 7) (h8 : p ≠ 8) {a b y : Int}
    (ha : yearOfH p a = .year y) (hb : yearOfH p b = .year y) : a = b := by
  have key : ∀ h, yearOfH p h = .year y → h ≠ 0 ∧ toAstronomical h = y := by
    intro h hy
    unfold yearOfH at hy
    split at hy
    · cases hy
    · rename_i h0
      have e : (if h < 0 then -((h.natAbs : Nat) : Int) else ((h.natAbs : Nat) : Int)) = h := by
        split <;> omega
      simp only [middle_fine _ h6 h7 h8, e] at hy
      split at hy
      · injection hy with hy
        exact ⟨h0, hy⟩
      · cases hy
  obtain ⟨a0, ay⟩ := key a ha
  obtain ⟨b0, by'⟩ := key b hb
  exact toAstronomical_injective a0 b0 (ay.trans by'.symm)

/-- **A coarse precision is many to one, as it must be.** The narrowing of the injective statement is thus necessary. -/
theorem coarse_not_injective :
    yearOfH 8 1990 = yearOfH 8 1999 ∧ yearOfH 7 1801 = yearOfH 7 1900 ∧ yearOfH 6 1001 = yearOfH 6 2000 := by decide +kernel

/-- The examples of the spec, the boundary, and the limits of `i32`. -/
theorem spec_examples :
    yearOfH 9 (-490) = .year (-489) ∧ yearOfH 9 (-1) = .year 0 ∧ yearOfH 9 1 = .year 1 ∧ yearOfH 9 0 = .bad ∧
    yearOfH 7 1801 = .year 1850 ∧ yearOfH 7 1800 = .year 1750 ∧ yearOfH 7 (-450) = .year (-449) ∧
    yearOfH 8 1995 = .year 1995 ∧ yearOfH 8 (-455) = .year (-454) ∧ yearOfH 6 2000 = .year 1500 ∧
    yearOfH 7 (-1) = .year (-49) ∧ yearOfH 8 (-1) = .year (-4) ∧ yearOfH 8 1 = .year 5 ∧
    yearOfH 9 (-2147483649) = .year (-2147483648) ∧ yearOfH 9 (-2147483650) = .bad ∧
    yearOfH 9 2147483647 = .year 2147483647 ∧ yearOfH 9 2147483648 = .bad := by decide +kernel

/-- The refusals of the parser, and the order of the tests in `year_of`. -/
theorem parser_refusals :
    parseHist ['1', '8', '5', '0', '-', '0'] = none ∧ parseHist ['+', '-', '0', '1'] = none ∧ parseHist [] = none ∧
    parseHist ['+', '1', '2'] = none ∧ parseHist ['+', '1', 'a', '-'] = none ∧
    yearOf 15 (render false 0 1850 []) = .bad ∧ yearOf 5 ['a', 'b', 'c'] = .tooCoarse ∧ yearOf 9 ['a', 'b', 'c'] = .bad := by
  decide +kernel

/-! ### `resolve` -/

/-- `first_year`: index and year of the first usable value, and the count of bad values. -/
def firstYear : Nat → List (Option YearOf) → Nat → Option (Nat × Int) × Nat
  | _, [], b => (none, b)
  | i, none :: r, b => firstYear (i + 1) r b
  | i, some (.year y) :: _, b => (some (i, y), b)
  | i, some .bad :: r, b => firstYear (i + 1) r (b + 1)
  | i, some .tooCoarse :: r, b => firstYear (i + 1) r b

structure Resolved where
  start : Option Int
  stop : Option Int
  bad : Nat
  deriving DecidableEq, Repr

/-- `resolve` in `dates.rs`. `st` holds P585, P571, P580, P1619. `en` holds P582, P576. -/
def resolve (st en : List (Option YearOf)) : Resolved :=
  let (s, b1) := firstYear 0 st 0
  let (e, b2) := firstYear 0 en b1
  match s with
  | none => ⟨none, none, b2⟩
  | some (src, sv) =>
    let e' := match e with
      | some (_, ev) => some ev
      | none => if src = 0 then some sv else none
    match e' with
    | some ev => if ev < sv then ⟨some sv, some sv, b2 + 1⟩ else ⟨some sv, some ev, b2⟩
    | none => ⟨some sv, none, b2⟩

/-- **The builder never writes an end before a start.** So `min` and `max` in `era_mask` have no effect on real data. -/
theorem resolve_ordered (st en : List (Option YearOf)) {s e : Int} (hs : (resolve st en).start = some s)
    (he : (resolve st en).stop = some e) : s ≤ e := by
  rcases h1 : firstYear 0 st 0 with ⟨s0, b1⟩
  rcases h2 : firstYear 0 en b1 with ⟨e0, b2⟩
  simp only [resolve, h1, h2] at hs he
  cases s0 with
  | none => simp at hs
  | some q =>
    obtain ⟨src, sv⟩ := q
    cases e0 with
    | some r =>
      obtain ⟨_, ev⟩ := r
      by_cases hlt : ev < sv
      · simp [hlt] at hs he
        omega
      · simp [hlt] at hs he
        omega
    | none =>
      by_cases h0 : src = 0
      · simp [h0] at hs he
        omega
      · simp [h0] at he

/-- An end year without a start year is ignored (spec 3.5). -/
theorem resolve_end_needs_start (st en : List (Option YearOf)) (hs : (resolve st en).start = none) :
    (resolve st en).stop = none := by
  rcases h1 : firstYear 0 st 0 with ⟨s0, b1⟩
  rcases h2 : firstYear 0 en b1 with ⟨e0, b2⟩
  simp only [resolve, h1, h2] at hs ⊢
  cases s0 with
  | none => rfl
  | some q =>
    obtain ⟨src, sv⟩ := q
    cases e0 with
    | some r =>
      obtain ⟨_, ev⟩ := r
      by_cases hlt : ev < sv <;> simp [hlt] at hs
    | none =>
      by_cases h0 : src = 0 <;> simp [h0] at hs

/-! ### `formatYear` -/

/-- The three forms of a label. -/
inductive Label where
  | bce (n : Nat)
  | ce (n : Nat)
  | plain (n : Nat)
  deriving DecidableEq, Repr

/-- `formatYear` in `years.js`. -/
def formatYear (y : Int) : Label :=
  if y ≤ 0 then .bce (1 - y).toNat else if y < 1000 then .ce y.toNat else .plain y.toNat

/-- The text of a label. -/
def Label.text : Label → String
  | .bce n => s!"{n} BCE"
  | .ce n => s!"{n} CE"
  | .plain n => s!"{n}"

/-- How a reader understands a label: a number with no mark is a CE year. -/
def Label.read : Label → Hist
  | .bce n => .bce n
  | .ce n => .ce n
  | .plain n => .ce n

/-- **`formatYear` is the inverse.** The year that a person reads has the number `y`, and it is a valid year. -/
theorem read_formatYear (y : Int) : (formatYear y).read.astro = y ∧ (formatYear y).read.valid := by
  unfold formatYear
  split
  · simp only [Label.read, Hist.astro, Hist.valid]
    omega
  · split <;> simp only [Label.read, Hist.astro, Hist.valid] <;> omega

/-- `formatYear` shows the stated historical year: `fromAstro` and the label agree. -/
theorem formatYear_hist (y : Int) : (formatYear y).read = fromAstro y :=
  astro_injective (read_formatYear y).2 (fromAstro_valid y) ((read_formatYear y).1.trans (astro_fromAstro y).symm)

/-- Two different years have two different labels. -/
theorem formatYear_injective {a b : Int} (h : formatYear a = formatYear b) : a = b := by
  have := (read_formatYear a).1
  rw [h, (read_formatYear b).1] at this
  exact this.symm

/-- The dump, the model of the builder and the label: `-0490` shows as "490 BCE". The labels of the boundary. -/
theorem labels_at_boundary :
    formatYear (-489) = .bce 490 ∧ formatYear 0 = .bce 1 ∧ formatYear 1 = .ce 1 ∧ formatYear 999 = .ce 999 ∧
    formatYear 1000 = .plain 1000 ∧ formatYear (-2999) = .bce 3000 := by decide

/-! ## 2. The filter

A model of the evaluation in `@maplibre/maplibre-gl-style-spec` 26.4.4, `expression/definitions/comparison.ts` and
`index.ts`:

* `get` on an absent property gives `null`.
* `<=` and `>=` on an untyped argument throw an error if the two sides are not both numbers (or both strings).
* `==` never throws. `null == 1` is false.
* `all` and `any` stop at the first argument that decides the result. Thus a guard protects the arguments after it.
* An error goes through all levels. `StyleExpression.evaluate` catches it, gives the default value and writes a warning.
  The feature then does not show.

In this model a string on the left side of an order comparison is an error, because the right side of each comparison
of `timeFilter` is a number literal. -/

inductive Key where
  | s | e | u
  deriving DecidableEq, Repr

inductive Val where
  | null
  | num (n : Int)
  | bool (b : Bool)
  | str
  deriving DecidableEq, Repr

abbrev Props := Key → Option Val

inductive Expr where
  | lit (v : Val)
  | has (k : Key)
  | get (k : Key)
  | eq (a b : Expr)
  | le (a b : Expr)
  | ge (a b : Expr)
  | not (a : Expr)
  | all (l : List Expr)
  | any (l : List Expr)

/-- `none` is a runtime error. -/
def cmp (f : Int → Int → Bool) : Val → Val → Option Val
  | .num a, .num b => some (.bool (f a b))
  | _, _ => none

mutual
  def eval (p : Props) : Expr → Option Val
    | .lit v => some v
    | .has k => some (.bool (p k).isSome)
    | .get k => some ((p k).getD .null)
    | .eq a b => match eval p a, eval p b with
      | some x, some y => some (.bool (decide (x = y)))
      | _, _ => none
    | .le a b => match eval p a, eval p b with
      | some x, some y => cmp (fun m n => decide (m ≤ n)) x y
      | _, _ => none
    | .ge a b => match eval p a, eval p b with
      | some x, some y => cmp (fun m n => decide (m ≥ n)) x y
      | _, _ => none
    | .not a => match eval p a with
      | some (.bool b) => some (.bool !b)
      | _ => none
    | .all l => (evalAll p l).map .bool
    | .any l => (evalAny p l).map .bool

  def evalAll (p : Props) : List Expr → Option Bool
    | [] => some true
    | x :: r => match eval p x with
      | some (.bool true) => evalAll p r
      | some (.bool false) => some false
      | _ => none

  def evalAny (p : Props) : List Expr → Option Bool
    | [] => some false
    | x :: r => match eval p x with
      | some (.bool true) => some true
      | some (.bool false) => evalAny p r
      | _ => none
end

def MIN_YEAR : Int := -2999
def NO_LOWER_LIMIT : Int := -1000000

def lower (f : Int) : Int := if f ≤ MIN_YEAR then NO_LOWER_LIMIT else f

/-- `timeFilter` in `filters.js`, term by term. -/
def timeFilter (f t : Int) (undated : Bool) : Expr :=
  .any [
    .all [.lit (.bool undated), .eq (.get .u) (.lit (.num 1))],
    .all [.has .s, .le (.get .s) (.lit (.num t)),
      .any [.not (.has .e), .ge (.get .e) (.lit (.num (lower f)))]]]

/-- An item as the builder holds it. -/
structure Item where
  start : Option Int
  stop : Option Int

/-- The properties that `tiles.rs` writes: `s`, `e` only with `s`, `u = 1` only without `s`. -/
def Item.props (i : Item) : Props
  | .s => i.start.map .num
  | .e => match i.start with
    | some _ => i.stop.map .num
    | none => none
  | .u => match i.start with
    | some _ => none
    | none => some (.num 1)

/-- The feature shows. An error does not show it. -/
def shows (p : Props) (x : Expr) : Prop := eval p x = some (.bool true)

theorem eval_undated (e : Option Int) (f t : Int) (u : Bool) :
    eval (Item.props ⟨none, e⟩) (timeFilter f t u) = some (.bool u) := by
  cases u <;> simp [timeFilter, eval, evalAll, evalAny, Item.props]

theorem eval_open (s f t : Int) (u : Bool) :
    eval (Item.props ⟨some s, none⟩) (timeFilter f t u) = some (.bool (decide (s ≤ t))) := by
  by_cases h : s ≤ t <;> cases u <;> simp [timeFilter, eval, evalAll, evalAny, Item.props, cmp, h]

theorem eval_closed (s e f t : Int) (u : Bool) :
    eval (Item.props ⟨some s, some e⟩) (timeFilter f t u) =
      some (.bool (decide (s ≤ t) && decide (lower f ≤ e))) := by
  by_cases h : s ≤ t <;> by_cases h2 : lower f ≤ e <;> cases u <;>
    simp [timeFilter, eval, evalAll, evalAny, Item.props, cmp, h, h2, ge_iff_le]

/-- **The filter has no runtime error.** This holds for each set of properties in which `s` and `e` are absent or are
numbers. It also holds for the sets that the builder does not write, such as `e` without `s`. `u` can be anything. -/
theorem timeFilter_no_error (p : Props) (f t : Int) (u : Bool)
    (hs : p .s = none ∨ ∃ n, p .s = some (.num n)) (he : p .e = none ∨ ∃ n, p .e = some (.num n)) :
    ∃ b, eval p (timeFilter f t u) = some (.bool b) := by
  by_cases hu : (p .u).getD .null = .num 1 <;>
  rcases hs with hs | ⟨a, hs⟩ <;> rcases he with he | ⟨b, he⟩ <;> cases u
  all_goals first
    | simp [timeFilter, eval, evalAll, evalAny, hs, he, cmp, hu]; done
    | (rename_i a'
       by_cases h1 : a' ≤ t <;> simp [timeFilter, eval, evalAll, evalAny, hs, he, cmp, hu, h1]; done)
    | (by_cases h1 : a ≤ t <;> simp [timeFilter, eval, evalAll, evalAny, hs, he, cmp, hu, h1]; done)
    | (by_cases h1 : a ≤ t <;> by_cases h2 : lower f ≤ b <;> simp [timeFilter, eval, evalAll, evalAny, hs, he, cmp, hu, h1, h2]; done)

/-- **The `has` guard of `s` is necessary.** Without it the comparison on an absent `s` is an error. -/
theorem unguarded_s_errors :
    eval (Item.props ⟨none, none⟩) (.all [.le (.get .s) (.lit (.num 1600))]) = none := by
  simp [eval, evalAll, Item.props, cmp]

/-- **The `has` guard of `e` is necessary.** Without it an open item, which must show, has an error and disappears. -/
theorem unguarded_e_errors :
    eval (Item.props ⟨some 1200, none⟩)
        (.all [.has .s, .le (.get .s) (.lit (.num 1600)), .ge (.get .e) (.lit (.num 1500))]) = none ∧
      shows (Item.props ⟨some 1200, none⟩) (timeFilter 1500 1600 false) := by
  constructor
  · simp [eval, evalAll, Item.props, cmp]
  · simp [shows, eval_open]

/-- The set of years of an item, in a definition that does not use the filter. An open item has no end. -/
def Item.covers (i : Item) (y : Int) : Prop :=
  match i with
  | ⟨some s, some e⟩ => s ≤ y ∧ y ≤ e
  | ⟨some s, none⟩ => s ≤ y
  | ⟨none, _⟩ => False

/-- The item and the window have a common year. -/
def Overlaps (i : Item) (f t : Int) : Prop := ∃ y, f ≤ y ∧ y ≤ t ∧ i.covers y

/-- **The main theorem of the filter.** An undated item shows if and only if the flag is on. A dated item with `s ≤ e`
or with no end shows if and only if it has a common year with the window `[lower f, t]`. -/
theorem shows_iff_overlap (i : Item) (f t : Int) (u : Bool) (hw : lower f ≤ t)
    (ho : ∀ s e, i.start = some s → i.stop = some e → s ≤ e) :
    shows i.props (timeFilter f t u) ↔ (i.start = none ∧ u = true) ∨ Overlaps i (lower f) t := by
  obtain ⟨s, e⟩ := i
  cases s with
  | none =>
    simp only [shows, eval_undated, Overlaps, Item.covers]
    simp
  | some s =>
    cases e with
    | none =>
      simp only [shows, eval_open, Overlaps, Item.covers]
      simp only [Option.some.injEq, Val.bool.injEq, decide_eq_true_eq, reduceCtorEq, false_and, false_or]
      constructor
      · intro h
        exact ⟨max s (lower f), by omega, by omega, by omega⟩
      · rintro ⟨y, _, _, _⟩
        omega
    | some e =>
      have := ho s e rfl rfl
      simp only [shows, eval_closed, Overlaps, Item.covers]
      simp only [Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq, reduceCtorEq, false_and,
        false_or]
      constructor
      · intro h
        exact ⟨max s (lower f), by omega, by omega, by omega, by omega⟩
      · rintro ⟨y, _, _, _, _⟩
        omega

/-- The windows of the site have `MIN_YEAR ≤ t`, so `lower f ≤ t` is true for them. -/
theorem lower_le {f t : Int} (hft : f ≤ t) (ht : MIN_YEAR ≤ t) : lower f ≤ t := by
  unfold lower
  split <;> simp only [MIN_YEAR, NO_LOWER_LIMIT] at * <;> omega

/-- **`from` at the minimum removes the lower limit, for each item that ends at −1000000 or later.** This is a narrowed
statement; `no_lower_limit_is_false` shows that the full statement is false. -/
theorem no_lower_limit {i : Item} {f t : Int} (u : Bool) (hf : f ≤ MIN_YEAR) (ht : MIN_YEAR ≤ t)
    (ho : ∀ s e, i.start = some s → i.stop = some e → s ≤ e)
    (hb : ∀ e, i.stop = some e → NO_LOWER_LIMIT ≤ e) :
    shows i.props (timeFilter f t u) ↔ (i.start = none ∧ u = true) ∨ ∃ y, y ≤ t ∧ i.covers y := by
  have hl : lower f = NO_LOWER_LIMIT := by simp [lower, hf]
  rw [shows_iff_overlap i f t u (by simp only [hl, NO_LOWER_LIMIT, MIN_YEAR] at *; omega) ho, hl]
  apply or_congr Iff.rfl
  simp only [Overlaps]
  constructor
  · rintro ⟨y, _, h2, h3⟩
    exact ⟨y, h2, h3⟩
  · rintro ⟨y, h2, h3⟩
    obtain ⟨s, e⟩ := i
    cases s with
    | none => simp [Item.covers] at h3
    | some s =>
      cases e with
      | none =>
        simp only [Item.covers] at h3
        simp only [NO_LOWER_LIMIT, MIN_YEAR] at *
        exact ⟨max s NO_LOWER_LIMIT, by simp only [NO_LOWER_LIMIT]; omega, by simp only [NO_LOWER_LIMIT]; omega,
          by simp only [Item.covers, NO_LOWER_LIMIT]; omega⟩
      | some e =>
        have h4 := ho s e rfl rfl
        have h5 := hb e rfl
        simp only [Item.covers] at h3
        simp only [NO_LOWER_LIMIT, MIN_YEAR] at *
        exact ⟨max s NO_LOWER_LIMIT, by simp only [NO_LOWER_LIMIT]; omega, by simp only [NO_LOWER_LIMIT]; omega,
          by simp only [Item.covers, NO_LOWER_LIMIT]; omega⟩

/-- **BUG. "No lower limit" is false below −1000000.** With the button "All", an item of the year −1000001 does not show.
The builder accepts this year: each year in `i32` is valid. -/
theorem no_lower_limit_is_false :
    let i : Item := ⟨some (-1000001), some (-1000001)⟩
    (∃ y, y ≤ 2026 ∧ i.covers y) ∧ ¬ shows i.props (timeFilter MIN_YEAR 2026 true) := by
  refine ⟨⟨-1000001, by decide, by simp [Item.covers]⟩, ?_⟩
  simp [shows, eval_closed, lower, MIN_YEAR, NO_LOWER_LIMIT]

/-- `normalizeRange` in `timescale.js`. -/
def normalize (a b : Int) : Int × Int := if a ≤ b then (a, b) else (b, a)

theorem normalize_ordered (a b : Int) : (normalize a b).1 ≤ (normalize a b).2 := by
  simp only [normalize]
  split <;> simp only <;> omega

/-- It does not matter which handle is on which side. -/
theorem normalize_symm (a b : Int) : normalize a b = normalize b a := by
  simp only [normalize]
  split <;> split <;> simp only [Prod.mk.injEq] <;> omega

/-- **Crossed handles.** The window is the same with the handles in the other order. So the filter is the same. -/
theorem crossed_same_filter (a b : Int) (u : Bool) (p : Props) :
    eval p (timeFilter (normalize a b).1 (normalize a b).2 u) =
      eval p (timeFilter (normalize b a).1 (normalize b a).2 u) := by
  rw [normalize_symm]

/-- **`normalizeRange` is necessary.** `timeFilter` with `from > to` does not give the window between the handles: it
hides a point between the two handles. All paths of the site give `from ≤ to`: see
`ui.js` line 68, `parseHash` (`from <= to`) and `presets_ordered`. -/
theorem crossed_raw_is_wrong :
    let point : Item := ⟨some 1550, some 1550⟩
    shows point.props (timeFilter 1500 1600 false) ∧ ¬ shows point.props (timeFilter 1600 1500 false) := by
  simp [shows, eval_closed, lower, MIN_YEAR]

/-- **An item with `e < s`.** It has no year, so `Overlaps` is false for each window. The filter still shows it if the
window holds all of `[e, s]`. So the "if and only if" is false without `s ≤ e`. `resolve_ordered` says that the builder
does not make such an item. This is an exact statement of the filter on these items. -/
theorem reversed_item (s e f t : Int) (u : Bool) (h : e < s) :
    (shows (Item.props ⟨some s, some e⟩) (timeFilter f t u) ↔ lower f ≤ e ∧ s ≤ t) ∧
      ¬ Overlaps ⟨some s, some e⟩ (lower f) t := by
  constructor
  · simp only [shows, eval_closed, Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq]
    constructor <;> (rintro ⟨_, _⟩; constructor <;> assumption)
  · rintro ⟨y, _, _, h3⟩
    simp only [Item.covers] at h3
    omega

/-! ## 3. The slider

`Math.round(x)` is `floor(x + 1/2)`, also for a negative `x`. `roundDiv n d` is this for `x = n / d`, with `d > 0`. The
code computes in `f64`. The distance of an exact value from a tie is 0 or at least `1 / (2 × 2499)`, far above the error
of `f64` at this size, so the two results are the same. `web/test/unit/lean-dates.test.js` checks all positions and all
years on the real code. -/

def roundDiv (n d : Int) : Int := (2 * n + d) / (2 * d)

/-- The loop of `yearAt` and of `posOf`. `posOf` is the same loop on the anchors with the two sides changed. -/
def interp : (Int × Int) → List (Int × Int) → Int → Int
  | prev, [], _ => prev.2
  | (x0, y0), (x1, y1) :: r, x =>
    if x ≤ x1 then roundDiv (y0 * (x1 - x0) + (y1 - y0) * (x - x0)) (x1 - x0) else interp (x1, y1) r x

def anchors (c : Int) : List (Int × Int) :=
  [(150, -500), (300, 500), (450, 1000), (600, 1500), (750, 1800), (850, 1900), (1000, c)]

/-- `yearAt` in `timescale.js`, for a whole position (the slider has `step="1"`). -/
def yearAt (c p : Int) : Int := interp (0, MIN_YEAR) (anchors c) (min 1000 (max 0 p))

/-- `posOf` in `timescale.js`. -/
def posOf (c y : Int) : Int :=
  interp (MIN_YEAR, 0) ((anchors c).map fun q => (q.2, q.1)) (min c (max MIN_YEAR y))

/-- All positions of the slider. -/
def positions : List Nat := List.range 1001

/-- All years of the slider today. -/
def sliderYears : List Int := (List.range 5026).map fun (i : Nat) => (i : Int) + MIN_YEAR

theorem mem_sliderYears {y : Int} (h1 : MIN_YEAR ≤ y) (h2 : y ≤ 2026) : y ∈ sliderYears := by
  simp only [MIN_YEAR] at h1
  simp only [sliderYears, List.mem_map, List.mem_range, MIN_YEAR]
  exact ⟨(y + 2999).toNat, by omega, by omega⟩

theorem mem_positions {p : Nat} (h : p ≤ 1000) : p ∈ positions := by
  simp only [positions, List.mem_range]
  omega

theorem yearAt_table : positions.all (fun p => decide (MIN_YEAR ≤ yearAt 2026 p ∧ yearAt 2026 p ≤ 2026)) = true := by
  decide +kernel

/-- Each position has a year on the scale. -/
theorem yearAt_range {p : Nat} (h : p ≤ 1000) : MIN_YEAR ≤ yearAt 2026 p ∧ yearAt 2026 p ≤ 2026 := by
  have := List.all_eq_true.1 yearAt_table p (mem_positions h)
  simpa using this

theorem yearAt_mono_table :
    (List.range 1000).all (fun (p : Nat) => decide (yearAt 2026 p ≤ yearAt 2026 ((p + 1 : Nat) : Int))) = true := by decide +kernel

/-- **`yearAt` is monotonic.** So handles that do not cross by position do not cross by year. -/
theorem yearAt_mono {p q : Nat} (hpq : p ≤ q) (hq : q ≤ 1000) : yearAt 2026 p ≤ yearAt 2026 q := by
  obtain ⟨d, rfl⟩ := Nat.exists_eq_add_of_le hpq
  induction d with
  | zero => exact Int.le_refl _
  | succ d ih =>
    have h1 := ih (by omega) (by omega)
    have h2 := List.all_eq_true.1 yearAt_mono_table (p + d) (List.mem_range.2 (by omega))
    have h3 : yearAt 2026 ((p + d : Nat) : Int) ≤ yearAt 2026 ((p + d + 1 : Nat) : Int) := by simpa using h2
    exact Int.le_trans h1 h3

/-- `yearAt` agrees with the value of an anchor, and the only position of the first year is 0. -/
theorem first_year_only_at_zero :
    positions.all (fun p => (yearAt 2026 p == MIN_YEAR) == (p == 0)) = true := by decide +kernel

/-- `yearAt` for the current year at the last position, for each current year to 2200, and `yearAt 0`. -/
theorem ends_for_each_current :
    (List.range 201).all (fun i => let c : Int := 2000 + i;
      yearAt c 0 == MIN_YEAR && yearAt c 1000 == c && posOf c c == 1000 && posOf c MIN_YEAR == 0) = true := by
  decide +kernel

/-- **`posOf (yearAt p) = p` is false.** It fails at exactly these 24 positions, all in the last segment (1900 to now),
where two positions can have the same year. -/
def posFails : List Nat :=
  [853, 859, 866, 872, 878, 884, 891, 897, 903, 909, 916, 922, 928, 934, 941, 947, 953, 959, 966, 972, 978, 984, 991, 997]

theorem pos_roundtrip_exact :
    positions.filter (fun (p : Nat) => posOf 2026 (yearAt 2026 p) != (p : Int)) = posFails := by decide +kernel

/-- It holds on all positions up to 852, and it is never wrong by more than one position. -/
theorem pos_roundtrip_within_one :
    positions.all (fun (p : Nat) => (posOf 2026 (yearAt 2026 p) - p).natAbs ≤ 1) = true := by decide +kernel

/-- A counterexample in the last segment. -/
theorem pos_roundtrip_false : yearAt 2026 853 = 1903 ∧ yearAt 2026 854 = 1903 ∧ posOf 2026 1903 = 854 := by
  decide +kernel

/-- **The other way: `yearAt` of `posOf` is the same year on each year that the slider can reach.** -/
theorem year_retract_table :
    positions.all (fun p => yearAt 2026 (posOf 2026 (yearAt 2026 p)) == yearAt 2026 p) = true := by decide +kernel

/-- The slider can reach `y`. -/
def Reachable (y : Int) : Prop := ∃ p : Nat, p ≤ 1000 ∧ yearAt 2026 p = y

/-- **A test for reachable years.** A year can be reached if and only if `yearAt (posOf y) = y`. -/
theorem reachable_iff (y : Int) : Reachable y ↔ yearAt 2026 (posOf 2026 y) = y := by
  constructor
  · rintro ⟨p, hp, rfl⟩
    have := List.all_eq_true.1 year_retract_table p (mem_positions hp)
    simpa using this
  · intro h
    let q := posOf 2026 y
    refine ⟨(min 1000 (max 0 q)).toNat, by omega, ?_⟩
    have hq : yearAt 2026 q = y := h
    rw [← hq]
    have e : (((min 1000 (max 0 q)).toNat : Nat) : Int) = min 1000 (max 0 q) := by omega
    rw [e]
    simp only [yearAt]
    congr 1
    omega

/-- The check as a function. -/
def reach (y : Int) : Bool := yearAt 2026 (posOf 2026 y) == y

theorem reach_iff (y : Int) : reach y = true ↔ Reachable y := by
  rw [reachable_iff]
  simp [reach]

/-- A year of the segment `[a, b]` that the slider cannot reach. -/
def lost (a b : Int) : List Int := sliderYears.filter fun y => decide (a ≤ y ∧ y ≤ b) && !reach y

/-- **The years that the slider cannot reach, per segment.** Today: 3000 BCE to 501 BCE, then to 500, to 1000, to 1500,
to 1800. From 1801 on the slider reaches each year. The sum is 4049 of 5026 years. -/
theorem lost_per_segment :
    (lost MIN_YEAR (-500)).length = 2349 ∧ (lost (-499) 500).length = 850 ∧ (lost 501 1000).length = 350 ∧
      (lost 1001 1500).length = 350 ∧ (lost 1501 1800).length = 150 ∧ (lost 1801 2026).length = 0 := by
  decide +kernel

/-- The slider never misses a year by more than 8. So a handle is near each year, but it is not at each year. -/
theorem year_error_at_most_8 :
    sliderYears.all (fun y => (yearAt 2026 (posOf 2026 y) - y).natAbs ≤ 8) = true := by decide +kernel

/-- One move of a handle jumps at most 17 years, and it stays on the same year at 24 positions. -/
theorem steps :
    (List.range 1000).all (fun (p : Nat) => yearAt 2026 ((p : Int) + 1) - yearAt 2026 p ≤ 17) = true ∧
      ((List.range 1000).filter fun (p : Nat) => yearAt 2026 p == yearAt 2026 ((p : Int) + 1)).length = 24 := by decide +kernel

/-- `ERA_BOUNDARIES` in `timescale.js`. -/
def eraBoundaries : List Int := [-499, 500, 1000, 1500, 1800, 1900, 1950]

/-- **BUG. The tick "500 BCE" is at 501 BCE.** Its label is the year −499. Its position is 150, whose year is −500.
A handle on this tick shows "501 BCE". The other ticks are correct. -/
theorem tick_500_bce_is_wrong :
    formatYear (-499) = .bce 500 ∧ posOf 2026 (-499) = 150 ∧ yearAt 2026 150 = -500 ∧ formatYear (-500) = .bce 501 ∧
      eraBoundaries.filter (fun y => !reach y) = [-499] := by decide +kernel

/-- **The filter, end to end, from the two handle positions.** The handles can cross. -/
theorem slider_shows_iff {pa pb : Nat} (ha : pa ≤ 1000) (hb : pb ≤ 1000) (i : Item) (u : Bool)
    (ho : ∀ s e, i.start = some s → i.stop = some e → s ≤ e) :
    let w := normalize (yearAt 2026 pa) (yearAt 2026 pb)
    shows i.props (timeFilter w.1 w.2 u) ↔ (i.start = none ∧ u = true) ∨ Overlaps i (lower w.1) w.2 := by
  intro w
  have h1 := (yearAt_range ha).1
  have h2 := (yearAt_range hb).1
  have ht : MIN_YEAR ≤ w.2 := by
    simp only [w, normalize]
    split <;> simp only <;> omega
  exact shows_iff_overlap i _ _ u (lower_le (normalize_ordered _ _) ht) ho

/-- The round trip of positions depends on the current year. From 2050 on the last segment has at least one year per
position, and it has no failure. -/
theorem pos_roundtrip_by_current :
    ([2049, 2050, 2100, 2200] : List Int).map (fun c =>
      (positions.filter fun (p : Nat) => posOf c (yearAt c p) != (p : Int)).length) = [1, 0, 0, 0] := by decide +kernel

/-- The years below 1900 do not depend on the current year. So the slider faults that follow are the same in each
later year: this is a check for each current year from 2026 to 2200. -/
theorem faults_each_current :
    (List.range 175).all (fun (i : Nat) => let c : Int := 2026 + i;
      ([-499, 499, 999, 1499, 1799] : List Int).all fun y => yearAt c (posOf c y) != y) = true := by decide +kernel

/-- `eraPresets` in `timescale.js`. -/
def presetWindows (c : Int) : List (Int × Int) :=
  [(MIN_YEAR, 499), (500, 1499), (1500, 1799), (1800, 1899), (1900, 1999), (2000, c), (MIN_YEAR, c)]

/-- The presets have `from ≤ to`: no path of the site gives a crossed window. -/
theorem presets_ordered (c : Int) (hc : 2000 ≤ c) : ∀ w, w ∈ presetWindows c → w.1 ≤ w.2 := by
  intro w hw
  simp only [presetWindows, List.mem_cons, List.not_mem_nil, or_false] at hw
  rcases hw with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp only [MIN_YEAR] <;> omega

/-- The two handles after a touch: `onInput` in `ui.js` reads both years from the positions. -/
def afterTouch (w : Int × Int) : Int × Int :=
  normalize (yearAt 2026 (posOf 2026 w.1)) (yearAt 2026 (posOf 2026 w.2))

/-- **BUG. Three limits of the buttons cannot be reached with the slider:** 499, 1499 and 1799. The era limit 999 also
cannot be reached. So "Antiquity", "Middle Ages" and "Early modern" cannot come from a drag. -/
theorem presets_not_reachable :
    ((presetWindows 2026).flatMap (fun w => [w.1, w.2])).filter (fun y => !reach y) = [499, 1499, 1799] ∧ reach 999 = false ∧
      (presetWindows 2026).filter (fun w => reach w.1 && reach w.2) =
        [(1800, 1899), (1900, 1999), (2000, 2026), (MIN_YEAR, 2026)] := by decide +kernel

/-- **BUG. A touch on one handle moves the other.** After the button "Antiquity" the window is `[−2999, 499]`. The upper
handle is at position 300. A touch on the lower handle, also with no move, reads the upper handle again as 500. An item
of the year 500 then shows: this is outside the era of the button. -/
theorem touch_moves_preset :
    (presetWindows 2026).map afterTouch =
      [(MIN_YEAR, 500), (500, 1500), (1500, 1800), (1800, 1899), (1900, 1999), (2000, 2026), (MIN_YEAR, 2026)] ∧
    let i : Item := ⟨some 500, some 500⟩
    ¬ shows i.props (timeFilter MIN_YEAR 499 false) ∧ shows i.props (timeFilter MIN_YEAR 500 false) := by
  refine ⟨by decide +kernel, ?_⟩
  simp [shows, eval_closed, lower, MIN_YEAR, NO_LOWER_LIMIT]

/-! ## 4. The eras -/

/-- `ERAS` in `eras.rs`. `newEras` in `Premise.lean` has the same cuts, with a smaller stand-in for the two ends. -/
def rustEras : List (Int × Int) :=
  [(i32min, -1501), (-1500, -500), (-499, 499), (500, 999), (1000, 1149), (1150, 1329), (1330, 1499), (1500, 1619),
    (1620, 1729), (1730, 1799), (1800, 1829), (1830, 1849), (1850, 1866), (1867, 1884), (1885, 1899), (1900, 1919),
    (1920, 1934), (1935, 1949), (1950, 1962), (1963, 1974), (1975, 1987), (1988, 1999), (2000, 2011), (2012, i32max)]

/-- `lo` and `hi` in `era_mask`. -/
def hull (s : Int) (e : Option Int) (c : Int) : Int × Int :=
  let e' := e.getD (max c s)
  (min s e', max s e')

/-- The value of the bits from index `i` on. -/
def maskGo (lo hi : Int) : List (Int × Int) → Nat → Nat
  | [], _ => 0
  | p :: r, i => (if lo ≤ p.2 ∧ hi ≥ p.1 then 2 ^ i else 0) + maskGo lo hi r (i + 1)

/-- `era_mask` in `eras.rs`. -/
def eraMask (s e : Option Int) (c : Int) : Nat :=
  match s with
  | none => 1
  | some s => let q := hull s e c; maskGo q.1 q.2 rustEras 1

theorem eras_chain : chain i32min rustEras i32max = true := by decide +kernel

/-- Each year of `i32` is in an era. -/
theorem era_cover {y : Int} (h1 : i32min ≤ y) (h2 : y ≤ i32max) : ∃ p, p ∈ rustEras ∧ p.1 ≤ y ∧ y ≤ p.2 :=
  chain_cover rustEras _ _ eras_chain y h1 h2

theorem maskGo_pos (lo hi : Int) : ∀ (l : List (Int × Int)) (i : Nat), (∃ p, p ∈ l ∧ lo ≤ p.2 ∧ hi ≥ p.1) →
    0 < maskGo lo hi l i
  | [], _, ⟨_, h, _⟩ => by simp at h
  | p :: r, i, ⟨q, hq, h⟩ => by
    simp only [maskGo]
    rcases List.mem_cons.1 hq with rfl | hr
    · rw [if_pos h]
      have := Nat.two_pow_pos i
      omega
    · have := maskGo_pos lo hi r (i + 1) ⟨q, hr, h⟩
      omega

/-- **A dated item has an era.** The mask of a dated item in `i32` is not zero. It does not set the bit "undated". -/
theorem mask_nonzero {s c : Int} {e : Option Int} (h1 : i32min ≤ s) (h2 : s ≤ i32max) : 0 < eraMask (some s) e c := by
  have ⟨p, hp, ha, hb⟩ := era_cover h1 h2
  apply maskGo_pos
  refine ⟨p, hp, ?_, ?_⟩ <;> simp only [hull] <;> omega

/-- The eras of a dated item do not depend on the current year after 2012, if the end is open. So a tile of an earlier
year agrees with a browser of a later year. The set of eras is the same. -/
theorem open_end_stable (s : Int) {c c' : Int} (hc : 2012 ≤ c) (hc' : 2012 ≤ c') (p : Int × Int)
    (hp : p ∈ rustEras) : touches (hull s none c).1 (hull s none c).2 p ↔ touches (hull s none c').1 (hull s none c').2 p := by
  simp only [rustEras, List.mem_cons, List.not_mem_nil, or_false] at hp
  simp only [touches, hull, Option.getD]
  rcases hp with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl |
    rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp only [i32min, i32max] <;> omega

/-- **What shows is in an era of the window.** Each item that the filter shows has an era that also touches the window.
This holds for each item: open, with `e < s`, and for a browser whose current year is after the build. Only `c ≥ 2012`
is necessary. -/
theorem shows_common_era {s : Int} {e : Option Int} {c f t : Int} {u : Bool}
    (hc : 2012 ≤ c) (hci : c ≤ i32max) (hs : i32min ≤ s ∧ s ≤ i32max) (he : ∀ v, e = some v → i32min ≤ v ∧ v ≤ i32max)
    (hw : lower f ≤ t) (ht : t ≤ i32max)
    (h : shows (Item.props ⟨some s, e⟩) (timeFilter f t u)) :
    ∃ p, p ∈ rustEras ∧ touches (hull s e c).1 (hull s e c).2 p ∧ touches (lower f) t p := by
  cases e with
  | none =>
    simp only [shows, eval_open, Option.some.injEq, Val.bool.injEq, decide_eq_true_eq] at h
    by_cases hb : lower f ≤ max c s
    · have hy1 : i32min ≤ max s (lower f) := by simp only [i32min] at *; omega
      have hy2 : max s (lower f) ≤ i32max := by simp only [i32max] at *; omega
      obtain ⟨p, hp, h1, h2⟩ := era_cover hy1 hy2
      refine ⟨p, hp, ?_, ?_⟩ <;> simp only [touches, hull, Option.getD] <;> omega
    · refine ⟨(2012, i32max), by simp [rustEras], ?_, ?_⟩ <;>
        simp only [touches, hull, Option.getD, i32max] at * <;> omega
  | some v =>
    obtain ⟨hv1, hv2⟩ := he v rfl
    simp only [shows, eval_closed, Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq] at h
    have hy1 : i32min ≤ max (min s v) (lower f) := by simp only [i32min] at *; omega
    have hy2 : max (min s v) (lower f) ≤ i32max := by simp only [i32max] at *; omega
    obtain ⟨p, hp, h1, h2⟩ := era_cover hy1 hy2
    refine ⟨p, hp, ?_, ?_⟩ <;> simp only [touches, hull, Option.getD] <;> omega

/-- **A window of whole eras: the filter and the eras agree exactly.** This uses `overlap_iff_touches` of `Premise.lean`.
The limit: the first handle is above its minimum, and `s ≤ e`. -/
theorem filter_iff_buckets (l : List (Int × Int)) {s e f t : Int} {u : Bool} (hf : MIN_YEAR < f) (hse : s ≤ e) (hft : f ≤ t)
    (hc : chain f l t = true) (hv : ∀ p, p ∈ l → p.1 ≤ p.2) :
    shows (Item.props ⟨some s, some e⟩) (timeFilter f t u) ↔ ∃ p, p ∈ l ∧ touches s e p := by
  rw [← overlap_iff_touches l hse hft hc hv]
  have hl : lower f = f := by simp only [lower]; rw [if_neg (by omega)]
  simp only [shows, eval_closed, hl, Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq]

/-- The eras that make a button. The first and the last era go past the window on the outer side. -/
def presetTable (c : Int) : List ((Int × Int) × List (Int × Int)) :=
  [((MIN_YEAR, 499), rustEras.take 3),
   ((500, 1499), (rustEras.drop 3).take 4),
   ((1500, 1799), (rustEras.drop 7).take 3),
   ((1800, 1899), (rustEras.drop 10).take 5),
   ((1900, 1999), (rustEras.drop 15).take 7),
   ((2000, c), rustEras.drop 22),
   ((MIN_YEAR, c), rustEras)]

/-- **Each button: the filter and the eras agree exactly, on each item with dates that the site can show.** This is a
narrowed statement. It needs `s ≤ c` (`future_item_hidden`) and `−1000000 ≤ e` (`no_lower_limit_is_false`). Without
these two limits it is false. -/
theorem preset_iff {c s e : Int} {u : Bool} (hc : 2012 ≤ c) (hci : c ≤ i32max) (hse : s ≤ e) (hsc : s ≤ c)
    (hs : i32min ≤ s) (hl : NO_LOWER_LIMIT ≤ e) (w : (Int × Int) × List (Int × Int)) (hw : w ∈ presetTable c) :
    shows (Item.props ⟨some s, some e⟩) (timeFilter w.1.1 w.1.2 u) ↔ ∃ p, p ∈ w.2 ∧ touches s e p := by
  simp only [shows, eval_closed, Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq]
  simp only [presetTable, List.mem_cons, List.not_mem_nil, or_false] at hw
  simp only [i32min, i32max, NO_LOWER_LIMIT] at hci hs hl
  rcases hw with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp [rustEras, touches, lower, MIN_YEAR, NO_LOWER_LIMIT, i32min, i32max] <;> omega

/-- The same for an open item. Its hull ends at the current year or later. -/
theorem preset_iff_open {c s : Int} {u : Bool} (hc : 2012 ≤ c) (hci : c ≤ i32max) (hsc : s ≤ c)
    (hs : i32min ≤ s) (w : (Int × Int) × List (Int × Int)) (hw : w ∈ presetTable c) :
    shows (Item.props ⟨some s, none⟩) (timeFilter w.1.1 w.1.2 u) ↔
      ∃ p, p ∈ w.2 ∧ touches (hull s none c).1 (hull s none c).2 p := by
  simp only [shows, eval_open, Option.some.injEq, Val.bool.injEq, decide_eq_true_eq]
  simp only [presetTable, List.mem_cons, List.not_mem_nil, or_false] at hw
  simp only [i32min, i32max] at hci hs
  rcases hw with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp [rustEras, touches, hull, MIN_YEAR, i32min, i32max] <;> omega

/-- An undated item is only in the bucket "undated", and the flag alone decides if it shows. -/
theorem undated_agree (e : Option Int) (c f t : Int) (u : Bool) :
    eraMask none e c = 1 ∧ (shows (Item.props ⟨none, e⟩) (timeFilter f t u) ↔ u = true) := by
  simp [eraMask, shows, eval_undated]

/-- **BUG. An item after the current year never shows, but it takes a place in the last era.** The "top k" of the era
counts it, so it can push out an item that can show. -/
theorem future_item_hidden {s c t f : Int} {e : Option Int} {u : Bool} (hsc : c < s) (ht : t ≤ c) (hs : s ≤ i32max) (hc : 2012 ≤ c)
    (hse : ∀ v, e = some v → s ≤ v) :
    ¬ shows (Item.props ⟨some s, e⟩) (timeFilter f t u) ∧
      touches (hull s e c).1 (hull s e c).2 (2012, i32max) := by
  constructor
  · cases e with
    | none =>
      simp only [shows, eval_open, Option.some.injEq, Val.bool.injEq, decide_eq_true_eq]
      omega
    | some v =>
      simp only [shows, eval_closed, Option.some.injEq, Val.bool.injEq, Bool.and_eq_true, decide_eq_true_eq]
      omega
  · cases e with
    | none => simp only [touches, hull, Option.getD, i32max] at *; omega
    | some v =>
      have := hse v rfl
      simp only [touches, hull, Option.getD, i32max] at *
      omega

/-- **The real form of this bug.** The value "21st century" gives 2050 and "3rd millennium" gives 2500, by the rule of
the spec. With the button "All" they do not show in 2026. The undated flag does not help. -/
theorem century21_hidden :
    yearOfH 7 2001 = .year 2050 ∧ yearOfH 6 2001 = .year 2500 ∧
      ¬ shows (Item.props ⟨some 2050, none⟩) (timeFilter MIN_YEAR 2026 true) := by
  refine ⟨by decide +kernel, by decide +kernel, ?_⟩
  simp [shows, eval_open]

/-- **`min` and `max` in `era_mask` and the filter differ on `e < s`, but only in the safe direction.** The item touches
an era of the window, but the filter hides it. It is the converse of `shows_common_era`, and it is false on such an
item. By `resolve_ordered` this item does not occur. -/
theorem reversed_differs :
    let q := hull 1900 (some 1800) 2026
    touches q.1 q.2 (1800, 1829) ∧ touches 1820 1850 (1800, 1829) ∧
      ¬ shows (Item.props ⟨some 1900, some 1800⟩) (timeFilter 1820 1850 false) := by
  refine ⟨by simp only [touches, hull, Option.getD]; omega, by simp only [touches]; omega, ?_⟩
  simp [shows, eval_closed, lower, MIN_YEAR]

/-- **A window from a drag is mostly not aligned to the eras.** This is the count of the eras (the last one up to 2026)
that a drag can make, and the eras that it cannot make. Thus `window_top_k` of `Premise.lean` gives nothing for a window
from a drag whose limits are not the limits of eras. -/
theorem eras_by_drag :
    (((rustEras.map fun w => (max w.1 MIN_YEAR, min w.2 2026)).filter (fun w => !(reach w.1 && reach w.2))).map Prod.fst) =
      [MIN_YEAR, -499, 500, 1000, 1150, 1330, 1500, 1620, 1730] := by decide +kernel

/-! ## Vectors for the agreement tests -/

def intsJson (l : List Int) : String := "[" ++ ",".intercalate (l.map toString) ++ "]"

def years16 : List Int :=
  [-2147483650, -2147483649, -2147483648, -1000, -999, -491, -490, -489, -455, -450, -101, -100, -11, -10, -9, -5, -2, -1,
    1, 2, 5, 9, 10, 11, 99, 100, 101, 999, 1000, 1001, 1800, 1801, 1995, 2000, 2001, 2147483647, 2147483648]

def pad4 (n : Nat) : String :=
  let s := toString n
  "".pushn '0' (4 - s.length) ++ s

def timeText (h : Int) : String :=
  (if h < 0 then "-" else "+") ++ pad4 h.natAbs ++ "-00-00T00:00:00Z"

def strangeTimes : List String :=
  ["abc", "", "+-01", "1850-01-01", "-", "+12", "+1a-00", "+0000-00-00T00:00:00Z", "-0000-00-00T00:00:00Z",
    "-99999999999999999999-00", "-9223372036854775807-00", "+9223372036854775808-00"]

def yearOfJson (p : Nat) (t : String) : String :=
  let r := match yearOf p t.toList with
    | .year y => toString y
    | .tooCoarse => "\"coarse\""
    | .bad => "\"bad\""
  s!"[\"{t}\",{p},{r}]"

def yearOfVectors : List String :=
  ((years16.map timeText) ++ strangeTimes).flatMap fun t => (List.range 16).map fun p => yearOfJson p t

def optJson : Option Int → String
  | none => "null"
  | some v => toString v

def claimValues : List (Option (String × Nat)) :=
  [none, some ("-5000000-00-00T00:00:00Z", 3), some ("garbage", 9), some ("+1500-00-00T00:00:00Z", 9),
    some ("+1900-00-00T00:00:00Z", 9)]

def readClaim : Option (String × Nat) → Option YearOf
  | none => none
  | some (t, p) => some (yearOf p t.toList)

/-- `[start, end, bad]` for each choice of the claims P585, P571, P1619, P582, P576, in this order of loops. -/
def resolveVectors : List String :=
  claimValues.flatMap fun a => claimValues.flatMap fun b => claimValues.flatMap fun d => claimValues.flatMap fun x =>
    claimValues.map fun y =>
      let r := resolve [readClaim a, readClaim b, none, readClaim d] [readClaim x, readClaim y]
      s!"[{optJson r.start},{optJson r.stop},{r.bad}]"

def maskYears : List Int :=
  [-2147483648, -1000001, -3000, -500, -499, 0, 499, 500, 999, 1000, 1499, 1500, 1799, 1800, 1899, 1900, 1949, 1950, 1999,
    2000, 2026, 2050, 2147483647]

/-- The mask for each start (or none), each end (or none), each current year, in this order of loops. -/
def maskVectors : List Nat :=
  [2026, 2100].flatMap fun c => (none :: maskYears.map some).flatMap fun s => (none :: maskYears.map some).map fun e =>
    eraMask s e c

def winYears : List Int := [-1000001, -3000, -2999, -2998, -500, -499, 500, 1899, 2026]
def itemYears : List Int := [-1000001, -1000000, -2999, -500, 499, 1500, 2026, 2050]

def propsOf (s e u : Option Int) : Props
  | .s => s.map .num
  | .e => e.map .num
  | .u => u.map .num

/-- Each window with each set of properties, also the sets that the builder does not write. `1` shows, `0` does not. -/
def filterBits : String :=
  String.join <| winYears.flatMap fun f => winYears.flatMap fun t => [false, true].flatMap fun u =>
    (none :: itemYears.map some).flatMap fun s => (none :: itemYears.map some).flatMap fun e =>
      [none, some (1 : Int)].map fun v =>
        match eval (propsOf s e v) (timeFilter f t u) with
        | some (.bool true) => "1"
        | _ => "0"

/-- The content of `proofs/vectors/dates.json`. -/
def datesJson : String :=
  let ys : List Int := (List.range 5201).map fun (i : Nat) => (i : Int) - 3100
  "{\"current\":2026" ++
  ",\"yearAt\":" ++ intsJson ((List.range 1001).map fun (p : Nat) => yearAt 2026 p) ++
  ",\"posOfFrom\":-3100,\"posOf\":" ++ intsJson (ys.map (posOf 2026)) ++
  ",\"labelsFrom\":-3100,\"labels\":[" ++ ",".intercalate (ys.map fun y => "\"" ++ (formatYear y).text ++ "\"") ++ "]" ++
  ",\"yearOf\":[" ++ ",".intercalate yearOfVectors ++ "]" ++
  ",\"resolve\":[" ++ ",".intercalate resolveVectors ++ "]" ++
  ",\"maskYears\":" ++ intsJson maskYears ++
  ",\"mask\":" ++ intsJson (maskVectors.map Int.ofNat) ++
  ",\"winYears\":" ++ intsJson winYears ++
  ",\"itemYears\":" ++ intsJson itemYears ++
  ",\"filterBits\":\"" ++ filterBits ++ "\"}\n"

end Histmap.Dates
