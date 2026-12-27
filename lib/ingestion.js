/**
 * Hybrid Live Signal Ingestion Pipeline
 *
 * Routes live agentic AI news and leaks from:
 *  1. Reddit RSS / Atom feeds (r/LocalLLaMA, r/ClaudeAI, r/OpenAI, r/MachineLearning, r/singularity)
 *  2. Hacker News Algolia live API (agentic, MCP, coding agents, LLM releases)
 *  3. arXiv cs.AI / cs.CL / cs.SE RSS (filtered for agent/tool/coding research)
 *  4. AI Lab & Engineering RSS feeds (Hugging Face, Simon Willison)
 *  5. Pluggable X / Twitter Connector (Official X API v2 if X_BEARER_TOKEN is set,
 *     plus any user-supplied RSSHub/Nitter bridge URLs from Watchlists or X_BRIDGE_URLS)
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

const AGENTIC_FILTER_REGEX =
  /\b(ai|llm|agent|agentic|mcp|model context protocol|claude|gemini|openai|gpt|codex|deepseek|qwen|llama|gemma|mistral|antigravity|cursor|windsurf|vllm|ollama|reasoning|benchmark|eval|prompt|skill|tool call|function call|coding|leak|rumor|arena|weight|quant|context|rag|embedding|transformer|diffusion|fine-?tun|rlhf|rlvr)\b/i;

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const rx = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(rx);
  return m ? decodeXmlEntities(m[1]) : '';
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
      extractTag(block, 'updated') ||
      extractTag(block, 'published') ||
      extractTag(block, 'pubDate') ||
      extractTag(block, 'dc:date') ||
      new Date().toISOString();

    const parsedDate = Date.parse(published);
    const externalMatch = block.match(/https?:\/\/(?:arxiv\.org|github\.com|huggingface\.co|openai\.com|anthropic\.com|deepmind\.google|blog\.google|mistral\.ai|modelcontextprotocol\.io)[^\s"'<>]+/i);

    posts.push({
      id: `${platform}-${sourceName}-${posts.length}-${Date.now()}`,
      platform,
      sourceName,
      author: author.replace(/^\/u\//, '').slice(0, 60),
      title: title.slice(0, 240),
      excerpt: summaryRaw.slice(0, 420),
      url: url || '',
      externalUrl: externalMatch ? externalMatch[0] : '',
      score: platform === 'labs' ? 65 : platform === 'arxiv' ? 40 : 28,
      comments: platform === 'reddit' ? 14 : 6,
      credibilityWeight,
      publishedAt: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : new Date().toISOString(),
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

async function fetchTextWithTimeout(url, timeoutMs = 7500, headers = {}) {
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

async function fetchRedditSub(sub) {
  // Try Reddit RSS first (friendly to cloud IPs), fallback to public JSON
  try {
    const xml = await fetchTextWithTimeout(`https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.rss?limit=14`);
    const posts = parseFeedXml(xml, 'reddit', `r/${sub}`, 0.68);
    if (posts.length > 0) return posts;
  } catch {
    // Fallback below
  }

  const raw = await fetchTextWithTimeout(`https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.json?limit=14`);
  const data = JSON.parse(raw);
  const children = data?.data?.children || [];
  return children
    .filter((c) => c?.data && !c.data.stickied)
    .map((c) => {
      const d = c.data;
      return {
        id: `reddit-${d.id}`,
        platform: 'reddit',
        sourceName: `r/${sub}`,
        author: d.author || 'redditor',
        title: (d.title || '').slice(0, 240),
        excerpt: (d.selftext || '').replace(/\s+/g, ' ').trim().slice(0, 420),
        url: `https://www.reddit.com${d.permalink}`,
        externalUrl: d.url_overridden_by_dest && !d.url_overridden_by_dest.includes('reddit.com') ? d.url_overridden_by_dest : '',
        score: Number(d.score) || 1,
        comments: Number(d.num_comments) || 0,
        credibilityWeight: 0.68,
        publishedAt: d.created_utc ? new Date(d.created_utc * 1000).toISOString() : new Date().toISOString(),
      };
    });
}

async function fetchHackerNews() {
  const queries = [
    'agentic OR "coding agent" OR MCP OR "Claude Code" OR "agent skills"',
    'LLM OR DeepSeek OR Qwen OR Gemini OR Anthropic OR OpenAI OR benchmark',
  ];
  const results = [];
  for (const q of queries) {
    const url = `https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>8&hitsPerPage=18&query=${encodeURIComponent(q)}`;
    const raw = await fetchTextWithTimeout(url, 7500);
    const json = JSON.parse(raw);
    for (const hit of json.hits || []) {
      const title = hit.title || '';
      if (!AGENTIC_FILTER_REGEX.test(title)) continue;
      results.push({
        id: `hn-${hit.objectID}`,
        platform: 'hn',
        sourceName: 'Hacker News',
        author: hit.author || 'hn',
        title: title.slice(0, 240),
        excerpt: (hit.story_text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 420),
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

async function fetchArxiv() {
  const xml = await fetchTextWithTimeout('https://export.arxiv.org/rss/cs.AI', 8000);
  const parsed = parseFeedXml(xml, 'arxiv', 'arXiv cs.AI', 0.90);
  return parsed.filter((p) => AGENTIC_FILTER_REGEX.test(`${p.title} ${p.excerpt}`)).slice(0, 12);
}

async function fetchLabFeeds() {
  const feeds = [
    { name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml', weight: 0.92 },
    { name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', weight: 0.88 },
  ];
  const all = [];
  const settled = await Promise.allSettled(
    feeds.map(async (f) => {
      const xml = await fetchTextWithTimeout(f.url, 7500);
      return parseFeedXml(xml, 'labs', f.name, f.weight)
        .filter((p) => AGENTIC_FILTER_REGEX.test(`${p.title} ${p.excerpt}`))
        .slice(0, 8);
    })
  );
  for (const res of settled) {
    if (res.status === 'fulfilled') all.push(...res.value);
  }
  return all;
}

async function fetchXConnector(customXSources = []) {
  const posts = [];
  const bearer = process.env.X_BEARER_TOKEN;

  // 1. Official X API v2 if X_BEARER_TOKEN is configured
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
      posts.push({
        id: `x-${tw.id}`,
        platform: 'x',
        sourceName: `@${username}`,
        author: `@${username}`,
        title: tw.text.split('\n')[0].slice(0, 220),
        excerpt: tw.text.slice(0, 420),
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

  // 2. Pluggable RSS/Bridge URLs from env (X_BRIDGE_URLS) or user Watchlists
  const envBridges = (process.env.X_BRIDGE_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => u.startsWith('http'));

  const bridgeTargets = [
    ...envBridges.filter(isSafePublicHttpUrl).map((url, i) => ({ handle: `X Bridge ${i + 1}`, feedUrl: url })),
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
  const allSubs = [...new Set([...DEFAULT_REDDIT_SUBS, ...customSubs])].slice(0, 8);

  const customRss = customSources.filter((s) => s.platform === 'rss' && isSafePublicHttpUrl(s.feedUrl));
  const customX = customSources.filter((s) => s.platform === 'x');

  const sourceHealth = [];
  const allPosts = [];

  const tasks = [
    {
      name: 'Hacker News',
      platform: 'hn',
      fn: () => fetchHackerNews(),
    },
    ...allSubs.map((sub) => ({
      name: `r/${sub}`,
      platform: 'reddit',
      fn: () => fetchRedditSub(sub),
    })),
    {
      name: 'arXiv cs.AI',
      platform: 'arxiv',
      fn: () => fetchArxiv(),
    },
    {
      name: 'AI Lab Feeds',
      platform: 'labs',
      fn: () => fetchLabFeeds(),
    },
    ...customRss.slice(0, 4).map((src) => ({
      name: src.handle || 'Custom RSS',
      platform: 'labs',
      fn: async () => {
        const xml = await fetchTextWithTimeout(src.feedUrl, 7000);
        return parseFeedXml(xml, 'labs', src.handle || 'Custom RSS', 0.80).slice(0, 10);
      },
    })),
  ];

  const settled = await Promise.allSettled(
    tasks.map(async (t) => {
      const started = Date.now();
      const items = await t.fn();
      return { name: t.name, platform: t.platform, items, latencyMs: Date.now() - started };
    })
  );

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

  // Run X / Twitter connector
  try {
    const started = Date.now();
    const xRes = await fetchXConnector(customX);
    allPosts.push(...xRes.posts);
    sourceHealth.push({
      name: 'X / Twitter',
      platform: 'x',
      status: xRes.posts.length > 0 ? 'live' : 'standby',
      count: xRes.posts.length,
      latencyMs: Date.now() - started,
      note: xRes.mode,
    });
  } catch (err) {
    sourceHealth.push({
      name: 'X / Twitter',
      platform: 'x',
      status: 'degraded',
      count: 0,
      note: err instanceof Error ? err.message : 'X connector error',
    });
  }

  return { posts: allPosts, sourceHealth };
}
