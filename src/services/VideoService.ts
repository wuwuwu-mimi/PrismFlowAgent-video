import type { UnifiedData } from '../types/index.js';
import type {
  ShortVideoScript,
  ShortVideoScriptDraft
} from '../types/shortVideo.js';
import { toShortVideoSources } from '../types/shortVideo.js';
import type { AgentService } from './agents/AgentService.js';
import { SHORT_VIDEO_WRITER_AGENT_ID } from './agents/defaultAgentIds.js';

interface ScriptToolResult {
  success: boolean;
  data?: ShortVideoScriptDraft;
  error?: string;
}

export class VideoService {
  constructor(private readonly agentService: AgentService) {}

  async generateScript(
    items: UnifiedData[],
    agentId = SHORT_VIDEO_WRITER_AGENT_ID
  ): Promise<ShortVideoScript> {
    if (!items.length) {
      throw new Error('At least one source item is required');
    }

    const sources = toShortVideoSources(items);
    const result = await this.agentService.runAgent(
      agentId,
      JSON.stringify({
        outputLanguage: '简体中文',
        editorialRequirements: [
          '完整脚本必须使用简体中文。',
          '这是今日 GitHub 日榜，只能描述为今日或日榜，不能写成本周或周榜。',
          '严格区分总 Star 与今日新增 Star，禁止把总 Star 描述成今日新增。'
        ],
        sources
      }),
      undefined,
      { noSkills: true }
    );

    const toolResult = result.data as ScriptToolResult | undefined;
    if (!toolResult?.success || !toolResult.data) {
      throw new Error(toolResult?.error || 'Agent did not submit a valid video script');
    }

    const validSourceIds = new Set(sources.map((source) => source.id));
    for (const scene of toolResult.data.scenes) {
      for (const sourceId of scene.sourceIds) {
        if (!validSourceIds.has(sourceId)) {
          throw new Error(`Scene references an unknown source: ${sourceId}`);
        }
      }
    }

    return { ...toolResult.data, sources };
  }
}
