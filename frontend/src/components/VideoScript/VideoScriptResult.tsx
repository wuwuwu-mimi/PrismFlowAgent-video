import { useState } from 'react';
import { Check, Clapperboard, Clock3, Copy, ExternalLink, FileText, ImageIcon, Mic2, Quote, Sparkles, Subtitles, WandSparkles } from 'lucide-react';
import { formatVideoScript, formatVoiceover, type ShortVideoScript } from '../../services/videoScriptService';
import { copyToClipboard } from '../../utils/clipboardUtils';
import { useToast } from '../../context/ToastContext';

interface Props { script: ShortVideoScript | null; }

const VideoScriptResult: React.FC<Props> = ({ script }) => {
  const toast = useToast();
  const [copied, setCopied] = useState('');

  const handleCopy = async (key: string, text: string, label: string) => {
    if (await copyToClipboard(text)) {
      setCopied(key);
      toast.success(`${label}已复制`);
      window.setTimeout(() => setCopied((value) => value === key ? '' : value), 1600);
    } else toast.error(`${label}复制失败`);
  };

  if (!script) {
    return (
      <section className='min-w-0 bg-slate-50/70 dark:bg-background-dark/40'>
        <div className='flex h-full min-h-[560px] flex-col items-center justify-center px-6 text-center'>
          <div className='mb-5 flex h-16 w-16 items-center justify-center rounded-lg bg-primary/10 text-primary'><Sparkles size={28} /></div>
          <h2 className='text-xl font-bold text-slate-900 dark:text-white'>脚本将在这里出现</h2>
          <p className='mt-2 text-sm text-slate-500 dark:text-text-secondary'>选择左侧资讯后生成，结果会保留每个分镜的来源引用。</p>
        </div>
      </section>
    );
  }

  return (
    <section className='min-w-0 bg-slate-50/70 dark:bg-background-dark/40'>
      <div className='space-y-6 p-5 sm:p-7'>
        <div className='flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-white/10 sm:flex-row sm:justify-between'>
          <div>
            <p className='mb-2 text-xs font-bold uppercase text-primary'>Generated script</p>
            <h2 className='text-2xl font-bold text-slate-900 dark:text-white'>{script.title}</h2>
            <p className='mt-2 text-xs text-slate-500'>{script.estimatedDurationSeconds} 秒 · {script.scenes.length} 个分镜 · {script.sources.length} 条来源</p>
          </div>
          <div className='flex flex-wrap gap-2'>
            <CopyButton active={copied === 'voice'} label='复制口播' onClick={() => handleCopy('voice', formatVoiceover(script), '口播全文')} />
            <CopyButton active={copied === 'all'} label='复制完整脚本' primary onClick={() => handleCopy('all', formatVideoScript(script), '完整脚本')} />
          </div>
        </div>

        <div className='border-l-4 border-primary bg-white px-5 py-4 dark:bg-surface-dark'>
          <p className='mb-2 text-xs font-bold uppercase text-slate-400'>Opening hook</p>
          <p className='font-semibold leading-7 text-slate-900 dark:text-white'>{script.hook}</p>
        </div>

        <div className='space-y-3'>
          <h3 className='flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white'><Clapperboard size={17} className='text-primary' />分镜脚本</h3>
          {script.scenes.map((scene) => (
            <article key={scene.id} className='border border-slate-200 bg-white dark:border-white/10 dark:bg-surface-dark'>
              <div className='flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10'>
                <span className='flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300'>
                  <b className='flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-white'>{scene.order}</b>
                  <Clock3 size={14} />{scene.startSecond}s - {scene.endSecond}s
                </span>
                <CopyButton
                  active={copied === scene.id}
                  label='复制'
                  onClick={() => handleCopy(scene.id, `口播：${scene.voiceover}\n字幕：${scene.subtitle}\n画面：${scene.visualSuggestion}`, `分镜 ${scene.order}`)}
                />
              </div>
              <div className='grid gap-4 p-4 md:grid-cols-2'>
                <div className='space-y-3'>
                  <ScriptField icon={<Mic2 size={14} />} label='口播' text={scene.voiceover} />
                  <ScriptField icon={<Subtitles size={14} />} label='字幕' text={scene.subtitle} />
                </div>
                <div>
                  <ScriptField icon={<ImageIcon size={14} />} label='画面建议' text={scene.visualSuggestion} />
                  <div className='mt-3 flex flex-wrap gap-1'>
                    {scene.sourceIds.map((id) => <span key={id} className='rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-500 dark:bg-white/10'><Quote size={11} className='mr-1 inline' />{id}</span>)}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className='grid gap-4 border-t border-slate-200 pt-5 dark:border-white/10 md:grid-cols-2'>
          <ScriptField icon={<WandSparkles size={14} />} label='行动引导' text={script.callToAction} />
          <ScriptField icon={<FileText size={14} />} label='发布文案' text={script.platformCaption} />
        </div>

        <div className='border-t border-slate-200 pt-5 dark:border-white/10'>
          <p className='mb-3 text-xs font-bold uppercase text-slate-400'>来源引用</p>
          {script.sources.map((source) => (
            <div key={source.id} className='flex gap-3 border-b border-slate-200 py-2 text-sm last:border-0 dark:border-white/10'>
              <span className='text-xs font-bold text-primary'>{source.id}</span>
              <div className='min-w-0'>
                <p className='font-semibold text-slate-800 dark:text-slate-200'>{source.title}</p>
                <a href={source.url} target='_blank' rel='noreferrer' className='inline-flex max-w-full items-center gap-1 truncate text-xs text-primary hover:underline'><ExternalLink size={12} />{source.url}</a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

const ScriptField = ({ icon, label, text }: { icon: React.ReactNode; label: string; text: string }) => (
  <div><p className='mb-1 flex items-center gap-2 text-xs font-bold uppercase text-slate-400'>{icon}{label}</p><p className='text-sm leading-6 text-slate-700 dark:text-slate-200'>{text}</p></div>
);

const CopyButton = ({ active, onClick, label, primary = false }: { active: boolean; onClick: () => void; label: string; primary?: boolean }) => (
  <button type='button' onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${primary ? 'bg-primary text-white hover:bg-cyan-500' : 'border border-slate-200 bg-white text-slate-500 hover:border-primary hover:text-primary dark:border-white/10 dark:bg-surface-dark'}`}>
    {active ? <Check size={14} /> : <Copy size={14} />}{label}
  </button>
);

export default VideoScriptResult;
