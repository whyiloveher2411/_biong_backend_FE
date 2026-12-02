import type {ShortVideoModel3d} from './marketingShortVideoModel3dApi';
import { ajax } from 'hook/useApi';

export type SceneAsset = {
    id: string; kind: 'character' | 'environment' | 'object'; name: string; spec: string;
    /** kind object (01/12/2026): headless measurements + independent review of the saved HTML; library code when reused. */
    object_check?: {at?: string; parts?: number; inner?: string[]; triangles?: number; size?: number[]; states?: string[]; sources?: {title?: string; url?: string}[]};
    object_review?: {reviewer?: string; at?: string; checks?: {id: string; status: string; seen?: string}[]; applied?: {id: string; change: string}[]};
    object_library?: {code: string; used_at?: string};
    spec_hash: string; html_sha256?: string; updated_at?: string; has_html?: boolean; html?: string; preview_html?: string; environment_materials?: {hash: string; status: string; sources?: Record<string, unknown>}; ready?: boolean; module_hash?: string;
    model_snapshot?: ShortVideoModel3d;
    character_design?: CharacterDesignConfig;
    /** Linked recurring series cast member (Dàn nhân vật cố định); stale = the cast has a newer design. */
    series_cast?: {id: string; name: string; design_revision: string; latest_design_revision?: string; latest_name?: string; exists?: boolean; stale?: boolean};
    has_html_backup?: boolean; html_backup_ready?: boolean;
    chat_url?: string;
    generation?: {provider?: 'deepseek'|'claude'; status: 'queued' | 'processing' | 'completed' | 'failed' | 'superseded' | 'cancelled'; job_id?: number; error?: string; continue_clicks?: number; phase?: string; repair_attempt?: number; preview_checked?: boolean};
};
export type SceneAssetBeat = {
    id: string; environment_id: string; additional_environment_ids?: string[]; character_ids: string[]; object_ids?: string[]; continuity: string;
    status?: 'missing' | 'stale' | 'ready'; duration_sec?: number;
    continuity_from?: string; continuity_error?: string; transition?: 'continue' | 'cut'; title_card?: boolean;
    scene_id?: string; story_function?: string; start_state?: string; action?: string; end_state?: string; new_information?: string; camera?: string;
    gags?: SceneAssetGag[];
};
/** Planned punchline: a character reaction/manga FX peaking on verbatim narration words. */
export type SceneAssetGag = {character_id: string; reaction?: string; fx?: string[]; cue: string; hold?: number; sfx?: string};
export type SceneAssetRegistry = {
    schema_version?: string; storyboard_version?: 'causal_3d_v1'; revision?: string; assets?: Record<string, SceneAsset>; beats?: Record<string, SceneAssetBeat>;
    /** Why the video has no object asset (required then for videos from 01/12/2026). */
    object_plan?: string;
};
export type PhotoFaceEye = {x:number; y:number; width:number; height:number; angle:number; placementScale?:number; contour?:{x:number;y:number}[]};
export type PhotoFaceMouth = PhotoFaceEye & {lineLeft:number;lineCenter:number;lineRight:number;teeth:boolean};
export type PhotoFaceConfig = {
    mode?:'full_face'|'features';
    nose?:PhotoFaceEye;
    browLeft?:PhotoFaceEye;
    browRight?:PhotoFaceEye;
    image:{width:number; height:number; pixels:string};
    x:number; y:number; scale:number; rotation:number; width:number; height:number; feather:number;
    blinkInterval:number; blinkDuration:number;
    eyes:{left:PhotoFaceEye; right:PhotoFaceEye};
    mouth?:PhotoFaceMouth;
    sideMargin?:number;
    contour?:{x:number;y:number}[];
    warp?:{x:number;y:number}[];
    /** Landmark fit: Gaussian RBF centres (source UV) and displacement weights, solved in the editor. */
    fitWarp?:{x:number;y:number;wx:number;wy:number}[];
    /** Photo-driven head sculpt: Gaussian RBF centres (head-local metres) and displacements. */
    sculpt?:{x:number;y:number;dx:number;dy:number}[];
};
export type CharacterDesignConfig = {
    photoFace?: PhotoFaceConfig;
    template: 'mai_v1'; selections: Record<string, string>; colors: Record<string, string>; parameters?: Record<string, number>;
};
export type CharacterDesignCatalog = {
    catalog: {id: string; name: string; colors: string[]; accessoryArea?: string; accessoryName?: string; comicGroup?: boolean; items: {id: string; name: string; badge: string; thumbnail?: string; genders?: string[]; parameters?: Record<string,number>}[]}[];
    template_html: string; config: CharacterDesignConfig;
    genders?: Record<string,{label:string;defaults:Record<string,string>}>;
    expected_module_hash: string; expected_spec_hash: string; replacing: boolean;
};
export type SceneAssetResponse = {
    designer?: CharacterDesignCatalog;
    success?: boolean; prompt?: string; queued?: number; asset?: SceneAsset; registry?: SceneAssetRegistry; message?: string | {content?: string};
};
export function sceneAssetsRequest(shortVideoId: number, operation: string, data: Record<string, unknown> = {}): Promise<SceneAssetResponse> {
    return ajax({url: 'plugin/vn4-e-learning/app-mobile/marketing/short-video/scene-assets', method: 'POST', loading: false,
        data: {short_video_id: shortVideoId, operation, ...data}}) as Promise<SceneAssetResponse>;
}
export function sceneAssetsManifest(registry: SceneAssetRegistry): string {
    return JSON.stringify({schema_version: 'threejs_scene_assets_v1',
        ...(registry.storyboard_version ? {storyboard_version: registry.storyboard_version} : {}),
        ...(registry.object_plan ? {object_plan: registry.object_plan} : {}),
        assets: Object.values(registry.assets || {}).map(({id, kind, name, spec}) => ({id, kind, name, spec})),
        beats: Object.values(registry.beats || {}).map(({id, environment_id, additional_environment_ids, character_ids, object_ids, continuity, scene_id, story_function, start_state, action, end_state, new_information, camera, transition, title_card, gags}) => ({id, environment_id, additional_environment_ids, character_ids, ...(object_ids && object_ids.length ? {object_ids} : {}), continuity, scene_id, story_function, start_state, action, end_state, new_information, camera, transition, title_card, gags})),
    }, null, 2);
}
export function sceneAssetMessage(res: SceneAssetResponse): string {
    return typeof res.message === 'string' ? res.message : res.message?.content || 'Không thực hiện được thao tác.';
}
