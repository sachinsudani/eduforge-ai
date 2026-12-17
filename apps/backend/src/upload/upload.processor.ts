import { Injectable, Logger } from '@nestjs/common'
import { Process, Processor } from '@nestjs/bull'
import { Job } from 'bull'
import { InjectModel } from '@nestjs/mongoose'
import { Model, Types } from 'mongoose'
import { SubtitleChunk, SubtitleChunkDocument } from './schemas/subtitle-chunk.schema'
import { parseSrt } from './parsers/srt.parser'
import { parseVtt } from './parsers/vtt.parser'
import { RagService } from '../rag/rag.service'
import { UploadService } from './upload.service'

export type UploadJobData = {
    fileKey: string
    ownerId: string
    contentId?: string
    mimeType: string
    bufferBase64: string
}

@Injectable()
@Processor('upload-processing')
export class UploadProcessor {
    private readonly logger = new Logger(UploadProcessor.name)
    constructor(
        @InjectModel(SubtitleChunk.name)
        private readonly chunkModel: Model<SubtitleChunkDocument>,
        private readonly ragService: RagService,
        private readonly uploadService: UploadService
    ) { }

    @Process('parse-subtitles')
    async handleParse(job: Job<UploadJobData>) {
        const { fileKey, ownerId, contentId, mimeType, bufferBase64 } = job.data
        const buffer = Buffer.from(bufferBase64, 'base64')
        const text = buffer.toString('utf-8')
        await job.progress(25)
        let chunks
        if (mimeType.includes('vtt') || fileKey.toLowerCase().endsWith('.vtt')) {
            chunks = parseVtt(text)
        } else {
            chunks = parseSrt(text)
        }
        await job.progress(50)
        if (!chunks || chunks.length === 0) {
            // Nothing to index: do not leave an empty lecture record behind.
            if (contentId) await this.uploadService.removeLecture(contentId)
            await job.progress(100)
            return { inserted: 0 }
        }
        const docs = chunks.map((c) => ({
            fileKey,
            ownerId: new Types.ObjectId(ownerId),
            contentId: contentId ? new Types.ObjectId(contentId) : undefined,
            text: c.text,
            startMs: c.startMs,
            endMs: c.endMs
        }))
        await this.chunkModel.insertMany(docs)
        await job.progress(75)
        this.logger.log(`Stored ${docs.length} subtitle chunks for ${fileKey}`)

        let ingested = 0
        if (this.ragService.isConfigured) {
            try {
                const result = await this.ragService.ingestChunksForFile(fileKey, contentId)
                ingested = result.upserted
            } catch (err) {
                this.logger.warn(`Auto-ingest failed for ${fileKey} (chunks are stored; re-ingest via POST /rag/ingest): ${err}`)
            }
        }
        await job.progress(100)
        return { inserted: docs.length, ingested }
    }
}
