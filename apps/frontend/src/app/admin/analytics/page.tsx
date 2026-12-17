'use client'

import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { apiClient } from '@/lib/api'
import {
  BarChart3,
  TrendingUp,
  MessageSquare,
  FileText,
  Clock,
  Target,
  AlertTriangle,
  Loader2,
} from 'lucide-react'

export default function AnalyticsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => apiClient.getAnalytics(),
  })

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <p className="text-sm text-destructive">
          Failed to load analytics. Make sure you are logged in as an admin.
        </p>
      </div>
    )
  }

  const maxDaily = Math.max(...data.dailyQueries.map((d) => d.count), 1)
  const maxPopular = Math.max(...data.popularQueries.map((q) => q.count), 1)

  const metrics = [
    { title: 'Total Queries', value: data.totalQueries.toLocaleString(), icon: MessageSquare },
    { title: 'On-topic Answer Rate', value: `${data.groundedRate}%`, icon: Target },
    { title: 'Content Files', value: data.totalFiles.toLocaleString(), icon: FileText },
    { title: 'Avg Response Time', value: `${data.avgResponseTime}s`, icon: Clock },
  ]

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Analytics Dashboard</h1>
        <p className="text-muted-foreground">
          Usage and retrieval quality, computed from real query logs
        </p>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {metrics.map((metric) => (
          <Card key={metric.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{metric.title}</CardTitle>
              <metric.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metric.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {data.totalQueries === 0 ? (
        <Card>
          <CardContent className="text-center py-12 text-muted-foreground">
            <MessageSquare className="h-10 w-10 mx-auto mb-3" />
            <p className="text-sm">No questions have been asked yet.</p>
            <p className="text-xs">Analytics populate as students use the chat.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Popular Queries */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Popular Queries
                </CardTitle>
              </CardHeader>
              <CardContent>
                {data.popularQueries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No queries yet.</p>
                ) : (
                  <div className="space-y-4">
                    {data.popularQueries.map((item, index) => (
                      <div key={index} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium truncate flex-1">{item.query}</span>
                          <Badge variant="outline">{item.count}</Badge>
                        </div>
                        <div className="w-full bg-secondary rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full transition-all"
                            style={{ width: `${(item.count / maxPopular) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Content Gaps */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5" />
                  Content Gaps
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Questions about your course topics that the AI could not answer from existing content — candidates for new material.
                </p>
              </CardHeader>
              <CardContent>
                {data.unansweredQueries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No content gaps — every question was answered from content.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.unansweredQueries.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-2 p-2.5 border rounded-lg"
                      >
                        <span className="text-sm truncate flex-1">{item.query}</span>
                        <Badge variant="secondary">{item.count}×</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Daily Query Volume */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Daily Query Volume (Last 7 Days)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-end justify-between h-48 gap-2">
                {data.dailyQueries.map((day, index) => (
                  <div key={index} className="flex-1 flex flex-col items-center justify-end h-full">
                    <span className="text-xs font-medium mb-1">{day.count}</span>
                    <div
                      className="w-full bg-primary rounded-t transition-all"
                      style={{ height: `${(day.count / maxDaily) * 100}%`, minHeight: day.count ? '4px' : '0' }}
                    />
                    <span className="text-xs text-muted-foreground mt-1">
                      {new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
