import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { GithubService } from './github';
import { Sidebar } from './sidebar';
import { KpiCards } from './kpi-cards';
import { EngagementChart } from './engagement-chart';
import { StarChart } from './star-chart';
import { PopularPaths } from './popular-paths';
import { TrafficReferrers } from './traffic-referrers';
import { ReleasesList } from './releases-list';
import { StargazersList } from './stargazers-list';
import { DownloadsChart } from './downloads-chart';
import { ReleasePaceChart } from './release-pace-chart';

@Component({
  selector: 'app-root',
  imports: [
    DatePipe,
    Sidebar,
    KpiCards,
    EngagementChart,
    StarChart,
    DownloadsChart,
    ReleasePaceChart,
    PopularPaths,
    TrafficReferrers,
    ReleasesList,
    StargazersList,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  protected readonly githubService = inject(GithubService);
  private readonly platformId = inject(PLATFORM_ID);

  ngOnInit(): void {
    // Load live GitHub metrics in the browser so SSR flushes the app shell immediately (<20ms TTFB)
    if (isPlatformBrowser(this.platformId)) {
      this.githubService.loadRepos();
    }
  }
}
