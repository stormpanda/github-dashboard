import { Component, inject, computed, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { GithubService } from './github';

interface EngagementPoint {
  date: string;
  x: number;
  xPct: number;
  yViews: number;
  yViewsPct: number;
  yViewsUniques: number;
  yViewsUniquesPct: number;
  yClones: number;
  yClonesPct: number;
  yClonesUniques: number;
  yClonesUniquesPct: number;
  views: number;
  viewsUniques: number;
  clones: number;
  clonesUniques: number;
}

@Component({
  selector: 'app-engagement-chart',
  imports: [DatePipe, DecimalPipe],
  template: `
    <section class="data-card svg-chart-card" aria-label="Daily Visitor Engagement Chart">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Daily Visitor Engagement</h3>
          <p class="card-subtitle">14-day timeline · toggle series below to rescale</p>
        </div>
        <span class="badge">14-Day Traffic</span>
      </div>

      <div class="chart-container">
        @if (dailyTrends().length > 1) {
          <div class="chart-stage" (mouseleave)="hoveredIndex.set(null)">
            <!-- Y-Axis Reference Scale -->
            <div class="chart-y-axis" aria-hidden="true">
              <span>{{ formatAxisTick(chartModel().maxVal) }}</span>
              <span>{{ formatAxisTick(chartModel().midVal) }}</span>
              <span>0</span>
            </div>

            <!-- Main Plot Area -->
            <div class="chart-plot-area">
              <svg viewBox="0 0 600 180" class="svg-chart" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="viewsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.2"/>
                    <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.00"/>
                  </linearGradient>
                  <linearGradient id="uniqueViewsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.16"/>
                    <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.00"/>
                  </linearGradient>
                  <linearGradient id="clonesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#10b981" stop-opacity="0.2"/>
                    <stop offset="100%" stop-color="#10b981" stop-opacity="0.00"/>
                  </linearGradient>
                  <linearGradient id="clonesUniquesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.18"/>
                    <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.00"/>
                  </linearGradient>
                </defs>

                <!-- Horizontal Grid lines -->
                <line x1="0" y1="12" x2="600" y2="12" stroke="rgba(255,255,255,0.06)" stroke-width="1" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="92" x2="600" y2="92" stroke="rgba(255,255,255,0.05)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="172" x2="600" y2="172" stroke="rgba(255,255,255,0.08)" stroke-width="1" vector-effect="non-scaling-stroke" />

                @if (showViews()) {
                  <path [attr.d]="chartModel().viewsArea" fill="url(#viewsGrad)" />
                  <path [attr.d]="chartModel().viewsLine" fill="none" stroke="#3b82f6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                }
                @if (showUniqueViews()) {
                  <path [attr.d]="chartModel().viewsUniquesArea" fill="url(#uniqueViewsGrad)" />
                  <path [attr.d]="chartModel().viewsUniquesLine" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" />
                }
                @if (showClones()) {
                  <path [attr.d]="chartModel().clonesArea" fill="url(#clonesGrad)" />
                  <path [attr.d]="chartModel().clonesLine" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
                }
                @if (showUniqueClones()) {
                  <path [attr.d]="chartModel().clonesUniquesArea" fill="url(#clonesUniquesGrad)" />
                  <path [attr.d]="chartModel().clonesUniquesLine" fill="none" stroke="#8b5cf6" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" />
                }
              </svg>

              <!-- Active Crosshair -->
              @if (activePoint(); as active) {
                <div class="chart-crosshair" [style.left.%]="active.xPct" aria-hidden="true"></div>
              }

              <!-- Crisp HTML Markers -->
              <div class="chart-markers-layer" aria-hidden="true">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  @if (showViews()) {
                    <span class="chart-dot views-dot-marker"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct"
                          [style.top.%]="pt.yViewsPct"></span>
                  }
                  @if (showUniqueViews()) {
                    <span class="chart-dot unique-views-dot-marker"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct"
                          [style.top.%]="pt.yViewsUniquesPct"></span>
                  }
                  @if (showClones()) {
                    <span class="chart-dot clones-dot-marker"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct"
                          [style.top.%]="pt.yClonesPct"></span>
                  }
                  @if (showUniqueClones()) {
                    <span class="chart-dot clones-uniques-dot-marker"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct"
                          [style.top.%]="pt.yClonesUniquesPct"></span>
                  }
                }
              </div>

              <!-- Full-Height Accessible Column Hitboxes -->
              <div class="chart-hitboxes">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  <button type="button"
                          class="chart-hitbox"
                          [style.left.%]="pt.xPct"
                          [style.width.%]="hitboxWidthPct()"
                          (mouseenter)="hoveredIndex.set(idx)"
                          (focus)="hoveredIndex.set(idx)"
                          (blur)="hoveredIndex.set(null)"
                          [attr.aria-label]="pt.date + ': ' + pt.views + ' views (' + pt.viewsUniques + ' unique), ' + pt.clones + ' clones (' + pt.clonesUniques + ' unique)'">
                  </button>
                }
              </div>

              <!-- Floating HTML Tooltip -->
              @if (activePoint(); as active) {
                <div class="chart-tooltip"
                     [style.left.%]="active.xPct"
                     [class.align-left]="active.xPct < 24"
                     [class.align-right]="active.xPct > 76">
                  <div class="tooltip-title">{{ active.date | date:'MMM d, y' }}</div>
                  @if (showViews()) {
                    <div class="tooltip-row">
                      <span><span class="tooltip-dot" style="background:#3b82f6"></span>Views</span>
                      <strong>{{ active.views | number }}</strong>
                    </div>
                  }
                  @if (showUniqueViews() || showViews()) {
                    <div class="tooltip-row">
                      <span><span class="tooltip-dot" style="background:#38bdf8"></span>Unique Visitors</span>
                      <strong>{{ active.viewsUniques | number }}</strong>
                    </div>
                  }
                  @if (showClones()) {
                    <div class="tooltip-row">
                      <span><span class="tooltip-dot" style="background:#10b981"></span>Total Clones</span>
                      <strong>{{ active.clones | number }}</strong>
                    </div>
                  }
                  @if (showUniqueClones()) {
                    <div class="tooltip-row">
                      <span><span class="tooltip-dot" style="background:#8b5cf6"></span>Unique Cloners</span>
                      <strong>{{ active.clonesUniques | number }}</strong>
                    </div>
                  }
                </div>
              }

              <!-- X-Axis Labels -->
              <div class="chart-x-axis" aria-hidden="true">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  @if (shouldShowAxisLabel(idx, pt.xPct)) {
                    <span class="axis-label"
                          [class.edge-left]="$first && hoveredIndex() !== idx"
                          [class.edge-right]="$last && hoveredIndex() !== idx"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct">
                      {{ pt.date | date:'MM/dd' }}
                    </span>
                  }
                }
              </div>
            </div>
          </div>

          <!-- Interactive Series Filter Legend -->
          <div class="chart-legend" role="group" aria-label="Toggle engagement chart series">
            <button type="button" class="legend-toggle" [class.inactive]="!showViews()" [attr.aria-pressed]="showViews()" (click)="toggleSeries('views')">
              <span class="legend-dot views-dot"></span> Page Views
            </button>
            <button type="button" class="legend-toggle" [class.inactive]="!showUniqueViews()" [attr.aria-pressed]="showUniqueViews()" (click)="toggleSeries('uniqueViews')">
              <span class="legend-dot unique-views-dot"></span> Unique Visitors
            </button>
            <button type="button" class="legend-toggle" [class.inactive]="!showClones()" [attr.aria-pressed]="showClones()" (click)="toggleSeries('clones')">
              <span class="legend-dot clones-dot"></span> Total Clones
            </button>
            <button type="button" class="legend-toggle" [class.inactive]="!showUniqueClones()" [attr.aria-pressed]="showUniqueClones()" (click)="toggleSeries('uniqueClones')">
              <span class="legend-dot clones-uniques-dot"></span> Unique Cloners
            </button>
          </div>
        } @else {
          <div class="empty-state-placeholder">
            <span class="empty-icon" aria-hidden="true">📉</span>
            @if (trafficWarning(); as warning) {
              <span>Traffic history unavailable</span>
              <span class="empty-hint">{{ warning }}</span>
            } @else {
              <span>Not enough daily traffic points to plot engagement history.</span>
            }
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './engagement-chart.scss',
})
export class EngagementChart {
  protected readonly githubService = inject(GithubService);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly showViews = signal(true);
  protected readonly showUniqueViews = signal(false);
  protected readonly showClones = signal(true);
  protected readonly showUniqueClones = signal(true);

  protected readonly trafficWarning = computed(() => this.githubService.summary()?.warnings?.traffic ?? null);

  protected readonly dailyTrends = computed(() => {
    const views = this.githubService.summary()?.views.views ?? [];
    const clones = this.githubService.summary()?.clones.clones ?? [];

    const map = new Map<string, { date: string; views: number; viewsUniques: number; clones: number; clonesUniques: number }>();

    for (const v of views) {
      const dStr = v.timestamp.substring(0, 10);
      map.set(dStr, { date: dStr, views: v.count, viewsUniques: v.uniques, clones: 0, clonesUniques: 0 });
    }

    for (const c of clones) {
      const dStr = c.timestamp.substring(0, 10);
      const existing = map.get(dStr);
      if (existing) {
        existing.clones = c.count;
        existing.clonesUniques = c.uniques;
      } else {
        map.set(dStr, { date: dStr, views: 0, viewsUniques: 0, clones: c.count, clonesUniques: c.uniques });
      }
    }

    const keys = Array.from(map.keys()).sort();
    if (keys.length < 2) {
      return keys.map((k) => map.get(k)!);
    }

    // Backfill calendar days with zeros so timeline spacing stays honest
    const filled: { date: string; views: number; viewsUniques: number; clones: number; clonesUniques: number }[] = [];
    const start = new Date(`${keys[0]}T00:00:00Z`);
    const end = new Date(`${keys[keys.length - 1]}T00:00:00Z`);
    const maxSpanDays = 30;
    let cursor = start.getTime();
    let guard = 0;

    while (cursor <= end.getTime() && guard < maxSpanDays) {
      const iso = new Date(cursor).toISOString().substring(0, 10);
      filled.push(
        map.get(iso) ?? { date: iso, views: 0, viewsUniques: 0, clones: 0, clonesUniques: 0 }
      );
      cursor += 86_400_000;
      guard++;
    }

    return filled;
  });

  protected readonly chartModel = computed(() => {
    const trends = this.dailyTrends();
    const N = trends.length;
    if (N < 2) {
      return {
        viewsLine: '',
        viewsArea: '',
        viewsUniquesLine: '',
        viewsUniquesArea: '',
        clonesLine: '',
        clonesArea: '',
        clonesUniquesLine: '',
        clonesUniquesArea: '',
        points: [] as EngagementPoint[],
        maxVal: 1,
        midVal: 0,
      };
    }

    const width = 600;
    const height = 180;
    const topPad = 12;
    const bottomY = 172;
    const plotH = bottomY - topPad;

    const includeViews = this.showViews();
    const includeUniqueViews = this.showUniqueViews();
    const includeClones = this.showClones();
    const includeUniqueClones = this.showUniqueClones();

    let peak = 1;
    for (const t of trends) {
      if (includeViews) peak = Math.max(peak, t.views);
      if (includeUniqueViews) peak = Math.max(peak, t.viewsUniques);
      if (includeClones) peak = Math.max(peak, t.clones);
      if (includeUniqueClones) peak = Math.max(peak, t.clonesUniques);
    }

    const dx = width / (N - 1);
    const viewsCoords: string[] = [];
    const viewsUniquesCoords: string[] = [];
    const clonesCoords: string[] = [];
    const clonesUniquesCoords: string[] = [];
    const points: EngagementPoint[] = [];

    for (let i = 0; i < N; i++) {
      const t = trends[i];
      const x = i * dx;
      const xPct = (x / width) * 100;
      const yViews = bottomY - (t.views / peak) * plotH;
      const yViewsUniques = bottomY - (t.viewsUniques / peak) * plotH;
      const yClones = bottomY - (t.clones / peak) * plotH;
      const yClonesUniques = bottomY - (t.clonesUniques / peak) * plotH;

      viewsCoords.push(`${x.toFixed(1)},${yViews.toFixed(1)}`);
      viewsUniquesCoords.push(`${x.toFixed(1)},${yViewsUniques.toFixed(1)}`);
      clonesCoords.push(`${x.toFixed(1)},${yClones.toFixed(1)}`);
      clonesUniquesCoords.push(`${x.toFixed(1)},${yClonesUniques.toFixed(1)}`);

      points.push({
        date: t.date,
        x,
        xPct,
        yViews,
        yViewsPct: (yViews / height) * 100,
        yViewsUniques,
        yViewsUniquesPct: (yViewsUniques / height) * 100,
        yClones,
        yClonesPct: (yClones / height) * 100,
        yClonesUniques,
        yClonesUniquesPct: (yClonesUniques / height) * 100,
        views: t.views,
        viewsUniques: t.viewsUniques,
        clones: t.clones,
        clonesUniques: t.clonesUniques,
      });
    }

    const toLine = (coords: string[]) => 'M ' + coords.join(' L ');
    const toArea = (line: string) => `${line} L ${width},${bottomY} L 0,${bottomY} Z`;

    const viewsLine = toLine(viewsCoords);
    const viewsUniquesLine = toLine(viewsUniquesCoords);
    const clonesLine = toLine(clonesCoords);
    const clonesUniquesLine = toLine(clonesUniquesCoords);

    return {
      viewsLine,
      viewsArea: toArea(viewsLine),
      viewsUniquesLine,
      viewsUniquesArea: toArea(viewsUniquesLine),
      clonesLine,
      clonesArea: toArea(clonesLine),
      clonesUniquesLine,
      clonesUniquesArea: toArea(clonesUniquesLine),
      points,
      maxVal: peak,
      midVal: Math.round(peak / 2),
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

  protected toggleSeries(series: 'views' | 'uniqueViews' | 'clones' | 'uniqueClones'): void {
    const map = {
      views: this.showViews,
      uniqueViews: this.showUniqueViews,
      clones: this.showClones,
      uniqueClones: this.showUniqueClones,
    };
    const activeCount = [this.showViews(), this.showUniqueViews(), this.showClones(), this.showUniqueClones()].filter(Boolean).length;
    const target = map[series];
    // Prevent turning off the very last visible series
    if (target() && activeCount <= 1) return;
    target.update((v) => !v);
  }

  protected shouldShowAxisLabel(idx: number, xPct: number): boolean {
    const hovered = this.hoveredIndex();
    if (hovered === idx) return true;

    const points = this.chartModel().points;
    const lastIdx = points.length - 1;
    const midIdx = Math.floor(lastIdx / 2);
    const isStaticTick = idx === 0 || idx === lastIdx || idx === midIdx;
    if (!isStaticTick) return false;

    if (hovered !== null) {
      const hoveredPct = points[hovered]?.xPct ?? -100;
      if (Math.abs(hoveredPct - xPct) < 13) return false;
    }
    return true;
  }

  protected formatAxisTick(val: number): string {
    if (val >= 1000) return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
    return String(val);
  }
}
