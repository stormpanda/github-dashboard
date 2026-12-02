import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { GithubService } from './github';

@Component({
  selector: 'app-sidebar',
  imports: [DecimalPipe],
  template: `
    <aside class="sidebar"
           [class.open]="githubService.sidebarOpen()"
           [class.collapsed]="githubService.sidebarCollapsed()"
           [class.electron-mac]="githubService.isMacDesktop()"
           aria-label="Tracked repositories navigation">
      <div class="sidebar-header">
        <div class="logo-row">
          <div class="logo">
            <span class="logo-icon" aria-hidden="true">📊</span>
            <h1>GitPulse</h1>
          </div>
          <button type="button"
                  class="close-drawer-btn"
                  (click)="githubService.closeMobileSidebar()"
                  aria-label="Close sidebar">
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <p class="logo-subtitle">GitHub Analytics</p>
      </div>

      <!-- Repository Selector List -->
      <nav class="repo-nav" aria-label="Tracked Repositories">
        <div class="nav-title">Tracked Repositories</div>

        @if (!githubService.initialized() || (githubService.loading() && githubService.repos().length === 0)) {
          <div class="sidebar-skeleton" role="status" aria-live="polite" aria-label="Loading repositories">
            <div class="skeleton-repo"></div>
            <div class="skeleton-repo"></div>
            <div class="skeleton-repo"></div>
          </div>
        } @else if (githubService.error(); as err) {
          <div class="sidebar-error" role="alert">
            <p class="error-msg">{{ err }}</p>
            <div class="sidebar-error-actions">
              <button type="button" id="retry-configs-btn" (click)="githubService.loadRepos(true)" class="retry-btn">
                Retry Setup
              </button>
              @if (githubService.isDesktop()) {
                <button type="button" (click)="githubService.openDesktopConfig()" class="config-btn">
                  Open .env
                </button>
              }
            </div>
          </div>
        } @else {
          <ul class="repo-list">
            @for (repo of githubService.repos(); track repo.id) {
              <li>
                <button type="button"
                        class="repo-item"
                        [class.active]="githubService.selectedRepo()?.id === repo.id"
                        [class.has-error]="repo.error"
                        (click)="githubService.selectRepo(repo)"
                        [attr.id]="'repo-select-' + repo.owner + '-' + repo.name"
                        [attr.aria-current]="githubService.selectedRepo()?.id === repo.id ? 'page' : null"
                        [attr.title]="repo.error ? repo.description : repo.fullName">
                  <div class="repo-avatar-wrap">
                    <img [src]="repo.avatarUrl" [alt]="repo.owner" width="40" height="40" loading="lazy" class="repo-avatar" />
                  </div>
                  <div class="repo-info">
                    <span class="repo-name">{{ repo.name }}</span>
                    <span class="repo-owner">{{ repo.owner }}</span>
                  </div>
                  @if (repo.error) {
                    <div class="repo-meta-error" title="Failed to load repository metadata">
                      <span aria-hidden="true">⚠️</span> Error
                    </div>
                  } @else {
                    <div class="repo-meta-quick" [attr.aria-label]="repo.starsCount + ' stars'">
                      <span aria-hidden="true">⭐</span> {{ repo.starsCount | number }}
                    </div>
                  }
                </button>
              </li>
            } @empty {
              <li class="empty-state">
                <p>No repositories configured. Add <code>GITHUB_REPOS</code> to your <code>.env</code> file.</p>
                @if (githubService.isDesktop()) {
                  <button type="button" (click)="githubService.openDesktopConfig()" class="config-btn">
                    Open .env
                  </button>
                }
              </li>
            }
          </ul>
        }
      </nav>

      <!-- Sidebar Footer -->
      <footer class="sidebar-footer">
        <div class="auth-status" role="status">
          <span class="status-dot" [class]="githubService.connectionState()" aria-hidden="true"></span>
          <span class="status-text">{{ githubService.connectionLabel() }}</span>
        </div>
        <div class="footer-meta-row">
          <p class="copyright">GitPulse · Local Analytics</p>
          @if (githubService.isDesktop()) {
            <button type="button" class="footer-config-link" (click)="githubService.openDesktopConfig()">
              Edit .env
            </button>
          }
        </div>
      </footer>
    </aside>
  `,
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  protected readonly githubService = inject(GithubService);
}
