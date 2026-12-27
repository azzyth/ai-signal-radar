/**
 * Hybrid Live Signal Ingestion Pipeline
 *
 * Routes live agentic AI news and leaks from:
 *  1. Hacker News Algolia live API (fresh 14-day single-term agentic/LLM queries)
 *  2. Hugging Face Daily Papers API (live community-upvoted AI/agent papers)
 *  3. arXiv Atom Search API (24/7 cs.AI + cs.CL + cs.SE agent/LLM papers)
 *  4. AI Lab & Engineering RSS (OpenAI News, Hugging Face Blog, Simon Willison)
 *  5. Reddit RSS/JSON + pluggable X/Twitter API v2 & RSSHub/Nitter bridge connector
 */

const USER_AGENT = 'EquusRadar/1.0 (+https://github.com/azzyth/ai-signal-radar)';

export const DEFAULT_REDDIT_SUBS = [
  'LocalLLaMA',
  'ClaudeAI',
  'OpenAI',
  'MachineLearning',
  'singularity',
];

export const DEFAULT_X_LEAKERS = [
  { handle: '@testingcatalog', focus: 'Leaks & Rumors', note: 'Early UI/model feature leaks' },
  { handle: '@scaling01', focus: 'Leaks & Rumors', note: 'Frontier checkpoint & benchmark leaks' },
  { handle: '@karpathy', focus: 'Coding Agents', note: 'Agentic workflows & LLM systems' },
  { handle: '@simonw', focus: 'MCP & Skills', note: 'Practical tools, CLI agents & evals' },
  { handle: '@swyx', focus: 'Evals & Harnesses', note: 'AI engineering & harness patterns' },
  { handle: '@alexalbert__', focus: 'Coding Agents', note: 'Claude & agentic prompting' },
];

// Strict AI/agentic filter to prevent off-topic blog posts (e.g. music/general dev) from leaking in
export const STRICT_AI_REGEX =
  /\b(llm|llms|agentic|coding agent|ai agent|multi-agent|subagent|mcp|model context protocol|claude|anthropic|gemini|deepmind|openai|gpt-?[45o]|codex|deepseek|qwen|llama\s?[34]?|gemma|mistral|antigravity|cursor|windsurf|openhands|vllm|sglang|ollama|llama\.cpp|swe-?bench|reasoning model|open[- ]weights?|tool calling|function calling|computer use|browser[- ]use|gguf|quantiz|rlvr|rlhf|fine-?tun|diffusion|transformer|chatbot arena|lmsys)\b/i;

