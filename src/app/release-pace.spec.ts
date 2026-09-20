import '@angular/compiler';
import { describe, it, expect } from 'vitest';
import { groupReleasesByMinor, computeMinorReleasePace } from './release-utils';
import { Release } from './github';

describe('groupReleasesByMinor & computeMinorReleasePace', () => {
  it('should return empty arrays when no releases provided', () => {
    expect(groupReleasesByMinor([])).toEqual([]);
    expect(computeMinorReleasePace([])).toEqual([]);
  });

  it('should merge patch versions into minor version series and pick peak download count', () => {
    const rawReleases: any[] = [
      {
        tag_name: '0.9.2',
        name: 'Megingiard 0.9.2',
        published_at: '2026-09-06T16:26:53Z',
        assets: [{ download_count: 3933 }]
      },
      {
        tag_name: '0.9.1',
        name: 'Megingiard 0.9.1',
        published_at: '2026-09-06T15:58:25Z',
        assets: [{ download_count: 34 }]
      },
      {
        tag_name: '0.9.0',
        name: 'Megingiard 0.9.0',
        published_at: '2026-09-04T15:48:35Z',
        assets: [{ download_count: 1839 }]
      },
      {
        tag_name: '0.8.0',
        name: 'Megingiard 0.8.0',
        published_at: '2026-08-11T20:28:29Z',
        assets: [{ download_count: 4479 }]
      }
    ];

    const groups = groupReleasesByMinor(rawReleases as Release[]);
    expect(groups.length).toBe(2);

    // Oldest series: 0.8.x
    const g08 = groups[0];
    expect(g08.minorKey).toBe('0.8.x');
    expect(g08.maxReleaseDownloads).toBe(4479);
    expect(g08.peakReleaseTag).toBe('0.8.0');
    expect(g08.totalDownloadsAll).toBe(4479);

    // Newest series: 0.9.x
    const g09 = groups[1];
    expect(g09.minorKey).toBe('0.9.x');
    // Peak version in 0.9.x is 0.9.2 with 3933 downloads
    expect(g09.maxReleaseDownloads).toBe(3933);
    expect(g09.peakReleaseTag).toBe('0.9.2');
    // Total aggregated downloads in 0.9.x is 1839 + 34 + 3933 = 5806
    expect(g09.totalDownloadsAll).toBe(5806);
    expect(g09.releases.length).toBe(3);
  });

  it('should calculate pace across the entire minor version relevant timeframe without hotfix spikes', () => {
    const rawReleases: any[] = [
      {
        tag_name: '0.8.0',
        published_at: '2026-08-11T00:00:00Z',
        assets: [{ download_count: 2400 }]
      },
      {
        tag_name: '0.9.0',
        published_at: '2026-09-01T00:00:00Z', // 21 days after 0.8.0
        assets: [{ download_count: 1000 }]
      },
      {
        tag_name: '0.9.1',
        published_at: '2026-09-01T02:00:00Z', // 2 hours after 0.9.0
        assets: [{ download_count: 100 }]
      },
      {
        tag_name: '0.9.2',
        published_at: '2026-09-02T00:00:00Z', // 1 day after 0.9.0
        assets: [{ download_count: 2000 }]
      }
    ];

    // Simulated now: 2026-09-11 (10 days after 0.9.0 dropped)
    const fixedNow = new Date('2026-09-11T00:00:00Z');
    const paceList = computeMinorReleasePace(rawReleases as Release[], fixedNow);

    expect(paceList.length).toBe(2);

    // 0.8.x: Aug 11 to Sept 1 = 21 days
    const p08 = paceList[0];
    expect(p08.tag).toBe('0.8.x');
    expect(p08.durationDays).toBe(21);
    expect(p08.totalDownloads).toBe(2400);
    expect(p08.dailyAvg).toBeCloseTo(2400 / 21, 1);

    // 0.9.x: Sept 1 to Sept 11 = 10 days
    // Aggregated downloads = 1000 + 100 + 2000 = 3100
    // Daily average = 3100 / 10 = 310/day (NO 2-hour hotfix spike!)
    const p09 = paceList[1];
    expect(p09.tag).toBe('0.9.x');
    expect(p09.peakTag).toBe('0.9.2');
    expect(p09.durationDays).toBe(10);
    expect(p09.totalDownloads).toBe(3100);
    expect(p09.dailyAvg).toBe(310);
    expect(p09.dailyAvgFormatted).toBe('310');
    expect(p09.isCurrent).toBe(true);
  });
});
