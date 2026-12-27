// Sun's height above the horizon in degrees (low-precision solar position, good to ~1°; plenty for a banner tint)
export function sunElevation(date: Date, lat: number, lon: number) {
    const rad = Math.PI / 180
    const d = date.getTime() / 86400000 - 10957.5 // days since J2000
    const g = (357.529 + 0.98560028 * d) * rad // mean anomaly
    const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad // ecliptic longitude
    const e = (23.439 - 0.00000036 * d) * rad // obliquity
    const dec = Math.asin(Math.sin(e) * Math.sin(L))
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))
    const gmst = (18.697374558 + 24.06570982441908 * d) * 15 * rad
    const h = gmst + lon * rad - ra // hour angle
    return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(h)) / rad
}

// 0 in daylight, 1 at night, easing through civil twilight (sun 6° above to 6° below the horizon)
export const nightness = (elev: number) => Math.min(1, Math.max(0, (6 - elev) / 12))
