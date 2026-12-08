import { postJson } from '../AgentVideo/agentVideoApi';

/** Trang duyệt tiền kỳ (08/12/2026, docs/short-video/pre-production-review.md): kịch bản tổng + beat, storyboard, ảnh concept asset mới. */
export type PreScope = 'treatment' | 'storyboard' | 'concepts';
export type PartStatus = 'empty' | 'draft' | 'approved' | 'changed' | 'not_needed';
export type PartInfo = {
    label: string;
    status: PartStatus;
    stored: boolean;
    images_missing: number;
    approved_at: string | null;
    approved_via: string | null;
    fix_count: number;
};
export type PreInfo = {
    required: boolean;
    state: 'none' | 'pending' | 'partial' | 'approved';
    parts: Record<PreScope, PartInfo>;
    needs_concepts: boolean;
    where: string;
};
export type TreatmentShot = { shot_id: string; framing_vi: string; action_vi: string; emotion_vi: string };
export type TreatmentBeat = {
    beat_id: string;
    summary_vi: string;
    purpose_vi: string;
    speech_src: string;
    speech_vi: string;
    shots: TreatmentShot[];
};
export type Treatment = { overall_vi: string; beats: TreatmentBeat[] };
export type AssetKind = 'character' | 'environment' | 'object';
export type Need = { kind: AssetKind; code: string; status: 'existing' | 'new'; name_vi: string };
export type Frame = { shot_id: string; image_url?: string; caption_vi: string; needs?: Need[] };
export type Storyboard = { frames: Frame[] };
export type ConceptAsset = { kind: AssetKind; code: string; name_vi: string; note_vi?: string; images?: string[] };
export type Concepts = { assets: ConceptAsset[] };
export type ReviewItem = { ref: string; status: 'fix'; comment_vi: string; at?: string };
export type PreView = {
    short_video_id: number;
    title: string;
    preproduction: PreInfo;
    data: { treatment: Treatment | null; storyboard: Storyboard | null; concepts: Concepts | null };
    review: Partial<Record<PreScope, ReviewItem[]>>;
    next_action: string;
};

const BASE = 'plugin/vn4-e-learning/app-mobile/marketing/preproduction';

async function call<T>(path: string, body: Record<string, unknown>, fallback: string): Promise<T> {
    const json = (await postJson(`${BASE}/${path}`, body)) as unknown as { success?: boolean; message?: unknown } & T;
    if (!json || json.success !== true) {
        const message = json?.message as { content?: string } | string | undefined;
        throw new Error(typeof message === 'string' ? message : message?.content ?? fallback);
    }
    return json;
}

export const fetchPreProduction = (id: number) => call<PreView>('get', { short_video_id: id }, 'Không đọc được dữ liệu duyệt');
export const sendPreProductionReview = (id: number, scope: PreScope, items: ReviewItem[]) =>
    call<{ fix_count: number; preproduction: PreInfo }>('review', { short_video_id: id, scope, items }, 'Không gửi được ghi chú');
export const approvePreProduction = (id: number, scope: PreScope) =>
    call<{ preproduction: PreInfo }>('approve', { short_video_id: id, scope }, 'Không duyệt được');

export const ASSET_KIND_LABEL: Record<AssetKind, string> = { character: 'Nhân vật', environment: 'Bối cảnh', object: 'Đồ vật' };
