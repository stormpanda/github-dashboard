import { Component, inject, computed, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { GithubService } from './github';

interface StarPoint {
  date: string;
  x: number;
  xPct: number;
  y: number;
  yPct: number;
  count: number;
  added: number;
  hitLeftPct: number;
  hitWidthPct: number;
}

@Component({
  selector: 'app-star-chart',
  imports: [DatePipe, DecimalPipe],
  template: `
    <section class="data-card svg-chart-card" aria-label="Cumulative Star Growth Chart">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Cumulative Star Growth</h3>
          <p class="card-subtitle">
            @if (isCapped()) {
              Timeline of the most recent {{ fetchedCount() }} stars (true cumulative total)
            } @else {
              Repository star growth plotted on a calendar timeline
            }
          </p>
        </div>
        <div class="header-badges">
          @if (isCapped()) {
            <span class="badge scope-badge">Recent {{ fetchedCount() }}</span>
          }
          <span class="badge">Star Velocity</span>
        </div>
      </div>

      <div class="chart-container">
        @if (starGrowthHistory().length > 1) {
          <div class="chart-stage" (mouseleave)="hoveredIndex.set(null)">
            <div class="chart-y-axis" aria-hidden="true">
              <span>{{ formatAxisTick(chartModel().maxStars) }}</span>
              <span>{{ formatAxisTick(chartModel().midStars) }}</span>
              <span>{{ formatAxisTick(chartModel().minStars) }}</span>
            </div>

            <div class="chart-plot-area">
              <svg viewBox="0 0 600 180" class="svg-chart" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="starsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28"/>
                    <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.00"/>
                  </linearGradient>
                </defs>

                <line x1="0" y1="12" x2="600" y2="12" stroke="rgba(255,255,255,0.06)" stroke-width="1" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="92" x2="600" y2="92" stroke="rgba(255,255,255,0.05)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
                <line x1="0" y1="172" x2="600" y2="172" stroke="rgba(255,255,255,0.08)" stroke-width="1" vector-effect="non-scaling-stroke" />

                <path [attr.d]="chartModel().area" fill="url(#starsGrad)" />
                <path [attr.d]="chartModel().line" fill="none" stroke="#8b5cf6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </svg>

              @if (activePoint(); as active) {
                <div class="chart-crosshair" [style.left.%]="active.xPct" aria-hidden="true"></div>
              }

              <div class="chart-markers-layer" aria-hidden="true">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  <span class="chart-dot stars-dot-marker"
                        [class.active]="hoveredIndex() === idx"
                        [style.left.%]="pt.xPct"
                        [style.top.%]="pt.yPct"></span>
                }
              </div>

              <div class="chart-hitboxes">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  <button type="button"
                          class="chart-hitbox star-hitbox"
                          [style.left.%]="pt.hitLeftPct"
                          [style.width.%]="pt.hitWidthPct"
                          (mouseenter)="hoveredIndex.set(idx)"
                          (focus)="hoveredIndex.set(idx)"
                          (blur)="hoveredIndex.set(null)"
                          [attr.aria-label]="pt.date + ': ' + pt.count + ' cumulative stars (+' + pt.added + ' added)'">
                  </button>
                }
              </div>

              @if (activePoint(); as active) {
                <div class="chart-tooltip"
                     [style.left.%]="active.xPct"
                     [class.align-left]="active.xPct < 24"
                     [class.align-right]="active.xPct > 76">
                  <div class="tooltip-title">{{ active.date | date:'MMM d, y' }}</div>
                  <div class="tooltip-row">
                    <span><span class="tooltip-dot" style="background:#8b5cf6"></span>Total Stars</span>
                    <strong>{{ active.count | number }}</strong>
                  </div>
                  <div class="tooltip-row">
                    <span>Added that day</span>
                    <strong class="added-stars">+{{ active.added | number }}</strong>
                  </div>
                </div>
              }

              <div class="chart-x-axis" aria-hidden="true">
                @for (pt of chartModel().points; track pt.date; let idx = $index) {
                  @if (shouldShowAxisLabel(idx, pt.xPct)) {
                    <span class="axis-label"
                          [class.edge-left]="$first && hoveredIndex() !== idx"
                          [class.edge-right]="$last && hoveredIndex() !== idx"
                          [class.active]="hoveredIndex() === idx"
                          [style.left.%]="pt.xPct">
                      {{ pt.date | date:'MM/dd/yy' }}
                    </span>
                  }
                }
              </div>
            </div>
          </div>

          <div class="chart-legend">
            <div class="legend-item"><span class="legend-dot stars-dot"></span> Cumulative Stars</div>
          </div>
        } @else {
          <div class="empty-state-placeholder">
            <span class="empty-icon" aria-hidden="true">⭐</span>
            <span>Not enough stargazer dates to plot a growth curve yet.</span>
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './star-chart.scss',
})
export class StarChart {
  protected readonly githubService = inject(GithubService);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly fetchedCount = computed(() => this.githubService.summary()?.stargazers.length ?? 0);
  protected readonly isCapped = computed(() => {
    const summary = this.githubService.summary();
    const total = summary?.meta?.totalStars ?? this.githubService.selectedRepo()?.starsCount ?? 0;
    return Boolean(summary?.warnings?.stargazersCapped || total > (summary?.stargazers.length ?? 0));
  });

  protected readonly starGrowthHistory = computed(() => {
    const summary = this.githubService.summary();
    const rawStargazers = summary?.stargazers ?? [];
    if (rawStargazers.length === 0) return [];

    const totalStars = summary?.meta?.totalStars ?? this.githubService.selectedRepo()?.starsCount ?? rawStargazers.length;
    const baseline = Math.max(0, totalStars - rawStargazers.length);

    const dateMap = new Map<string, number>();
    for (const star of rawStargazers) {
      const dateStr = star.starred_at.substring(0, 10);
      dateMap.set(dateStr, (dateMap.get(dateStr) ?? 0) + 1);
    }

    const sortedDates = Array.from(dateMap.keys()).sort();
    let runningTotal = baseline;
    return sortedDates.map((date) => {
      const added = dateMap.get(date)!;
      runningTotal += added;
      return { date, count: runningTotal, added };
    });
  });

  protected readonly chartModel = computed(() => {
    const history = this.starGrowthHistory();
    const N = history.length;
    if (N < 2) {
      return { line: '', area: '', points: [] as StarPoint[], minStars: 0, midStars: 0, maxStars: 1 };
    }

    const width = 600;
    const height = 180;
    const topPad = 12;
    const bottomY = 172;
    const plotH = bottomY - topPad;

    const minStars = Math.max(0, history[0].count - history[0].added);
    const maxStars = Math.max(history[N - 1].count, minStars + 1);
    const spanY = maxStars - minStars;

    const timestamps = history.map((h) => new Date(`${h.date}T00:00:00Z`).getTime());
    const minT = timestamps[0];
    const maxT = timestamps[N - 1];
    const spanT = Math.max(maxT - minT, 1);

    const coords: string[] = [];
    const xPcts: number[] = [];
    const ys: number[] = [];

    for (let i = 0; i < N; i++) {
      const x = ((timestamps[i] - minT) / spanT) * width;
      const y = bottomY - ((history[i].count - minStars) / spanY) * plotH;
      coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      xPcts.push((x / width) * 100);
      ys.push(y);
    }

    const points: StarPoint[] = history.map((h, i) => {
      const leftBound = i === 0 ? 0 : (xPcts[i - 1] + xPcts[i]) / 2;
      const rightBound = i === N - 1 ? 100 : (xPcts[i] + xPcts[i + 1]) / 2;
      return {
        date: h.date,
        x: (xPcts[i] / 100) * width,
        xPct: xPcts[i],
        y: ys[i],
        yPct: (ys[i] / height) * 100,
        count: h.count,
        added: h.added,
        hitLeftPct: leftBound,
        hitWidthPct: Math.max(rightBound - leftBound, 1),
      };
    });

    const line = 'M ' + coords.join(' L ');
    const area = `${line} L ${width},${bottomY} L 0,${bottomY} Z`;

    return {
      line,
      area,
      points,
      minStars,
      midStars: Math.round((minStars + maxStars) / 2),
      maxStars,
    };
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
    const isStatic = idx === 0 || idx === lastIdx;
    if (!isStatic) return false;

    if (hovered !== null) {
      const hoveredPct = points[hovered]?.xPct ?? -100;
      if (Math.abs(hoveredPct - xPct) < 16) return false;
    }
    return true;
  }

  protected formatAxisTick(val: number): string {
    if (val >= 1000) return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
    return String(val);
  }
}
