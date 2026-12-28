/**
 * Equus Radar — Lightweight End-to-End ML Engine
 *
 * Implements:
 *  1. Sublinear TF-IDF vectorization (unigrams + domain bigrams)
 *  2. Cosine-similarity + shared-entity story clustering (cross-platform dedup)
 *  3. Platform-normalized engagement velocity burst z-score
 *  4. Feature-weighted Corroboration & Rumor-vs-Confirmed classifier
 *  5. Agentic utility taxonomy & actionable takeaway extraction
 *  6. Population Stability Index (PSI) topic drift monitoring
 */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'up', 'about', 'into', 'over', 'after', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does',
  'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this',
  'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their', 'we', 'our',
  'you', 'your', 'i', 'me', 'my', 'he', 'she', 'his', 'her', 'as', 'if', 'not',
  'no', 'so', 'than', 'too', 'very', 'just', 'now', 'out', 'all', 'any', 'how',
  'what', 'when', 'where', 'why', 'who', 'which', 'more', 'most', 'some', 'such',
  'new', 'using', 'via', 'here', 'there', 'amp', 'http', 'https', 'www', 'com',
  'reddit', 'comments', 'submitted', 'link', 'post', 'thread', 'discussion',
  'show', 'hn', 'ask', 'pdf', 'html', 'blog', 'news', 'update', 'today',
]);

export const AGENTIC_CATEGORIES = [
  'Coding Agents',
  'MCP & Skills',
  'Models & Weights',
  'Evals & Harnesses',
  'Leaks & Rumors',
  'Infra & Latency',
];

const CATEGORY_PATTERNS = {
  'Coding Agents': [
    /\bcoding agent/i, /\bclaude code\b/i, /\bcodex\b/i, /\bantigravity\b/i,
    /\bcursor\b/i, /\bwindsurf\b/i, /\bdevin\b/i, /\bopenhands\b/i, /\baider\b/i,
    /\bcline\b/i, /\bopencode\b/i, /\bsubagent/i, /\bworktree/i, /\bautonomous\b/i,
    /\bmulti-agent/i, /\bagentic\b/i, /\bcli agent/i, /\bswe-?bench\b/i,
  ],
  'MCP & Skills': [
    /\bmcp\b/i, /\bmodel context protocol\b/i, /\bskill\.md\b/i, /\bagent skill/i,
    /\btool calling\b/i, /\bfunction calling\b/i, /\btool use\b/i, /\bcomputer use\b/i,
    /\bbrowser use\b/i, /\bplaywright\b/i, /\bplugin\b/i, /\bhook/i, /\bworkflow\b/i,
  ],
  'Models & Weights': [
    /\bopen[- ]weights?\b/i, /\bgguf\b/i, /\bquantiz/i, /\bqwen/i, /\bdeepseek/i,
    /\bllama\b/i, /\bgemma\b/i, /\bgemini\b/i, /\bclaude\b/i, /\bgpt-?[45o]/i,
    /\bo3\b|\bo4\b/i, /\bmistral\b/i, /\bmo[eE]\b/i, /\breasoning model/i,
    /\bcheckpoint\b/i, /\bfine-?tun/i, /\bdistill/i, /\bmultimodal\b/i,
  ],
  'Evals & Harnesses': [
    /\beval/i, /\bbenchmark/i, /\bharness\b/i, /\bcontext engineering\b/i,
    /\bcontext compression\b/i, /\bcompaction\b/i, /\bmemory system/i,
    /\bprompt caching\b/i, /\bguardrail/i, /\bhallucination\b/i, /\bverification\b/i,
    /\balignment\b/i, /\breward/i, /\breinforcement learning\b/i, /\brlvr\b/i,
  ],
  'Leaks & Rumors': [
    /\bleak/i, /\brumor/i, /\brumour/i, /\bunconfirmed\b/i, /\bcodename\b/i,
    /\bmystery model/i, /\bspotted\b/i, /\blmsys\b/i, /\bchatbot arena\b/i,
    /\barena\b/i, /\binsider\b/i, /\btesting in the wild\b/i, /\bunreleased\b/i,
    /\bstealth\b/i, /\bsneak peek\b/i, /\ballegedly\b/i,
  ],
  'Infra & Latency': [
    /\bvllm\b/i, /\bsglang\b/i, /\bollama\b/i, /\bllama\.cpp\b/i, /\bkv cache\b/i,
    /\bspeculative decoding\b/i, /\btokens\/s\b/i, /\btok\/s\b/i, /\blatency\b/i,
    /\bthroughput\b/i, /\bmlx\b/i, /\bcuda\b/i, /\btriton\b/i, /\bflashattention\b/i,
    /\bpricing\b/i, /\bcontext window\b/i, /\bsandbox\b/i, /\bcontainer\b/i,
  ],
};

