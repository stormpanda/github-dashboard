import { mergeApplicationConfig, ApplicationConfig, Injectable, InjectionToken, inject } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { HttpBackend, HttpRequest, HttpEvent, HttpResponse, HttpErrorResponse, FetchBackend } from '@angular/common/http';
import { Observable, from, map, catchError, throwError } from 'rxjs';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { getReposList, getRepoSummary } from '../server-api.js';

export interface ServerApiClient {
  getReposList: (forceRefresh?: boolean) => Promise<any[]>;
  getRepoSummary: (owner: string, repo: string, forceRefresh?: boolean) => Promise<any>;
}

export const SERVER_API_CLIENT = new InjectionToken<ServerApiClient>('SERVER_API_CLIENT', {
  factory: () => ({ getReposList, getRepoSummary }),
});

@Injectable()
export class ServerHttpBackend implements HttpBackend {
  private readonly defaultBackend = inject(FetchBackend, { optional: true });
  private readonly apiClient = inject(SERVER_API_CLIENT);

  handle(req: HttpRequest<any>): Observable<HttpEvent<any>> {
    if (req.url.startsWith('/api/')) {
      const [pathname, queryString] = req.url.split('?');
      const queryParams = new URLSearchParams(queryString || '');
      const refreshParam = req.params.get('refresh') ?? queryParams.get('refresh');
      const forceRefresh = refreshParam === '1' || refreshParam === 'true';

      if (pathname === '/api/repos') {
        return from(this.apiClient.getReposList(forceRefresh)).pipe(
          map((data) => new HttpResponse({ status: 200, statusText: 'OK', body: data, url: req.url })),
          catchError((err) =>
            throwError(
              () =>
                new HttpErrorResponse({
                  status: 500,
                  statusText: 'Internal Server Error',
                  error: err?.message || err,
                  url: req.url,
                })
            )
          )
        );
      }
      const match = pathname.match(/^\/api\/repos\/([^\/]+)\/([^\/]+)\/summary$/);
      if (match) {
        const [, owner, repo] = match;
        return from(this.apiClient.getRepoSummary(owner, repo, forceRefresh)).pipe(
          map((data) => new HttpResponse({ status: 200, statusText: 'OK', body: data, url: req.url })),
          catchError((err) =>
            throwError(
              () =>
                new HttpErrorResponse({
                  status: 500,
                  statusText: 'Internal Server Error',
                  error: err?.message || err,
                  url: req.url,
                })
            )
          )
        );
      }
    }
    return this.defaultBackend
      ? this.defaultBackend.handle(req)
      : throwError(() => new Error(`Unhandled server request: ${req.url}`));
  }
}

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: HttpBackend, useClass: ServerHttpBackend },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
