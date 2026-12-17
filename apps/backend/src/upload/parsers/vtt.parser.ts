import { parseCues, SubtitleChunkInput } from './cue.util'

export function parseVtt(input: string): SubtitleChunkInput[] {
    return parseCues(input)
}
