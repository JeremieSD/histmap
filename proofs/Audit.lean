import Histmap

/-! `lake env lean Audit.lean` shows the axioms of the main theorems. Only the three standard axioms of Lean
(`propext`, `Classical.choice`, `Quot.sound`) are permitted. `sorryAx` must never show. -/

#print axioms Histmap.Thin.tile_size_bound
#print axioms Histmap.Thin.minZoom_le_iff
#print axioms Histmap.Thin.not_kept_means_full
#print axioms Histmap.Thin.era_limit_can_be_exceeded
#print axioms Histmap.RangeCache.cap_after_events
#print axioms Histmap.RangeCache.keep_retains
#print axioms Histmap.RangeCache.evict_only_oldest
#print axioms Histmap.Prefetch.Inv.bound
#print axioms Histmap.Prefetch.place_limit
#print axioms Histmap.Prefetch.bound_is_reached
#print axioms Histmap.Directory.lookup_build
#print axioms Histmap.Directory.dedupe_read_back
#print axioms Histmap.Directory.dedupe_size
#print axioms Histmap.Directory.decodeOffsets_encodeOffsets
#print axioms Histmap.Directory.decodeVarint_encodeVarint
#print axioms Histmap.ViewTiles.columns_nodup
#print axioms Histmap.ViewTiles.columns_cover
#print axioms Histmap.Premise.optimal_feasible
#print axioms Histmap.Premise.optimal_necessary
#print axioms Histmap.Premise.optimal_minimum
#print axioms Histmap.Premise.optimal_monotone
#print axioms Histmap.Premise.scan_iff
#print axioms Histmap.Premise.optimal_size
#print axioms Histmap.Premise.window_top_k
#print axioms Histmap.Premise.overlap_iff_touches
#print axioms Histmap.Premise.presets_aligned_new
#print axioms Histmap.Premise.today_not_aligned_old
#print axioms Histmap.Premise.no_bucket_is_extra
#print axioms Histmap.Premise.old_rule_breaks_promise
#print axioms Histmap.Premise.each_slider_window_aligned_new
#print axioms Histmap.Windows.free_window_guarantee
#print axioms Histmap.Windows.free_window_can_miss
#print axioms Histmap.Windows.S_mono_k
#print axioms Histmap.Windows.S_zoom_limit_monotone
#print axioms Histmap.Windows.falling_limit_breaks_monotone
#print axioms Histmap.Windows.S_mono_refine
#print axioms Histmap.Windows.best_achieved
#print axioms Histmap.Windows.best_minimum
#print axioms Histmap.Windows.visible_top_not_monotone
#print axioms Histmap.FastThin.fast_mem_iff
#print axioms Histmap.Archive.archive_correct
#print axioms Histmap.Archive.archive_correct_input
#print axioms Histmap.Archive.findTile_spec
#print axioms Histmap.Archive.deserialize_serialize
#print axioms Histmap.ProvinceFit.shown_stays
#print axioms Histmap.ProvinceFit.room_later_fails
#print axioms Histmap.ProvinceFit.stableFit_sound
#print axioms Histmap.Dates.shows_iff_overlap
#print axioms Histmap.Dates.toAstronomical_dump
#print axioms Histmap.Dates.shows_common_era
#print axioms Histmap.Dates.presets_not_reachable
