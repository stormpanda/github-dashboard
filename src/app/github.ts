import { Injectable, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { Observable, Subscription, catchError, finalize, of, tap, throwError } from 'rxjs';

export interface Repository {
  id: number | string;
  owner: string;
  name: string;
  fullName: string;
  description: string;
  starsCount: number;
  forksCount: number;
  openIssuesCount: number;
  avatarUrl: string;
  htmlUrl: string;
  error?: boolean;
}

export interface TrafficViewDay {
  timestamp: string;
  count: number;
  uniques: number;
}

export interface TrafficViewsSummary {
  count: number;
  uniques: number;
  views: TrafficViewDay[];
}

export interface ClonesDay {
  timestamp: string;
  count: number;
  uniques: number;
}

export interface TrafficClonesSummary {
  count: number;
  uniques: number;
  clones: ClonesDay[];
}

export interface Referrer {
  referrer: string;
  count: number;
  uniques: number;
}

export interface PopularPath {
  path: string;
  title: string;
  count: number;
  uniques: number;
}

export interface ReleaseAsset {
  name: string;
  download_count: number;
  size: number;
  browser_download_url: string;
}

export interface Release {
  url: string;
  html_url: string;
  id: number | string;
  tag_name: string;
  name: string;
  is_prerelease?: boolean;
  created_at: string;
  published_at: string;
  assets: ReleaseAsset[];
}

export interface GitHubUser {
  login: string;
  avatar_url: string;
  html_url: string;
  followers?: number;
  public_repos?: number;
  hasDetailedStats?: boolean;
}

export interface Stargazer {
  starred_at: string;
  user: GitHubUser;
}

export interface Fork {
  id: number | string;
  name: string;
  full_name: string;
  html_url: string;
  created_at: string;
  owner: GitHubUser;
}

export interface RepoSummaryWarnings {
  traffic?: string;
  graphql?: string;
  stargazersCapped?: boolean;
  releasesCapped?: boolean;
}

export interface RepoSummaryMeta {
  totalStars: number;
  totalForks: number;
  totalReleases: number;
  fetchedReleasesCount: number;
  fetchedStargazersCount: number;
  hasToken: boolean;
}

export interface RepoSummary {
  views: TrafficViewsSummary;
  clones: TrafficClonesSummary;
  referrers: Referrer[];
  paths: PopularPath[];
  releases: Release[];
  stargazers: Stargazer[];
  forks: Fork[];
  fetchedAt: number;
  warnings?: RepoSummaryWarnings;
  meta?: RepoSummaryMeta;
}

interface DesktopAppBridge {
  isDesktop?: boolean;
  platform?: string;
  version?: string;
  openConfig?: () => Promise<boolean>;
}

declare global {
  interface Window {
    desktopApp?: DesktopAppBridge;
  }
}

@Injectable({
  providedIn: 'root',
})
export class GithubService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly title = inject(Title);

  private reposSub: Subscription | null = null;
  private summarySub: Subscription | null = null;
  private syncedTimer: ReturnType<typeof setTimeout> | null = null;

  // Active dashboard state signals
  readonly repos = signal<Repository[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly selectedRepo = signal<Repository | null>(null);
  readonly summary = signal<RepoSummary | null>(null);
  readonly summaryRepoKey = signal<string | null>(null);
  readonly loadingSummary = signal<boolean>(false);
  readonly summaryError = signal<string | null>(null);
  readonly justSynced = signal<boolean>(false);

  readonly activeTab = signal<'stargazers' | 'forks'>('stargazers');
  readonly stargazersSort = signal<'date_desc' | 'date_asc' | 'followers' | 'repos'>('date_desc');
  readonly forksSort = signal<'date_desc' | 'date_asc' | 'followers' | 'repos'>('date_desc');

  // Responsive navigation state
  readonly sidebarOpen = signal<boolean>(false);
  readonly sidebarCollapsed = signal<boolean>(false);

  // Derived states
  readonly isSummaryForSelected = computed(() => {
    const active = this.selectedRepo();
    const data = this.summary();
    return Boolean(active && data && this.summaryRepoKey() === active.fullName);
  });

  readonly isDesktop = computed(() => {
    if (!isPlatformBrowser(this.platformId)) return false;
    return Boolean(window.desktopApp?.isDesktop);
  });

  readonly isMacDesktop = computed(() => {
    if (!isPlatformBrowser(this.platformId)) return false;
    return Boolean(window.desktopApp?.isDesktop && window.desktopApp?.platform === 'darwin');
  });

  readonly connectionState = computed<'connecting' | 'connected' | 'degraded' | 'error'>(() => {
    if (this.loading() && this.repos().length === 0) return 'connecting';
    if (this.error() || this.summaryError()) return 'error';
    const warnings = this.summary()?.warnings;
    const hasToken = this.summary()?.meta?.hasToken;
    if (warnings?.traffic || warnings?.graphql || hasToken === false) return 'degraded';
    if (this.repos().length > 0 && this.repos().every((r) => r.error)) return 'error';
    return 'connected';
  });

  readonly connectionLabel = computed(() => {
    switch (this.connectionState()) {
      case 'connecting':
        return 'Connecting to GitHub API...';
      case 'error':
        return 'GitHub API error';
      case 'degraded':
        return this.summary()?.meta?.hasToken === false
          ? 'Unauthenticated (no token)'
          : 'Partial API access';
      case 'connected':
        return 'GitHub API connected';
    }
  });

  /**
   * Load the list of configured repositories from the server .env
   */
  loadRepos(forceRefresh = false): void {
    this.reposSub?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);

    const url = forceRefresh ? '/api/repos?refresh=1' : '/api/repos';

    this.reposSub = this.http
      .get<Repository[]>(url)
      .pipe(
        tap((data) => {
          this.repos.set(data);
          if (data.length === 0) {
            return;
          }

          const current = this.selectedRepo();
          if (current) {
            // Update selectedRepo metadata in-place without re-fetching summary
            const updated = data.find((r) => r.fullName === current.fullName);
            if (updated) {
              this.selectedRepo.set(updated);
              return;
            }
          }

          // Check URL ?repo=owner/name before defaulting to the first configured repository
          const requestedSlug = this.readRepoFromUrl();
          const initialRepo =
            (requestedSlug ? data.find((r) => r.fullName.toLowerCase() === requestedSlug.toLowerCase()) : null) ??
            data[0];
          this.selectRepo(initialRepo);
        }),
        catchError((err) => {
          console.error('Failed to load repositories:', err);
          const errMsg =
            err.error?.details ||
            err.error?.error ||
            'Failed to retrieve repository configurations. Verify that your .env file has GITHUB_REPOS and a valid GITHUB_TOKEN.';
          this.error.set(errMsg);
          return of([]);
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe();
  }

  /**
   * Fetch the summary metrics for a given owner and repository name
   */
  getRepoSummary(owner: string, name: string, forceRefresh = false): Observable<RepoSummary> {
    const query = forceRefresh ? '?refresh=1' : '';
    return this.http.get<RepoSummary>(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/summary${query}`).pipe(
      catchError((err) => {
        console.error(`Failed to load summary for ${owner}/${name}:`, err);
        return throwError(() => err);
      })
    );
  }

  /**
   * Set active repository and trigger metrics retrieval
   */
  selectRepo(repo: Repository): void {
    const isSameRepo = this.selectedRepo()?.fullName === repo.fullName;
    this.selectedRepo.set(repo);
    this.sidebarOpen.set(false);
    this.persistRepoInUrl(repo.fullName);
    this.title.setTitle(`${repo.fullName} · GitPulse`);

    if (!isSameRepo) {
      // Clear previous repo's data immediately so stale metrics never show under the new header
      this.summary.set(null);
      this.summaryRepoKey.set(null);
      this.summaryError.set(null);
    }

    if (repo.error) {
      this.summarySub?.unsubscribe();
      this.loadingSummary.set(false);
      this.summaryError.set(repo.description || `Unable to load metadata for ${repo.fullName}.`);
      return;
    }

    this.fetchSummary(repo, false);
  }

  /**
   * Force-refresh metrics and sidebar metadata for the currently selected repository
   */
  refreshActive(): void {
    const active = this.selectedRepo();
    if (!active) return;

    this.refreshReposSilently();
    this.fetchSummary(active, true);
  }

  /**
   * Open local .env configuration file when running inside the Electron desktop shell
   */
  openDesktopConfig(): void {
    if (isPlatformBrowser(this.platformId) && window.desktopApp?.openConfig) {
      window.desktopApp.openConfig().catch((err) => {
        console.warn('Could not open desktop configuration:', err);
      });
    }
  }

  toggleMobileSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  closeMobileSidebar(): void {
    this.sidebarOpen.set(false);
  }

  toggleSidebarCollapse(): void {
    this.sidebarCollapsed.update((v) => !v);
  }

  private refreshReposSilently(): void {
    this.http
      .get<Repository[]>('/api/repos?refresh=1')
      .pipe(catchError(() => of(null)))
      .subscribe((data) => {
        if (!Array.isArray(data) || data.length === 0) return;
        this.repos.set(data);
        const current = this.selectedRepo();
        if (current) {
          const updated = data.find((r) => r.fullName === current.fullName);
          if (updated) {
            this.selectedRepo.set(updated);
          }
        }
      });
  }

  /**
   * Fetch the summary metrics for a given repository, cancelling any in-flight request
   */
  private fetchSummary(repo: Repository, forceRefresh: boolean): void {
    this.summarySub?.unsubscribe();
    this.loadingSummary.set(true);
    this.summaryError.set(null);

    const requestedFullName = repo.fullName;

    this.summarySub = this.getRepoSummary(repo.owner, repo.name, forceRefresh).subscribe({
      next: (data) => {
        // Ignore out-of-date responses if selection changed mid-flight
        if (this.selectedRepo()?.fullName !== requestedFullName) {
          return;
        }
        this.summary.set(data);
        this.summaryRepoKey.set(requestedFullName);
        this.loadingSummary.set(false);

        if (forceRefresh) {
          this.triggerSyncedConfirmation();
        }
      },
      error: (err) => {
        if (this.selectedRepo()?.fullName !== requestedFullName) {
          return;
        }
        console.error('Error fetching repository summary:', err);
        const errMsg =
          err.error?.details ||
          err.error?.error ||
          'Failed to retrieve repository metrics. Check your network connection and GITHUB_TOKEN in .env.';
        this.summaryError.set(errMsg);
        this.loadingSummary.set(false);
      },
    });
  }

  private triggerSyncedConfirmation(): void {
    if (this.syncedTimer) {
      clearTimeout(this.syncedTimer);
    }
    this.justSynced.set(true);
    this.syncedTimer = setTimeout(() => {
      this.justSynced.set(false);
      this.syncedTimer = null;
    }, 2500);
  }

  private readRepoFromUrl(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('repo');
    } catch {
      return null;
    }
  }

  private persistRepoInUrl(fullName: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('repo', fullName);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history errors in restricted environments
    }
  }
}
