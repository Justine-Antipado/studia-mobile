// Phase 6: AI usage and health — requests over time, per-feature latency and
// error rate, the campus daily limit, and the on/off switches. The switches
// and the limit live in settings.ai and are enforced by reserve_ai_request
// (migration 053) before any AI call, so turning one off reaches every phone.
import { useState } from 'react';
import * as aiRepo from '../data/aiRepository';
import DailyLimitForm from '../components/DailyLimitForm';
import FeatureToggles from '../components/FeatureToggles';
import { FEATURE_LABELS } from '../logic/constants';
import { formatDate, formatNumber, formatPercent } from '../../../core/logic/format';
import { BarChart, LineChart } from '../../../shared/components/Charts';
import EmptyState from '../../../shared/components/EmptyState';
import PageHeader from '../../../shared/components/PageHeader';
import { Skeleton, SkeletonCards } from '../../../shared/components/Skeleton';
import StatCard from '../../../shared/components/StatCard';
import { Card, Toast } from '../../../shared/components/ui';
import { useAsync, useToast } from '../../../shared/hooks';

export default function AiHealth() {
  const { data, error, loading, reload, setData } = useAsync((signal) => aiRepo.getAiHealth({ signal }), []);
  const [toggleBusy, setToggleBusy] = useState(null);
  const { toast, showToast, showError, clearToast } = useToast();

  const handleToggle = async (feature, enabled) => {
    setToggleBusy(feature);
    setData((prev) => prev && { ...prev, toggles: { ...prev.toggles, [feature]: enabled } });
    try {
      await aiRepo.updateAiFeature(feature, enabled);
      showToast(`${FEATURE_LABELS[feature].label} ${enabled ? 'enabled' : 'disabled'}.`);
    } catch (e) {
      setData((prev) => prev && { ...prev, toggles: { ...prev.toggles, [feature]: !enabled } });
      showError(e);
    } finally {
      setToggleBusy(null);
    }
  };

  const handleSaveLimit = async (limit) => {
    try {
      const saved = await aiRepo.saveDailyLimit(limit);
      const requestsQuota = saved.ai.dailyRequestLimit;
      setData((prev) => prev && { ...prev, quota: { ...prev.quota, requestsQuota } });
      showToast(`Daily AI limit set to ${formatNumber(requestsQuota)} requests.`);
    } catch (e) {
      showError(e);
    }
  };

  const avgLatency = data
    ? Math.round(data.featureHealth.reduce((sum, f) => sum + f.avgLatencyMs, 0) / data.featureHealth.length)
    : 0;
  const avgErrorRate = data
    ? data.featureHealth.reduce((sum, f) => sum + f.errorRatePct, 0) / data.featureHealth.length
    : 0;
  // Capped: lowering the limit below today's count would otherwise push the bar past 100%.
  const quotaUsedPct = data ? Math.min(100, Math.round((data.quota.requestsUsed / data.quota.requestsQuota) * 100)) : 0;

  return (
    <>
      <PageHeader title="AI health" subtitle="Requests, error rates, the daily limit and feature switches for the AI features." />

      {loading && (
        <>
          <SkeletonCards count={4} />
          <div className="grid-2-1">
            <Skeleton height={260} radius="var(--radius-lg)" />
            <Skeleton height={260} radius="var(--radius-lg)" />
          </div>
        </>
      )}

      {!loading && error && (
        <EmptyState
          tone="error"
          title="AI health could not load"
          message={error.message}
          action={
            <button type="button" className="btn btn-primary" onClick={reload}>
              Try again
            </button>
          }
        />
      )}

      {!loading && !error && data && (
        <>
          <div className="stat-grid stat-grid-4">
            <StatCard label="Requests this month" value={data.requestsTrend.at(-1)?.count ?? 0} />
            <StatCard label="Avg. latency" value={`${formatNumber(avgLatency)} ms`} />
            <StatCard label="Avg. error rate" value={formatPercent(avgErrorRate, 1)} />
            <StatCard label="Daily quota used" value={formatPercent(quotaUsedPct)} />
          </div>

          <div className="two-col">
            <Card title="AI requests over time">
              <LineChart data={data.requestsTrend} valueKey="count" labelKey="month" />
            </Card>
            <Card title="Requests by feature">
              <BarChart data={data.usageByFeature} valueKey="count" labelKey="feature" />
            </Card>
          </div>

          <div className="grid-2-1">
            <Card title="Feature switches" subtitle="Turn an AI feature off campus-wide without a deploy.">
              <FeatureToggles toggles={data.toggles} busyFeature={toggleBusy} onToggle={handleToggle} />
            </Card>
            <Card title="Campus daily limit" subtitle="When it is reached, AI answers stop for everyone until midnight.">
              <div
                className="meter"
                role="progressbar"
                aria-label="Daily AI request quota used"
                aria-valuenow={quotaUsedPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  style={{
                    width: `${quotaUsedPct}%`,
                    background: quotaUsedPct > 85 ? 'var(--red-strong)' : 'var(--primary)',
                  }}
                />
              </div>
              <p className="muted small">
                {formatNumber(data.quota.requestsUsed)} / {formatNumber(data.quota.requestsQuota)} requests used today
              </p>
              <p className="muted small">Resets {formatDate(data.quota.resetsOn)}</p>
              <DailyLimitForm
                limit={data.quota.requestsQuota}
                usedToday={data.quota.requestsUsed}
                onSave={handleSaveLimit}
              />
            </Card>
          </div>
        </>
      )}

      <Toast message={toast.message} kind={toast.kind} onDone={clearToast} />
    </>
  );
}