export function decodeEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateClean(str = '', maxLen = 360) {
  const clean = str.trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.65 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,:;.\-–—]+$/, '')}…`;
}

function extractTag(block, tagName) {
  const rx = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(rx);
  return m ? decodeEntities(m[1]) : '';
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i);
  if (alt) return alt[1];
  const anyHref = block.match(/<link[^>]*href=["']([^"']+)["']/i);
  if (anyHref) return anyHref[1];
  return extractTag(block, 'link');
}

export function parseFeedXml(xml, platform, sourceName, credibilityWeight) {
  const posts = [];
  const isAtom = /<entry[\s>]/i.test(xml);
  const itemRegex = isAtom ? /<entry[\s\S]*?<\/entry>/gi : /<item[\s\S]*?<\/item>/gi;
  const blocks = xml.match(itemRegex) || [];

  for (const block of blocks.slice(0, 18)) {
    const title = extractTag(block, 'title');
    if (!title) continue;
    const url = isAtom ? extractAtomLink(block) : extractTag(block, 'link');
    const summaryRaw =
      extractTag(block, 'summary') ||
      extractTag(block, 'description') ||
      extractTag(block, 'content');
    const author =
      extractTag(block, 'name') ||
      extractTag(block, 'author') ||
      extractTag(block, 'dc:creator') ||
      sourceName;
    const published =
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'pubDate') ||
      extractTag(block, 'dc:date') ||
      new Date().toISOString();

    const parsedDate = Date.parse(published);
    const externalMatch = block.match(
      /https?:\/\/(?:arxiv\.org|github\.com|huggingface\.co|openai\.com|anthropic\.com|deepmind\.google|blog\.google|mistral\.ai|modelcontextprotocol\.io)[^\s"'<>]+/i
    );

    posts.push({
      id: `${platform}-${sourceName}-${posts.length}-${Date.now()}`,
      platform,
      sourceName,
      author: author.replace(/^\/u\//, '').slice(0, 60),
      title: truncateClean(title, 220),
      excerpt: truncateClean(summaryRaw, 380),
      url: url || '',
      externalUrl: externalMatch ? externalMatch[0] : '',
      score: platform === 'labs' ? 65 : platform === 'arxiv' ? 40 : 28,
      comments: platform === 'reddit' ? 14 : 6,
      credibilityWeight,
      publishedAt: Number.isFinite(parsedDate)
        ? new Date(parsedDate).toISOString()
        : new Date().toISOString(),
    });
  }
  return posts;
}

function isSafePublicHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '::1' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^0\./.test(host)
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

async function fetchTextWithTimeout(url, timeoutMs = 7000, headers = {}) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/atom+xml, application/rss+xml, application/xml, application/json, text/xml',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.text();
}

async function fetchHackerNews() {
  const sinceSec = Math.floor(Date.now() / 1000) - 14 * 86400;
  const queries = ['LLM', 'Claude', 'agent', 'MCP'];
  const seen = new Set();
  const results = [];

  const settled = await Promise.allSettled(
    queries.map(async (q) => {
      const url = `https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>8,created_at_i>${sinceSec}&hitsPerPage=12&query=${encodeURIComponent(q)}`;
      const raw = await fetchTextWithTimeout(url, 7000);
      return JSON.parse(raw).hits || [];
    })
  );

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const hit of res.value) {
      if (!hit.objectID || seen.has(hit.objectID)) continue;
      const title = decodeEntities(hit.title || '');
      const excerpt = truncateClean(decodeEntities(hit.story_text || ''), 360);
      if (!STRICT_AI_REGEX.test(title)) continue;
      seen.add(hit.objectID);
      results.push({
        id: `hn-${hit.objectID}`,
        platform: 'hn',
        sourceName: 'Hacker News',
        author: hit.author || 'hn',
        title: truncateClean(title, 220),
        excerpt,
        url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        externalUrl: hit.url || '',
        score: Number(hit.points) || 10,
        comments: Number(hit.num_comments) || 0,
        credibilityWeight: 0.78,
        publishedAt: hit.created_at || new Date().toISOString(),
      });
    }
  }
  return results;
}

async function fetchHuggingFaceDailyPapers() {
  const raw = await fetchTextWithTimeout('https://huggingface.co/api/daily_papers?limit=16', 7000);
  const items = JSON.parse(raw);
  if (!Array.isArray(items)) return [];

  return items
    .map((entry) => {
      const p = entry.paper || entry;
      const title = decodeEntities(p.title || entry.title || '');
      const summary = truncateClean(decodeEntities(p.summary || entry.summary || ''), 380);
      if (!title || !STRICT_AI_REGEX.test(`${title} ${summary}`)) return null;
      const paperId = p.id || entry.id;
      const author = p.authors?.[0]?.name || 'Hugging Face';
      return {
        id: `hf-paper-${paperId}`,
        platform: 'arxiv',
        sourceName: 'HF Daily Papers',
        author: author.slice(0, 60),
        title: truncateClean(title, 220),
        excerpt: summary,
        url: `https://huggingface.co/papers/${paperId}`,
        externalUrl: `https://arxiv.org/abs/${paperId}`,
        score: Math.max(25, Number(p.upvotes) || 25),
        comments: Number(entry.numComments) || 4,
        credibilityWeight: 0.90,
        publishedAt: p.publishedAt || entry.publishedAt || new Date().toISOString(),
      };
    })
    .filter(Boolean)
    .slice(0, 12);
}

async function fetchArxiv() {
  // Atom API returns recent papers 7 days/week (unlike /rss/cs.AI which is empty on weekends)
  const url =
    'https://export.arxiv.org/api/query?search_query=(cat:cs.AI+OR+cat:cs.CL)+AND+(all:agent+OR+all:LLM+OR+all:reasoning)&sortBy=submittedDate&sortOrder=descending&max_results=14';
  const xml = await fetchTextWithTimeout(url, 8000);
  return parseFeedXml(xml, 'arxiv', 'arXiv cs.AI', 0.90)
    .filter((p) => STRICT_AI_REGEX.test(`${p.title} ${p.excerpt}`))
    .slice(0, 10);
}

