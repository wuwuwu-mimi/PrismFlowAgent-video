import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import VideoScriptResult from '../components/VideoScript/VideoScriptResult';
import VideoSourcePicker from '../components/VideoScript/VideoSourcePicker';
import { getContent } from '../services/contentService';
import { generateVideoScript, type ShortVideoScript } from '../services/videoScriptService';
import { getTodayShanghai } from '../utils/dateUtils';
import { useToast } from '../context/ToastContext';

export interface VideoSourceItem {
  id: string;
  category: string;
  title: string;
  description: string;
  source?: string;
  author?: string;
  published_date?: string;
  metadata?: { ai_summary?: string };
}

const SOURCE_LIMIT = 10;

function getPreviousDates(date: string, count: number): string[] {
  const [year, month, day] = date.split('-').map(Number);
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - 1, day - index - 1)).toISOString().slice(0, 10)
  );
}

function flattenContent(response: unknown): VideoSourceItem[] {
  if (!response || typeof response !== 'object') return [];
  const result: VideoSourceItem[] = [];
  const seen = new Set<string>();
  Object.entries(response as Record<string, unknown>).forEach(([category, list]) => {
    if (!Array.isArray(list)) return;
    list.forEach((value) => {
      if (!value || typeof value !== 'object') return;
      const item = value as Partial<VideoSourceItem>;
      if (!item.id || !item.title || seen.has(item.id)) return;
      seen.add(item.id);
      result.push({
        id: item.id,
        category,
        title: item.title,
        description: item.description || '',
        source: item.source,
        author: item.author,
        published_date: item.published_date,
        metadata: item.metadata
      });
    });
  });
  return result.sort((a, b) => {
    const left = Date.parse(a.published_date || '') || 0;
    const right = Date.parse(b.published_date || '') || 0;
    return right - left;
  });
}

const VideoScripts: React.FC = () => {
  const toast = useToast();
  const [date, setDate] = useState(getTodayShanghai());
  const [items, setItems] = useState<VideoSourceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [script, setScript] = useState<ShortVideoScript | null>(null);
  const deferredSearch = useDeferredValue(search);
  const resolvedInitialDate = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    const loadSources = async () => {
      try {
        const response = await getContent(date);
        const currentItems = flattenContent(response);
        if (!active) return;

        if (currentItems.length === 0 && !resolvedInitialDate.current) {
          resolvedInitialDate.current = true;
          const recentDates = getPreviousDates(date, 14);
          const recentResponses = await Promise.all(recentDates.map(async (candidateDate) => ({
            date: candidateDate,
            items: flattenContent(await getContent(candidateDate))
          })));
          if (!active) return;
          const latest = recentResponses.find((entry) => entry.items.length > 0);
          if (latest) {
            setDate(latest.date);
            setItems(latest.items);
            setSelectedIds([]);
            return;
          }
        } else {
          resolvedInitialDate.current = true;
        }

        setItems(currentItems);
        setSelectedIds([]);
      } catch (cause: unknown) {
        if (!active) return;
        setItems([]);
        setLoadError(cause instanceof Error ? cause.message : '资讯加载失败');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadSources();
    return () => { active = false; };
  }, [date]);

  const filteredItems = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => [item.title, item.description, item.source, item.author, item.metadata?.ai_summary]
      .filter(Boolean).join(' ').toLowerCase().includes(query));
  }, [deferredSearch, items]);

  const toggleSource = (id: string) => {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= SOURCE_LIMIT) {
        toast.warning(`最多选择 ${SOURCE_LIMIT} 条资讯`);
        return current;
      }
      return [...current, id];
    });
  };

  const handleGenerate = async () => {
    if (!selectedIds.length) return;
    setGenerating(true);
    try {
      const response = await generateVideoScript(selectedIds);
      setScript(response.script);
      toast.success('脚本已生成');
    } catch (cause: unknown) {
      toast.error(cause instanceof Error ? cause.message : '脚本生成失败');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className='space-y-6 pb-10'>
      <header className='flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
        <div>
          <div className='mb-2 flex items-center gap-2 text-primary'>
            <Clapperboard size={18} />
            <span className='text-xs font-bold uppercase'>Content studio</span>
          </div>
          <h1 className='text-3xl font-bold text-slate-900 dark:text-white'>短视频脚本</h1>
          <p className='mt-2 text-sm text-slate-500 dark:text-text-secondary'>从已采集资讯生成可直接交给视频生成模型的结构化脚本。</p>
        </div>
        <span className='text-sm text-slate-500 dark:text-text-secondary'>已选 {selectedIds.length}/{SOURCE_LIMIT} 条</span>
      </header>
      <div className='grid min-h-[680px] grid-cols-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-surface-dark lg:grid-cols-[360px_minmax(0,1fr)]'>
        <VideoSourcePicker
          date={date}
          items={filteredItems}
          selectedIds={selectedIds}
          search={search}
          loading={loading}
          loadError={loadError}
          generating={generating}
          onDateChange={setDate}
          onSearchChange={setSearch}
          onToggle={toggleSource}
          onSelectAll={() => setSelectedIds(filteredItems.slice(0, SOURCE_LIMIT).map((item) => item.id))}
          onClear={() => setSelectedIds([])}
          onGenerate={handleGenerate}
        />
        <VideoScriptResult script={script} />
      </div>
    </div>
  );
};

export default VideoScripts;
