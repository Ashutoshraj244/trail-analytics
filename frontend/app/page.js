'use client';

import { Users, ListTree, Activity, Clock, ArrowDownRight, Eye } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useOverview } from '@/hooks/useOverview';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { KpiCard } from '@/components/dashboard/KpiCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LineSeriesChart } from '@/components/charts/LineSeriesChart';
import { EventDistributionBars } from '@/components/charts/EventDistributionBars';
import { formatDuration, formatNumber } from '@/lib/utils';
export default function OverviewPage() {
  const {
    projectId,
    days
  } = useProject();
  const {
    data,
    isLoading,
    isError
  } = useOverview(projectId, days);
  if (isLoading) {
    return <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({
          length: 6
        }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>;
  }
  if (isError || !data) {
    return <Card>
        <EmptyState icon={Activity} title="Couldn't load the overview" description="Make sure the backend is running and reachable at NEXT_PUBLIC_API_URL." />
      </Card>;
  }
  const {
    overview,
    dailySessions,
    dailyPageViews,
    eventDistribution
  } = data;
  const hasAnyData = overview.totalSessions > 0;
  return <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Total users" value={formatNumber(overview.totalUsers)} icon={Users} />
        <KpiCard label="Total sessions" value={formatNumber(overview.totalSessions)} icon={ListTree} tone="teal" />
        <KpiCard label="Total events" value={formatNumber(overview.totalEvents)} icon={Activity} />
        <KpiCard label="Page views" value={formatNumber(overview.totalPageViews)} icon={Eye} />
        <KpiCard label="Avg session" value={formatDuration(overview.avgSessionDuration)} icon={Clock} tone="amber" />
        <KpiCard label="Bounce rate" value={`${overview.bounceRate}`} suffix="%" icon={ArrowDownRight} tone="rose" />
      </div>

      {!hasAnyData ? <Card>
          <EmptyState icon={Activity} title="No data yet for this project" description={`Embed the tracker with projectId "${projectId}" on a site and visit a few pages — numbers show up here within seconds.`} />
        </Card> : <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardTitle>Sessions over time</CardTitle>
                <CardDescription>Daily session count for the last {overview.rangeDays} days</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <LineSeriesChart data={dailySessions} color="amber" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Event mix</CardTitle>
                <CardDescription>Share of activity by type</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <EventDistributionBars data={eventDistribution} />
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <div>
                <CardTitle>Page views over time</CardTitle>
                <CardDescription>Daily page_view events for the last {overview.rangeDays} days</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <LineSeriesChart data={dailyPageViews} color="teal" height={200} />
            </CardContent>
          </Card>
        </div>}
    </div>;
}