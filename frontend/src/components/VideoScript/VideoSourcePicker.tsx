import { LoaderCircle, Search, WandSparkles } from 'lucide-react';
import type { VideoSourceItem } from '../../pages/VideoScripts';

interface Props {
  date: string;
  items: VideoSourceItem[];
  selectedIds: string[];
  search: string;
  loading: boolean;
  loadError: string;
  generating: boolean;
  onDateChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
  onGenerate: () => void;
}

const VideoSourcePicker: React.FC<Props> = ({
  date, items, selectedIds, search, loading, loadError, generating,
  onDateChange, onSearchChange, onToggle, onSelectAll, onClear, onGenerate
}) => {
  const selectedSet = new Set(selectedIds);

  return (
    <aside className='flex min-h-0 flex-col border-b border-slate-200 dark:border-white/10 lg:border-b-0 lg:border-r'>
      <div className='border-b border-slate-200 p-5 dark:border-white/10'>
        <div className='mb-4 flex items-center justify-between'>
          <div>
            <p className='text-xs font-bold uppercase text-slate-400'>Sources</p>
            <h2 className='mt-1 text-lg font-bold text-slate-900 dark:text-white'>选择资讯</h2>
          </div>
          <button type='button' onClick={onSelectAll} className='text-xs font-semibold text-primary hover:text-cyan-500'>全选当前</button>
        </div>
        <div className='flex gap-2'>
          <input
            type='date'
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            className='min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-primary dark:border-white/10 dark:bg-surface-darker dark:text-white'
          />
          <button type='button' onClick={onClear} className='rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-500 hover:border-primary hover:text-primary dark:border-white/10'>清空</button>
        </div>
        <label className='mt-3 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-primary dark:border-white/10 dark:bg-surface-darker'>
          <Search size={16} className='text-slate-400' />
          <input
            type='search'
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder='搜索标题、来源或摘要'
            className='min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none dark:text-white'
          />
        </label>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto p-3'>
        {loading ? (
          <div className='flex justify-center gap-2 py-12 text-sm text-slate-400'><LoaderCircle size={18} className='animate-spin' />正在加载资讯</div>
        ) : loadError ? (
          <p className='py-12 text-center text-sm text-accent-error'>{loadError}</p>
        ) : items.length === 0 ? (
          <p className='py-12 text-center text-sm text-slate-500'>当天没有匹配的资讯</p>
        ) : (
          <div className='space-y-2'>
            {items.map((item) => {
              const selected = selectedSet.has(item.id);
              return (
                <label key={item.id} className={`block cursor-pointer rounded-lg border p-3 transition-colors ${selected ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'border-slate-200 hover:border-primary/50 dark:border-white/10'}`}>
                  <div className='flex gap-3'>
                    <input type='checkbox' checked={selected} onChange={() => onToggle(item.id)} className='mt-1 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary' />
                    <span className='min-w-0 flex-1'>
                      <span className='line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white'>{item.title}</span>
                      <span className='mt-1 block text-xs text-slate-400'>{item.source || item.category}{item.author ? ` · ${item.author}` : ''}</span>
                      <span className='mt-2 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-text-secondary'>{item.metadata?.ai_summary || item.description || '暂无摘要'}</span>
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div className='border-t border-slate-200 p-4 dark:border-white/10'>
        <button
          type='button'
          onClick={onGenerate}
          disabled={generating || selectedIds.length === 0}
          className='flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-md shadow-primary/20 hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50'
        >
          {generating ? <LoaderCircle size={17} className='animate-spin' /> : <WandSparkles size={17} />}
          {generating ? '正在生成脚本' : '生成短视频脚本'}
        </button>
      </div>
    </aside>
  );
};

export default VideoSourcePicker;
