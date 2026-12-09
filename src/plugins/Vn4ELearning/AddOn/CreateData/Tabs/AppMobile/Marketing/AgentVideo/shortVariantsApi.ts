import { postJson } from './agentVideoApi';

export type ShortPartPosted = {
    url: string;
    title: string;
    account: string;
    posted_at: string;
    scheduled_at: string;
    /** true = đã hẹn lịch, chưa tới giờ lên. */
    scheduled: boolean;
};

export type ShortPartBlocked = {
    missing_audio?: string[];
    not_built?: string[];
};

export type ShortPart = {
    part: number;
    of: number;
    beats: string[];
    status: 'made' | 'file_missing' | 'not_made';
    voice_sec: number | null;
    total_sec: number | null;
    soft_note: string;
    duration_sec: number | null;
    made_at: string;
    video_url: string;
    file: string;
    cut_list: string;
    can_render: boolean;
    blocked: ShortPartBlocked;
    needs_beat_render: string[];
    /** Nền tảng → bài đã đăng / hẹn lịch (hiện mới có youtube_shorts). */
    posted: Record<string, ShortPartPosted>;
    prompts: { render: string; render_shell: string; publish: string };
};

export type ShortVariantsResponse = {
    success: boolean;
    video_id: number;
    enabled: boolean;
    ineligible: string;
    hint?: string;
    plan_saved: boolean;
    limits: { platform: string; hard_max_sec: number; soft_min_sec: number; endcard_sec: number };
    parts: ShortPart[];
};

export async function fetchShortVariants(shortVideoId: number): Promise<ShortVariantsResponse> {
    const json = (await postJson('plugin/vn4-e-learning/app-mobile/marketing/short-video/short-variants', {
        short_video_id: shortVideoId,
    })) as unknown as Partial<ShortVariantsResponse> & { message?: unknown };
    if (!json || json.success !== true || !Array.isArray(json.parts)) {
        const message = json?.message;
        throw new Error(typeof message === 'string' ? message : 'Không đọc được danh sách Short');
    }
    return json as ShortVariantsResponse;
}
