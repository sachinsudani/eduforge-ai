import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bull'
import { MongooseModule } from '@nestjs/mongoose'
import { UploadController } from './upload.controller'
import { UploadService } from './upload.service'
import { UploadProcessor } from './upload.processor'
import { SubtitleChunk, SubtitleChunkSchema } from './schemas/subtitle-chunk.schema'
import { RagModule } from '../rag/rag.module'
import { Content, ContentSchema } from '../content/schemas/content.schema'

@Module({
    imports: [
        BullModule.registerQueue({ name: 'upload-processing' }),
        MongooseModule.forFeature([
            { name: SubtitleChunk.name, schema: SubtitleChunkSchema },
            { name: Content.name, schema: ContentSchema }
        ]),
        RagModule
    ],
    controllers: [UploadController],
    providers: [UploadService, UploadProcessor]
})
export class UploadModule { }
