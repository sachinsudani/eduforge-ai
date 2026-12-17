import { parseCues, SubtitleChunkInput } from './cue.util'

export type { SubtitleChunkInput } from './cue.util'

export function parseSrt(input: string): SubtitleChunkInput[] {
    return parseCues(input)
}
