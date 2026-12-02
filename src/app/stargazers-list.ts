import { Component, inject, computed, signal } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { GithubService, GitHubUser } from './github';

@Component({
  selector: 'app-stargazers-list',
  imports: [DatePipe, DecimalPipe, LowerCasePipe],
  template: `
    <section class="data-card stargazers-card tabbed-card" aria-label="Stargazers and forks community log">
      <div class="card-header tabbed-header">
        <div class="card-tabs" role="tablist" aria-label="Community activity tabs">
          <button type="button"
                  role="tab"
                  id="tab-stargazers"
                  class="tab-btn"
                  [class.active]="githubService.activeTab() === 'stargazers'"
                  [attr.aria-selected]="githubService.activeTab() === 'stargazers'"
                  aria-controls="panel-community"
                  (click)="githubService.activeTab.set('stargazers')">
            <span aria-hidden="true">⭐</span>
            <span>Stargazers</span>
            <span class="tab-count">{{ stargazersCount() | number }}</span>
          </button>
          <button type="button"
                  role="tab"
                  id="tab-forks"
                  class="tab-btn"
                  [class.active]="githubService.activeTab() === 'forks'"
                  [attr.aria-selected]="githubService.activeTab() === 'forks'"
                  aria-controls="panel-community"
                  (click)="githubService.activeTab.set('forks')">
            <span aria-hidden="true">🔱</span>
            <span>Forks</span>
            <span class="tab-count">{{ forksCount() | number }}</span>
          </button>
        </div>

        <span class="badge">
          @if (githubService.loadingCommunity()) {
            Loading profiles...
          } @else if (githubService.activeTab() === 'stargazers') {
            Advocate Reach
          } @else {
            Repository Copies
          }
        </span>
      </div>

      <div class="controls-bar">
        <div class="sort-bar" role="group" aria-label="Sort community members">
          <span class="sort-label">Sort:</span>
          <div class="sort-options">
            <button type="button"
                    class="sort-btn"
                    [class.active]="activeSort() === 'date_desc'"
                    [attr.aria-pressed]="activeSort() === 'date_desc'"
                    (click)="setActiveSort('date_desc')">
              Newest
            </button>
            <button type="button"
                    class="sort-btn"
                    [class.active]="activeSort() === 'date_asc'"
                    [attr.aria-pressed]="activeSort() === 'date_asc'"
                    (click)="setActiveSort('date_asc')">
              Oldest
            </button>
            <button type="button"
                    class="sort-btn"
                    [class.active]="activeSort() === 'followers'"
                    [attr.aria-pressed]="activeSort() === 'followers'"
                    (click)="setActiveSort('followers')">
              Followers
            </button>
            <button type="button"
                    class="sort-btn"
                    [class.active]="activeSort() === 'repos'"
                    [attr.aria-pressed]="activeSort() === 'repos'"
                    (click)="setActiveSort('repos')">
              Repos
            </button>
          </div>
        </div>

        <div class="filter-input-wrap">
          <input type="search"
                 class="filter-input"
                 [value]="searchQuery()"
                 (input)="onSearchInput($event)"
                 placeholder="Filter by username..."
                 aria-label="Filter community list by username" />
          @if (searchQuery()) {
            <button type="button" class="clear-filter-btn" (click)="searchQuery.set('')" aria-label="Clear filter">
              ✕
            </button>
          }
        </div>
      </div>

      <div id="panel-community"
           class="stargazers-container"
           role="tabpanel"
           [attr.aria-labelledby]="githubService.activeTab() === 'stargazers' ? 'tab-stargazers' : 'tab-forks'">
        @if (githubService.activeTab() === 'stargazers') {
          <div class="stargazers-grid">
            @for (star of stargazersList(); track star.user.login) {
              <a [href]="star.user.html_url"
                 target="_blank"
                 rel="noopener noreferrer"
                 class="stargazer-item"
                 [class.profiled]="star.user.hasDetailedStats">
                <img [src]="star.user.avatar_url"
                     [alt]="star.user.login"
                     width="44"
                     height="44"
                     loading="lazy"
                     class="user-avatar" />
                <div class="user-info">
                  <div class="user-name-row">
                    <span class="user-name">{{ star.user.login }}</span>
                    @if (getInfluenceLabel(star.user); as label) {
                      <span class="influence-badge"
                            [class]="label | lowercase"
                            [attr.title]="getInfluenceTooltip(star.user, label)">
                        {{ label }}
                      </span>
                    }
                  </div>

                  @if (star.user.hasDetailedStats) {
                    <div class="user-stats-row">
                      <span class="stat-badge"><span aria-hidden="true">👥</span> {{ star.user.followers | number }}</span>
                      <span class="stat-badge"><span aria-hidden="true">💻</span> {{ star.user.public_repos | number }} repos</span>
                    </div>
                  }
                  <span class="starred-date">Starred {{ star.starred_at | date:'shortDate' }}</span>
                </div>
              </a>
            } @empty {
              <div class="empty-state-placeholder">
                <span class="empty-icon" aria-hidden="true">⭐</span>
                @if (searchQuery()) {
                  <span>No stargazers match "{{ searchQuery() }}".</span>
                } @else {
                  <span>No stargazers logged yet.</span>
                }
              </div>
            }
          </div>
        } @else {
          <div class="stargazers-grid">
            @for (fork of forksList(); track fork.id) {
              <a [href]="fork.html_url"
                 target="_blank"
                 rel="noopener noreferrer"
                 class="stargazer-item"
                 [class.profiled]="fork.owner.hasDetailedStats">
                <img [src]="fork.owner.avatar_url"
                     [alt]="fork.owner.login"
                     width="44"
                     height="44"
                     loading="lazy"
                     class="user-avatar" />
                <div class="user-info">
                  <div class="user-name-row">
                    <span class="user-name">{{ fork.owner.login }}</span>
                    @if (getInfluenceLabel(fork.owner); as label) {
                      <span class="influence-badge"
                            [class]="label | lowercase"
                            [attr.title]="getInfluenceTooltip(fork.owner, label)">
                        {{ label }}
                      </span>
                    }
                  </div>

                  @if (fork.owner.hasDetailedStats) {
                    <div class="user-stats-row">
                      <span class="stat-badge"><span aria-hidden="true">👥</span> {{ fork.owner.followers | number }}</span>
                      <span class="stat-badge"><span aria-hidden="true">💻</span> {{ fork.owner.public_repos | number }} repos</span>
                    </div>
                  }
                  <span class="starred-date">Forked {{ fork.created_at | date:'shortDate' }}</span>
                </div>
              </a>
            } @empty {
              <div class="empty-state-placeholder">
                <span class="empty-icon" aria-hidden="true">🔱</span>
                @if (searchQuery()) {
                  <span>No forks match "{{ searchQuery() }}".</span>
                } @else {
                  <span>No forks created yet.</span>
                }
              </div>
            }
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './stargazers-list.scss',
})
export class StargazersList {
  protected readonly githubService = inject(GithubService);
  protected readonly searchQuery = signal('');

  protected readonly stargazersCount = computed(() => this.githubService.summary()?.stargazers.length ?? 0);
  protected readonly forksCount = computed(() => this.githubService.summary()?.forks.length ?? 0);

  protected readonly activeSort = computed(() =>
    this.githubService.activeTab() === 'stargazers'
      ? this.githubService.stargazersSort()
      : this.githubService.forksSort()
  );

  protected readonly stargazersList = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    let list = [...(this.githubService.summary()?.stargazers ?? [])];
    if (query) {
      list = list.filter((s) => s.user.login.toLowerCase().includes(query));
    }

    const sort = this.githubService.stargazersSort();
    if (sort === 'date_desc') {
      return list.sort((a, b) => new Date(b.starred_at).getTime() - new Date(a.starred_at).getTime());
    }
    if (sort === 'date_asc') {
      return list.sort((a, b) => new Date(a.starred_at).getTime() - new Date(b.starred_at).getTime());
    }
    if (sort === 'followers') {
      return list.sort((a, b) => (b.user.followers ?? 0) - (a.user.followers ?? 0));
    }
    if (sort === 'repos') {
      return list.sort((a, b) => (b.user.public_repos ?? 0) - (a.user.public_repos ?? 0));
    }
    return list;
  });

  protected readonly forksList = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    let list = [...(this.githubService.summary()?.forks ?? [])];
    if (query) {
      list = list.filter(
        (f) => f.owner.login.toLowerCase().includes(query) || f.full_name.toLowerCase().includes(query)
      );
    }

    const sort = this.githubService.forksSort();
    if (sort === 'date_desc') {
      return list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    if (sort === 'date_asc') {
      return list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    }
    if (sort === 'followers') {
      return list.sort((a, b) => (b.owner.followers ?? 0) - (a.owner.followers ?? 0));
    }
    if (sort === 'repos') {
      return list.sort((a, b) => (b.owner.public_repos ?? 0) - (a.owner.public_repos ?? 0));
    }
    return list;
  });

  protected setActiveSort(sort: 'date_desc' | 'date_asc' | 'followers' | 'repos'): void {
    if (this.githubService.activeTab() === 'stargazers') {
      this.githubService.stargazersSort.set(sort);
    } else {
      this.githubService.forksSort.set(sort);
    }
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected getInfluenceScore(user: GitHubUser): number {
    return (user.followers ?? 0) * 2 + (user.public_repos ?? 0) * 0.5;
  }

  protected getInfluenceLabel(user: GitHubUser): string | null {
    if (!user.hasDetailedStats) return null;
    const score = this.getInfluenceScore(user);
    if (score > 500) return 'Titan';
    if (score > 100) return 'Catalyst';
    if (score > 20) return 'Advocate';
    return null;
  }

  protected getInfluenceTooltip(user: GitHubUser, label: string): string {
    const score = Math.round(this.getInfluenceScore(user));
    return `${label} (reach score ${score} = followers × 2 + public repos × 0.5; Titan > 500, Catalyst > 100, Advocate > 20)`;
  }
}