async function fetchLabFeeds() {
  const feeds = [
    { name: 'OpenAI News', url: 'https://openai.com/news/rss.xml', weight: 0.94, max: 6 },
    { name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml', weight: 0.92, max: 6 },
    { name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', weight: 0.86, max: 6 },
  ];
  const all = [];
  const settled = await Promise.allSettled(
    feeds.map(async (f) => {
      const xml = await fetchTextWithTimeout(f.url, 7500);
      return parseFeedXml(xml, 'labs', f.name, f.weight)
        .filter((p) => STRICT_AI_REGEX.test(p.title))
        .slice(0, f.max);
    })
  );
  for (const res of settled) {
    if (res.status === 'fulfilled') all.push(...res.value);
  }
  return all;
}

async function fetchRedditBatch(subs) {
  // shortcut: Reddit blocks unauthenticated cloud datacenter IPs (403/404); upgrade to Reddit OAuth when credentials are added
  const settled = await Promise.allSettled(
    subs.slice(0, 5).map(async (sub) => {
      const xml = await fetchTextWithTimeout(
        `https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.rss?limit=10`,
        5500
      );
      if (!xml.includes('<entry') && !xml.includes('<item')) {
        throw new Error('Blocked');
      }
      return parseFeedXml(xml, 'reddit', `r/${sub}`, 0.68).filter((p) =>
        STRICT_AI_REGEX.test(`${p.title} ${p.excerpt}`)
      );
    })
  );

  const posts = [];
  let succeeded = 0;
  for (const res of settled) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      posts.push(...res.value);
      succeeded += 1;
    }
  }
  return { posts, succeeded };
}

