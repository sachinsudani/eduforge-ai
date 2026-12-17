const YOUTUBE_ID = /^[\w-]{11}$/

function youtubeId(url: URL, host: string): string | null {
    let id: string | null = null
    if (host === 'youtu.be') {
        id = url.pathname.split('/')[1] ?? null
    } else if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        const [, kind, value] = url.pathname.split('/')
        id = ['embed', 'shorts', 'live', 'v'].includes(kind) ? value ?? null : url.searchParams.get('v')
    }
    return id && YOUTUBE_ID.test(id) ? id : null
}

// Link to a lecture video starting at the given moment. YouTube links are rebuilt in
// their canonical form; anything else gets a #t= fragment, which Vimeo and browsers
// playing a direct video file both honour. Returns null when there is no usable link.
export function buildVideoLink(videoUrl: string | undefined, startMs: number): string | null {
    if (!videoUrl) return null
    let url: URL
    try {
        url = new URL(videoUrl)
    } catch {
        return null
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

    const seconds = Math.max(0, Math.floor(startMs / 1000))
    const host = url.hostname.replace(/^(www|m)\./, '')

    const id = youtubeId(url, host)
    if (id) return `https://www.youtube.com/watch?v=${id}&t=${seconds}s`

    url.hash = host.endsWith('vimeo.com') ? `t=${seconds}s` : `t=${seconds}`
    return url.toString()
}

export function isHttpUrl(value: string): boolean {
    try {
        const { protocol } = new URL(value)
        return protocol === 'http:' || protocol === 'https:'
    } catch {
        return false
    }
}

// What to call a source's lecture: its title, else the uploaded file's name without
// the upload-time prefix and extension ("1797488052641-gst-lecture.srt" -> "gst-lecture").
export function lectureName(source: { title?: string; fileKey?: string }): string | null {
    if (source.title) return source.title
    if (!source.fileKey) return null
    return source.fileKey.replace(/^\d{10,}-/, '').replace(/\.(srt|vtt)$/i, '') || null
}
