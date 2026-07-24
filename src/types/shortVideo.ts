/**
 * 资讯素材，从 UnifiedData 转换而来。
 */
import type { UnifiedData } from './index.js';

export interface ShortVideoSource {
  id: string;
  title: string;
  url: string;
  summary: string;
  content?: string;
  source: string;
  author?: string;
  publishedDate: string;
}

export interface ShortVideoScene {
  id: string;
  order: number;
  startSecond: number;
  endSecond: number;
  voiceover: string;
  subtitle: string;
  visualSuggestion: string;
  sourceIds: string[];
}

export interface ShortVideoScriptDraft {
  title: string;
  hook: string;
  scenes: ShortVideoScene[];
  callToAction: string;
  platformCaption: string;
  tags: string[];
  estimatedDurationSeconds: number;
}

export interface ShortVideoScript extends ShortVideoScriptDraft {
  sources: ShortVideoSource[];
}

const MAX_SHORT_VIDEO_SOURCE_CONTENT_LENGTH = 12_000;

export function toShortVideoSources(items: UnifiedData[]): ShortVideoSource[] {
  return items.map((item) => {
    const metadata = item.metadata || {};
    const summary = typeof metadata.ai_summary === 'string' && metadata.ai_summary.trim()
      ? metadata.ai_summary
      : item.description;
    const rawContent = typeof metadata.content_html === 'string'
      ? metadata.content_html
      : typeof metadata.full_content === 'string'
        ? metadata.full_content
        : undefined;
    const content = rawContent
      ? rawContent.slice(0, MAX_SHORT_VIDEO_SOURCE_CONTENT_LENGTH)
      : undefined;

    return {
      id: item.id,
      title: item.title,
      url: item.url,
      summary,
      ...(content ? { content } : {}),
      source: item.source,
      author: item.author,
      publishedDate: item.published_date
    };
  });
}