const ENTITY_PATTERNS = [
  ['OpenAI', /\bopenai\b|\bgpt-?[45o][a-z0-9.-]*\b|\bcodex\b|\bo3-?mini\b|\bo4\b/i],
  ['Anthropic', /\banthropic\b|\bclaude\b|\bclaude code\b/i],
  ['Google DeepMind', /\bdeepmind\b|\bgemini\b|\bgemma\b|\bantigravity\b|\bvertex\b/i],
  ['DeepSeek', /\bdeepseek\b/i],
  ['Qwen', /\bqwen\b/i],
  ['Meta AI', /\bllama[- ]?[34]\b|\bmeta ai\b/i],
  ['Mistral', /\bmistral\b|\bdevstral\b|\bcodestral\b/i],
  ['Hugging Face', /\bhugging\s?face\b|\bhf\b|\bsmolagents\b/i],
  ['MCP', /\bmcp\b|\bmodel context protocol\b/i],
  ['xAI', /\bxai\b|\bgrok\b/i],
  ['NVIDIA', /\bnvidia\b|\bnemotron\b|\bcuda\b/i],
  ['vLLM / Local', /\bvllm\b|\bollama\b|\bllama\.cpp\b|\bsglang\b|\bmlx\b/i],
];

const OFFICIAL_DOMAINS = [
  'arxiv.org', 'github.com', 'huggingface.co', 'openai.com', 'anthropic.com',
  'deepmind.google', 'blog.google', 'ai.meta.com', 'mistral.ai',
  'modelcontextprotocol.io', 'simonwillison.net', 'developers.googleblog.com',
  'antigravity.google', 'research.google', 'x.ai',
];

const RUMOR_PATTERNS = [
  /\bleak(ed|s|ing)?\b/i, /\brumou?r/i, /\bunconfirmed\b/i, /\balleged(ly)?\b/i,
  /\bmystery\b/i, /\bstealth\b/i, /\bcodename\b/i, /\bspotted\b/i,
  /\btesting in (the )?wild\b/i, /\bspeculation\b/i, /\bheard that\b/i,
  /\bsupposedly\b/i, /\binsider\b/i, /\bscreenshot/i, /\barena\b/i,
];

const RELEASE_PATTERNS = [
  /\breleased?\b/i, /\blaunch(ed|ing)?\b/i, /\bintroduc(ing|ed)\b/i,
  /\bannounc(ing|ed)\b/i, /\bopen[- ]sourc(e|ed|ing)\b/i, /\bopen[- ]weights?\b/i,
  /\bweights\b/i, /\bpaper\b/i, /\bgithub\b/i, /\bsdk\b/i, /\bcli\b/i,
  /\bapi\b/i, /\bchangelog\b/i, /\bv[0-9]+\.[0-9]+/i, /\bavailable now\b/i,
];

const PLATFORM_CREDIBILITY = {
  labs: 0.92,
  arxiv: 0.90,
  hn: 0.78,
  reddit: 0.68,
  x: 0.62,
};

/**
 * Tokenize text into domain-aware unigrams + bigrams for TF-IDF.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  if (!text) return [];
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9._+-]+/g, ' ')
    .trim();

  const rawTokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/^[._+-]+|[._+-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t));

  const tokens = [...rawTokens];
  for (let i = 0; i < rawTokens.length - 1; i += 1) {
    tokens.push(`${rawTokens[i]}_${rawTokens[i + 1]}`);
  }
  return tokens;
}

/**
 * Build L2-normalized sublinear TF-IDF sparse vectors for a list of texts.
 * @param {string[]} documents
 * @returns {Map<string, number>[]}
 */
