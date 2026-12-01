import { Component, inject, computed, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';
import { groupReleasesByMinor } from './release-utils';

interface DownloadPoint {
  tag: string;
  peakTag: string;
  count: number;
  totalAll: number;
  patches: string[];
  prevTag: string | null;
  deltaLabel: string;
  deltaPositive: boolean | null;
  x: number;
  xPct: number;
  y: number;
  yPct: number;
}

@Component({
  selector: 'app-downloads-chart',
  imports: [DecimalPipe],
  template: `
    <section class="data-card svg-chart-card" aria-label="Release Downloads Growth Chart">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Release Downloads Growth</h3>
          <p class="card-subtitle">Peak single-release downloads per minor series</p>
        </div>
        <div class="header-badges">
          @if (isCapped()) {
            <span class="badge scope-badge">Last {{ fetchedReleases() }} Releases</span>
          }
          <span class="badge">Peak per Minor</span>
        </div>
      </div>

      <div class="chart-container">
        @if (releaseDownloads().length > 0) {
          <div class="chart-stage" (mouseleave)="hoveredIndex.set(null)">
            <div class="chart-y-axis" aria-hidden="true">
              <span>{{ formatAxisTick(chartModel().maxDownloads) }}</span>
              <span>{{ formatAxisTick(chartModel().midDownloads) }}</span>
              <span>0</span>
            </div>

            <div class="chart-plot-area">
              <svg viewBox="0 0 600 180" class="svg-chart" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="downloadsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.28"/>
                    <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.00"/>
                  </linearGradient>
                </defs>

                <line x1="0" y1="12" x2="600" y2="12" stroke="rgba(255,255,255,0.06)" stroke-width="1" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="92" x2="600" y2="92" stroke="rgba(255,255,255,0.05)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="172" x2="600" y2="172" stroke="rgba(255,255,255,0.08)" stroke-width="1" vector-effect="non-scaling-stroke" />

                @if (releaseDownloads().length > 1) {
                  <path [attr.d]="chartModel().area" fill="url(#downloadsGrad)" />
                  <path [attr.d]="chartModel().line" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                }
              </svg>

              @if (activePoint(); as active) {
                <div class="chart-crosshair" [style.left.%]="active.xPct" aria-hidden="true"></div>
              }

              <div class="chart-markers-layer" aria-hidden="true">
                @for (pt of chartModel().points; track pt.tag; let idx = $index) {
                  <span class="chart-dot always-visible downloads-dot-marker"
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
                          [attr.aria-label]="pt.tag + ' peak ' + pt.peakTag + ': ' + pt.count + ' downloads, ' + pt.deltaLabel">
                  </button>
                }
              </div>

              @if (activePoint(); as active) {
                <div class="chart-tooltip"
                     [style.left.%]="active.xPct"
                     [class.align-left]="active.xPct < 24"
                     [class.align-right]="active.xPct > 76">
                  <div class="tooltip-title">
                    <span>{{ active.tag }}</span>
                    <span class="peak-tag-pill">{{ active.peakTag }}</span>
                  </div>
                  <div class="tooltip-row">
                    <span><span class="tooltip-dot" style="background:#f59e0b"></span>Peak Version</span>
                    <strong>{{ active.count | number }}</strong>
                  </div>
                  <div class="tooltip-row">
                    <span>All Patches ({{ active.patches.length }})</span>
                    <strong>{{ active.totalAll | number }}</strong>
                  </div>
                  <div class="tooltip-sub"
                       [class.delta-up]="active.deltaPositive === true"
                       [class.delta-down]="active.deltaPositive === false">
                    {{ active.deltaLabel }}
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
            <div class="legend-item"><span class="legend-dot downloads-dot"></span> Peak Version Downloads</div>
          </div>
        } @else {
          <div class="empty-state-placeholder">
            <span class="empty-icon" aria-hidden="true">📦</span>
            <span>No release downloads found for this repository.</span>
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './downloads-chart.scss',
})
export class DownloadsChart {
  protected readonly githubService = inject(GithubService);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly fetchedReleases = computed(() => this.githubService.summary()?.releases.length ?? 0);
  protected readonly isCapped = computed(() => Boolean(this.githubService.summary()?.warnings?.releasesCapped));

  protected readonly releaseDownloads = computed(() => {
    const rawReleases = this.githubService.summary()?.releases ?? [];
    const groups = groupReleasesByMinor(rawReleases);
    return groups.map((g, idx) => {
      const prev = idx > 0 ? groups[idx - 1] : null;
      let deltaLabel = 'Baseline minor series';
      let deltaPositive: boolean | null = null;

      if (prev) {
        if (prev.maxReleaseDownloads === 0) {
          deltaLabel = g.maxReleaseDownloads > 0 ? `Up from 0 vs ${prev.minorKey}` : `Flat vs ${prev.minorKey}`;
          deltaPositive = g.maxReleaseDownloads > 0 ? true : null;
        } else {
          const pct = ((g.maxReleaseDownloads - prev.maxReleaseDownloads) / prev.maxReleaseDownloads) * 100;
          const sign = pct >= 0 ? '+' : '';
          deltaLabel = `${sign}${pct.toFixed(0)}% vs ${prev.minorKey}`;
          deltaPositive = pct >= 0;
        }
      }

      return {
        tag: g.minorKey,
        peakTag: g.peakReleaseTag,
        count: g.maxReleaseDownloads,
        totalAll: g.totalDownloadsAll,
        patches: g.releases.map((r) => r.tag_name),
        prevTag: prev?.minorKey ?? null,
        deltaLabel,
        deltaPositive,
      };
    });
  });

  protected readonly chartModel = computed(() => {
    const history = this.releaseDownloads();
    const N = history.length;
    if (N === 0) {
      return { line: '', area: '', points: [] as DownloadPoint[], maxDownloads: 1, midDownloads: 0 };
    }

    const width = 600;
    const height = 180;
    const topPad = 12;
    const bottomY = 172;
    const plotH = bottomY - topPad;
    const maxDownloads = Math.max(...history.map((h) => h.count), 1);
    const dx = N > 1 ? width / (N - 1) : 0;

    const coords: string[] = [];
    const points: DownloadPoint[] = [];

    for (let i = 0; i < N; i++) {
      const h = history[i];
      const x = N > 1 ? i * dx : width / 2;
      const y = bottomY - (h.count / maxDownloads) * plotH;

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
      maxDownloads,
      midDownloads: Math.round(maxDownloads / 2),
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
    return String(val);
  }
}
