export function parseTimeToMs(time: string): number {
    // supports 00:00:12.345, 00:00:12,345, 00:00:12, and the short WebVTT form 00:12.345
    const m = time.trim().match(/^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/)
    if (!m) return 0
    const hh = m[1] ? parseInt(m[1], 10) : 0
    const mm = parseInt(m[2], 10)
    const ss = parseInt(m[3], 10)
    const ms = m[4] ? parseInt(m[4].padEnd(3, '0'), 10) : 0
    return ((hh * 60 + mm) * 60 + ss) * 1000 + ms
}
