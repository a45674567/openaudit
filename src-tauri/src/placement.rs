// Tauri reports the monitor work area in physical desktop coordinates.
// Never scale its origin: a left or upper monitor can have negative coordinates.
pub fn placement(origin: (i32, i32), area: (u32, u32), scale: f64) -> Option<(i32, i32, u32, u32)> {
    if !scale.is_finite() || scale <= 0.0 {
        return None;
    }
    let px = |units: f64| (units * scale).round() as u32;
    let w = px(1120.).min(area.0.saturating_sub(px(40.)));
    let h = px(800.).min(area.1.saturating_sub(px(96.)));
    if w < px(380.) || h < px(580.) {
        return None;
    }
    let x = origin.0.checked_add(((area.0 - w) / 2) as i32)?;
    let y = origin.1.checked_add(((area.1 - h) / 2) as i32)?;
    Some((x, y, w, h))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn neighbouring_and_scaled_displays() {
        assert_eq!(
            placement((-1920, 0), (1920, 1040), 1.),
            Some((-1520, 120, 1120, 800))
        );
        assert_eq!(
            placement((0, -2160), (3840, 2080), 2.),
            Some((800, -1920, 2240, 1600))
        );
        assert_eq!(
            placement((1920, 30), (1440, 900), 1.25),
            Some((1945, 90, 1390, 780))
        );
    }
    #[test]
    fn impossible_sizes_and_unavailable_displays() {
        assert_eq!(placement((0, 0), (0, 0), 1.), None);
        assert_eq!(placement((0, 0), (380, 520), 1.), None);
        assert_eq!(placement((0, 0), (1920, 1080), f64::NAN), None);
        assert_eq!(placement((i32::MAX, 0), (1920, 1080), 1.), None);
    }
}
