import { Component, inject, computed, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';

export interface ReleasePaceItem {
  tag: string;
  name: string;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  durationText: string;
  dateRangeText: string;
  totalDownloads: number;
  dailyAvg: number;
  dailyAvgFormatted: string;
  isCurrent: boolean;
}

export function computeReleasePace(rawReleases: any[], now: Date = new Date()): ReleasePaceItem[] {
  if (!rawReleases || rawReleases.length === 0) return [];

  // Sort chronologically (oldest first)
  const sorted = [...rawReleases].sort((a, b) => {
    const tA = new Date(a.published_at || a.created_at).getTime();
    const tB = new Date(b.published_at || b.created_at).getTime();
    return tA - tB;
  });

  return sorted.map((r, idx) => {
    const startDate = new Date(r.published_at || r.created_at);
    const nextRelease = idx < sorted.length - 1 ? sorted[idx + 1] : null;
    const endDate = nextRelease 
      ? new Date(nextRelease.published_at || nextRelease.created_at) 
      : now;
    const isCurrent = !nextRelease;

    const diffMs = Math.max(endDate.getTime() - startDate.getTime(), 0);
    const rawDays = diffMs / (1000 * 60 * 60 * 24);
    // Clamp to at least 1 day to avoid division by zero or extreme spikes on freshly tagged releases
    const durationDays = Math.max(rawDays, 1);

    const totalDownloads = (r.assets ?? []).reduce(
      (sum: number, asset: any) => sum + (asset.download_count ?? 0), 
      0
    );

    const dailyAvg = totalDownloads / durationDays;
    const daysRounded = Math.round(durationDays * 10) / 10;
    const durationText = isCurrent 
      ? `${daysRounded}d active (current)`
      : `${daysRounded}d until ${nextRelease?.tag_name || 'next'}`;

    const startFmt = startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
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
      tag: r.tag_name,
      name: r.name || r.tag_name,
      startDate,
      endDate,
      durationDays,
      durationText,
      dateRangeText,
      totalDownloads,
      dailyAvg,
      dailyAvgFormatted,
      isCurrent
    };
  });
}

