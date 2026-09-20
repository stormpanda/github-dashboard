import { mergeApplicationConfig, ApplicationConfig, Injectable, inject } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { HttpBackend, HttpRequest, HttpEvent, HttpResponse, HttpErrorResponse, FetchBackend } from '@angular/common/http';
import { Observable, from, map, catchError, throwError } from 'rxjs';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { getReposList, getRepoSummary } from '../server-api.js';

@Injectable()
export class ServerHttpBackend implements HttpBackend {
  private readonly defaultBackend = inject(FetchBackend, { optional: true });

  handle(req: HttpRequest<any>): Observable<HttpEvent<any>> {
    if (req.url.startsWith('/api/')) {
      if (req.url === '/api/repos') {
        return from(getReposList()).pipe(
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
      const match = req.url.match(/\/api\/repos\/([^\/]+)\/([^\/]+)\/summary/);
      if (match) {
        const [, owner, repo] = match;
        return from(getRepoSummary(owner, repo)).pipe(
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
