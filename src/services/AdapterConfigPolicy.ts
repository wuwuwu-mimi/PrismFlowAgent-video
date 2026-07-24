import { defaultSettings } from '../config.js';
import type { AdapterConfig, AdapterItemConfig } from '../types/config.js';

export const BUILTIN_GITHUB_ADAPTER_ID = 'github-trending';
export const BUILTIN_GITHUB_ADAPTER_TYPE = 'GitHubTrendingAdapter';
export const BUILTIN_GITHUB_API_URL =
  'https://raw.githubusercontent.com/isboyjc/github-trending-api/main/data';

const VALID_PERIODS = new Set(['daily', 'weekly', 'monthly']);
const VALID_LANGUAGE_PATTERN = /^[a-z0-9+#.-]+$/;

export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsValidationError';
  }
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function getBuiltinTemplate(): AdapterConfig {
  const template = defaultSettings.ADAPTERS.find(
    adapter => adapter.id === BUILTIN_GITHUB_ADAPTER_ID
  );
  if (!template) {
    throw new Error('缺少内置 GitHub Trending 配置模板');
  }
  return clone(template);
}

function normalizePeriod(value: unknown): string {
  return typeof value === 'string' && VALID_PERIODS.has(value) ? value : 'daily';
}

function normalizeLanguage(value: unknown): string {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized && VALID_LANGUAGE_PATTERN.test(normalized) ? normalized : 'all';
}

function isBuiltinGitHub(adapter: AdapterConfig): boolean {
  return adapter.id === BUILTIN_GITHUB_ADAPTER_ID
    || adapter.adapterType === BUILTIN_GITHUB_ADAPTER_TYPE;
}

export function mergeBuiltinAdapters(adapters: AdapterConfig[] | undefined): AdapterConfig[] {
  const source = Array.isArray(adapters) ? adapters : [];
  const template = getBuiltinTemplate();
  const saved = source.find(isBuiltinGitHub);
  const templateItem = template.items[0];
  const savedItem = saved?.items?.find(item => item.id === templateItem.id)
    || saved?.items?.find(item => item.enabled)
    || saved?.items?.[0];

  const builtinItem: AdapterItemConfig = {
    ...templateItem,
    since: normalizePeriod(savedItem?.since),
    language: normalizeLanguage(savedItem?.language),
    useProxy: savedItem?.useProxy === true,
    enableTranslation: savedItem?.enableTranslation === true
  };
  const builtinAdapter: AdapterConfig = {
    ...template,
    enabled: typeof saved?.enabled === 'boolean' ? saved.enabled : template.enabled,
    items: [builtinItem]
  };

  return [
    builtinAdapter,
    ...source.filter(adapter => !isBuiltinGitHub(adapter)).map(clone)
  ];
}

function assertSameIds(
  incoming: Array<{ id: string }>,
  current: Array<{ id: string }>,
  label: string
): void {
  const incomingIds = incoming.map(item => item.id);
  const currentIds = current.map(item => item.id);
  if (new Set(incomingIds).size !== incomingIds.length) {
    throw new SettingsValidationError(`${label}包含重复 ID`);
  }
  if (
    incomingIds.length !== currentIds.length
    || currentIds.some(id => !incomingIds.includes(id))
  ) {
    throw new SettingsValidationError(`暂不支持新增或删除${label}`);
  }
}

function validateBuiltinGitHub(incoming: AdapterConfig, current: AdapterConfig): void {
  if (incoming.apiUrl !== BUILTIN_GITHUB_API_URL) {
    throw new SettingsValidationError('内置 GitHub Trending API 地址不可修改');
  }
  if (
    incoming.id !== current.id
    || incoming.adapterType !== current.adapterType
    || incoming.name !== current.name
    || incoming.category !== current.category
    || incoming.isBuiltin !== true
  ) {
    throw new SettingsValidationError('内置 GitHub Trending 基础配置不可修改');
  }

  assertSameIds(incoming.items || [], current.items || [], '内置数据源');
  const item = incoming.items[0];
  const currentItem = current.items[0];
  if (
    item.name !== currentItem.name
    || item.category !== currentItem.category
    || item.enabled !== true
  ) {
    throw new SettingsValidationError('内置 GitHub Trending 数据项不可删除或重命名');
  }
  if (!VALID_PERIODS.has(item.since || '')) {
    throw new SettingsValidationError('GitHub Trending 周期仅支持 daily、weekly、monthly');
  }
  const language = typeof item.language === 'string' ? item.language.trim().toLowerCase() : '';
  if (!language || !VALID_LANGUAGE_PATTERN.test(language)) {
    throw new SettingsValidationError('GitHub Trending 编程语言参数无效');
  }
}

export function validateAdapterUpdate(
  incomingAdapters: AdapterConfig[],
  currentAdapters: AdapterConfig[]
): AdapterConfig[] {
  if (!Array.isArray(incomingAdapters)) {
    throw new SettingsValidationError('ADAPTERS 必须是数组');
  }

  const current = mergeBuiltinAdapters(currentAdapters);
  assertSameIds(incomingAdapters, current, '适配器或数据源');

  for (const currentAdapter of current) {
    const incoming = incomingAdapters.find(adapter => adapter.id === currentAdapter.id);
    if (!incoming || incoming.adapterType !== currentAdapter.adapterType) {
      throw new SettingsValidationError('适配器类型不可修改');
    }

    assertSameIds(incoming.items || [], currentAdapter.items || [], '数据源');
    if (currentAdapter.id === BUILTIN_GITHUB_ADAPTER_ID) {
      validateBuiltinGitHub(incoming, currentAdapter);
    }
  }

  return mergeBuiltinAdapters(incomingAdapters);
}

export function keepProtectedPluginsOpen(closedPlugins: string[] | undefined): string[] {
  return (closedPlugins || []).filter(id => id !== BUILTIN_GITHUB_ADAPTER_TYPE);
}
