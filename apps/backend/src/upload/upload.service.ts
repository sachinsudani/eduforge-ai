import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model, Types } from 'mongoose'
import { SubtitleChunk, SubtitleChunkDocument } from './schemas/subtitle-chunk.schema'
import { Content, ContentDocument } from '../content/schemas/content.schema'
import { InjectQueue } from '@nestjs/bull'
import { Queue } from 'bull'
import { RagService } from '../rag/rag.service'
import { UserRole } from '../common/enums/role.enum'

type RequestUser = { userId: string; role: string }

@Injectable()
export class UploadService {
    constructor(
        @InjectModel(SubtitleChunk.name) private readonly chunkModel: Model<SubtitleChunkDocument>,
        @InjectModel(Content.name) private readonly contentModel: Model<ContentDocument>,
        @InjectQueue('upload-processing') private readonly queue: Queue,
        private readonly ragService: RagService
    ) { }

    async getChunks(user: RequestUser, fileKey?: string) {
        const filter: Record<string, any> = {}
        if (user.role !== UserRole.Admin) filter.ownerId = user.userId
        if (fileKey) filter.fileKey = fileKey
        return this.chunkModel.find(filter).lean()
    }

    async deleteChunks(user: RequestUser, fileKey: string) {
        const filter: Record<string, any> = { fileKey }
        if (user.role !== UserRole.Admin) filter.ownerId = user.userId
        const chunks = await this.chunkModel.find(filter).select('_id contentId').lean()
        if (chunks.length === 0) throw new NotFoundException('No chunks found for this fileKey')
        const ids = chunks.map((c) => String(c._id))
        await this.ragService.deleteVectorsByIds(ids)
        const result = await this.chunkModel.deleteMany({ _id: { $in: ids } })

        // Remove the file's lecture record too, unless other chunks still point at it.
        const contentIds = [...new Set(chunks.filter((c) => c.contentId).map((c) => String(c.contentId)))]
        for (const contentId of contentIds) {
            if (!(await this.chunkModel.exists({ contentId }))) await this.removeLecture(contentId)
        }
        return result
    }

    // One lecture record per uploaded file. Unpublished, so the title and video link
    // do not appear on the public GET /content/published listing.
    async createLecture(ownerId: string, lecture: { title: string; videoUrl?: string }): Promise<string> {
        const doc = await this.contentModel.create({
            title: lecture.title,
            videoUrl: lecture.videoUrl,
            ownerId: new Types.ObjectId(ownerId),
            isPublished: false
        })
        return String(doc._id)
    }

    async removeLecture(contentId: string) {
        await this.contentModel.deleteOne({ _id: contentId })
    }

    async getJobs() {
        const jobs = await this.queue.getJobs(['waiting', 'active', 'completed', 'failed'])
        return jobs.map(job => ({
            id: job.id,
            fileKey: job.data.fileKey,
            status: job.finishedOn ? 'completed' : job.failedReason ? 'failed' : job.processedOn ? 'active' : 'waiting',
            progress: job.progress(),
            error: job.failedReason,
            createdAt: new Date(job.timestamp),
            updatedAt: new Date(job.processedOn || job.timestamp)
        }))
    }

    async getJobStatus(jobId: string) {
        const job = await this.queue.getJob(jobId)
        if (!job) {
            throw new Error('Job not found')
        }
        return {
            id: job.id,
            fileKey: job.data.fileKey,
            status: job.finishedOn ? 'completed' : job.failedReason ? 'failed' : job.processedOn ? 'active' : 'waiting',
            progress: job.progress(),
            error: job.failedReason,
            createdAt: new Date(job.timestamp),
            updatedAt: new Date(job.processedOn || job.timestamp)
        }
    }
}
