import { postJson } from '../AgentVideo/agentVideoApi';

export type SeriesLabel = {
    slug: string;
    title: string;
    episode: string;
    episode_title: string;
    mode: 'serial' | 'standalone';
    position: number | null;
};
export type SeriesSummary = { slug: string; title: string; arcs: number; episodes: number };
export type SeriesArc = { id: string; title: string; summary: string };
export type SeriesEpisode = {
    key: string;
    title: string;
    mode: 'serial' | 'standalone';
    arc?: string;
    position?: number;
    after?: string;
    synopsis: string;
    plants: string;
    short_video_id?: number;
    recorded_at?: string;
    needs_review?: string;
    blocked?: string | null;
    planned_at?: string | null;
};
export type SeriesAsset = {
    code: string;
    kind: string;
    name: string;
    versions: { v: number; from_video: number; note: string; at: string }[];
};
export type SeriesFact = { episode: string; scope: 'arc' | 'series'; fact: string };
export type Series = {
    slug: string;
    title: string;
    config: Record<string, unknown>;
    bible: Record<string, unknown>;
    arcs: SeriesArc[];
    episodes: SeriesEpisode[];
    assets: SeriesAsset[];
    canon: SeriesFact[];
    warnings: string[];
};

export async function seriesCall<T = { series: Series }>(operation: string, body: Record<string, unknown> = {}): Promise<T> {
    const json = (await postJson('plugin/vn4-e-learning/app-mobile/marketing/video-series/action', { ...body, operation })) as ANY;
    if (!json?.success) {
        const message = json?.message;
        throw new Error(typeof message === 'string' ? message : message?.content ?? 'Không thực hiện được');
    }
    return json as T;
}
