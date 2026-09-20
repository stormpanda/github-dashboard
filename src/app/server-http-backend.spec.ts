import '@angular/compiler';
import { describe, it, expect, vi } from 'vitest';
import { HttpRequest, HttpResponse } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { firstValueFrom } from 'rxjs';

vi.mock('../server-api.js', () => ({
  getReposList: vi.fn().mockResolvedValue([
    { id: 1, owner: 'stormpanda', name: 'megingiard', fullName: 'stormpanda/megingiard' }
  ]),
  getRepoSummary: vi.fn().mockResolvedValue({
    releases: [],
    views: { count: 10, uniques: 5, views: [] }
  })
}));

import { ServerHttpBackend } from './app.config.server';

describe('ServerHttpBackend', () => {
  const injector = Injector.create({ providers: [] });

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
  });
});
