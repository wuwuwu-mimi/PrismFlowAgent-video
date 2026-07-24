import { BaseAdapter } from '../../../base/BaseAdapter.js';
import type { UnifiedData } from '../../../../types/index.js';
import type { AdapterMetadata } from '../../../../registries/AdapterRegistry.js';
import { LogService } from '../../../../services/LogService.js';
import {
  GITHUB_REST_API_HEADERS
} from '../../../../utils/github.js';

export const GITHUB_TRENDING_RAW_BASE_URL =
  'https://raw.githubusercontent.com/isboyjc/github-trending-api/main/data';
export const GITHUB_TRENDING_CDN_BASE_URL =
  'https://cdn.jsdelivr.net/gh/isboyjc/github-trending-api/data';

const VALID_PERIODS = new Set(['daily', 'weekly', 'monthly']);
const MAX_SOURCE_AGE_MS = 36 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const README_REQUEST_TIMEOUT_MS = 8_000;
const README_CONCURRENCY = 4;
const MAX_README_LENGTH = 200_000;

export type GitHubTrendingPeriod = 'daily' | 'weekly' | 'monthly';

export interface GitHubTrendingApiItem {
  title: string;
  url: string;
  description?: string;
  language?: string;
  languageColor?: string;
  stars?: string | number;
  forks?: string | number;
  addStars?: string | number;
  contributors?: string[];
  readme?: string;
  readmeUrl?: string;
  readmeTruncated?: boolean;
}

export interface GitHubTrendingApiResponse {
  title: string;
  pubDate: string;
  items: GitHubTrendingApiItem[];
  sourceUrl?: string;
}

export function normalizeGitHubTrendingPeriod(value: unknown): GitHubTrendingPeriod {
  return typeof value === 'string' && VALID_PERIODS.has(value)
    ? value as GitHubTrendingPeriod
    : 'daily';
}

export function normalizeGitHubTrendingLanguage(value: unknown): string {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized || 'all';
}

