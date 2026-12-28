export type PlatformId = 'reddit' | 'hn' | 'arxiv' | 'labs' | 'x';

export type SignalVerdict = 'Confirmed' | 'Corroborated' | 'Leak / Rumor' | 'Hype';

export type GaitState = 'TROT' | 'CANTER' | 'GALLOP';

export interface SignalPost {
  id: string;
  platform: PlatformId;
  sourceName: string;
  author: string;
  title: string;
  url: string;
  externalUrl?: string;
  score: number;
  comments: number;
  velocityZ: number;
  publishedAt: string;
}

export interface SignalCluster {
  id: string;
  headline: string;
  summary: string;
  category: string;
  verdict: SignalVerdict;
  rationale?: string;
  signalScore: number;
  velocityZScore: number;
  corroborationScore: number;
  agenticUtilityScore: number;
  matchedSignals?: string[];
  sourceCount: number;
  platforms: PlatformId[];
  entities: string[];
  agenticTakeaway: string;
  primaryUrl: string;
  publishedAt: string;
  updatedAt: string;
  posts: SignalPost[];
}

export interface TopicDriftRow {
  category: string;
  recentCount: number;
  baselineCount: number;
  actualShare: number;
  expectedShare: number;
  deltaPct: number;
  psiContribution: number;
}

export interface SourceHealthRow {
  name: string;
  platform: PlatformId;
  status: 'live' | 'standby' | 'empty' | 'degraded';
  count: number;
  latencyMs?: number;
  note?: string;
}

export interface DriftSnapshot {
  id: string;
  generatedAt: string;
  overallPsi: number;
  driftState: 'Stable' | 'Moderate Shift' | 'Significant Drift';
  totalRawPosts: number;
  totalClusters: number;
  dedupRatio: number;
  gaitState: GaitState;
  topVelocityZ?: number;
  topicDistribution: TopicDriftRow[];
  sourceHealth: SourceHealthRow[];
}

export interface UserBookmark {
  id: string;
  ownerId: string;
  clusterId: string;
  headline: string;
  category: string;
  verdict: string;
  signalScore: number;
  primaryUrl: string;
  note: string;
  savedAt: string;
}

export interface WatchlistSource {
  id: string;
  ownerId: string;
  platform: 'x' | 'reddit' | 'rss';
  handle: string;
  feedUrl: string;
  focusTag: string;
  credibilityWeight: number;
  createdAt: string;
}

export interface DefaultLeaker {
  handle: string;
  focus: string;
  note: string;
}