export function buildTfIdfVectors(documents) {
  const n = documents.length;
  if (n === 0) return [];

  const tokenized = documents.map((doc) => tokenize(doc));
  const df = new Map();

  for (const tokens of tokenized) {
    const seen = new Set(tokens);
    for (const term of seen) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  return tokenized.map((tokens) => {
    const tf = new Map();
    for (const term of tokens) {
      tf.set(term, (tf.get(term) || 0) + 1);
    }

    const vec = new Map();
    let normSq = 0;
    for (const [term, count] of tf.entries()) {
      const idf = Math.log((n + 1) / ((df.get(term) || 0) + 1)) + 1;
      const weight = (1 + Math.log(count)) * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }

    const norm = Math.sqrt(normSq) || 1;
    for (const [term, weight] of vec.entries()) {
      vec.set(term, weight / norm);
    }
    return vec;
  });
}

/**
 * Cosine similarity between two L2-normalized sparse vectors.
 * @param {Map<string, number>} a
 * @param {Map<string, number>} b
 * @returns {number}
 */
export function cosineSimilarity(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [term, weight] of small.entries()) {
    const other = large.get(term);
    if (other !== undefined) {
      dot += weight * other;
    }
  }
  return Math.max(0, Math.min(1, dot));
}

/**
 * Extract recognized AI labs, model families, and agentic tools.
 * @param {string} text
 * @returns {string[]}
 */
export function extractEntities(text) {
  const found = [];
  for (const [name, regex] of ENTITY_PATTERNS) {
    if (regex.test(text)) found.push(name);
  }
  return found;
}

/**
 * Classify category and compute Agentic Utility Score (0-100).
 * @param {string} text
 * @returns {{ category: string, agenticUtilityScore: number, matchedSignals: string[] }}
 */
export function scoreAgenticUtility(text) {
  const scores = {};
  const matchedSignals = [];

  for (const [category, patterns] of Object.entries(CATEGORY_PATTERNS)) {
    let hits = 0;
    for (const pat of patterns) {
      const m = text.match(pat);
      if (m) {
        hits += 1;
        if (matchedSignals.length < 6) {
          matchedSignals.push(m[0].toLowerCase());
        }
      }
    }
    scores[category] = hits;
  }

  let bestCategory = 'Models & Weights';
  let bestHits = -1;
  for (const cat of AGENTIC_CATEGORIES) {
    if ((scores[cat] || 0) > bestHits) {
      bestHits = scores[cat] || 0;
      bestCategory = cat;
    }
  }

  // Weight direct coding-agent / MCP / harness relevance highest for agentic work
  const weightedSum =
    (scores['Coding Agents'] || 0) * 24 +
    (scores['MCP & Skills'] || 0) * 24 +
    (scores['Evals & Harnesses'] || 0) * 20 +
    (scores['Models & Weights'] || 0) * 16 +
    (scores['Infra & Latency'] || 0) * 16 +
    (scores['Leaks & Rumors'] || 0) * 15;

  const agenticUtilityScore = Math.max(18, Math.min(100, Math.round(28 + Math.min(72, weightedSum * 0.95))));
  return {
    category: bestHits > 0 ? bestCategory : 'Models & Weights',
    agenticUtilityScore,
    matchedSignals: [...new Set(matchedSignals)],
  };
}

