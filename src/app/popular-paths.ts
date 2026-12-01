import { Component, inject, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';

@Component({
  selector: 'app-popular-paths',
  imports: [DecimalPipe],
  template: `
    <section class="data-card paths-card" aria-label="Popular content and file visits">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Popular Content &amp; File Visits</h3>
          <p class="card-subtitle">Most visited repository pages over the last 14 days</p>
        </div>
        <span class="badge">Top {{ paths().length || 10 }} Paths</span>
      </div>

      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th>File / Page Path</th>
              <th class="text-right col-metric">Views</th>
              <th class="text-right col-metric">Uniques</th>
            </tr>
          </thead>
          <tbody>
            @for (item of paths(); track item.path) {
              <tr>
                <td>
                  <div class="path-cell-wrap">
                    <div class="file-path-row">
                      <span class="row-icon" aria-hidden="true">📄</span>
                      <a [href]="getGithubUrl(item.path)"
                         target="_blank"
                         rel="noopener noreferrer"
                         class="file-path-link"
                         [attr.title]="item.title ? item.title + ' (' + item.path + ')' : item.path">
                        {{ item.path }}
                      </a>
                    </div>
                    @if (item.title && item.title !== item.path) {
                      <span class="row-subtext" [attr.title]="item.title">{{ item.title }}</span>
                    }
                    <div class="share-bar-track" aria-hidden="true">
                      <div class="share-bar-fill" [style.width.%]="getSharePct(item.count)"></div>
                    </div>
                  </div>
                </td>
                <td class="text-right num-highlight">{{ item.count | number }}</td>
                <td class="text-right num-highlight-secondary">{{ item.uniques | number }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3" class="table-empty">
                  @if (trafficWarning(); as warning) {
                    {{ warning }}
                  } @else {
                    No file visits tracked in the last 14 days.
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styleUrl: './popular-paths.scss',
})
export class PopularPaths {
  protected readonly githubService = inject(GithubService);
  protected readonly paths = computed(() => this.githubService.summary()?.paths ?? []);
  protected readonly trafficWarning = computed(() => this.githubService.summary()?.warnings?.traffic ?? null);

  private readonly maxViews = computed(() => {
    const items = this.paths();
    return items.length > 0 ? Math.max(...items.map((p) => p.count), 1) : 1;
  });

  protected getGithubUrl(path: string): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `https://github.com${cleanPath}`;
  }

  protected getSharePct(count: number): number {
    return Math.max(4, Math.min(100, (count / this.maxViews()) * 100));
  }
}
