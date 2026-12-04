/** URL state of the series screen (light module: the list header imports it without loading the screen). */
export const VIDEO_SERIES_DRAWER_URL_PARAM = 'video_series';

export function isVideoSeriesDrawerOpen(searchParams: URLSearchParams): boolean {
    return searchParams.get(VIDEO_SERIES_DRAWER_URL_PARAM) !== null;
}

/** value: series slug, '1' for the list only, null = closed. */
export function setVideoSeriesDrawer(searchParams: URLSearchParams, value: string | null): URLSearchParams {
    const next = new URLSearchParams(searchParams.toString());
    if (value === null) next.delete(VIDEO_SERIES_DRAWER_URL_PARAM);
    else next.set(VIDEO_SERIES_DRAWER_URL_PARAM, value);
    return next;
}
