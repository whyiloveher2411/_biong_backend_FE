/**
 * URL state of the publish calendar (light module: the list header imports it without loading the calendar).
 * - VIDEO_PLAN_PAGE_PATH: the full page (plugins/Vn4ELearning/VideoPlan, route /plugin/:plugin/:tab).
 * - VIDEO_PLAN_DRAWER_URL_PARAM=1: the calendar drawer is open on the short video list (survives a refresh).
 * The agent video opened from the calendar uses the shared short_video_agent_id / short_video_agent_tab params
 * (helpers/shortVideoAgentVideoDrawerUrl.ts), the same ones the list uses for its own rows.
 */
export const VIDEO_PLAN_PAGE_PATH = '/plugin/vn4-e-learning/video-plan';
export const VIDEO_PLAN_DRAWER_URL_PARAM = 'video_plan';

export function isVideoPlanDrawerOpen(searchParams: URLSearchParams): boolean {
    return searchParams.get(VIDEO_PLAN_DRAWER_URL_PARAM) === '1';
}

export function setVideoPlanDrawerOpen(searchParams: URLSearchParams, open: boolean): URLSearchParams {
    const next = new URLSearchParams(searchParams.toString());
    if (open) next.set(VIDEO_PLAN_DRAWER_URL_PARAM, '1');
    else next.delete(VIDEO_PLAN_DRAWER_URL_PARAM);
    return next;
}
