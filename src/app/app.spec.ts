import '@angular/compiler';
import { describe, it, expect, vi } from 'vitest';
import { Injector, PLATFORM_ID, runInInjectionContext } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { Subject, of } from 'rxjs';
import { App } from './app';
import { GithubService, RepoSummary, Repository } from './github';

const makeRepo = (owner: string, name: string): Repository => ({
  id: `${owner}/${name}`,
  owner,
  name,
  fullName: `${owner}/${name}`,
  description: `Description for ${name}`,
  starsCount: 10,
  forksCount: 2,
  openIssuesCount: 1,
  avatarUrl: 'https://example.com/avatar.png',
  htmlUrl: `https://github.com/${owner}/${name}`,
});

const makeSummary = (viewsCount: number): RepoSummary => ({
  views: { count: viewsCount, uniques: viewsCount, views: [] },
  clones: { count: 0, uniques: 0, clones: [] },
  referrers: [],
  paths: [],
  releases: [],
  stargazers: [],
  forks: [],
  fetchedAt: Date.now(),
});

describe('App & GithubService UX safeguards', () => {
  it('should define the App component class', () => {
    expect(App).toBeDefined();
  });

  it('should clear stale summary immediately and cancel prior request when switching repositories', () => {
    const repoA = makeRepo('org', 'alpha');
    const repoB = makeRepo('org', 'beta');

    const streamA = new Subject<RepoSummary>();
    const streamB = new Subject<RepoSummary>();

    const httpMock = {
      get: vi.fn((url: string) => {
        if (url.includes('/org/alpha/summary')) return streamA.asObservable();
        if (url.includes('/org/beta/summary')) return streamB.asObservable();
        if (url.includes('/community')) {
          return of({ stargazers: [], forks: [], totalStars: 10, totalForks: 2, fetchedAt: Date.now() });
        }
        return of([]);
      }),
    };
    const titleMock = { setTitle: vi.fn() };

    const injector = Injector.create({
      providers: [
        { provide: HttpClient, useValue: httpMock },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: Title, useValue: titleMock },
      ],
    });

    const service = runInInjectionContext(injector, () => new GithubService());

    service.selectRepo(repoA);
    expect(service.selectedRepo()?.fullName).toBe('org/alpha');
    expect(service.isSummaryForSelected()).toBe(false);

    // Switch quickly to repoB before repoA resolves
    service.selectRepo(repoB);
    expect(service.selectedRepo()?.fullName).toBe('org/beta');
    expect(service.summary()).toBeNull();

    // Even if streamA emits late (if not unsubscribed), repoB must not be overwritten
    streamA.next(makeSummary(999));
    expect(service.summary()).toBeNull();

    // When repoB resolves, summary matches selected repo
    streamB.next(makeSummary(42));
    expect(service.summary()?.views.count).toBe(42);
    expect(service.isSummaryForSelected()).toBe(true);
    expect(titleMock.setTitle).toHaveBeenLastCalledWith('org/beta · GitPulse');
  });

  it('should pass ?refresh=1 when explicitly syncing active repository', () => {
    const repoA = makeRepo('org', 'alpha');
    const httpMock = {
      get: vi.fn((url: string) => {
        if (url.startsWith('/api/repos?') || url === '/api/repos') return of([repoA]);
        if (url.includes('/community')) {
          return of({ stargazers: [], forks: [], totalStars: 10, totalForks: 2, fetchedAt: Date.now() });
        }
        return of(makeSummary(15));
      }),
    };
    const titleMock = { setTitle: vi.fn() };

    const injector = Injector.create({
      providers: [
        { provide: HttpClient, useValue: httpMock },
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: Title, useValue: titleMock },
      ],
    });

    const service = runInInjectionContext(injector, () => new GithubService());
    service.selectRepo(repoA);
    httpMock.get.mockClear();

    service.refreshActive();

    const calledUrls = httpMock.get.mock.calls.map((c: any[]) => c[0]);
    expect(calledUrls).toContain('/api/repos/org/alpha/summary?refresh=1');
    expect(calledUrls).toContain('/api/repos/org/alpha/community?refresh=1');
    expect(calledUrls).toContain('/api/repos?refresh=1');
  });
});
