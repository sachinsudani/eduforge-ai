import { Body, Controller, Post, Get, Delete, UploadedFile, UseGuards, UseInterceptors, Req, BadRequestException, Param, Query } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard'
import { InjectQueue } from '@nestjs/bull'
import { Queue } from 'bull'
import type { Express } from 'express'
import { UploadService } from './upload.service'
import { UploadSubtitlesDto } from './dto/upload-subtitles.dto'

@Controller('upload')
export class UploadController {
    constructor(
        @InjectQueue('upload-processing') private readonly queue: Queue,
        private readonly uploadService: UploadService
    ) { }

    @Post('subtitles')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
    async uploadSubtitles(@UploadedFile() file: Express.Multer.File, @Body() body: UploadSubtitlesDto, @Req() req: any) {
        if (!file) throw new BadRequestException('file is required')
        const mime = file.mimetype || ''
        const name = file.originalname || 'upload.txt'
        if (!/srt|vtt/i.test(mime) && !/\.(srt|vtt)$/i.test(name)) {
            throw new BadRequestException('Only SRT or VTT files are allowed')
        }
        const fileKey = `${Date.now()}-${name}`
        // A lecture record carries the title and video link that chat sources show.
        const contentId = await this.uploadService.createLecture(req.user.userId, {
            title: body.title || name.replace(/\.(srt|vtt)$/i, ''),
            videoUrl: body.videoUrl
        })
        await this.queue.add('parse-subtitles', {
            fileKey,
            ownerId: req.user.userId,
            contentId,
            mimeType: mime,
            bufferBase64: file.buffer.toString('base64')
        }, {
            removeOnComplete: { age: 24 * 3600, count: 100 },
            removeOnFail: { age: 7 * 24 * 3600 }
        })
        return { queued: true, fileKey }
    }

    @Get('chunks')
    @UseGuards(JwtAuthGuard)
    async getSubtitleChunks(@Req() req: any, @Query('fileKey') fileKey?: string) {
        return this.uploadService.getChunks(req.user, fileKey)
    }

    @Delete('chunks/:fileKey')
    @UseGuards(JwtAuthGuard)
    async deleteSubtitleChunks(@Req() req: any, @Param('fileKey') fileKey: string) {
        await this.uploadService.deleteChunks(req.user, fileKey)
        return { message: 'Chunks deleted successfully' }
    }

    @Get('jobs')
    @UseGuards(JwtAuthGuard)
    async getJobs() {
        return this.uploadService.getJobs()
    }

    @Get('jobs/:jobId')
    @UseGuards(JwtAuthGuard)
    async getJobStatus(@Param('jobId') jobId: string) {
        return this.uploadService.getJobStatus(jobId)
    }
}