@Component({
  selector: 'app-release-pace-chart',
  imports: [DecimalPipe],
  template: `
    <div class="data-card svg-chart-card">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Release Download Pace</h3>
          <p class="card-subtitle">Average downloads/day from release until next version dropped</p>
        </div>
        <div class="header-badges">
          @if (peakPace(); as peak) {
            <span class="badge peak-badge">Peak: {{ peak.dailyAvgFormatted }}/d ({{ peak.tag }})</span>
          }
          <span class="badge">Daily Velocity</span>
        </div>
      </div>

      <div class="chart-container">
        @if (releasePace().length > 0) {
          <div class="svg-chart-wrap">
            <svg viewBox="0 0 600 180" 
                 class="svg-chart" 
                 [class.has-hovered]="hoveredIndex() !== null"
                 preserveAspectRatio="none">
              <defs>
                <linearGradient id="paceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.30"/>
                  <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.00"/>
                </linearGradient>
                <linearGradient id="barGlow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.22"/>
                  <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.03"/>
                </linearGradient>
              </defs>

              <!-- Horizontal Grid lines -->
              <line x1="0" y1="15" x2="600" y2="15" stroke="rgba(255,255,255,0.03)" stroke-width="1" />
              <line x1="0" y1="85" x2="600" y2="85" stroke="rgba(255,255,255,0.03)" stroke-width="1" />
              <line x1="0" y1="155" x2="600" y2="155" stroke="rgba(255,255,255,0.03)" stroke-width="1" />
              
              <!-- Subtle vertical pillar columns for each release to accentuate rate -->
              @for (pt of chartPaths().points; track pt.tag; let idx = $index) {
                <rect [attr.x]="pt.x - (columnWidth() / 2)" 
                      [attr.y]="pt.y" 
                      [attr.width]="columnWidth()" 
                      [attr.height]="180 - pt.y" 
                      rx="3"
                      class="pace-pillar"
                      [class.active]="hoveredIndex() === idx" />
              }

              <!-- Area & Line (if more than 1 point) -->
              @if (releasePace().length > 1) {
                <path [attr.d]="chartPaths().area" fill="url(#paceGrad)" />
                <path [attr.d]="chartPaths().line" fill="none" stroke="#06b6d4" stroke-width="2.5" stroke-linecap="round" />
              }

              <!-- Full-height transparent hit area and interactive point group -->
              @for (pt of chartPaths().points; track pt.tag; let idx = $index) {
                <g class="chart-point-group"
                   [class.active]="hoveredIndex() === idx"
                   (mouseenter)="hoveredIndex.set(idx)"
                   (mouseleave)="hoveredIndex.set(null)">
                  <!-- Invisible vertical hit area -->
                  <rect [attr.x]="pt.x - Math.max(columnWidth(), 24) / 2" 
                        y="0" 
                        [attr.width]="Math.max(columnWidth(), 24)" 
                        height="180" 
                        fill="transparent" 
                        class="column-hitbox" />
                  <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="4" fill="#06b6d4" stroke="#fff" stroke-width="1.5" class="chart-point" />
                  <text [attr.x]="pt.x" [attr.y]="pt.y - 15" text-anchor="middle" class="chart-value-label pace-label">
                    {{ pt.dailyAvgFormatted }}/d
                  </text>
                </g>
              }
            </svg>

            <!-- Interactive X-Axis Labels -->
            <div class="chart-x-axis">
              @for (pt of chartPaths().points; track pt.tag; let idx = $index) {
                @if ($first || $last || idx === Math.floor(chartPaths().points.length / 2) || hoveredIndex() === idx) {
                  <span class="axis-label" 
                        [class.active]="hoveredIndex() === idx" 
                        [style.left.%]="(pt.x / 600) * 100">
                    {{ pt.tag }}
                  </span>
                }
              }
            </div>
          </div>

          <!-- Bottom Info / Inspection Details Bar -->
          <div class="pace-inspection-bar">
            @if (activeHoveredItem(); as active) {
              <div class="inspect-row active-inspect">
                <span class="inspect-tag">🏷️ <strong>{{ active.tag }}</strong></span>
                <span class="inspect-rate">⚡ <strong>{{ active.dailyAvgFormatted }}</strong> downloads/day</span>
                <span class="inspect-duration">⏱️ {{ active.durationText }}</span>
                <span class="inspect-total">📦 {{ active.totalDownloads | number }} total</span>
              </div>
            } @else {
              <div class="chart-legend">
                <div class="legend-item"><span class="legend-dot pace-dot"></span> Avg. Downloads / Day</div>
                <div class="legend-item"><span class="legend-dot pace-bar-dot"></span> Release Window Velocity</div>
              </div>
            }
          </div>
        } @else {
          <div class="empty-state-placeholder">
            <span>No release downloads found.</span>
          </div>
        }
      </div>
    </div>
  `,
  styleUrl: './release-pace-chart.scss',
})
export class ReleasePaceChart {
  protected readonly githubService = inject(GithubService);
  protected readonly Math = Math;
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly releasePace = computed<ReleasePaceItem[]>(() => {
    const rawReleases = this.githubService.summary()?.releases ?? [];
    return computeReleasePace(rawReleases);
  });

  protected readonly peakPace = computed(() => {
    const list = this.releasePace();
    if (list.length === 0) return null;
    return list.reduce((max, item) => (item.dailyAvg > max.dailyAvg ? item : max), list[0]);
  });

  protected readonly activeHoveredItem = computed(() => {
    const idx = this.hoveredIndex();
    if (idx === null) return null;
    const list = this.releasePace();
    return list[idx] ?? null;
  });

  protected readonly columnWidth = computed(() => {
    const N = this.releasePace().length;
    if (N === 0) return 0;
    return Math.max(8, Math.min(32, (500 / N) * 0.45));
  });

  protected readonly chartPaths = computed(() => {
    const history = this.releasePace();
    const N = history.length;
    if (N === 0) return { line: '', area: '', points: [] as (ReleasePaceItem & { x: number; y: number })[] };

    const width = 600;
    const height = 180;
    const bottomY = height;
    const maxPace = Math.max(...history.map(h => h.dailyAvg), 1);
    const dx = N > 1 ? width / (N - 1) : 0;

    const points: string[] = [];
    const pointsList: (ReleasePaceItem & { x: number; y: number })[] = [];

    for (let i = 0; i < N; i++) {
      const h = history[i];
      const x = N > 1 ? i * dx : width / 2;
      const y = height - (h.dailyAvg / maxPace) * 140 - 15;

      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      pointsList.push({
        ...h,
        x,
        y,
      });
    }

    const line = N > 1 ? 'M ' + points.join(' L ') : '';
    const area = N > 1 ? `${line} L ${width},${bottomY} L 0,${bottomY} Z` : '';

    return { line, area, points: pointsList };
  });
}