async function fetchXConnector(customXSources = []) {
  const posts = [];
  const bearer = process.env.X_BEARER_TOKEN;

  if (bearer) {
    const handles = [
      ...DEFAULT_X_LEAKERS.map((l) => l.handle.replace(/^@/, '')),
      ...customXSources.map((s) => (s.handle || '').replace(/^@/, '')).filter(Boolean),
    ].slice(0, 10);
    const query = `(${handles.map((h) => `from:${h}`).join(' OR ')}) -is:retweet`;
    const url = `https://api.x.com/2/tweets/search/recent?max_results=20&tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=username&query=${encodeURIComponent(query)}`;
    const raw = await fetchTextWithTimeout(url, 7500, { Authorization: `Bearer ${bearer}` });
    const data = JSON.parse(raw);
    const users = new Map((data?.includes?.users || []).map((u) => [u.id, u.username]));
    for (const tw of data?.data || []) {
      const username = users.get(tw.author_id) || 'x-leaker';
      const text = decodeEntities(tw.text || '');
      posts.push({
        id: `x-${tw.id}`,
        platform: 'x',
        sourceName: `@${username}`,
        author: `@${username}`,
        title: truncateClean(text.split('\n')[0], 220),
        excerpt: truncateClean(text, 380),
        url: `https://x.com/${username}/status/${tw.id}`,
        externalUrl: '',
        score: Number(tw.public_metrics?.like_count) || 15,
        comments: Number(tw.public_metrics?.reply_count) || 3,
        credibilityWeight: 0.65,
        publishedAt: tw.created_at || new Date().toISOString(),
      });
    }
    return { mode: 'Live X API v2', posts };
  }

  const envBridges = (process.env.X_BRIDGE_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(isSafePublicHttpUrl);

  const bridgeTargets = [
    ...envBridges.map((url, i) => ({ handle: `X Bridge ${i + 1}`, feedUrl: url })),
    ...customXSources.filter((s) => isSafePublicHttpUrl(s.feedUrl)),
  ].slice(0, 6);

  if (bridgeTargets.length > 0) {
    const settled = await Promise.allSettled(
      bridgeTargets.map(async (b) => {
        const xml = await fetchTextWithTimeout(b.feedUrl, 7000);
        return parseFeedXml(xml, 'x', b.handle || 'X Bridge', 0.64).slice(0, 8);
      })
    );
    for (const res of settled) {
      if (res.status === 'fulfilled') posts.push(...res.value);
    }
    return { mode: `RSS Bridge (${bridgeTargets.length})`, posts };
  }

  return { mode: 'Bridge Ready (add X bridge URL in Watchlist)', posts: [] };
}

/**
 * Run the full hybrid ingestion pipeline.
 * @param {{ customSources?: Array<object> }} [options]
 * @returns {Promise<{ posts: Array<object>, sourceHealth: Array<object> }>}
 */
export async function ingestLiveSignals(options = {}) {
  const { customSources = [] } = options;
  const customSubs = customSources
    .filter((s) => s.platform === 'reddit' && s.handle)
    .map((s) => s.handle.replace(/^r\//i, '').trim())
    .filter(Boolean);
  const allSubs = [...new Set([...DEFAULT_REDDIT_SUBS, ...customSubs])].slice(0, 6);

  const customRss = customSources.filter((s) => s.platform === 'rss' && isSafePublicHttpUrl(s.feedUrl));
  const customX = customSources.filter((s) => s.platform === 'x');

  const sourceHealth = [];
  const allPosts = [];

  const tasks = [
    { name: 'Hacker News', platform: 'hn', fn: fetchHackerNews },
    { name: 'HF Daily Papers', platform: 'arxiv', fn: fetchHuggingFaceDailyPapers },
    { name: 'arXiv cs.AI', platform: 'arxiv', fn: fetchArxiv },
    { name: 'AI Lab Feeds', platform: 'labs', fn: fetchLabFeeds },
    ...customRss.slice(0, 4).map((src) => ({
      name: src.handle || 'Custom RSS',
      platform: 'labs',
      fn: async () => {
        const xml = await fetchTextWithTimeout(src.feedUrl, 7000);
        return parseFeedXml(xml, 'labs', src.handle || 'Custom RSS', 0.80).slice(0, 10);
      },
    })),
  ];

  const [settled, redditRes, xOutcome] = await Promise.all([
    Promise.allSettled(
      tasks.map(async (t) => {
        const started = Date.now();
        const items = await t.fn();
        return { items, latencyMs: Date.now() - started };
      })
    ),
    (async () => {
      const started = Date.now();
      const out = await fetchRedditBatch(allSubs);
      return { ...out, latencyMs: Date.now() - started };
    })(),
    (async () => {
      const started = Date.now();
      try {
        const out = await fetchXConnector(customX);
        return { ok: true, ...out, latencyMs: Date.now() - started };
      } catch (err) {
        return {
          ok: false,
          mode: err instanceof Error ? err.message : 'X connector error',
          posts: [],
          latencyMs: Date.now() - started,
        };
      }
    })(),
  ]);

  settled.forEach((res, i) => {
    const t = tasks[i];
    if (res.status === 'fulfilled') {
      allPosts.push(...res.value.items);
      sourceHealth.push({
        name: t.name,
        platform: t.platform,
        status: res.value.items.length > 0 ? 'live' : 'empty',
        count: res.value.items.length,
        latencyMs: res.value.latencyMs,
      });
    } else {
      sourceHealth.push({
        name: t.name,
        platform: t.platform,
        status: 'degraded',
        count: 0,
        note: res.reason instanceof Error ? res.reason.message : 'Upstream timeout',
      });
    }
  });

  if (redditRes.posts.length > 0) {
    allPosts.push(...redditRes.posts);
    sourceHealth.push({
      name: `Reddit (${redditRes.succeeded}/${allSubs.length} subs)`,
      platform: 'reddit',
      status: 'live',
      count: redditRes.posts.length,
      latencyMs: redditRes.latencyMs,
    });
  } else {
    sourceHealth.push({
      name: 'Reddit Subreddits',
      platform: 'reddit',
      status: 'standby',
      count: 0,
      latencyMs: redditRes.latencyMs,
      note: 'Datacenter IP rate-limited — add a custom RSS bridge in Watchlist',
    });
  }

  allPosts.push(...xOutcome.posts);
  sourceHealth.push({
    name: 'X / Twitter',
    platform: 'x',
    status: !xOutcome.ok ? 'degraded' : xOutcome.posts.length > 0 ? 'live' : 'standby',
    count: xOutcome.posts.length,
    latencyMs: xOutcome.latencyMs,
    note: xOutcome.mode,
  });

  return { posts: allPosts, sourceHealth };
}
