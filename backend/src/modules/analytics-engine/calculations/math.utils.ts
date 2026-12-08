import { BadRequestException } from '@nestjs/common';
import { AnalyticsFilterParams, AnalyticsTimeframe, AppliedAnalyticsFilters, TrendDelta } from '../analytics.types';

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Returns null whenever the denominator is <= 0 or inputs are non-finite.
 * Never fabricates a fallback percentage such as 50 or 65.
 */
export function calculatePercentage(part: number, total: number, decimals = 2): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  const bounded = Math.max(0, part);
  return roundTo((bounded / total) * 100, decimals);
}

export function calculateRoundedPercentage(part: number, total: number): number | null {
  return calculatePercentage(part, total, 0);
}

/**
 * Returns null if there are no valid numeric values.
 */
export function calculateAverage(values: Array<number | null | undefined>, decimals = 2): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return null;
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return roundTo(sum / valid.length, decimals);
}

export function calculateTrendDelta(current: number | null, previous: number | null, unit = '%'): TrendDelta {
  if (current === null || previous === null || !Number.isFinite(current) || !Number.isFinite(previous)) {
    return {
      delta: null,
      direction: 'none',
      label: 'Insufficient prior baseline',
    };
  }
  const diff = roundTo(current - previous, 1);
  if (Math.abs(diff) < 0.05) {
    return {
      delta: 0,
      direction: 'flat',
      label: `0${unit} vs prior period`,
    };
  }
  const prefix = diff > 0 ? '+' : '';
  return {
    delta: diff,
    direction: diff > 0 ? 'up' : 'down',
    label: `${prefix}${diff}${unit} vs prior period`,
  };
}

export function calculateRelativePercentChange(currentCount: number, previousCount: number): TrendDelta {
  if (!Number.isFinite(currentCount) || !Number.isFinite(previousCount) || previousCount <= 0) {
    return {
      delta: null,
      direction: 'none',
      label: currentCount > 0 ? 'First active period' : 'No activity recorded',
    };
  }
  const pctChange = roundTo(((currentCount - previousCount) / previousCount) * 100, 1);
  if (Math.abs(pctChange) < 0.05) {
    return {
      delta: 0,
      direction: 'flat',
      label: '0% vs prior period',
    };
  }
  const prefix = pctChange > 0 ? '+' : '';
  return {
    delta: pctChange,
    direction: pctChange > 0 ? 'up' : 'down',
    label: `${prefix}${pctChange}% vs prior period`,
  };
}

export function normalizeTimeframe(raw?: string): AnalyticsTimeframe {
  const val = (raw || '').trim().toLowerCase();
  if (!val || val === 'all' || val === 'all time' || val === 'all dates') return 'all';
  if (val === '7d' || val === 'last 7 days' || val === '7 days') return '7d';
  if (val === '30d' || val === 'last 30 days' || val === '30 days') return '30d';
  if (val === '90d' || val === 'last 90 days' || val === 'this quarter') return '90d';
  if (val === '6m' || val === 'last 6 months') return '6m';
  if (val === '1y' || val === 'this year' || val === '1 year') return '1y';
  if (val === 'custom') return 'custom';
  return 'all';
}

export interface ResolvedDateRange {
  timeframe: AnalyticsTimeframe;
  start: Date | null;
  end: Date | null;
  appliedFilters: AppliedAnalyticsFilters;
}

function parseFilterDate(raw: string, boundary: 'start' | 'end'): Date {
  const trimmed = raw.trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = isDateOnly
    ? new Date(boundary === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`)
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid ${boundary === 'start' ? 'startDate' : 'endDate'} value: ${raw}`);
  }
  return parsed;
}

export function resolveAnalyticsFilters(filters?: AnalyticsFilterParams, now = new Date()): ResolvedDateRange {
  const validStart = filters?.startDate?.trim() ? parseFilterDate(filters.startDate, 'start') : null;
  const validEnd = filters?.endDate?.trim() ? parseFilterDate(filters.endDate, 'end') : null;

  let timeframe = normalizeTimeframe(filters?.timeframe);
  if (validStart || validEnd) {
    timeframe = 'custom';
  }

  let start: Date | null = validStart;
  let end: Date | null = validEnd;

  if (timeframe !== 'custom') {
    end = now;
    switch (timeframe) {
      case '7d': {
        start = new Date(now);
        start.setDate(start.getDate() - 7);
        break;
      }
      case '30d': {
        start = new Date(now);
        start.setDate(start.getDate() - 30);
        break;
      }
      case '90d': {
        start = new Date(now);
        start.setDate(start.getDate() - 90);
        break;
      }
      case '6m': {
        start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        break;
      }
      case '1y': {
        start = new Date(now.getFullYear(), 0, 1);
        break;
      }
      case 'all':
      default: {
        start = null;
        end = null;
        break;
      }
    }
  }

  if (start && end && start > end) {
    throw new BadRequestException('startDate must be before or equal to endDate.');
  }

  return {
    timeframe,
    start,
    end,
    appliedFilters: {
      timeframe,
      startDate: start ? start.toISOString() : null,
      endDate: end ? end.toISOString() : null,
      divisionId: filters?.divisionId?.trim() || null,
      courseId: filters?.courseId?.trim() || null,
      subject: filters?.subject?.trim() || null,
    },
  };
}

export function isWithinRange(dateValue: Date | string | null | undefined, start: Date | null, end: Date | null): boolean {
  if (!start && !end) return true;
  if (!dateValue) return false;
  const dt = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return false;
  if (start && dt < start) return false;
  if (end && dt > end) return false;
  return true;
}

export function computeConsecutiveStudyStreak(dates: Array<Date | string>, referenceNow = new Date()): number {
  if (!dates.length) return 0;
  const dayKeys = new Set<string>();
  for (const d of dates) {
    const dt = d instanceof Date ? d : new Date(d);
    if (!Number.isNaN(dt.getTime())) {
      dayKeys.add(`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`);
    }
  }
  if (dayKeys.size === 0) return 0;

  const cursor = new Date(referenceNow);
  cursor.setHours(0, 0, 0, 0);

  const keyFor = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  // Allow streak to continue if user studied today OR yesterday (hasn't lost streak today yet)
  if (!dayKeys.has(keyFor(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dayKeys.has(keyFor(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (dayKeys.has(keyFor(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
