// In-Memory API Caching with Stale-While-Revalidate (SWR)
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

export interface HttpStatusError extends Error {
  status?: number;
}

const cache: Record<string, CacheEntry<any>> = {};
const CACHE_FRESH_MS = 10 * 60 * 1000;     // 10 minutes fresh
const CACHE_MAX_STALE_MS = 60 * 60 * 1000; // 60 minutes stale
const REPO_SEGMENT_REGEX = /^[A-Za-z0-9_.-]+$/;

export function isValidRepoSlug(slug: string): boolean {
  const parts = slug.split('/');
  if (parts.length !== 2) return false;
  return REPO_SEGMENT_REGEX.test(parts[0]) && REPO_SEGMENT_REGEX.test(parts[1]);
}

export async function getOrFetchCachedData<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  forceRefresh = false
): Promise<T> {
  const now = Date.now();
  const cached = cache[cacheKey];

  if (cached && !forceRefresh) {
    const age = now - cached.timestamp;
    if (age < CACHE_FRESH_MS) {
      // Fresh cache hit
      return cached.data;
    } else if (age < CACHE_MAX_STALE_MS) {
      // Stale cache hit - return immediately, revalidate in background
      fetcher()
        .then((newData) => {
          cache[cacheKey] = { data: newData, timestamp: Date.now() };
        })
        .catch((err) => {
          console.error(`Background revalidation failed for ${cacheKey}:`, err?.message || err);
        });
      return cached.data;
    }
  }

  // Cache miss, hard expiration, or explicit user refresh
  const newData = await fetcher();
  cache[cacheKey] = { data: newData, timestamp: Date.now() };
  return newData;
}

// Token resolution helper: reads directly from process.env.GITHUB_TOKEN
export function getGitHubToken(): string | null {
  const token = process.env['GITHUB_TOKEN']?.trim();
  if (!token) {
    console.warn('Warning: GITHUB_TOKEN environment variable is not configured in .env.');
  }
  return token || null;
}

