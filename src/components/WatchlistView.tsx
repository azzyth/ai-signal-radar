import { useState, type FormEvent } from 'react';
import { Plus, Radio, Trash2, RefreshCw } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DefaultLeaker, WatchlistSource } from '../types';

interface WatchlistViewProps {
  user: User | null;
  watchlists: WatchlistSource[];
  defaultSubreddits: string[];
  defaultLeakers: DefaultLeaker[];
  isSubmitting: boolean;
  isRefreshing: boolean;
  onAddSource: (payload: {
    platform: 'x' | 'reddit' | 'rss';
    handle: string;
    feedUrl: string;
    focusTag: string;
  }) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onSyncWithWatchlist: () => void;
}

const FOCUS_TAGS = [
  'Coding Agents',
  'MCP & Skills',
  'Models & Weights',
  'Evals & Harnesses',
  'Leaks & Rumors',
  'Infra & Latency',
];

export function WatchlistView({
  user,
  watchlists,
  defaultSubreddits,
  defaultLeakers,
  isSubmitting,
  isRefreshing,
  onAddSource,
  onDeleteSource,
  onSyncWithWatchlist,
}: WatchlistViewProps) {
  const [platform, setPlatform] = useState<'x' | 'reddit' | 'rss'>('x');
  const [handle, setHandle] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [focusTag, setFocusTag] = useState('Leaks & Rumors');
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const trimmedHandle = handle.trim();
    const trimmedUrl = feedUrl.trim();

    if (!trimmedHandle) {
      setFormError('Enter a handle, subreddit name, or feed label.');
      return;
    }
    if ((platform === 'x' || platform === 'rss') && trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setFormError('Bridge or RSS URL must start with https:// or http://.');
      return;
    }

    try {
      await onAddSource({
        platform,
        handle: trimmedHandle,
        feedUrl: trimmedUrl,
        focusTag,
      });
      setHandle('');
      setFeedUrl('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save watchlist source.');
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Add Custom Leaker / Subreddit / X Bridge */}
      <section className="rounded-2xl border border-white/10 bg-[var(--color-slate-deep)] p-5 sm:p-6">
        <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
          Track a Leaker, Subreddit, or X Bridge
        </h2>
        <p className="mt-1.5 text-sm text-[var(--color-mist)]">
          Add custom Reddit communities or paste an RSSHub / Nitter bridge URL for X leakers. Your
          custom sources merge directly into live clustering when you sync.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-[var(--color-mist)]">
              <span className="mb-1.5 block font-medium text-[var(--color-ivory)]">Source Type</span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as 'x' | 'reddit' | 'rss')}
                className="w-full rounded-xl border border-white/15 bg-[var(--color-void)] px-3 py-2 text-sm text-[var(--color-ivory)]"
              >
                <option value="x">X / Twitter Leaker (Bridge or API)</option>
                <option value="reddit">Reddit Subreddit</option>
                <option value="rss">Custom AI Blog / RSS</option>
              </select>
            </label>

            <label className="block text-xs text-[var(--color-mist)]">
              <span className="mb-1.5 block font-medium text-[var(--color-ivory)]">Primary Focus</span>
              <select
                value={focusTag}
                onChange={(e) => setFocusTag(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[var(--color-void)] px-3 py-2 text-sm text-[var(--color-ivory)]"
              >
                {FOCUS_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs text-[var(--color-mist)]">
            <span className="mb-1.5 block font-medium text-[var(--color-ivory)]">
              {platform === 'reddit' ? 'Subreddit Name' : platform === 'x' ? 'X Handle' : 'Feed Label'}
            </span>
            <input
              type="text"
              maxLength={80}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder={
                platform === 'reddit'
                  ? 'e.g. LocalLLaMA or ClaudeCode'
                  : platform === 'x'
                    ? 'e.g. @testingcatalog'
                    : 'e.g. Anthropic Engineering'
              }
              className="w-full rounded-xl border border-white/15 bg-[var(--color-void)] px-3.5 py-2 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-mist-dim)]"
            />
          </label>

          {platform !== 'reddit' && (
            <label className="block text-xs text-[var(--color-mist)]">
              <span className="mb-1.5 block font-medium text-[var(--color-ivory)]">
                {platform === 'x' ? 'Optional RSSHub / Nitter Bridge URL' : 'RSS / Atom Feed URL'}
              </span>
              <input
                type="url"
                maxLength={500}
                value={feedUrl}
                onChange={(e) => setFeedUrl(e.target.value)}
                placeholder={
                  platform === 'x'
                    ? 'https://rsshub.example/twitter/user/testingcatalog'
                    : 'https://example.com/feed.xml'
                }
                className="w-full rounded-xl border border-white/15 bg-[var(--color-void)] px-3.5 py-2 font-[var(--font-mono)] text-xs text-[var(--color-ivory)] placeholder:text-[var(--color-mist-dim)]"
              />
            </label>
          )}

          {formError && (
            <p role="alert" className="text-xs text-[var(--color-coral)]">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--color-gold)]/45 bg-[var(--color-gold)]/15 px-4 py-2 text-xs font-medium text-[var(--color-ivory)] transition hover:bg-[var(--color-gold)]/25 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--color-gold)]" />
              <span>{user ? 'Add to Watchlist' : 'Sign in & Save Source'}</span>
            </button>

            {user && watchlists.length > 0 && (
              <button
                type="button"
                onClick={onSyncWithWatchlist}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-[var(--color-ivory)] transition hover:border-[var(--color-celadon)]/50"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-celadon)] ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Sync with My Watchlist</span>
              </button>
            )}
          </div>
        </form>

        {/* User's Saved Watchlist */}
        <div className="mt-6 border-t border-white/10 pt-5">
          <h3 className="text-sm font-medium text-[var(--color-ivory)]">
            Your Custom Watchlist ({watchlists.length})
          </h3>
          {!user ? (
            <p className="mt-2 text-xs text-[var(--color-mist)]">
              Sign in with Google when adding a source to keep your personal watchlist synced across PC and Android.
            </p>
          ) : watchlists.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--color-mist)]">
              No custom sources yet. Add an X leaker bridge or subreddit above to expand live ingestion.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {watchlists.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[var(--color-void)]/55 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-white/8 px-1.5 py-0.5 font-[var(--font-mono)] text-[10px] uppercase text-[var(--color-gold)]">
                        {item.platform}
                      </span>
                      <span className="truncate text-sm font-medium text-[var(--color-ivory)]">
                        {item.handle}
                      </span>
                      <span className="text-xs text-[var(--color-mist)]">· {item.focusTag}</span>
                    </div>
                    {item.feedUrl && (
                      <div className="mt-0.5 truncate font-[var(--font-mono)] text-[11px] text-[var(--color-mist-dim)]">
                        {item.feedUrl}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSource(item.id)}
                    aria-label={`Remove ${item.handle}`}
                    className="rounded-lg p-1.5 text-[var(--color-mist)] transition hover:bg-white/10 hover:text-[var(--color-coral)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Curated Default Radar Roster */}
      <section className="space-y-5">
        <div className="rounded-2xl border border-white/10 bg-[var(--color-slate-deep)] p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[var(--color-celadon)]" />
            <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
              Active Built-in Reddit &amp; Research Feeds
            </h2>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {defaultSubreddits.map((sub) => (
              <span
                key={sub}
                className="rounded-full border border-[var(--color-celadon)]/30 bg-[var(--color-celadon)]/10 px-3 py-1 font-[var(--font-mono)] text-xs text-[var(--color-ivory)]"
              >
                r/{sub}
              </span>
            ))}
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-[var(--font-mono)] text-xs text-[var(--color-mist)]">
              Hacker News (Agentic Query)
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-[var(--font-mono)] text-xs text-[var(--color-mist)]">
              arXiv cs.AI
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-[var(--font-mono)] text-xs text-[var(--color-mist)]">
              Hugging Face &amp; Lab RSS
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[var(--color-slate-deep)] p-5 sm:p-6">
          <h2 className="font-[var(--font-display)] text-xl text-[var(--color-ivory)]">
            Curated X / Twitter AI Leaker Roster
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-mist)]">
            Automatically queried when an X API bearer token or RSS bridge URL is connected. Click
            any handle to prefill the bridge form on the left.
          </p>

          <ul className="mt-4 divide-y divide-white/8">
            {defaultLeakers.map((leaker) => (
              <li key={leaker.handle} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <div className="font-[var(--font-mono)] text-sm font-medium text-[var(--color-ivory)]">
                    {leaker.handle}
                  </div>
                  <div className="text-xs text-[var(--color-mist)]">{leaker.note}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlatform('x');
                    setHandle(leaker.handle);
                    setFocusTag(leaker.focus);
                  }}
                  className="rounded-full border border-white/12 px-2.5 py-1 text-xs text-[var(--color-gold)] transition hover:border-[var(--color-gold)]/45 hover:bg-[var(--color-gold)]/10"
                >
                  Prefill
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
