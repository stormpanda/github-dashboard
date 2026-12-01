import { Component, inject, computed, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';
import { computeMinorReleasePace, MinorPaceItem } from './release-utils';

export type { MinorPaceItem as ReleasePaceItem };
export { computeMinorReleasePace as computeReleasePace };

interface PacePoint extends MinorPaceItem {
  x: number;
  xPct: number;
  y: number;
  yPct: number;
}

@Component({
  selector: 'app-release-pace-chart',
  imports: [DecimalPipe],
  template: `
    <section class="data-card svg-chart-card" aria-label="Release Download Pace Chart">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Release Download Pace</h3>
          <p class="card-subtitle">Average downloads/day across minor release lifecycles</p>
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
          <div class="chart-stage" (mouseleave)="hoveredIndex.set(null)">
            <div class="chart-y-axis" aria-hidden="true">
              <span>{{ formatAxisTick(chartModel().maxPace) }}/d</span>
              <span>{{ formatAxisTick(chartModel().midPace) }}/d</span>
              <span>0</span>
            </div>

            <div class="chart-plot-area">
              <svg viewBox="0 0 600 180" class="svg-chart" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="paceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.30"/>
                    <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.00"/>
                  </linearGradient>
                </defs>

                <line x1="0" y1="12" x2="600" y2="12" stroke="rgba(255,255,255,0.06)" stroke-width="1" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="92" x2="600" y2="92" stroke="rgba(255,255,255,0.05)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="172" x2="600" y2="172" stroke="rgba(255,255,255,0.08)" stroke-width="1" vector-effect="non-scaling-stroke" />

                <!-- Subtle vertical pillar columns -->
                @for (pt of chartModel().points; track pt.tag; let idx = $index) {
                  <rect [attr.x]="pt.x - (columnWidth() / 2)"
                        [attr.y]="pt.y"
                        [attr.width]="columnWidth()"
                        [attr.height]="172 - pt.y"
                        rx="3"
                        class="pace-pillar"
                        [class.active]="hoveredIndex() === idx" />
                }

                @if (releasePace().length > 1) {
                  <path [attr.d]="chartModel().area" fill="url(#paceGrad)" />
                  <path [attr.d]="chartModel().line" fill="none" stroke="#06b6d4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                }
              </svg>

              @if (activePoint(); as active) {
                <div class="chart-crosshair" [style.left.%]="active.xPct" aria-hidden="true"></div>
              }

              <div class="chart-markers-layer" aria-hidden="true">
                @for (pt of chartModel().points; track pt.tag; let idx = $index) {
                  <span class="chart-dot always-visible pace-dot-marker"
                        [class.active]="hoveredIndex() === idx"
                        [style.left.%]="pt.xPct"
                        [style.top.%]="pt.yPct"></span>
                }
              </div>

              <div class="chart-hitboxes">
                @for (pt of chartModel().points; track pt.tag; let idx = $index) {
                  <button type="button"
                          class="chart-hitbox"
                          [style.left.%]="pt.xPct"
                          [style.width.%]="hitboxWidthPct()"
                          (mouseenter)="hoveredIndex.set(idx)"
                          (focus)="hoveredIndex.set(idx)"
                          (blur)="hoveredIndex.set(null)"
                          [attr.aria-label]="pt.tag + ': ' + pt.dailyAvgFormatted + ' downloads per day over ' + pt.durationText + ', ' + pt.totalDownloads + ' total downloads'">
                  </button>
                }
              </div>

              @if (activePoint(); as active) {
                <div class="chart-tooltip pace-tooltip"
                     [style.left.%]="active.xPct"
                     [class.align-left]="active.xPct < 26"
                     [class.align-right]="active.xPct > 74">
                  <div class="tooltip-title">
                    <span>{{ active.tag }}</span>
                    <span class="pace-rate-pill">{{ active.dailyAvgFormatted }}/d</span>
                  </div>
                  <div class="tooltip-row">
                    <span>Total ({{ active.patches.length }} patch{{ active.patches.length > 1 ? 'es' : '' }})</span>
                    <strong>{{ active.totalDownloads | number }}</strong>
                  </div>
                  <div class="tooltip-row">
                    <span>Peak Tag</span>
                    <strong>{{ active.peakTag }}</strong>
                  </div>
                  <div class="tooltip-sub">
                    {{ active.dateRangeText }} · {{ active.durationText }}
                  </div>
                </div>
              }

              <div class="chart-x-axis" aria-hidden="true">
                @for (pt of chartModel().points; track pt.tag; let idx = $index) {
                  @if (shouldShowAxisLabel(idx, pt.xPct)) {
                    <span class="axis-label"
                          [class.edge-left]="$first && chartModel().points.length > 1 && hoveredIndex() !== idx"
                          [class.edge-right]="$last && chartModel().points.length > 1 && hoveredIndex() !== idx"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct">
                      {{ pt.tag }}
                    </span>
                  }
                }
              </div>
            </div>
          </div>

          <div class="chart-legend">
            <div class="legend-item"><span class="legend-dot pace-dot"></span> Avg. Downloads / Day</div>
            <div class="legend-item"><span class="legend-dot pace-bar-dot"></span> Minor Release Lifespan</div>
          </div>
        } @else {
          <div class="empty-state-placeholder">
            <span class="empty-icon" aria-hidden="true">⚡</span>
            <span>No release downloads found to compute daily velocity.</span>
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './release-pace-chart.scss',
})
export class ReleasePaceChart {
  protected readonly githubService = inject(GithubService);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly releasePace = computed<MinorPaceItem[]>(() => {
    const rawReleases = this.githubService.summary()?.releases ?? [];
    return computeMinorReleasePace(rawReleases);
  });

  protected readonly peakPace = computed(() => {
    const list = this.releasePace();
    if (list.length === 0) return null;
    return list.reduce((max, item) => (item.dailyAvg > max.dailyAvg ? item : max), list[0]);
  });

  protected readonly columnWidth = computed(() => {
    const N = this.releasePace().length;
    if (N === 0) return 0;
    return Math.max(8, Math.min(32, (500 / N) * 0.45));
  });

  protected readonly chartModel = computed(() => {
    const history = this.releasePace();
    const N = history.length;
    if (N === 0) {
      return { line: '', area: '', points: [] as PacePoint[], maxPace: 1, midPace: 0 };
    }

    const width = 600;
    const height = 180;
    const topPad = 12;
    const bottomY = 172;
    const plotH = bottomY - topPad;
    const maxPace = Math.max(...history.map((h) => h.dailyAvg), 1);
    const dx = N > 1 ? width / (N - 1) : 0;

    const coords: string[] = [];
    const points: PacePoint[] = [];

    for (let i = 0; i < N; i++) {
      const h = history[i];
      const x = N > 1 ? i * dx : width / 2;
      const y = bottomY - (h.dailyAvg / maxPace) * plotH;

      coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      points.push({
        ...h,
        x,
        xPct: (x / width) * 100,
        y,
        yPct: (y / height) * 100,
      });
    }

    const line = N > 1 ? 'M ' + coords.join(' L ') : '';
    const area = N > 1 ? `${line} L ${width},${bottomY} L 0,${bottomY} Z` : '';

    return {
      line,
      area,
      points,
      maxPace,
      midPace: maxPace / 2,
    };
  });

  protected readonly hitboxWidthPct = computed(() => {
    const n = this.chartModel().points.length;
    return n > 1 ? 100 / (n - 1) : 100;
  });

  protected readonly activePoint = computed(() => {
    const idx = this.hoveredIndex();
    if (idx === null) return null;
    return this.chartModel().points[idx] ?? null;
  });

  protected shouldShowAxisLabel(idx: number, xPct: number): boolean {
    const hovered = this.hoveredIndex();
    if (hovered === idx) return true;

    const points = this.chartModel().points;
    const lastIdx = points.length - 1;
    const midIdx = Math.floor(lastIdx / 2);
    const isStatic = points.length <= 5 || idx === 0 || idx === lastIdx || idx === midIdx;
    if (!isStatic) return false;

    if (hovered !== null) {
      const hoveredPct = points[hovered]?.xPct ?? -100;
      if (Math.abs(hoveredPct - xPct) < 14) return false;
    }
    return true;
  }

  protected formatAxisTick(val: number): string {
    if (val >= 1000) return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
    if (val >= 10) return String(Math.round(val));
    return val > 0 ? val.toFixed(1) : '0';
  }
}
