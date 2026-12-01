import { Component, inject, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';

@Component({
  selector: 'app-traffic-referrers',
  imports: [DecimalPipe],
  template: `
    <section class="data-card referrers-card" aria-label="Top traffic referral sources">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Top Traffic Referral Sources</h3>
          <p class="card-subtitle">External domains sending visitors over the last 14 days</p>
        </div>
        <span class="badge">Marketing Referrers</span>
      </div>

      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>Referrer Domain</th>
              <th class="text-right col-metric">Views</th>
              <th class="text-right col-metric">Uniques</th>
            </tr>
          </thead>
          <tbody>
            @for (item of referrers(); track item.referrer) {
              <tr>
                <td>
                  <div class="path-cell-wrap">
                    <div class="file-path-row">
                      <span class="row-icon" aria-hidden="true">🔗</span>
                      <span class="file-path font-bold" [attr.title]="item.referrer">{{ item.referrer }}</span>
                      <span class="share-pct">{{ getTotalSharePct(item.count) }}%</span>
                    </div>
                    <div class="share-bar-track" aria-hidden="true">
                      <div class="share-bar-fill" [style.width.%]="getRelativeBarPct(item.count)"></div>
                    </div>
                  </div>
                </td>
                <td class="text-right num-highlight-blue">{{ item.count | number }}</td>
                <td class="text-right num-highlight-secondary">{{ item.uniques | number }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3" class="table-empty">
                  @if (trafficWarning(); as warning) {
                    {{ warning }}
                  } @else {
                    No referral domains logged in the last 14 days.
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styleUrl: './traffic-referrers.scss',
})
export class TrafficReferrers {
  protected readonly githubService = inject(GithubService);
  protected readonly referrers = computed(() => this.githubService.summary()?.referrers ?? []);
  protected readonly trafficWarning = computed(() => this.githubService.summary()?.warnings?.traffic ?? null);

  private readonly totalViews = computed(() =>
    Math.max(
      this.referrers().reduce((sum, r) => sum + r.count, 0),
      1
    )
  );

  private readonly maxViews = computed(() => {
    const list = this.referrers();
    return list.length > 0 ? Math.max(...list.map((r) => r.count), 1) : 1;
  });

  protected getTotalSharePct(count: number): number {
    return Math.round((count / this.totalViews()) * 100);
  }

  protected getRelativeBarPct(count: number): number {
    return Math.max(4, Math.min(100, (count / this.maxViews()) * 100));
  }
}
