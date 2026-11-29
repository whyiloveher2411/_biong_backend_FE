import { ajax } from 'hook/useApi';

/** Sổ nhân vật chung: mọi nhân vật theo mã, cách dựng là chi tiết bên trong (THREE / SVPeople.create). */
export type BookCharacter = {code: string; name: string; role: 'main' | 'extra'; role_label: string; method: 'designer' | 'photo'; method_label: string;
    store: 'series' | 'supporting' | 'photo' | 'video'; group: string; group_name: string; gender: '' | 'male' | 'female'; note: string;
    tags: string[]; custom_tags: string[]; status: string; capabilities: {face: boolean; speaking: boolean; fingers: boolean; hold: boolean; character_style: boolean};
    call: string; thumb?: string};
type Res = {success: boolean; message?: string | {content?: string}; characters?: BookCharacter[]; character?: BookCharacter};

const URL = 'plugin/vn4-e-learning/app-mobile/marketing/short-video/characters';
export const charactersMessage = (res: Res) => (typeof res.message === 'string' ? res.message : res.message?.content || 'Không thực hiện được thao tác.');
export function charactersRequest(operation: string, data: Record<string, unknown> = {}): Promise<Res> {
    return ajax({url: URL, method: 'POST', loading: false, data: {operation, ...data}}) as Promise<Res>;
}

/** Khớp ô tìm kiếm chung: mọi từ phải có trong mã/tên/ghi chú/nhóm/tag. */
export function characterMatches(c: BookCharacter, query: string): boolean {
    const words = query.trim().toLowerCase().split(/[\s,;]+/).filter(Boolean);
    if (!words.length) return true;
    const hay = `${c.code} ${c.name} ${c.note} ${c.group_name} ${c.tags.join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
}
