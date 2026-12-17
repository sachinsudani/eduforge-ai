import { Transform } from 'class-transformer'
import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator'

// Multipart text fields arrive as strings; a blank field means "not provided".
const blankToUndefined = ({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined

export class UploadSubtitlesDto {
    @Transform(blankToUndefined)
    @IsOptional()
    @IsString()
    @MaxLength(200)
    title?: string

    // http(s) only: this is rendered as a link in the student chat.
    @Transform(blankToUndefined)
    @IsOptional()
    @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
    @MaxLength(500)
    videoUrl?: string
}
