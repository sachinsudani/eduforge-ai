import { Injectable } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model } from 'mongoose'
import { User, UserDocument } from '../users/schemas/user.schema'
import { SubtitleChunk, SubtitleChunkDocument } from '../upload/schemas/subtitle-chunk.schema'
import { QueryLog, QueryLogDocument } from '../rag/schemas/query-log.schema'

const DAY_MS = 24 * 60 * 60 * 1000

@Injectable()
export class AnalyticsService {
    constructor(
        @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
        @InjectModel(SubtitleChunk.name) private readonly chunkModel: Model<SubtitleChunkDocument>,
        @InjectModel(QueryLog.name) private readonly queryLogModel: Model<QueryLogDocument>
    ) { }

    async getAnalytics() {
        const [totalUsers, totalFiles, totals, popularQueries, unansweredRaw, dailyRaw, recent] =
            await Promise.all([
                this.userModel.countDocuments(),
                this.chunkModel.distinct('fileKey').then((keys) => keys.length),
                this.queryLogModel.aggregate([
                    {
                        $group: {
                            _id: null,
                            totalQueries: { $sum: 1 },
                            groundedQueries: { $sum: { $cond: ['$grounded', 1, 0] } },
                            answeredQueries: { $sum: { $cond: [{ $gt: ['$citedCount', 0] }, 1, 0] } },
                            avgLatencyMs: { $avg: '$latencyMs' }
                        }
                    }
                ]),
                this.queryLogModel.aggregate([
                    { $group: { _id: { $toLower: { $trim: { input: '$query' } } }, count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                    { $limit: 5 }
                ]),
                // Content gaps: questions that matched course topics but that the
                // answer could not actually cite. Requires matchCount > 0, which
                // excludes greetings and wholly unrelated questions.
                this.queryLogModel.aggregate([
                    { $match: { citedCount: 0, matchCount: { $gt: 0 } } },
                    { $group: { _id: { $toLower: { $trim: { input: '$query' } } }, count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                    { $limit: 5 }
                ]),
                this.queryLogModel.aggregate([
                    { $match: { createdAt: { $gte: new Date(Date.now() - 6 * DAY_MS) } } },
                    {
                        $group: {
                            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                            count: { $sum: 1 }
                        }
                    }
                ]),
                this.queryLogModel.find().sort({ createdAt: -1 }).limit(8).lean()
            ])

        const t = totals[0] ?? { totalQueries: 0, groundedQueries: 0, answeredQueries: 0, avgLatencyMs: 0 }
        const totalQueries = t.totalQueries

        return {
            totalUsers,
            totalFiles,
            totalQueries,
            answeredQueries: t.answeredQueries,
            // Share of on-topic questions (those that retrieved content) that the
            // answer could actually cite. Greetings are excluded from the base.
            groundedRate: t.groundedQueries ? Math.round((t.answeredQueries / t.groundedQueries) * 100) : 0,
            avgResponseTime: Math.round((t.avgLatencyMs || 0) / 100) / 10, // seconds, 1 decimal
            popularQueries: popularQueries.map((q) => ({ query: q._id, count: q.count })),
            unansweredQueries: unansweredRaw.map((q) => ({ query: q._id, count: q.count })),
            dailyQueries: this.fillDailyGaps(dailyRaw),
            recentActivity: recent.map((log) => ({
                type: log.citedCount > 0 ? 'answered' : 'unanswered',
                description: log.query,
                timestamp: (log as any).createdAt
            }))
        }
    }

    // Ensure the chart always has 7 contiguous days, backfilling zeros.
    private fillDailyGaps(raw: Array<{ _id: string; count: number }>) {
        const byDate = new Map(raw.map((r) => [r._id, r.count]))
        const days: Array<{ date: string; count: number }> = []
        for (let i = 6; i >= 0; i--) {
            const date = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10)
            days.push({ date, count: byDate.get(date) ?? 0 })
        }
        return days
    }
}
