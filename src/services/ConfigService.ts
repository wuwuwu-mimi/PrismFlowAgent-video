import { LocalStore } from './LocalStore.js';
import { defaultSettings } from '../config.js';
import { SystemSettings } from '../types/config.js';
import {
  keepProtectedPluginsOpen,
  mergeBuiltinAdapters,
  validateAdapterUpdate
} from './AdapterConfigPolicy.js';

export class ConfigService {
  private static instance: ConfigService;
  private settings: SystemSettings;
  private store: LocalStore;

  private constructor(store: LocalStore) {
    this.store = store;
    this.settings = { ...defaultSettings } as SystemSettings;
  }

  public static async getInstance(store: LocalStore): Promise<ConfigService> {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService(store);
    } else {
      // 确保单例持有当前 store 引用（同进程通常一致，这里做防御性处理）
      ConfigService.instance.store = store;
    }

    // 每次获取实例时都从持久化层重新加载，避免热重载后读取到旧缓存
    await ConfigService.instance.load();
    return ConfigService.instance;
  }

  /**
   * 加载配置：合并 默认配置 -> 环境变量 -> 数据库持久化配置
   */
  public async load(): Promise<SystemSettings> {
    const storedSettings = await this.store.get('system_settings');
    const hasStoredAdapters = storedSettings
      && Object.prototype.hasOwnProperty.call(storedSettings, 'ADAPTERS');
    
    this.settings = {
      ...defaultSettings,
      ...(storedSettings || {})
    } as SystemSettings;
    // 环境变量用于部署环境中的密钥注入，优先于数据库中可能残留的空值。
    const githubTokenFromEnv = process.env.GITHUB_TOKEN?.trim();
    if (githubTokenFromEnv) {
      this.settings.GLOBAL_GITHUB_TOKEN = githubTokenFromEnv;
    }
    this.settings.ADAPTERS = mergeBuiltinAdapters(
      hasStoredAdapters ? storedSettings.ADAPTERS : defaultSettings.ADAPTERS
    );
    this.settings.CLOSED_PLUGINS = keepProtectedPluginsOpen(this.settings.CLOSED_PLUGINS);

    return this.settings;
  }

  public getSettings(): SystemSettings {
    return this.settings;
  }

  public async updateSettings(newSettings: Partial<SystemSettings>): Promise<void> {
    const protectedSettings = { ...newSettings };
    if (newSettings.ADAPTERS !== undefined) {
      protectedSettings.ADAPTERS = validateAdapterUpdate(
        newSettings.ADAPTERS,
        this.settings.ADAPTERS
      );
    }
    if (newSettings.CLOSED_PLUGINS !== undefined) {
      protectedSettings.CLOSED_PLUGINS = keepProtectedPluginsOpen(newSettings.CLOSED_PLUGINS);
    }

    this.settings = { ...this.settings, ...protectedSettings };
    await this.save();
  }

  private async save(): Promise<void> {
    await this.store.put('system_settings', this.settings);
  }
}