function hasOfficialDomain(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

/**
 * Compute engagement velocity rate (engagement units per hour).
 * @param {{ score?: number, comments?: number, publishedAt?: string }} post
 * @param {number} nowMs
 * @returns {number}
 */
export function computeEngagementVelocity(post, nowMs = Date.now()) {
  const pubMs = post.publishedAt ? Date.parse(post.publishedAt) : nowMs;
  const ageHours = Math.max(0.35, (nowMs - (Number.isFinite(pubMs) ? pubMs : nowMs)) / 3600000);
  const engagement = Math.max(1, (Number(post.score) || 0) + (Number(post.comments) || 0) * 2.2);
  return engagement / Math.pow(ageHours, 0.85);
}

/**
 * Compute platform-normalized velocity z-scores across a batch of posts.
 * Uses mean + stabilized standard deviation floor so small batches stay bounded.
 * @param {Array<object>} posts
 * @param {number} nowMs
 * @returns {number[]}
 */
export function computeVelocityZScores(posts, nowMs = Date.now()) {
  const velocities = posts.map((p) => computeEngagementVelocity(p, nowMs));
  const byPlatform = new Map();

  posts.forEach((p, idx) => {
    const key = p.platform || 'other';
    if (!byPlatform.has(key)) byPlatform.set(key, []);
    byPlatform.get(key).push(velocities[idx]);
  });

  const stats = new Map();
  for (const [platform, vals] of byPlatform.entries()) {
    const mean = vals.reduce((acc, v) => acc + v, 0) / vals.length;
    const variance =
      vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / Math.max(1, vals.length);
    const std = Math.max(Math.sqrt(variance), mean * 0.35, 1.5);
    stats.set(platform, { mean, std });
  }

  return posts.map((p, idx) => {
    const { mean, std } = stats.get(p.platform || 'other') || { mean: 1, std: 2 };
    const z = (velocities[idx] - mean) / std;
    return Number(Math.max(-1.5, Math.min(5.0, z)).toFixed(2));
  });
}

/**
 * Classify a clustered story into Confirmed, Corroborated, Leak / Rumor, or Hype.
 * @param {Array<object>} clusterPosts
 * @param {number} clusterVelocityZ
 * @returns {{ verdict: string, corroborationScore: number, rationale: string }}
 */
export function classifyVerdict(clusterPosts, clusterVelocityZ) {
  const combinedText = clusterPosts.map((p) => `${p.title || ''} ${p.excerpt || ''}`).join(' ');
  const platforms = [...new Set(clusterPosts.map((p) => p.platform))];
  const officialLinkCount = clusterPosts.filter(
    (p) => hasOfficialDomain(p.url) || hasOfficialDomain(p.externalUrl)
  ).length;

  const rumorHits = RUMOR_PATTERNS.reduce((n, rx) => n + (rx.test(combinedText) ? 1 : 0), 0);
  const releaseHits = RELEASE_PATTERNS.reduce((n, rx) => n + (rx.test(combinedText) ? 1 : 0), 0);

  const avgCredibility =
    clusterPosts.reduce((sum, p) => {
      const base = PLATFORM_CREDIBILITY[p.platform] ?? 0.65;
      const custom = typeof p.credibilityWeight === 'number' ? p.credibilityWeight : base;
      return sum + custom;
    }, 0) / Math.max(1, clusterPosts.length);

  // Corroboration score (0-100)
  const rawScore =
    avgCredibility * 40 +
    Math.min(28, (platforms.length - 1) * 18 + Math.min(clusterPosts.length - 1, 3) * 5) +
    Math.min(24, officialLinkCount * 16 + releaseHits * 4) -
    Math.min(24, rumorHits * 9);

  const corroborationScore = Math.max(12, Math.min(99, Math.round(rawScore)));

  if (officialLinkCount > 0 && (releaseHits >= 1 || platforms.includes('labs') || platforms.includes('arxiv'))) {
    return {
      verdict: 'Confirmed',
      corroborationScore: Math.max(76, corroborationScore),
      rationale: 'Primary artifact or official lab source linked directly.',
    };
  }

  if (rumorHits >= 1 && officialLinkCount === 0) {
    return {
      verdict: 'Leak / Rumor',
      corroborationScore: Math.min(68, corroborationScore),
      rationale:
        platforms.length > 1
          ? `Multi-platform leak chatter (${platforms.join(' + ')}) without official artifact yet.`
          : 'Hedging/leak markers detected without primary link corroboration.',
    };
  }

  if (platforms.length >= 2 || clusterPosts.length >= 2) {
    return {
      verdict: 'Corroborated',
      corroborationScore: Math.max(66, corroborationScore),
      rationale: `Independently surfaced across ${clusterPosts.length} posts on ${platforms.join(' & ')}.`,
    };
  }

  if (clusterVelocityZ >= 1.6 && officialLinkCount === 0 && releaseHits === 0) {
    return {
      verdict: 'Hype',
      corroborationScore: Math.min(55, corroborationScore),
      rationale: 'High single-source engagement spike without primary code or paper artifact.',
    };
  }

  return {
    verdict: officialLinkCount > 0 ? 'Confirmed' : 'Corroborated',
    corroborationScore,
    rationale: 'Single-source signal with concrete technical context.',
  };
}

function buildAgenticTakeaway(category, verdict, entities, headline) {
  const actor = entities.length > 0 ? entities.slice(0, 2).join(' / ') : 'ecosystem';
  switch (category) {
    case 'Coding Agents':
      return `Agent workflow impact (${actor}): inspect tool-loop changes, prompt/context constraints, or benchmark deltas before switching your daily coding harness.`;
    case 'MCP & Skills':
      return `Tooling & MCP impact (${actor}): evaluate whether this server, skill pattern, or schema simplifies your agent tool-calling surface.`;
    case 'Models & Weights':
      return verdict === 'Leak / Rumor'
        ? `Early model radar (${actor}): watch for official weights/API pricing before rewriting agent router configs.`
        : `Model routing impact (${actor}): candidate for planner/executor tier testing on coding, structured JSON, and tool-call accuracy.`;
    case 'Evals & Harnesses':
      return `Reliability & evals (${actor}): actionable pattern for preventing silent regressions, context rot, or reward hacking in long agent runs.`;
    case 'Leaks & Rumors':
      return `Unverified radar (${actor}): track corroboration across independent leakers before depending on rumored capabilities or release dates.`;
    case 'Infra & Latency':
      return `Inference & cost impact (${actor}): check throughput, KV-cache, or local quantization gains for faster subagent execution loops.`;
    default:
      return `Signal tracked for agentic workflows: ${headline.slice(0, 120)}`;
  }
}

function stableSlug(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const prefix = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${prefix || 'signal'}-${hex}`;
}

/**
 * Cluster raw posts via TF-IDF cosine similarity + shared entity boost,
 * then score each cluster with velocity z-score, corroboration, and agentic utility.
 *
 * @param {Array<object>} rawPosts
 * @param {{ similarityThreshold?: number, nowMs?: number }} [options]
 * @returns {Array<object>}
 */
export function clusterAndScorePosts(rawPosts, options = {}) {
  const { similarityThreshold = 0.24, nowMs = Date.now() } = options;
  if (!rawPosts || rawPosts.length === 0) return [];

  // Deduplicate exact URLs / normalized titles first
  const seenKey = new Set();
  const deduped = [];
  for (const post of rawPosts) {
    const key = `${(post.url || '').trim().toLowerCase()}|${(post.title || '').trim().toLowerCase().slice(0, 80)}`;
    if (!post.title || seenKey.has(key)) continue;
    seenKey.add(key);
    deduped.push(post);
  }

  const docs = deduped.map((p) => `${p.title} ${p.excerpt || ''}`);
  const vectors = buildTfIdfVectors(docs);
  const entitySets = docs.map((d) => new Set(extractEntities(d)));
  const zScores = computeVelocityZScores(deduped, nowMs);

  // Greedy agglomerative clustering anchored on highest-signal posts first
  const order = deduped
    .map((p, idx) => ({ idx, priority: zScores[idx] + (PLATFORM_CREDIBILITY[p.platform] || 0.6) }))
    .sort((a, b) => b.priority - a.priority)
    .map((x) => x.idx);

  const groups = [];
  for (const idx of order) {
    const vec = vectors[idx];
    const ents = entitySets[idx];
    let bestGroup = null;
    let bestSim = 0;

    for (const group of groups) {
      const sim = cosineSimilarity(vec, group.anchorVec);
      let sharedEntity = false;
      for (const e of ents) {
        if (group.entities.has(e)) {
          sharedEntity = true;
          break;
        }
      }
      const effectiveThreshold = sharedEntity ? Math.max(0.14, similarityThreshold - 0.09) : similarityThreshold;
      if (sim >= effectiveThreshold && sim > bestSim) {
        bestSim = sim;
        bestGroup = group;
      }
    }

    if (bestGroup) {
      bestGroup.indices.push(idx);
      for (const e of ents) bestGroup.entities.add(e);
    } else {
      groups.push({
        anchorIdx: idx,
        anchorVec: vec,
        indices: [idx],
        entities: new Set(ents),
      });
    }
  }

  const clusters = groups.map((group) => {
    const posts = group.indices
      .map((i) => ({
        ...deduped[i],
        velocityZ: zScores[i],
      }))
      .sort((a, b) => b.velocityZ - a.velocityZ);

    const lead = posts[0];
    const combinedText = posts.map((p) => `${p.title} ${p.excerpt || ''}`).join(' ');
    const { category, agenticUtilityScore, matchedSignals } = scoreAgenticUtility(combinedText);
    const maxVelocityZ = Math.max(...posts.map((p) => p.velocityZ));
    const multiPlatformBoost = Math.min(1.1, (new Set(posts.map((p) => p.platform)).size - 1) * 0.55);
    const velocityZScore = Number(Math.min(5.0, maxVelocityZ + multiPlatformBoost).toFixed(2));
    const { verdict, corroborationScore, rationale } = classifyVerdict(posts, velocityZScore);

    const platforms = [...new Set(posts.map((p) => p.platform))];
    const entities = [...group.entities].slice(0, 6);

    // Composite ML Signal Score (0-100)
    const velocityComponent = Math.max(0, Math.min(100, (velocityZScore + 1.2) * 21));
    const signalScore = Math.max(
      15,
      Math.min(
        99,
        Math.round(
          agenticUtilityScore * 0.42 +
            corroborationScore * 0.30 +
            velocityComponent * 0.28
        )
      )
    );

    const publishedTimes = posts
      .map((p) => Date.parse(p.publishedAt || ''))
      .filter((t) => Number.isFinite(t));
    const latestMs = publishedTimes.length ? Math.max(...publishedTimes) : nowMs;
    const summaryRaw =
      (lead.excerpt && lead.excerpt.trim().length > 24
        ? lead.excerpt.trim()
        : posts.find((p) => p.excerpt && p.excerpt.trim().length > 24)?.excerpt?.trim()) ||
      rationale;

    const cleanSummary = (raw) => {
      const s = raw.trim();
      if (s.length <= 380) return s;
      const cut = s.slice(0, 379);
      const sp = cut.lastIndexOf(' ');
      return `${(sp > 240 ? cut.slice(0, sp) : cut).replace(/[,:;.\-–—]+$/, '')}…`;
    };

    return {
      id: stableSlug(lead.title),
      headline: lead.title.slice(0, 260),
      summary: cleanSummary(summaryRaw),
      category,
      verdict,
      rationale,
      signalScore,
      velocityZScore,
      corroborationScore,
      agenticUtilityScore,
      matchedSignals,
      sourceCount: posts.length,
      platforms,
      entities,
      agenticTakeaway: buildAgenticTakeaway(category, verdict, entities, lead.title),
      primaryUrl: (lead.externalUrl || lead.url || '').slice(0, 580),
      publishedAt: new Date(latestMs).toISOString(),
      updatedAt: new Date(nowMs).toISOString(),
      posts: posts.slice(0, 8).map((p) => ({
        id: p.id || stableSlug(`${p.platform}-${p.title}`),
        platform: p.platform,
        sourceName: p.sourceName,
        author: p.author || 'unknown',
        title: (p.title || '').slice(0, 220),
        url: (p.url || '').slice(0, 580),
        externalUrl: (p.externalUrl || '').slice(0, 580),
        score: Number(p.score) || 0,
        comments: Number(p.comments) || 0,
        velocityZ: p.velocityZ,
        publishedAt: p.publishedAt || new Date(nowMs).toISOString(),
      })),
    };
  });

  return clusters.sort((a, b) => b.signalScore - a.signalScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

/**
 * Compute Population Stability Index (PSI) comparing recent topic distribution
 * against the rolling baseline distribution with Laplace smoothing (alpha = 0.5).
 *
 * PSI = sum( (actual_i - expected_i) * ln(actual_i / expected_i) )
 *
 * @param {Array<object>} clusters
 * @param {number} rawPostCount
 * @param {Array<object>} sourceHealth
 * @param {number} nowMs
 * @returns {object}
 */
export function computeDriftSnapshot(clusters, rawPostCount, sourceHealth = [], nowMs = Date.now()) {
  const ALPHA = 0.5;
  const K = AGENTIC_CATEGORIES.length;
  const recentCutoff = nowMs - 24 * 3600 * 1000;

  const recentCounts = Object.fromEntries(AGENTIC_CATEGORIES.map((c) => [c, 0]));
  const baselineCounts = Object.fromEntries(AGENTIC_CATEGORIES.map((c) => [c, 0]));

  let recentTotal = 0;
  let baselineTotal = 0;

  for (const c of clusters) {
    const cat = AGENTIC_CATEGORIES.includes(c.category) ? c.category : 'Models & Weights';
    const ts = Date.parse(c.publishedAt || '');
    if (Number.isFinite(ts) && ts >= recentCutoff) {
      recentCounts[cat] += 1;
      recentTotal += 1;
    } else {
      baselineCounts[cat] += 1;
      baselineTotal += 1;
    }
  }

  const expectedPrior = {
    'Coding Agents': 0.22,
    'MCP & Skills': 0.16,
    'Models & Weights': 0.26,
    'Evals & Harnesses': 0.14,
    'Leaks & Rumors': 0.10,
    'Infra & Latency': 0.12,
  };

  const useAllAsActual = recentTotal < 4 && clusters.length > 0;
  const actualDenom = useAllAsActual ? clusters.length : recentTotal;

  let overallPsi = 0;
  const topicDistribution = AGENTIC_CATEGORIES.map((category) => {
    const rawActual = useAllAsActual
      ? recentCounts[category] + baselineCounts[category]
      : recentCounts[category];

    const actualShare = actualDenom > 0 ? rawActual / actualDenom : expectedPrior[category];
    const smoothedActual =
      actualDenom > 0 ? (rawActual + ALPHA) / (actualDenom + ALPHA * K) : expectedPrior[category];

    const expectedShare =
      baselineTotal >= 6 ? baselineCounts[category] / baselineTotal : expectedPrior[category];
    const smoothedExpected =
      baselineTotal >= 6
        ? (baselineCounts[category] + ALPHA) / (baselineTotal + ALPHA * K)
        : expectedPrior[category];

    const psiContribution = (smoothedActual - smoothedExpected) * Math.log(smoothedActual / smoothedExpected);
    overallPsi += psiContribution;

    return {
      category,
      recentCount: recentCounts[category],
      baselineCount: baselineCounts[category],
      actualShare: Number((actualShare * 100).toFixed(1)),
      expectedShare: Number((expectedShare * 100).toFixed(1)),
      deltaPct: Number(((actualShare - expectedShare) * 100).toFixed(1)),
      psiContribution: Number(psiContribution.toFixed(4)),
    };
  });

  overallPsi = Number(overallPsi.toFixed(4));
  const driftState =
    overallPsi >= 0.25 ? 'Significant Drift' : overallPsi >= 0.10 ? 'Moderate Shift' : 'Stable';

  const topVelocity = clusters.length ? Math.max(...clusters.map((c) => c.velocityZScore || 0)) : 0;
  const gaitState = topVelocity >= 2.2 ? 'GALLOP' : topVelocity >= 1.1 ? 'CANTER' : 'TROT';
  const dedupRatio =
    rawPostCount > 0 ? Number((1 - clusters.length / rawPostCount).toFixed(3)) : 0;

  return {
    id: 'latest',
    generatedAt: new Date(nowMs).toISOString(),
    overallPsi,
    driftState,
    totalRawPosts: rawPostCount,
    totalClusters: clusters.length,
    dedupRatio,
    gaitState,
    topVelocityZ: Number(topVelocity.toFixed(2)),
    topicDistribution,
    sourceHealth,
  };
}