export function parseGitHubCount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== 'string') return 0;
  const parsed = Number.parseInt(value.replace(/,/g, '').trim(), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function buildGitHubTrendingUrls(
  since: unknown,
  language: unknown
): { raw: string; cdn: string } {
  const safePeriod = normalizeGitHubTrendingPeriod(since);
  const safeLanguage = encodeURIComponent(normalizeGitHubTrendingLanguage(language));
  const path = `${safePeriod}/${safeLanguage}.json`;
  return {
    raw: `${GITHUB_TRENDING_RAW_BASE_URL}/${path}`,
    cdn: `${GITHUB_TRENDING_CDN_BASE_URL}/${path}`
  };
}

function validateResponse(value: unknown, sourceUrl: string): GitHubTrendingApiResponse {
  if (!value || typeof value !== 'object') {
    throw new Error(`GitHub Trending 返回了无效 JSON: ${sourceUrl}`);
  }

  const response = value as Partial<GitHubTrendingApiResponse>;
  if (!Array.isArray(response.items)) {
    throw new Error(`GitHub Trending 响应缺少 items: ${sourceUrl}`);
  }

  const publishedAt = Date.parse(response.pubDate || '');
  if (!Number.isFinite(publishedAt)) {
    throw new Error(`GitHub Trending 响应缺少有效 pubDate: ${sourceUrl}`);
  }
  if (Date.now() - publishedAt > MAX_SOURCE_AGE_MS) {
    throw new Error(`GitHub Trending 数据已超过 36 小时未更新: ${sourceUrl}`);
  }

  return {
    title: response.title || 'GitHub Trending',
    pubDate: response.pubDate as string,
    items: response.items,
    sourceUrl
  };
}

function periodLabel(period: GitHubTrendingPeriod): string {
  switch (period) {
    case 'weekly':
      return '本周新增 Star';
    case 'monthly':
      return '本月新增 Star';
    default:
      return '今日新增 Star';
  }
}

export class GitHubTrendingAdapter extends BaseAdapter {
  static metadata: AdapterMetadata = {
    type: 'GitHubTrendingAdapter',
    name: 'GitHub Trending',
    description: '通过 github-trending-api 获取稳定的 GitHub Trending JSON 数据',
    icon: 'trending_up',
    configFields: [
      {
        key: 'since',
        label: '榜单周期',
        type: 'select',
        options: ['daily', 'weekly', 'monthly'],
        default: 'daily',
        scope: 'item'
      },
      {
        key: 'language',
        label: '编程语言',
        type: 'select',
        options: [
          'all', 'javascript', 'typescript', 'python', 'java', 'go', 'rust',
          'c', 'c++', 'c#', 'php', 'ruby', 'swift', 'kotlin', 'shell', 'vue'
        ],
        default: 'all',
        scope: 'item'
      }
    ]
  };

  configFields = GitHubTrendingAdapter.metadata.configFields;
  private readonly since: GitHubTrendingPeriod;
  private readonly language: string;
  private readonly githubToken: string;
  private readmeRateLimited = false;

  constructor(
    public readonly name: string = 'GitHub Trending',
    public readonly category: string = 'githubTrending',
    itemConfig: { since?: string; language?: string; githubToken?: string } = {}
  ) {
    super();
    this.since = normalizeGitHubTrendingPeriod(itemConfig.since);
    this.language = normalizeGitHubTrendingLanguage(itemConfig.language);
    this.githubToken = itemConfig.githubToken?.trim() || '';
    this.appendDateToId = true;
  }

  private async request(url: string): Promise<GitHubTrendingApiResponse> {
    LogService.info(`[GitHubTrendingAdapter: ${this.name}] Requesting: ${url}`);
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      dispatcher: this.dispatcher,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    } as RequestInit & { dispatcher?: unknown });

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }

    return validateResponse(await response.json(), url);
  }

  private async fetchRepositoryReadme(
    project: GitHubTrendingApiItem
  ): Promise<GitHubTrendingApiItem> {
    if (this.readmeRateLimited) return project;

    const [owner, repository] = project.title.split('/', 2).map(part => part?.trim());
    if (!owner || !repository) return project;

    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/readme`;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.raw+json',
      'User-Agent': 'PrismFlowAgent',
      ...GITHUB_REST_API_HEADERS
    };
    if (this.githubToken) {
      headers.Authorization = `Bearer ${this.githubToken}`;
    }

    try {
      const response = await fetch(apiUrl, {
        headers,
        dispatcher: this.dispatcher,
        signal: AbortSignal.timeout(README_REQUEST_TIMEOUT_MS)
      } as RequestInit & { dispatcher?: unknown });

      if (response.status === 404) {
        return project;
      }
      if (
        response.status === 403
        && response.headers.get('x-ratelimit-remaining') === '0'
      ) {
        this.readmeRateLimited = true;
        LogService.warn(
          `[GitHubTrendingAdapter: ${this.name}] GitHub API 限流，停止本轮后续 README 请求`
        );
        return project;
      }
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }

      const readme = await response.text();
      const readmeTruncated = readme.length > MAX_README_LENGTH;
      return {
        ...project,
        readme: readmeTruncated ? readme.slice(0, MAX_README_LENGTH) : readme,
        readmeUrl: `${project.url}#readme`,
        readmeTruncated
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      LogService.warn(
        `[GitHubTrendingAdapter: ${this.name}] README 获取失败 ${owner}/${repository}: ${message}`
      );
      return project;
    }
  }

  private async enrichWithReadmes(
    response: GitHubTrendingApiResponse
  ): Promise<GitHubTrendingApiResponse> {
    this.readmeRateLimited = false;
    const items = [...response.items];
    let nextIndex = 0;
    const workerCount = Math.min(README_CONCURRENCY, items.length);

    LogService.info(
      `[GitHubTrendingAdapter: ${this.name}] 开始获取 ${items.length} 个仓库的 README（Token: ${this.githubToken ? '已配置' : '未配置'}）`
    );

    const workers = Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length && !this.readmeRateLimited) {
        const index = nextIndex++;
        items[index] = await this.fetchRepositoryReadme(items[index]);
      }
    });
    await Promise.all(workers);

    const readmeCount = items.filter(item => item.readme !== undefined).length;
    LogService.info(
      `[GitHubTrendingAdapter: ${this.name}] README 获取完成: ${readmeCount}/${items.length}`
    );
    return { ...response, items };
  }

  async fetch(config: { since?: string; language?: string } = {}): Promise<GitHubTrendingApiResponse> {
    const since = normalizeGitHubTrendingPeriod(config.since || this.since);
    const language = normalizeGitHubTrendingLanguage(config.language || this.language);
    const urls = buildGitHubTrendingUrls(since, language);

    try {
      const response = await this.request(urls.raw);
      return await this.enrichWithReadmes(response);
    } catch (rawError: unknown) {
      const message = rawError instanceof Error ? rawError.message : String(rawError);
      LogService.warn(`[GitHubTrendingAdapter: ${this.name}] Raw 接口失败，切换到 CDN: ${message}`);
    }

    try {
      const response = await this.request(urls.cdn);
      return await this.enrichWithReadmes(response);
    } catch (cdnError: unknown) {
      const message = cdnError instanceof Error ? cdnError.message : String(cdnError);
      throw new Error(`GitHub Trending Raw 和 CDN 接口均失败: ${message}`);
    }
  }

  transform(rawData: GitHubTrendingApiResponse, config: { since?: string } = {}): UnifiedData[] {
    const sourceUpdatedAt = new Date(rawData.pubDate).toISOString();
    const ingestionDate = new Date().toISOString().slice(0, 10);
    const period = normalizeGitHubTrendingPeriod(config.since || this.since);
    const addedStarsLabel = periodLabel(period);

    return rawData.items.flatMap((project) => {
      const [owner, repository] = project.title.split('/', 2).map(part => part?.trim());
      if (!owner || !repository || !project.url) {
        LogService.warn(`[GitHubTrendingAdapter: ${this.name}] 跳过无效仓库条目: ${project.title}`);
        return [];
      }

      const stars = parseGitHubCount(project.stars);
      const forks = parseGitHubCount(project.forks);
      const addedStars = parseGitHubCount(project.addStars);
      const stats = [
        `总 Star: ${stars}`,
        `${addedStarsLabel}: ${addedStars}`,
        `Fork: ${forks}`
      ];

      return [{
        id: `gh-${owner}-${repository}`,
        title: repository,
        url: project.url,
        description: `${project.description || ''}\n[GitHub 统计] ${stats.join(' | ')}`.trim(),
        published_date: sourceUpdatedAt,
        ingestion_date: ingestionDate,
        source: this.name,
        category: this.category,
        author: owner,
        metadata: {
          owner,
          repository,
          language: project.language || '',
          languageColor: project.languageColor || '',
          stars,
          forks,
          addedStars,
          addedStarsPeriod: period,
          sourceUpdatedAt,
          sourceUrl: rawData.sourceUrl,
          contributors: project.contributors || [],
          readmeFetched: project.readme !== undefined,
          readmeUrl: project.readmeUrl,
          readmeTruncated: project.readmeTruncated === true,
          ...(project.readme !== undefined
            ? { full_content: project.readme }
            : {})
        }
      }];
    });
  }
}
