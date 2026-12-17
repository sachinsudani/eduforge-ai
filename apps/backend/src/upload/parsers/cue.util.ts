import { parseTimeToMs } from './time.util'

export type SubtitleChunkInput = { text: string; startMs: number; endMs: number }

// HH:MM:SS.mmm, or the short MM:SS.mmm form WebVTT allows. Comma or dot before the milliseconds.
const TIMESTAMP = String.raw`(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`
const TIME_LINE = new RegExp(String.raw`^\s*(${TIMESTAMP})\s+-->\s+(${TIMESTAMP})`)

// Inline markup that is not spoken text: WebVTT word-timing stamps (<00:00:02.560>) and
// voice/class/style tags, SRT font tags, and ASS position codes ({\an8}). Deliberately a
// whitelist, so a caption like "if a < b and c > d" is left alone.
const INLINE_MARKUP =
    /<\/?(?:c|v|i|b|u|s|ruby|rt|lang|font)(?:[\s.][^>]*)?>|<(?:\d{1,3}:)?\d{1,2}:\d{2}[.,]\d{1,3}>|\{\\[^}]*\}/gi

// A line that is only a sound annotation, e.g. [Music] or [Applause] in auto-generated captions.
const SOUND_ONLY = /^\[[^\]]{1,40}\]$/

const ENTITIES: Record<string, string> = {
    '&nbsp;': ' ',
    '&lrm;': '',
    '&rlm;': '',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&amp;': '&'
}

function cleanLine(line: string): string {
    return line
        .replace(INLINE_MARKUP, '')
        .replace(/&(?:nbsp|lrm|rlm|lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity])
        .replace(/\s+/g, ' ')
        .trim()
}

// Some files separate cues with a whitespace-only line instead of an empty one. Text
// collection then runs on into the next cue's id line; drop it.
function dropTrailingCueId(raw: string[]) {
    let separator = -1
    for (let j = raw.length - 1; j >= 0; j--) {
        if (raw[j].trim() === '') {
            separator = j
            break
        }
    }
    if (separator === -1 || raw.length - separator - 1 !== 1) return
    if (raw.slice(0, separator).some((line) => line.trim() !== '')) raw.length = separator
}

// Shared SRT/WebVTT parser. Everything that is not a timing line or cue text (WEBVTT
// header, cue ids, NOTE/STYLE blocks) is skipped.
//
// Auto-generated YouTube captions "roll": each cue repeats the previous cue's line and
// adds one new line, with 10 ms filler cues in between. Storing them as-is triples the
// text, so a line already shown by the previous cue is dropped. A speaker who repeats
// a line verbatim in consecutive cues loses the repeat, which does not hurt retrieval.
export function parseCues(input: string): SubtitleChunkInput[] {
    const lines = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
    const chunks: SubtitleChunkInput[] = []
    let previous = new Set<string>()
    let i = 0

    while (i < lines.length) {
        const time = TIME_LINE.exec(lines[i])
        if (!time) {
            i++
            continue
        }
        i++

        const raw: string[] = []
        while (i < lines.length && lines[i] !== '' && !TIME_LINE.test(lines[i])) raw.push(lines[i++])
        if (i < lines.length && lines[i] !== '') dropTrailingCueId(raw)

        const cueLines = raw.map(cleanLine).filter((line) => line && !SOUND_ONLY.test(line))
        const text = cueLines.filter((line) => !previous.has(line)).join(' ')
        previous = new Set(cueLines)

        if (text) chunks.push({ text, startMs: parseTimeToMs(time[1]), endMs: parseTimeToMs(time[2]) })
    }
    return chunks
}
