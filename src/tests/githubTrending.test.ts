import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGitHubTrendingUrls,
  GitHubTrendingAdapter,
  parseGitHubCount
} from '../plugins/builtin/adapters/github/GitHubTrendingAdapter.js';
import type {
  GitHubTrendingApiResponse
} from '../plugins/builtin/adapters/github/GitHubTrendingAdapter.js';
import {
  BUILTIN_GITHUB_API_URL,
  mergeBuiltinAdapters,
  validateAdapterUpdate
} from '../services/AdapterConfigPolicy.js';
import { ConfigService } from '../services/ConfigService.js';
import type { LocalStore } from '../services/LocalStore.js';

function createApiResponse(): GitHubTrendingApiResponse {
  return {
    title: 'GitHub All Languages Weekly Trending',
    pubDate: new Date().toUTCString(),
    items: [
      {
        title: 'block/buzz',
        url: 'https://github.com/block/buzz',
        description: 'A hive mind communication platform',
        language: 'Rust',
        languageColor: '#dea584',
        stars: '6,402',
        forks: '510',
        addStars: '2,460',
        contributors: []
      }
    ]
  };
}

test('GitHub Trending builds GTA Raw and CDN URLs', () => {
  const urls = buildGitHubTrendingUrls('weekly', 'c++');
  assert.equal(
    urls.raw,
    'https://raw.githubusercontent.com/isboyjc/github-trending-api/main/data/weekly/c%2B%2B.json'
  );
  assert.equal(
    urls.cdn,
    'https://cdn.jsdelivr.net/gh/isboyjc/github-trending-api/data/weekly/c%2B%2B.json'
  );
});

test('GitHub Trending parses counts containing commas', () => {
  assert.equal(parseGitHubCount('6,402'), 6402);
  assert.equal(parseGitHubCount('2,460'), 2460);
  assert.equal(parseGitHubCount(undefined), 0);
});

test('GitHub Trending transforms GTA JSON and labels period stars', () => {
  const adapter = new GitHubTrendingAdapter(
    'GitHub Trending',
    'githubTrending',
    { since: 'weekly', language: 'all' }
  );
  const response = createApiResponse();
  response.items[0].readme = '# Buzz\n\nREADME body';
  response.items[0].readmeUrl = 'https://github.com/block/buzz#readme';
  const [item] = adapter.transform(response, { since: 'weekly' });

  assert.equal(item.author, 'block');
  assert.equal(item.title, 'buzz');
  assert.equal(item.metadata?.stars, 6402);
  assert.equal(item.metadata?.addedStars, 2460);
  assert.equal(item.metadata?.addedStarsPeriod, 'weekly');
  assert.match(item.description, /本周新增 Star: 2460/);
  assert.equal(item.metadata?.full_content, '# Buzz\n\nREADME body');
  assert.equal(item.metadata?.readmeFetched, true);
  assert.equal(item.published_date, new Date(createApiResponse().pubDate).toISOString());
});

test('GitHub Trending falls back from Raw to jsDelivr', async (t) => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (calls.length === 1) {
      return new Response('', { status: 503, statusText: 'Unavailable' });
    }
    if (calls.length === 2) {
      return new Response(JSON.stringify(createApiResponse()), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    return new Response('# Buzz README', { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const adapter = new GitHubTrendingAdapter();
  const response = await adapter.fetch({ since: 'weekly', language: 'python' });

  assert.equal(calls.length, 3);
  assert.match(calls[0], /raw\.githubusercontent\.com.*weekly\/python\.json/);
  assert.match(calls[1], /cdn\.jsdelivr\.net.*weekly\/python\.json/);
  assert.equal(calls[2], 'https://api.github.com/repos/block/buzz/readme');
  assert.equal(response.sourceUrl, calls[1]);
  assert.equal(response.items[0].readme, '# Buzz README');
});

test('GitHub README requests use GLOBAL_GITHUB_TOKEN', async (t) => {
  const originalFetch = globalThis.fetch;
  let readmeHeaders: Headers | undefined;
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit
  ) => {
    const url = String(input);
    if (url.includes('/readme')) {
      readmeHeaders = new Headers(init?.headers);
      return new Response('# Authenticated README', { status: 200 });
    }
    return new Response(JSON.stringify(createApiResponse()), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const adapter = new GitHubTrendingAdapter(
    'GitHub Trending',
    'githubTrending',
    { githubToken: 'configured-token' }
  );
  const response = await adapter.fetch();

  assert.equal(readmeHeaders?.get('authorization'), 'Bearer configured-token');
  assert.equal(readmeHeaders?.get('accept'), 'application/vnd.github.raw+json');
  assert.equal(response.items[0].readme, '# Authenticated README');
});

test('README failure keeps the GitHub Trending item', async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('/readme')) {
      return new Response('', { status: 500, statusText: 'Server Error' });
    }
    return new Response(JSON.stringify(createApiResponse()), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const response = await new GitHubTrendingAdapter().fetch();

  assert.equal(response.items.length, 1);
  assert.equal(response.items[0].title, 'block/buzz');
  assert.equal(response.items[0].readme, undefined);
});

test('empty persisted ADAPTERS still includes protected GitHub Trending', () => {
  const adapters = mergeBuiltinAdapters([]);
  assert.equal(adapters.length, 1);
  assert.equal(adapters[0].id, 'github-trending');
  assert.equal(adapters[0].isBuiltin, true);
  assert.equal(adapters[0].apiUrl, BUILTIN_GITHUB_API_URL);
});

test('ConfigService restores the built-in source when the database stores ADAPTERS: []', async () => {
  const store = {
    get: async (key: string) => key === 'system_settings' ? { ADAPTERS: [] } : null,
    put: async () => undefined
  } as unknown as LocalStore;

  const configService = await ConfigService.getInstance(store);
  const adapters = configService.getSettings().ADAPTERS;

  assert.equal(adapters.length, 1);
  assert.equal(adapters[0].id, 'github-trending');
});

test('ConfigService restores GitHub token from GITHUB_TOKEN when persisted settings are empty', async (t) => {
  const previousToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-github-token';
  t.after(() => {
    if (previousToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previousToken;
  });

  const store = {
    get: async (key: string) => key === 'system_settings'
      ? { GLOBAL_GITHUB_TOKEN: '' }
      : null,
    put: async () => undefined
  } as unknown as LocalStore;

  const configService = await ConfigService.getInstance(store);
  assert.equal(configService.getSettings().GLOBAL_GITHUB_TOKEN, 'test-github-token');
});

test('backend rejects modifying the protected GitHub Trending URL', () => {
  const current = mergeBuiltinAdapters([]);
  const incoming = structuredClone(current);
  incoming[0].apiUrl = 'https://example.com/changed';

  assert.throws(
    () => validateAdapterUpdate(incoming, current),
    /API 地址不可修改/
  );
});

test('backend rejects adding or removing configured data sources', () => {
  const current = mergeBuiltinAdapters([]);
  const incoming = structuredClone(current);
  incoming.push({
    id: 'custom-source',
    name: 'Custom',
    adapterType: 'RSSAdapter',
    enabled: true,
    apiUrl: '',
    items: []
  });

  assert.throws(
    () => validateAdapterUpdate(incoming, current),
    /暂不支持新增或删除/
  );
});
