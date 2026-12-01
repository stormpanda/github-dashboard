import { Component, inject, computed } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { GithubService, Release } from './github';

@Component({
  selector: 'app-releases-list',
  imports: [DatePipe, DecimalPipe],
  template: `
    <section class="data-card releases-card" aria-label="Release downloads breakdown">
      <div class="card-header">
        <div class="card-title-group">
          <h3>Release Downloads Breakdown</h3>
          <p class="card-subtitle">Published release artifacts and download totals</p>
        </div>
        <span class="badge">{{ releases().length }} Release{{ releases().length === 1 ? '' : 's' }}</span>
      </div>

      <div class="releases-list">
        @for (release of releases(); track release.id) {
          <article class="release-item">
            <div class="release-info-row">
              <div class="release-tag-group">
                <a [href]="release.html_url"
                   target="_blank"
                   rel="noopener noreferrer"
                   class="release-badge"
                   [attr.title]="'Open ' + release.tag_name + ' on GitHub'">
                  <span aria-hidden="true">🏷️</span> {{ release.tag_name }}
                </a>
                <h4 class="release-title">
                  <a [href]="release.html_url" target="_blank" rel="noopener noreferrer" class="release-title-link">
                    {{ release.name || 'Release ' + release.tag_name }}
                  </a>
                </h4>
              </div>

              <div class="release-meta-right">
                <span class="release-total-badge">{{ getReleaseTotalDownloads(release) | number }} total</span>
                <span class="release-date">{{ release.published_at | date:'mediumDate' }}</span>
              </div>
            </div>

            <ul class="asset-list">
              @for (asset of release.assets; track asset.name + '-' + $index) {
                <li class="asset-item">
                  <div class="asset-name-group">
                    <span class="asset-icon" aria-hidden="true">💾</span>
                    @if (asset.browser_download_url) {
                      <a [href]="asset.browser_download_url"
                         target="_blank"
                         class="asset-name"
                         rel="noopener noreferrer"
                         [attr.title]="asset.name">
                        {{ asset.name }}
                      </a>
                    } @else {
                      <span class="asset-name plain" [attr.title]="asset.name">{{ asset.name }}</span>
                    }
                    <span class="asset-size">({{ formatBytes(asset.size) }})</span>
                  </div>
                  <div class="asset-downloads">
                    <span class="download-badge">
                      <span aria-hidden="true">⬇️</span> {{ asset.download_count | number }}
                    </span>
                  </div>
                </li>
              } @empty {
                <li class="asset-empty">No compiled assets attached to this release (source archive only).</li>
              }
            </ul>
          </article>
        } @empty {
          <div class="empty-state-placeholder">
            <span class="empty-icon" aria-hidden="true">📦</span>
            <span>No releases found for this repository.</span>
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './releases-list.scss',
})
export class ReleasesList {
  protected readonly githubService = inject(GithubService);

  protected readonly releases = computed(() => this.githubService.summary()?.releases ?? []);

  protected getReleaseTotalDownloads(release: Release): number {
    return release.assets.reduce((sum, asset) => sum + asset.download_count, 0);
  }

  protected formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  }
}