// Native fetch GitHub API helper
export async function fetchGitHubApi(endpoint: string): Promise<any> {
  const token = getGitHubToken();
  const headers: Record<string, string> = {
    'User-Agent': 'github-dashboard-app',
    'Accept': 'application/vnd.github.v3+json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com/${endpoint}`;
  const response = await fetch(url, { headers });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`GitHub API HTTP ${response.status} on endpoint ${endpoint}:`, errorText);
    const error: HttpStatusError = new Error(`GitHub API HTTP ${response.status}: ${response.statusText}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

// Native fetch GitHub GraphQL helper
export async function fetchGitHubGraphql(query: string, variables: Record<string, any> = {}): Promise<any> {
  const token = getGitHubToken();
  const headers: Record<string, string> = {
    'User-Agent': 'github-dashboard-app',
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`GitHub GraphQL API HTTP ${response.status}:`, errorText);
    const error: HttpStatusError = new Error(`GitHub GraphQL API HTTP ${response.status}: ${response.statusText}`);
    error.status = response.status;
    throw error;
  }

  const json = await response.json();
  if (Array.isArray(json?.errors) && json.errors.length > 0) {
    console.warn('GitHub GraphQL returned errors:', json.errors.map((e: any) => e.message).join('; '));
  }
  return json;
}

function describeTrafficFailure(results: PromiseSettledResult<any>[]): string | undefined {
  const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (rejected.length === 0) return undefined;

  const statuses = rejected.map((r) => (r.reason as HttpStatusError | undefined)?.status);
  if (statuses.includes(401)) {
    return 'GitHub token was rejected (HTTP 401). Check GITHUB_TOKEN in your .env file.';
  }
  if (statuses.includes(403)) {
    return 'Traffic data requires push access to this repository and a GITHUB_TOKEN with repo/administration read permissions (HTTP 403).';
  }
  if (statuses.includes(429)) {
    return 'GitHub API rate limit reached (HTTP 429). Try syncing again in a few minutes.';
  }
  return 'Some GitHub traffic endpoints could not be reached. Displayed traffic metrics may be incomplete.';
}

/**
 * Fetch configured repository list & metadata
 */
export async function getReposList(forceRefresh = false): Promise<any[]> {
  const rawRepos = process.env['GITHUB_REPOS'] || '';
  const repos = rawRepos
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  if (repos.length === 0) {
    throw new Error('No repositories configured in GITHUB_REPOS.');
  }

  const cacheKey = 'repos_list_metadata';

  return getOrFetchCachedData(
    cacheKey,
    async () => {
      const validIndices: number[] = [];
      const variableDefs: string[] = [];
      const variables: Record<string, string> = {};
      const repoQueries: string[] = [];

      repos.forEach((repoStr, index) => {
        if (!isValidRepoSlug(repoStr)) {
          return;
        }
        const [owner, name] = repoStr.split('/');
        validIndices.push(index);
        variableDefs.push(`$owner_${index}: String!`, `$name_${index}: String!`);
        variables[`owner_${index}`] = owner;
        variables[`name_${index}`] = name;
        repoQueries.push(`
          repo_${index}: repository(owner: $owner_${index}, name: $name_${index}) {
            id
            name
            description
            url
            stargazerCount
            forkCount
            issues(states: OPEN) {
              totalCount
            }
            owner {
              login
              avatarUrl
            }
          }
        `);
      });

      let gqlResult: any = null;
      if (validIndices.length > 0) {
        const query = `
          query(${variableDefs.join(', ')}) {
            ${repoQueries.join('\n')}
          }
        `;
        gqlResult = await fetchGitHubGraphql(query, variables);
        if (!gqlResult?.data && Array.isArray(gqlResult?.errors) && gqlResult.errors.length > 0) {
          throw new Error(gqlResult.errors[0]?.message || 'GitHub GraphQL query failed.');
        }
      }

      return repos.map((repoStr, index) => {
        const alias = `repo_${index}`;
        const repoData = gqlResult?.data?.[alias];
        const [owner, name] = repoStr.split('/');

        if (!isValidRepoSlug(repoStr)) {
          return {
            id: `err_invalid_${index}_${repoStr}`,
            owner: owner || 'invalid',
            name: name || repoStr,
            fullName: repoStr,
            description: 'Invalid repository format. Expected "owner/repo" in GITHUB_REPOS.',
            starsCount: 0,
            forksCount: 0,
            openIssuesCount: 0,
            avatarUrl: 'https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png',
            htmlUrl: 'https://github.com',
            error: true,
          };
        }

        if (!repoData) {
          return {
            id: `err_${repoStr}`,
            owner: owner || 'unknown',
            name: name || repoStr,
            fullName: repoStr,
            description: 'Failed to fetch repository metadata. Verify repo access and GITHUB_TOKEN credentials.',
            starsCount: 0,
            forksCount: 0,
            openIssuesCount: 0,
            avatarUrl: 'https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png',
            htmlUrl: `https://github.com/${repoStr}`,
            error: true,
          };
        }

        return {
          id: repoData.id,
          owner: repoData.owner.login,
          name: repoData.name,
          fullName: `${repoData.owner.login}/${repoData.name}`,
          description: repoData.description || '',
          starsCount: repoData.stargazerCount,
          forksCount: repoData.forkCount,
          openIssuesCount: repoData.issues?.totalCount ?? 0,
          avatarUrl: repoData.owner.avatarUrl,
          htmlUrl: repoData.url,
        };
      });
    },
    forceRefresh
  );
}

/**
 * Fetch aggregated stats summary for a repository
 */
