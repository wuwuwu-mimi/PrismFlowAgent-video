import { request } from './api';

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

export interface ShortVideoScript {
  title: string;
  hook: string;
  scenes: ShortVideoScene[];
  callToAction: string;
  platformCaption: string;
  tags: string[];
  estimatedDurationSeconds: number;
  sources: ShortVideoSource[];
}

interface GenerateVideoScriptResponse {
  script: ShortVideoScript;
}

export const generateVideoScript = (sourceIds: string[]): Promise<GenerateVideoScriptResponse> =>
  request('/api/videos/scripts/generate', {
    method: 'POST',
    body: JSON.stringify({ sourceIds })
  });

export function formatVideoScript(script: ShortVideoScript): string {
  const sourceMap = new Map(script.sources.map((source) => [source.id, source]));
  const scenes = script.scenes.map((scene) => {
    const citations = scene.sourceIds.map((id) => {
      const source = sourceMap.get(id);
      return source ? `${source.title} (${source.url})` : id;
    });

    return [
      `分镜 ${scene.order}｜${scene.startSecond}-${scene.endSecond} 秒`,
      `口播：${scene.voiceover}`,
      `字幕：${scene.subtitle}`,
      `画面：${scene.visualSuggestion}`,
      `来源：${citations.join('；')}`
    ].join('\n');
  });

  return [
    `标题：${script.title}`,
    `开场：${script.hook}`,
    `预计时长：${script.estimatedDurationSeconds} 秒`,
    '',
    ...scenes.flatMap((scene) => [scene, '']),
    `行动引导：${script.callToAction}`,
    `发布文案：${script.platformCaption}`,
    `标签：${script.tags.map((tag) => `#${tag.replace(/^#/, '')}`).join(' ')}`
  ].join('\n').trim();
}

export function formatVoiceover(script: ShortVideoScript): string {
  return [script.hook, ...script.scenes.map((scene) => scene.voiceover), script.callToAction]
    .filter(Boolean)
    .join('\n');
}
