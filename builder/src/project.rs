//! Web Mercator projection and tile coordinates.

use std::f64::consts::PI;

use crate::model::MAX_LAT;

const BELOW_ONE: f64 = 1.0 - 1e-12;

/// Longitude/latitude → Web Mercator unit square, x and y in [0, 1). y = 0 is north.
pub fn mercator(lon: f64, lat: f64) -> (f64, f64) {
    let phi = lat.clamp(-MAX_LAT, MAX_LAT).to_radians();
    let x = (lon + 180.0) / 360.0;
    let y = (1.0 - (phi.tan() + 1.0 / phi.cos()).ln() / PI) / 2.0;
    (x.clamp(0.0, BELOW_ONE), y.clamp(0.0, BELOW_ONE))
}

pub fn tile_of(x: f64, y: f64, z: u8) -> (u32, u32) {
    let n = (1u64 << z) as f64;
    ((x * n) as u32, (y * n) as u32)
}

/// Position inside tile (tx, ty) in tile units (0..extent).
pub fn pixel_in_tile(x: f64, y: f64, z: u8, tx: u32, ty: u32, extent: u32) -> (i32, i32) {
    let n = (1u64 << z) as f64;
    let e = f64::from(extent);
    (((x * n - f64::from(tx)) * e).floor() as i32, ((y * n - f64::from(ty)) * e).floor() as i32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn center_and_edges() {
        let (x, y) = mercator(0.0, 0.0);
        assert!((x - 0.5).abs() < 1e-12 && (y - 0.5).abs() < 1e-12);
        let (x, _) = mercator(180.0, 0.0);
        assert!(x < 1.0);
        let (x, _) = mercator(-180.0, 0.0);
        assert_eq!(x, 0.0);
        let (_, y) = mercator(0.0, 85.0);
        assert!(y > 0.0 && y < 0.01, "{y}");
        let (_, y) = mercator(0.0, -90.0); // clamped to −85
        assert!(y < 1.0 && y > 0.99, "{y}");
    }

    #[test]
    fn tiles_and_pixels() {
        assert_eq!(tile_of(0.5, 0.5, 0), (0, 0));
        assert_eq!(tile_of(0.5, 0.5, 1), (1, 1));
        assert_eq!(tile_of(0.2, 0.7, 2), (0, 2));
        assert_eq!(pixel_in_tile(0.5, 0.5, 1, 1, 1, 4096), (0, 0));
        assert_eq!(pixel_in_tile(0.75, 0.25, 1, 1, 0, 4096), (2048, 2048));
    }
}