export async function getRepoSummary(owner: string, repo: string, forceRefresh = false): Promise<any> {
  const repoStr = `${owner}/${repo}`;
  const rawRepos = process.env['GITHUB_REPOS'] || '';
  const allowedRepos = rawRepos
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  if (!isValidRepoSlug(repoStr) || !allowedRepos.includes(repoStr)) {
    throw new Error(`Access to repository ${repoStr} is not allowed.`);
  }

  const cacheKey = `summary_${owner}_${repo}`;
  const hasToken = Boolean(getGitHubToken());

  return getOrFetchCachedData(
    cacheKey,
    async () => {
      const graphqlQuery = `
        query($owner: String!, $name: String!) {
          repository(owner: $owner, name: $name) {
            stargazerCount
            forkCount
            stargazers(first: 100, orderBy: {field: STARRED_AT, direction: DESC}) {
              totalCount
              edges {
                starredAt
                node {
                  login
                  avatarUrl
                  url
                  followers {
                    totalCount
                  }
                  repositories(privacy: PUBLIC) {
                    totalCount
                  }
                }
              }
            }
            forks(first: 100, orderBy: {field: CREATED_AT, direction: DESC}) {
              totalCount
              nodes {
                id
                name
                nameWithOwner
                url
                createdAt
                owner {
                  login
                  avatarUrl
                  url
                  repositories(privacy: PUBLIC) {
                    totalCount
                  }
                  ... on User {
                    followers {
                      totalCount
                    }
                  }
                }
              }
            }
            releases(first: 25, orderBy: {field: CREATED_AT, direction: DESC}) {
              totalCount
              nodes {
                id
                url
                tagName
                name
                isDraft
                isPrerelease
                createdAt
                publishedAt
                releaseAssets(first: 20) {
                  nodes {
                    name
                    downloadCount
                    size
                    downloadUrl
                  }
                }
              }
            }
          }
        }
      `;

      const [viewsData, clonesData, referrersData, pathsData, gqlData] = await Promise.allSettled([
        fetchGitHubApi(`repos/${repoStr}/traffic/views`),
        fetchGitHubApi(`repos/${repoStr}/traffic/clones`),
        fetchGitHubApi(`repos/${repoStr}/traffic/popular/referrers`),
        fetchGitHubApi(`repos/${repoStr}/traffic/popular/paths`),
        fetchGitHubGraphql(graphqlQuery, { owner, name: repo }),
      ]);

      let stargazers: any[] = [];
      let forks: any[] = [];
      let releases: any[] = [];
      let totalStars = 0;
      let totalForks = 0;
      let totalReleases = 0;
      let graphqlWarning: string | undefined;

      if (gqlData.status === 'rejected') {
        graphqlWarning = gqlData.reason?.message || 'Failed to fetch releases, stargazers, and forks from GitHub GraphQL API.';
      } else if (gqlData.value?.errors?.length && !gqlData.value?.data?.repository) {
        graphqlWarning = gqlData.value.errors[0]?.message || 'GitHub GraphQL API returned an error.';
      }

      if (gqlData.status === 'fulfilled' && gqlData.value?.data?.repository) {
        const repoData = gqlData.value.data.repository;
        totalStars = repoData.stargazers?.totalCount ?? repoData.stargazerCount ?? 0;
        totalForks = repoData.forks?.totalCount ?? repoData.forkCount ?? 0;
        totalReleases = repoData.releases?.totalCount ?? 0;

        if (repoData.stargazers && Array.isArray(repoData.stargazers.edges)) {
          stargazers = repoData.stargazers.edges.map((edge: any) => ({
            starred_at: edge.starredAt,
            user: {
              login: edge.node.login,
              avatar_url: edge.node.avatarUrl,
              html_url: edge.node.url,
              followers: edge.node.followers?.totalCount ?? 0,
              public_repos: edge.node.repositories?.totalCount ?? 0,
              hasDetailedStats: true,
            },
          }));
        }

        if (repoData.forks && Array.isArray(repoData.forks.nodes)) {
          forks = repoData.forks.nodes.map((node: any) => ({
            id: node.id,
            name: node.name,
            full_name: node.nameWithOwner,
            html_url: node.url,
            created_at: node.createdAt,
            owner: {
              login: node.owner?.login ?? '',
              avatar_url: node.owner?.avatarUrl ?? '',
              html_url: node.owner?.url ?? '',
              followers: node.owner?.followers?.totalCount ?? 0,
              public_repos: node.owner?.repositories?.totalCount ?? 0,
              hasDetailedStats: true,
            },
          }));
        }

        if (repoData.releases && Array.isArray(repoData.releases.nodes)) {
          releases = repoData.releases.nodes
            .filter((node: any) => !node.isDraft)
            .map((node: any) => ({
              id: node.id,
              url: node.url,
              html_url: node.url,
              tag_name: node.tagName,
              name: node.name || node.tagName,
              is_prerelease: Boolean(node.isPrerelease),
              created_at: node.createdAt,
              published_at: node.publishedAt || node.createdAt,
              assets: Array.isArray(node.releaseAssets?.nodes)
                ? node.releaseAssets.nodes.map((asset: any) => ({
                    name: asset.name,
                    download_count: asset.downloadCount ?? 0,
                    size: asset.size ?? 0,
                    browser_download_url: asset.downloadUrl ?? '',
                  }))
                : [],
            }));
        }
      }

      const trafficWarning = describeTrafficFailure([viewsData, clonesData, referrersData, pathsData]);

      return {
        views: viewsData.status === 'fulfilled' ? viewsData.value : { count: 0, uniques: 0, views: [] },
        clones: clonesData.status === 'fulfilled' ? clonesData.value : { count: 0, uniques: 0, clones: [] },
        referrers: referrersData.status === 'fulfilled' ? referrersData.value : [],
        paths: pathsData.status === 'fulfilled' ? pathsData.value : [],
        releases,
        stargazers,
        forks,
        fetchedAt: Date.now(),
        warnings: {
          ...(trafficWarning ? { traffic: trafficWarning } : {}),
          ...(graphqlWarning ? { graphql: graphqlWarning } : {}),
          stargazersCapped: totalStars > stargazers.length,
          releasesCapped: totalReleases > releases.length,
        },
        meta: {
          totalStars,
          totalForks,
          totalReleases,
          fetchedReleasesCount: releases.length,
          fetchedStargazersCount: stargazers.length,
          hasToken,
        },
      };
    },
    forceRefresh
  );
}
