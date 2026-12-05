import { postJson } from '../AgentVideo/agentVideoApi';

export type PlanStage = { key: string; label: string; status: 'done' | 'current' | 'pending'; detail: string };

export type PlanProgress = {
    stages?: PlanStage[];
    done?: number;
    total?: number;
    pct?: number;
    current?: string | null;
    current_label?: string;
    next_action?: string;
    next_beat?: string | null;
    uploaded?: boolean;
    published?: boolean;
    flags?: string[];
};

export type HealthKey = 'published' | 'ready' | 'overdue' | 'due_soon' | 'not_started' | 'on_track';

export type PlanItem = {
    short_video_id: number;
    planned_at: string | null;
    batch_uid: string | null;
    suggestion: number | null;
    title: string;
    video_format: string;
    kind: string;
    note: string;
    history: { at: string; from: string | null; to: string; by: string }[];
    progress: PlanProgress;
    progress_at: string | null;
    health: { key: HealthKey; label: string; days_left: number } | null;
    exists?: boolean;
    series?: { slug: string; title: string; episode: string; episode_title: string } | null;
};

export type PlanSuggestion = {
    n: number;
    topic: string;
    video_format: string;
    kind: 'trend' | 'evergreen';
    hook?: string;
    why?: string;
    evidence?: string;
    explainer_arc?: string;
    duration_sec?: number;
    effort?: string;
    publish_window?: string;
    publish_by?: string;
    publish_after?: string;
    impact?: number;
    created_video_id: number | null;
};

export type PlanArrangement = { at: string; order: { n: number; slot: string; reason: string; late: boolean; topic?: string }[] };

export type PlanBatch = { uid: string; title: string; created_at: string; suggestions: PlanSuggestion[]; arrangement?: PlanArrangement };

export type PlanSettings = { weekdays: number[]; time: string; lead_days: number };

export type UnscheduledVideo = {
    short_video_id: number;
    title: string;
    video_format: string;
    published: boolean;
    series?: PlanItem['series'];
};

export type PlanCalendar = {
    unscheduled?: UnscheduledVideo[];
    from: string;
    to: string;
    today: string;
    settings: PlanSettings;
    items: PlanItem[];
    overdue_before: PlanItem[];
    batches: PlanBatch[];
    note: string;
};

export type ResumeContext = {
    updated_at?: string;
    stages: Record<string, { at: string; summary: string; data?: Record<string, unknown>; files?: string[] }>;
    decisions: { at: string; stage: string; text: string }[];
    open_issues: string[];
    next: { at: string; stage: string; text: string } | null;
    log: { at: string; stage: string; event: string; summary?: string }[];
};

export type PlanDetail = {
    item: PlanItem | null;
    progress: PlanProgress;
    context: ResumeContext;
    settings_confirmation: { required: boolean; confirmed: boolean; changed_since_confirm: boolean } | null;
    resume_command: string;
};

const BASE = 'plugin/vn4-e-learning/app-mobile/marketing/video-plan';

async function call<T>(path: string, body: Record<string, unknown>, fallback: string): Promise<T> {
    const json = (await postJson(`${BASE}/${path}`, body)) as unknown as { success?: boolean; message?: unknown } & T;
    if (!json || json.success !== true) {
        const message = json?.message as { content?: string } | string | undefined;
        throw new Error(typeof message === 'string' ? message : message?.content ?? fallback);
    }
    return json;
}

export const fetchPlanCalendar = (from: string, to: string) => call<PlanCalendar>('calendar', { from, to }, 'Không đọc được lịch video');
export const refreshPlanItem = (id: number) => call<PlanDetail>('refresh', { short_video_id: id }, 'Không tính được tiến độ');
export const setPlanDate = (id: number, plannedAt: string) => call<{ item: PlanItem }>('item', { operation: 'set', short_video_id: id, planned_at: plannedAt }, 'Không đổi được ngày');
export const removePlanItem = (id: number) => call<{ removed: boolean }>('item', { operation: 'remove', short_video_id: id }, 'Không gỡ được khỏi lịch');
export const savePlanSettings = (settings: PlanSettings) => call<{ settings: PlanSettings }>('settings', { settings }, 'Không lưu được nhịp đăng');

export const HEALTH: Record<HealthKey, { label: string; color: string; bg: string }> = {
    overdue: { label: 'Trễ lịch', color: '#c62828', bg: 'rgba(198,40,40,0.12)' },
    due_soon: { label: 'Cần gấp', color: '#ef6c00', bg: 'rgba(239,108,0,0.14)' },
    on_track: { label: 'Đang làm', color: '#1565c0', bg: 'rgba(21,101,192,0.12)' },
    not_started: { label: 'Chưa bắt đầu', color: '#616161', bg: 'rgba(97,97,97,0.12)' },
    ready: { label: 'Sẵn sàng đăng', color: '#6a1b9a', bg: 'rgba(106,27,154,0.12)' },
    published: { label: 'Đã đăng', color: '#2e7d32', bg: 'rgba(46,125,50,0.14)' },
};

export const FORMAT_NAMES: Record<string, string> = {
    story: 'Kể chuyện',
    explainer: 'Giải thích',
    watch_talk: 'Xem & bàn luận',
    pov: 'Nhập vai',
    showcase: 'Xếp hạng',
};

export const WEEKDAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const pad = (n: number) => String(n).padStart(2, '0');

export function ymd(d: Date): string {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday-first weeks covering the month of `anchor` (6 rows max). */
export function monthGrid(anchor: Date): Date[][] {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    const weeks: Date[][] = [];
    for (let w = 0; w < 6; w++) {
        const row: Date[] = [];
        for (let d = 0; d < 7; d++) {
            row.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d));
        }
        if (w > 0 && row[0].getMonth() !== anchor.getMonth()) {
            break;
        }
        weeks.push(row);
    }
    return weeks;
}

export function formatPlanned(value: string | null): string {
    if (!value) {
        return '';
    }
    const [date, time] = value.split(' ');
    const [y, m, d] = date.split('-').map(Number);
    const wd = WEEKDAY_NAMES[(new Date(y, m - 1, d).getDay() + 6) % 7];
    return `${wd} ${pad(d)}/${pad(m)}${time ? ` · ${time.slice(0, 5)}` : ''}`;
}

export function daysLeftText(days: number | undefined): string {
    if (days === undefined) {
        return '';
    }
    if (days === 0) {
        return 'hôm nay';
    }
    return days > 0 ? `còn ${days} ngày` : `trễ ${-days} ngày`;
}
