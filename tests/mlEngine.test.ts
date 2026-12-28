import { describe, expect, it } from 'vitest';
import {
  buildTfIdfVectors,
  classifyVerdict,
  clusterAndScorePosts,
  computeDriftSnapshot,
  cosineSimilarity,
  scoreAgenticUtility,
} from '../lib/mlEngine.js';
import { decodeEntities, STRICT_AI_REGEX, truncateClean } from '../lib/ingestion.js';

import type { DriftSnapshot, SignalCluster } from '../src/types';

describe('Equus Radar ML Engine', () => {
  it('computes high cosine similarity for semantically overlapping agentic posts', () => {
    const vectors = buildTfIdfVectors([
      'Anthropic releases new MCP tool calling spec for Claude Code coding agents',
      'Claude Code adds native MCP tool calling support for coding agents',
      'Cooking pasta with tomato basil sauce at home',
    ]);
    const simRelated = cosineSimilarity(vectors[0], vectors[1]);
    const simUnrelated = cosineSimilarity(vectors[0], vectors[2]);

    expect(simRelated).toBeGreaterThan(0.35);
    expect(simUnrelated).toBeLessThan(0.05);
  });

  it('clusters cross-platform Reddit + HN posts about the same release into one corroborated story', () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    const posts = [
      {
        id: 'r1',
        platform: 'reddit',
        sourceName: 'r/LocalLLaMA',
        author: 'ml_builder',
        title: 'DeepSeek-V4 open weights released on HuggingFace with strong coding agent tool calling',
        excerpt: 'Full weights and vLLM support dropped with SWE-bench jump.',
        url: 'https://www.reddit.com/r/LocalLLaMA/comments/abc',
        externalUrl: 'https://huggingface.co/deepseek-ai/deepseek-v4',
        score: 420,
        comments: 145,
        publishedAt: '2026-12-27T10:30:00Z',
      },
      {
        id: 'h1',
        platform: 'hn',
        sourceName: 'Hacker News',
        author: 'pg_fan',
        title: 'DeepSeek-V4 open weights released for coding agents and MCP tool calling',
        excerpt: 'Benchmarking DeepSeek-V4 in Claude Code and OpenHands harnesses.',
        url: 'https://news.ycombinator.com/item?id=99999',
        externalUrl: 'https://github.com/deepseek-ai/DeepSeek-V4',
        score: 380,
        comments: 120,
        publishedAt: '2026-12-27T11:00:00Z',
      },
      {
        id: 'x1',
        platform: 'x',
        sourceName: '@scaling01',
        author: '@scaling01',
        title: 'Unconfirmed rumor: mystery stealth model spotted in Chatbot Arena with huge coding score',
        excerpt: 'Allegedly an insider screenshot leaked from testing in the wild.',
        url: 'https://x.com/scaling01/status/12345',
        externalUrl: '',
        score: 95,
        comments: 30,
        publishedAt: '2026-12-27T11:20:00Z',
      },
    ];

    const clusters = clusterAndScorePosts(posts, { nowMs: now }) as SignalCluster[];
    expect(clusters.length).toBe(2);

    const releaseCluster = clusters.find((c) => c.sourceCount === 2);
    expect(releaseCluster).toBeDefined();
    expect(releaseCluster?.platforms).toContain('reddit');
    expect(releaseCluster?.platforms).toContain('hn');
    expect(releaseCluster?.verdict).toBe('Confirmed');
    expect(releaseCluster?.corroborationScore).toBeGreaterThanOrEqual(76);

    const leakCluster = clusters.find((c) => c.sourceCount === 1);
    expect(leakCluster).toBeDefined();
    expect(leakCluster?.verdict).toBe('Leak / Rumor');
  });

  it('scores agentic utility and detects MCP & Skills category accurately', () => {
    const res = scoreAgenticUtility(
      'Building a Model Context Protocol MCP server with SKILL.md tool calling hooks for browser use'
    );
    expect(res.category).toBe('MCP & Skills');
    expect(res.agenticUtilityScore).toBeGreaterThanOrEqual(70);
  });

  it('flags rumors without official links separately from confirmed primary artifacts', () => {
    const leak = classifyVerdict(
      [
        {
          platform: 'x',
          title: 'Rumor: leaked screenshot of mystery codename model in arena',
          excerpt: 'Unconfirmed insider claim',
          url: 'https://x.com/leaker/status/1',
        },
      ],
      1.8
    );
    expect(leak.verdict).toBe('Leak / Rumor');
  });

  it('computes non-negative PSI drift snapshots and maps gait states', () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    const clusters = [
      { category: 'Coding Agents', publishedAt: '2026-12-27T11:00:00Z', velocityZScore: 2.6 },
      { category: 'Coding Agents', publishedAt: '2026-12-27T10:00:00Z', velocityZScore: 1.9 },
      { category: 'MCP & Skills', publishedAt: '2026-12-27T09:00:00Z', velocityZScore: 1.4 },
    ];
    const snap = computeDriftSnapshot(clusters, 6, [], now) as DriftSnapshot;
    expect(snap.overallPsi).toBeGreaterThanOrEqual(0);
    expect(snap.overallPsi).toBeLessThan(2);
    expect(snap.gaitState).toBe('GALLOP');
    expect(snap.dedupRatio).toBe(0.5);
    expect(snap.topicDistribution).toHaveLength(6);
  });

  it('decodes hex/decimal HTML entities and truncates summaries cleanly at word boundaries', () => {
    expect(decodeEntities('No need to pay $200&#x2F;month &amp; it&#39;s open')).toBe(
      "No need to pay $200/month & it's open"
    );
    const truncated = truncateClean('Alpha beta gamma delta epsilon zeta eta theta', 26);
    expect(truncated.endsWith('…')).toBe(true);
    expect(truncated).not.toMatch(/delt…$/);
  });

  it('filters out non-AI posts while keeping real agentic AI signals', () => {
    expect(STRICT_AI_REGEX.test('Pelican brass band Christmas carols')).toBe(false);
    expect(STRICT_AI_REGEX.test('datasette-export-database 0.3a3')).toBe(false);
    expect(STRICT_AI_REGEX.test('Show HN: Open-Source Coding Agent with MCP tool calling')).toBe(true);
    expect(STRICT_AI_REGEX.test('Qwen3 open weights benchmarked on SWE-bench')).toBe(true);
  });
});
