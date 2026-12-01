import { Component, inject, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';

@Component({
  selector: 'app-kpi-cards',
  imports: [DecimalPipe],
  template: `
    <section class="metrics-row" aria-label="Key repository metrics">
      <!-- Card 1: Page Views -->
      <div class="metric-card views">
        <div class="metric-header">
          <span class="metric-title">14-Day Page Views</span>
          <span class="metric-icon" aria-hidden="true">👁️</span>
        </div>
        @if (trafficUnavailable()) {
          <div class="metric-value muted">N/A</div>
          <p class="metric-sub">Requires push access / repo scope</p>
        } @else {
          <div class="metric-value">{{ totalViews() | number }}</div>
          <p class="metric-sub"><b>{{ uniqueVisitors() | number }}</b> unique visitors</p>
        }
      </div>

      <!-- Card 2: Code Clones -->
      <div class="metric-card uniques">
        <div class="metric-header">
          <span class="metric-title">14-Day Code Clones</span>
          <span class="metric-icon" aria-hidden="true">📥</span>
        </div>
        @if (trafficUnavailable()) {
          <div class="metric-value muted">N/A</div>
          <p class="metric-sub">Requires push access / repo scope</p>
        } @else {
          <div class="metric-value">{{ totalClones() | number }}</div>
          <p class="metric-sub"><b>{{ uniqueCloners() | number }}</b> unique developers</p>
        }
      </div>

      <!-- Card 3: Asset Downloads -->
      <div class="metric-card downloads">
        <div class="metric-header">
          <span class="metric-title">Asset Downloads</span>
          <span class="metric-icon" aria-hidden="true">📦</span>
        </div>
        <div class="metric-value">{{ totalDownloads() | number }}</div>
        <p class="metric-sub">
          @if (latestRelease(); as latest) {
            <b>{{ latest.downloads | number }}</b> on {{ latest.tag }}
            @if (releasesCapped()) {
              <span> · last {{ fetchedReleasesCount() }} releases</span>
            }
          } @else {
            No published releases yet
          }
        </p>
      </div>

      <!-- Card 4: Stars Count -->
      <div class="metric-card stars">
        <div class="metric-header">
          <span class="metric-title">GitHub Stars</span>
          <span class="metric-icon" aria-hidden="true">⭐</span>
        </div>
        <div class="metric-value">{{ starsCount() | number }}</div>
        <p class="metric-sub">
          <b>{{ forksCount() | number }}</b> forks · <b>{{ openIssuesCount() | number }}</b> open issues
        </p>
      </div>
    </section>
  `,
  styleUrl: './kpi-cards.scss',
})
export class KpiCards {
  protected readonly githubService = inject(GithubService);

  protected readonly totalViews = computed(() => this.githubService.summary()?.views.count ?? 0);
  protected readonly uniqueVisitors = computed(() => this.githubService.summary()?.views.uniques ?? 0);

  protected readonly totalClones = computed(() => this.githubService.summary()?.clones.count ?? 0);
  protected readonly uniqueCloners = computed(() => this.githubService.summary()?.clones.uniques ?? 0);

  protected readonly trafficUnavailable = computed(() => {
    const summary = this.githubService.summary();
    return Boolean(summary?.warnings?.traffic && summary.views.count === 0 && summary.clones.count === 0);
  });

  protected readonly fetchedReleasesCount = computed(() => this.githubService.summary()?.releases.length ?? 0);
  protected readonly releasesCapped = computed(() => Boolean(this.githubService.summary()?.warnings?.releasesCapped));

  protected readonly totalDownloads = computed(() => {
    const releases = this.githubService.summary()?.releases ?? [];
    let sum = 0;
    for (const rel of releases) {
      for (const asset of rel.assets) {
        sum += asset.download_count;
      }
    }
    return sum;
  });

  protected readonly latestRelease = computed(() => {
    const releases = this.githubService.summary()?.releases ?? [];
    if (releases.length === 0) return null;
    const stable = releases.find((r) => !r.is_prerelease) ?? releases[0];
    const downloads = stable.assets.reduce((sum, asset) => sum + asset.download_count, 0);
    return { tag: stable.tag_name, downloads };
  });

  protected readonly starsCount = computed(
    () => this.githubService.summary()?.meta?.totalStars ?? this.githubService.selectedRepo()?.starsCount ?? 0
  );
  protected readonly forksCount = computed(
    () => this.githubService.summary()?.meta?.totalForks ?? this.githubService.selectedRepo()?.forksCount ?? 0
  );
  protected readonly openIssuesCount = computed(() => this.githubService.selectedRepo()?.openIssuesCount ?? 0);
}
