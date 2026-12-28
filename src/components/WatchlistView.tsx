import { useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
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
        feedUrl: trimmedUrl.replace(/^HTTP(S?):\/\//i, (_, s) => `http${s ? 's' : ''}://`),
        focusTag,
      });
      setHandle('');
      setFeedUrl('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save watchlist source.');
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="cloister-panel p-4 sm:p-5">
        <h2 className="border-b border-[var(--color-grid-line)] pb-3 font-pixel text-xs uppercase text-[var(--color-bone)]">
          ░ TRACK_SOURCE // LEAKER, SUBREDDIT OR X_BRIDGE
        </h2>
        <p className="mt-3 text-xs leading-relaxed text-[var(--color-ash)]">
          Add custom Reddit communities or paste an RSSHub / Nitter bridge URL for X leakers. Custom
          sources merge into live clustering when you sync.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                SOURCE_TYPE
              </span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as 'x' | 'reddit' | 'rss')}
                className="w-full border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-3 py-2 font-pixel text-xs text-[var(--color-bone)]"
              >
                <option value="x">X / TWITTER LEAKER</option>
                <option value="reddit">REDDIT SUBREDDIT</option>
                <option value="rss">CUSTOM AI RSS FEED</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                PRIMARY_FOCUS
              </span>
              <select
                value={focusTag}
                onChange={(e) => setFocusTag(e.target.value)}
                className="w-full border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-3 py-2 font-pixel text-xs text-[var(--color-bone)]"
              >
                {FOCUS_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block font-pixel text-[11px] uppercase text-[var(--color-ash)]">
              {platform === 'reddit' ? 'SUBREDDIT' : platform === 'x' ? 'X_HANDLE' : 'FEED_LABEL'}
            </span>
            <input
              type="text"
              maxLength={80}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder={
                platform === 'reddit'
                  ? 'LocalLLaMA'
                  : platform === 'x'
                    ? '@testingcatalog'
                    : 'Anthropic Engineering'
              }
              className="w-full border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-3 py-2 text-sm text-[var(--color-bone)] placeholder:text-[var(--color-ash-dim)]"
            />
          </label>

          {platform !== 'reddit' && (
            <label className="block">
              <span className="mb-1 block font-pixel text-[11px] uppercase text-[var(--color-ash)]">
                {platform === 'x' ? 'RSSHUB / NITTER BRIDGE URL (OPTIONAL)' : 'RSS / ATOM URL'}
              </span>
              <input
                type="url"
                maxLength={500}
                value={feedUrl}
                onChange={(e) => setFeedUrl(e.target.value)}
                placeholder="https://rsshub.example/twitter/user/testingcatalog"
                className="w-full border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-3 py-2 font-pixel text-xs text-[var(--color-bone)] placeholder:text-[var(--color-ash-dim)]"
              />
            </label>
          )}

          {formError && (
            <p role="alert" className="font-pixel text-[11px] text-[var(--color-crimson)]">
              [ERR] {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 bg-[var(--color-amber)] px-3.5 py-2 font-pixel text-[11px] uppercase text-[#121311] transition hover:brightness-110 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{user ? 'ADD_TO_WATCHLIST' : 'SIGN_IN_&_SAVE'}</span>
            </button>

            {user && watchlists.length > 0 && (
              <button
                type="button"
                onClick={onSyncWithWatchlist}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)] px-3 py-2 font-pixel text-[11px] uppercase text-[var(--color-bone)] hover:border-[var(--color-verdigris)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[var(--color-verdigris)] ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>SYNC_MY_WATCHLIST</span>
              </button>
            )}
          </div>
        </form>

        <div className="mt-5 border-t border-[var(--color-grid-line)] pt-4">
          <h3 className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
            YOUR_CUSTOM_SOURCES ({watchlists.length})
          </h3>
          {!user ? (
            <p className="mt-2 text-xs text-[var(--color-ash)]">
              Sign in with Google when saving a source to sync your watchlist across PC and Android.
            </p>
          ) : watchlists.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--color-ash)]">
              No custom sources yet. Add an X bridge URL or subreddit above.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {watchlists.map((item) => (
                <li
                  key={item.id}
                  className="cloister-panel-inset flex items-center justify-between gap-3 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-pixel text-[11px]">
                      <span className="bg-[var(--color-verdigris)] px-1.5 py-0.5 uppercase text-[#121311]">
                        {item.platform}
                      </span>
                      <span className="truncate text-[var(--color-bone)]">{item.handle}</span>
                      <span className="text-[var(--color-ash-dim)]">· {item.focusTag}</span>
                    </div>
                    {item.feedUrl && (
                      <div className="mt-1 truncate font-pixel text-[11px] text-[var(--color-ash-dim)]">
                        {item.feedUrl}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSource(item.id)}
                    aria-label={`Remove ${item.handle}`}
                    className="p-1 text-[var(--color-ash)] hover:text-[var(--color-crimson)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="cloister-panel p-4 sm:p-5">
          <h2 className="border-b border-[var(--color-grid-line)] pb-3 font-pixel text-xs uppercase text-[var(--color-bone)]">
            ░ ACTIVE_BUILT_IN_FEEDS
          </h2>
          <div className="mt-3 flex flex-wrap gap-2 font-pixel text-[11px]">
            <span className="border border-[var(--color-verdigris)]/50 bg-[var(--color-verdigris)]/12 px-2 py-1 text-[var(--color-verdigris)]">
              HACKER_NEWS (14D)
            </span>
            <span className="border border-[var(--color-verdigris)]/50 bg-[var(--color-verdigris)]/12 px-2 py-1 text-[var(--color-verdigris)]">
              HF_DAILY_PAPERS
            </span>
            <span className="border border-[var(--color-verdigris)]/50 bg-[var(--color-verdigris)]/12 px-2 py-1 text-[var(--color-verdigris)]">
              ARXIV_CS_AI
            </span>
            <span className="border border-[var(--color-verdigris)]/50 bg-[var(--color-verdigris)]/12 px-2 py-1 text-[var(--color-verdigris)]">
              OPENAI_&_HF_LABS
            </span>
            {defaultSubreddits.map((sub) => (
              <span
                key={sub}
                className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2 py-1 text-[var(--color-ash)]"
              >
                r/{sub}
              </span>
            ))}
          </div>
        </div>

        <div className="cloister-panel p-4 sm:p-5">
          <h2 className="border-b border-[var(--color-grid-line)] pb-3 font-pixel text-xs uppercase text-[var(--color-bone)]">
            ░ CURATED_X_LEAKER_ROSTER
          </h2>
          <p className="mt-2 text-xs text-[var(--color-ash)]">
            Click Prefill to bind any handle with an RSSHub / Nitter bridge URL.
          </p>
          <ul className="mt-3 divide-y divide-[var(--color-grid-line)]">
            {defaultLeakers.map((leaker) => (
              <li key={leaker.handle} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <div className="font-pixel text-xs text-[var(--color-bone)]">{leaker.handle}</div>
                  <div className="text-xs text-[var(--color-ash)]">{leaker.note}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlatform('x');
                    setHandle(leaker.handle);
                    setFocusTag(leaker.focus);
                  }}
                  className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2.5 py-1 font-pixel text-[11px] uppercase text-[var(--color-amber)] transition hover:border-[var(--color-amber)]"
                >
                  PREFILL
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
