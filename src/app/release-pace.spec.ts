import '@angular/compiler';
import { describe, it, expect } from 'vitest';
import { computeReleasePace } from './release-pace-chart';

describe('computeReleasePace', () => {
  it('should return empty array when no releases provided', () => {
    expect(computeReleasePace([])).toEqual([]);
    expect(computeReleasePace(null as any)).toEqual([]);
  });

  it('should calculate downloads per day until next release drops', () => {
    const releases = [
      {
        tag_name: 'v2.0.0',
        name: 'Version 2.0.0',
        published_at: '2024-01-21T00:00:00Z',
        assets: [{ download_count: 500 }]
      },
      {
        tag_name: 'v1.0.0',
        name: 'Version 1.0.0',
        published_at: '2024-01-01T00:00:00Z',
        assets: [{ download_count: 1000 }, { download_count: 1000 }]
      }
    ];

    // Simulated "now" for test stability: 2024-01-31 (10 days after v2.0.0)
    const fixedNow = new Date('2024-01-31T00:00:00Z');
    const result = computeReleasePace(releases, fixedNow);

    expect(result.length).toBe(2);

    // v1.0.0 is oldest (index 0)
    const v1 = result[0];
    expect(v1.tag).toBe('v1.0.0');
    expect(v1.totalDownloads).toBe(2000);
    expect(v1.durationDays).toBe(20); // Jan 1 to Jan 21 = 20 days
    expect(v1.dailyAvg).toBe(100); // 2000 / 20 = 100
    expect(v1.dailyAvgFormatted).toBe('100');
    expect(v1.isCurrent).toBe(false);

    // v2.0.0 is newest (index 1)
    const v2 = result[1];
    expect(v2.tag).toBe('v2.0.0');
    expect(v2.totalDownloads).toBe(500);
    expect(v2.durationDays).toBe(10); // Jan 21 to Jan 31 = 10 days
    expect(v2.dailyAvg).toBe(50); // 500 / 10 = 50
    expect(v2.dailyAvgFormatted).toBe('50');
    expect(v2.isCurrent).toBe(true);
  });

  it('should clamp duration to minimum of 1 day for same-day releases', () => {
    const releases = [
      {
        tag_name: 'v1.0.0',
        published_at: '2024-05-01T10:00:00Z',
        assets: [{ download_count: 40 }]
      },
      {
        tag_name: 'v1.0.1',
        published_at: '2024-05-01T12:00:00Z', // 2 hours later
        assets: [{ download_count: 10 }]
      }
    ];

    const fixedNow = new Date('2024-05-01T14:00:00Z');
    const result = computeReleasePace(releases, fixedNow);

    expect(result[0].durationDays).toBe(1);
    expect(result[0].dailyAvg).toBe(40); // 40 / 1 = 40
  });

  it('should handle single release and calculate pace until today', () => {
    const releases = [
      {
        tag_name: 'v1.0.0',
        published_at: '2024-06-01T00:00:00Z',
        assets: [{ download_count: 140 }]
      }
    ];

    const fixedNow = new Date('2024-06-08T00:00:00Z'); // 7 days later
    const result = computeReleasePace(releases, fixedNow);

    expect(result.length).toBe(1);
    expect(result[0].tag).toBe('v1.0.0');
    expect(result[0].durationDays).toBe(7);
    expect(result[0].dailyAvg).toBe(20); // 140 / 7 = 20
    expect(result[0].isCurrent).toBe(true);
  });
});
