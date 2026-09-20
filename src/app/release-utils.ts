import { Release } from './github';

/**
 * Extracts a minor version key (e.g. '0.9.x', 'v1.2.x') from a semver-like tag.
 * Falls back to the original tag if not matching major.minor.
 */
export function getMinorVersionKey(tag: string): string {
  if (!tag) return 'unknown';
  const match = tag.match(/^(v?\d+\.\d+)/);
  return match ? `${match[1]}.x` : tag;
}

export interface MinorReleaseGroup {
  minorKey: string;
  startDate: Date;
  releases: Release[];
  maxReleaseDownloads: number;
  peakReleaseTag: string;
  totalDownloadsAll: number;
}

/**
 * Groups releases chronologically by minor version (e.g. 0.9.0, 0.9.1 -> 0.9.x).
 * For each minor series, tracks:
 * - Start date (earliest published release in the series)
 * - The version that has the most downloads (for absolute downloads graph)
 * - The aggregated total downloads across all versions in the series (for per-day pace graph)
 */
export function groupReleasesByMinor(rawReleases: Release[]): MinorReleaseGroup[] {
  if (!rawReleases || rawReleases.length === 0) return [];

  // Sort chronologically (oldest first)
  const sorted = [...rawReleases].sort((a, b) => {
    const tA = new Date(a.published_at || a.created_at).getTime();
    const tB = new Date(b.published_at || b.created_at).getTime();
    return tA - tB;
  });

  const groupMap = new Map<string, Release[]>();
  for (const r of sorted) {
    const key = getMinorVersionKey(r.tag_name);
    if (!groupMap.has(key)) {
      groupMap.set(key, []);
    }
    groupMap.get(key)!.push(r);
  }

  return Array.from(groupMap.entries()).map(([key, list]) => {
    const firstRelease = list[0];
    const startDate = new Date(firstRelease.published_at || firstRelease.created_at);

    let totalDownloadsAll = 0;
    let maxReleaseDownloads = 0;
    let peakReleaseTag = firstRelease.tag_name;

    for (const item of list) {
      const itemDownloads = (item.assets ?? []).reduce(
        (sum, a) => sum + (a.download_count ?? 0),
        0
      );
      totalDownloadsAll += itemDownloads;
      if (itemDownloads >= maxReleaseDownloads) {
        maxReleaseDownloads = itemDownloads;
        peakReleaseTag = item.tag_name;
      }
    }

    return {
      minorKey: key,
      startDate,
      releases: list,
      maxReleaseDownloads,
      peakReleaseTag,
      totalDownloadsAll
    };
  });
}

export interface MinorPaceItem {
  tag: string;
  name: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  durationText: string;
  dateRangeText: string;
  totalDownloads: number;
  peakTag: string;
  patches: string[];
  dailyAvg: number;
  dailyAvgFormatted: string;
  isCurrent: boolean;
}

/**
 * Calculates downloads per day for each minor version across its relevant timeframe
 * (from the day the minor version first released until the next minor version dropped).
 */
export function computeMinorReleasePace(rawReleases: Release[], now: Date = new Date()): MinorPaceItem[] {
  const groups = groupReleasesByMinor(rawReleases);
  if (groups.length === 0) return [];

  return groups.map((g, idx) => {
    const nextGroup = idx < groups.length - 1 ? groups[idx + 1] : null;
    const endDate = nextGroup ? nextGroup.startDate : now;
    const isCurrent = !nextGroup;

    const diffMs = Math.max(endDate.getTime() - g.startDate.getTime(), 0);
    const rawDays = diffMs / (1000 * 60 * 60 * 24);
    const durationDays = Math.max(rawDays, 1);

    // Calculate downloads for the whole minor version's relevant time frame
    const dailyAvg = g.totalDownloadsAll / durationDays;
    const daysRounded = Math.round(durationDays * 10) / 10;
    const durationText = isCurrent 
      ? `${daysRounded}d active (current)`
      : `${daysRounded}d until ${nextGroup?.minorKey || 'next'}`;

    const startFmt = g.startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const endFmt = isCurrent
      ? 'Today'
      : endDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const dateRangeText = `${startFmt} → ${endFmt}`;

    let dailyAvgFormatted: string;
    if (dailyAvg >= 100) {
      dailyAvgFormatted = Math.round(dailyAvg).toLocaleString();
    } else if (dailyAvg >= 1) {
      dailyAvgFormatted = Number.isInteger(dailyAvg) ? dailyAvg.toString() : dailyAvg.toFixed(1);
    } else if (dailyAvg > 0) {
      dailyAvgFormatted = dailyAvg.toFixed(2);
    } else {
      dailyAvgFormatted = '0';
    }

    return {
      tag: g.minorKey,
      name: `${g.minorKey} (${g.releases.map(r => r.tag_name).join(', ')})`,
      startDate: g.startDate,
      endDate,
      durationDays,
      durationText,
      dateRangeText,
      totalDownloads: g.totalDownloadsAll,
      peakTag: g.peakReleaseTag,
      patches: g.releases.map(r => r.tag_name),
      dailyAvg,
      dailyAvgFormatted,
      isCurrent
    };
  });
}
