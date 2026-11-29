import { ajax } from 'hook/useApi';
import { getAdminApiPrefix } from 'helpers/apiHost';
import { getLanguage } from 'helpers/i18n';
import { convertToURL } from 'helpers/url';
import { getAccessToken } from 'store/user/user.reducers';
import {GUARD, STAGE, page} from './visualLibraryStage';

/** Nhân vật dựng tự động từ ảnh 4–5 góc (THREE.SVMeshCast). */
export type MeshCastStatus = {state?: 'running' | 'failed' | 'done'; step?: string; step_index?: number; steps?: number; error?: string | null;
    started_at?: string; finished_at?: string; updated_at?: string; name?: string};
export type MeshCastCharacter = {code: string; name: string; note?: string; height_m?: number; archived?: boolean; building?: boolean; views?: string[];
    vertices?: number; triangles?: number; pack_bytes?: number; warnings?: string[]; uncolored_share?: number; created_at?: string; updated_at?: string;
    status?: MeshCastStatus; thumb?: string; source?: 'model'; model?: string; textured?: boolean};
type Res = {success: boolean; message?: string | {content?: string}; characters?: MeshCastCharacter[]; status?: MeshCastStatus; item?: MeshCastCharacter | null;
    log_tail?: string; pack?: string; views?: Record<string, string>};

const URL = 'plugin/vn4-e-learning/app-mobile/marketing/short-video/mesh-cast';
export const meshCastMessage = (res: Res) => (typeof res.message === 'string' ? res.message : res.message?.content || 'Không thực hiện được thao tác.');
export function meshCastRequest(operation: string, data: Record<string, unknown> = {}): Promise<Res> {
    return ajax({url: URL, method: 'POST', loading: false, data: {operation, ...data}}) as Promise<Res>;
}

/** Tạo nhân vật: một bảng nhiều góc (sheet) hoặc từng ảnh front/back/left/right. Server dựng ở nền, trả status. */
export async function meshCastCreate(fields: {code: string; name: string; height?: number; order?: string; replace?: boolean}, files: Partial<Record<'sheet' | 'front' | 'back' | 'left' | 'right' | 'model', File>>): Promise<Res> {
    const form = new FormData();
    form.append('operation', 'create');
    Object.entries(fields).forEach(([k, v]) => { if (v !== undefined && v !== '') form.append(k, String(v)); });
    Object.entries(files).forEach(([k, f]) => { if (f) form.append(k, f); });
    form.append('__l', window.btoa(`${getLanguage().code}#${Date.now()}`));
    const headers: Record<string, string> = {Accept: 'application/json'};
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(convertToURL(getAdminApiPrefix(), URL), {method: 'POST', headers, body: form});
    return (await response.json()) as Res;
}

export const MESH_CAST_STEPS: Record<string, string> = {
    views: 'Tách nền + chuẩn hoá ảnh các góc',
    shape: 'Dựng khối 3D từ ảnh (Hunyuan3D-2mv, chạy trên máy)',
    rig: 'Tô màu từ ảnh, dò khớp, gắn xương + trọng số da (Blender)',
    model: 'Nhập model, nhận khung xương + màu/texture (Blender)',
    pack: 'Đóng gói cho beat',
};

/** Mã gợi ý từ tên ("Shipper Lan" → nva_shipper_lan). */
export function meshCastCodeFrom(name: string): string {
    const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    return base ? `nva_${base}` : '';
}

export function meshCastUsage(code: string): string {
    return `// một lần trong init (mọi nhân vật gọi cùng một cách, mã là chuỗi cố định, CMS tự nạp):\nconst p = SVPeople.create('${code}', THREE, {});\nscene.add(p.root);\n// mỗi frame: động tác Mixamo trong kho\nSVMocap.timeline(p, [{clip: 'mx_idle', at: 0}, {clip: 'mx_walk', at: 2, fade: 0.4}], t, {});\np.root.position.set(x, 0, z); p.root.rotation.y = heading;\n\n// Visual của beat: CAST: ${code}`;
}

/** Xem trước sống: kéo để xoay, phát một clip SVMocap (hoặc tư thế nghỉ khi clip rỗng); xem xương bằng skeleton=true. */
export function meshCastPreviewDocument(runtime: string, mocapRuntime: string, packJs: string, code: string, clipJson: string, opts: {skeleton: boolean; rest: boolean}): string {
    return page([GUARD, runtime, mocapRuntime, packJs, STAGE, `
(function () {
  var S = svStage(window.innerWidth || 852, window.innerHeight || 420, true), T = S.T, o = ${JSON.stringify(opts)};
  var clip = ${clipJson ? clipJson.replace(/</g, '\\u003c') : 'null'}; if (clip) SVMocap.add(clip);
  var a = T.SVMeshCast.create(${JSON.stringify(code)}, {});
  if (clip && !o.rest) SVMocap.apply(a, clip.id, 0, {}); S.scene.add(a.root); S.view(a.root);
  var helper = null; if (o.skeleton) { helper = new T.SkeletonHelper(a.root); helper.material.depthTest = false; S.scene.add(helper); a.mesh.material.transparent = true; a.mesh.material.opacity = 0.55; }
  var d = clip ? SVMocap.duration(clip.id) : 1, cycle = clip && clip.loop ? 1e9 : d + 0.8, start = performance.now(), last = start;
  (function frame(now) {
    var t = (now - start) / 1000, u = t % cycle;
    if (clip && !o.rest) SVMocap.apply(a, clip.id, clip.loop ? t : Math.min(u, d), {}); else a.update(t, {});
    S.render((now - last) / 1000); last = now; requestAnimationFrame(frame);
  })(start);
})();`], '#E9EDF2');
}
