import '@angular/compiler';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HttpRequest, HttpResponse } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SERVER_API_CLIENT, ServerHttpBackend } from './app.config.server';

describe('ServerHttpBackend', () => {
  const getReposListMock = vi.fn().mockResolvedValue([
    { id: 1, owner: 'stormpanda', name: 'megingiard', fullName: 'stormpanda/megingiard' },
  ]);
  const getRepoSummaryMock = vi.fn().mockResolvedValue({
    releases: [],
    views: { count: 10, uniques: 5, views: [] },
  });
  const getRepoCommunityMock = vi.fn().mockResolvedValue({
    stargazers: [],
    forks: [],
    totalStars: 10,
    totalForks: 2,
    fetchedAt: Date.now(),
  });

  const injector = Injector.create({
    providers: [
      {
        provide: SERVER_API_CLIENT,
        useValue: {
          getReposList: getReposListMock,
          getRepoSummary: getRepoSummaryMock,
          getRepoCommunity: getRepoCommunityMock,
        },
      },
    ],
  });

  beforeEach(() => {
    getReposListMock.mockClear();
    getRepoSummaryMock.mockClear();
    getRepoCommunityMock.mockClear();
  });

  it('should intercept /api/repos and return an HttpResponse with status 200', async () => {
    const backend = runInInjectionContext(injector, () => new ServerHttpBackend());
    const req = new HttpRequest('GET', '/api/repos');

    const event = await firstValueFrom(backend.handle(req));
    expect(event).toBeInstanceOf(HttpResponse);
    const res = event as HttpResponse<any>;
    expect(res.status).toBe(200);
    expect(res.url).toBe('/api/repos');
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].fullName).toBe('stormpanda/megingiard');
    expect(getReposListMock).toHaveBeenCalledWith(false);
  });

  it('should forward refresh=1 on /api/repos to force cache bypass', async () => {
    const backend = runInInjectionContext(injector, () => new ServerHttpBackend());
    const req = new HttpRequest('GET', '/api/repos?refresh=1');

    await firstValueFrom(backend.handle(req));
    expect(getReposListMock).toHaveBeenCalledWith(true);
  });

  it('should intercept /api/repos/:owner/:repo/summary and return an HttpResponse with status 200', async () => {
    const backend = runInInjectionContext(injector, () => new ServerHttpBackend());
    const req = new HttpRequest('GET', '/api/repos/stormpanda/megingiard/summary');

    const event = await firstValueFrom(backend.handle(req));
    expect(event).toBeInstanceOf(HttpResponse);
    const res = event as HttpResponse<any>;
    expect(res.status).toBe(200);
    expect(res.url).toBe('/api/repos/stormpanda/megingiard/summary');
    expect(res.body).toHaveProperty('releases');
    expect(res.body).toHaveProperty('views');
    expect(getRepoSummaryMock).toHaveBeenCalledWith('stormpanda', 'megingiard', false);
  });

  it('should forward refresh=1 on summary requests to bypass cache', async () => {
    const backend = runInInjectionContext(injector, () => new ServerHttpBackend());
    const req = new HttpRequest('GET', '/api/repos/stormpanda/megingiard/summary?refresh=1');

    await firstValueFrom(backend.handle(req));
    expect(getRepoSummaryMock).toHaveBeenCalledWith('stormpanda', 'megingiard', true);
  });

  it('should intercept /api/repos/:owner/:repo/community and forward refresh flag', async () => {
    const backend = runInInjectionContext(injector, () => new ServerHttpBackend());
    const req = new HttpRequest('GET', '/api/repos/stormpanda/megingiard/community?refresh=1');

    const event = await firstValueFrom(backend.handle(req));
    expect(event).toBeInstanceOf(HttpResponse);
    expect(getRepoCommunityMock).toHaveBeenCalledWith('stormpanda', 'megingiard', true);
  });
});
