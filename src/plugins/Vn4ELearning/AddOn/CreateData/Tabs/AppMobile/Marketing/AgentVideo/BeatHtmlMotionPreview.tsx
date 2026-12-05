import React from 'react';
import { Box, Typography } from '@mui/material';
import CodeIcon from '@mui/icons-material/Code';
import {
    ensureImportHtmlDataDuration,
    localizeImportHtmlAssetScripts,
    localizeImportHtmlExternalScripts,
    seekCustomHtmlIframe,
    setModelAudioPlayback,
    useModel3dBeatAssetRevision,
} from './agentVideoCustomHtmlPreview';
import StoryOverlay, { type StoryOverlayData } from './StoryOverlay';

type Props = {
    /** HTML motion của beat (full document). */
    html: string;
    /** Thời điểm playhead (giây, beat-local) — iframe seek theo giá trị này. */
    timeSec: number;
    playing?: boolean;
    onReady?: () => void;
    publicAssets?: { runtimeUrl: string; catalog: Record<string, unknown> };
    /** Window audio của beat (giây). */
    durationSec: number;
    /** ID beat — dùng để đổi `key` của iframe khi chuyển beat (tránh tái dùng
     *  node iframe cũ khiến trình duyệt không reload srcdoc). */
    beatId?: string;
    /** Short video id — cần khi beat dùng model 3D (asset config same-origin). */
    shortVideoId?: number;
    /** Instance nằm TRONG preview toàn video (không tự ẩn khi preview toàn video che khung chỉnh beat). */
    inWholePreview?: boolean;
    /** Vị trí beat trong video: beat lẻ chạy ở origin loopback thứ ba (tiến trình riêng), xem isolatedBeatFrameOrigin. */
    frameSlot?: number;
    /** Lớp chữ xuyên suốt / nhãn POV khi xem MỘT beat (preview toàn video tự vẽ lớp này). */
    storyOverlay?: StoryOverlayData | null;
};

// Preview-only speed flag, injected at the top of <head> so it is set before the beat builds its scene. While the CMS
// plays, scrubs, or the beat builds, THREE.SVHold skips its exact skin-vs-prop clearance pass — about 85 % of a frame in
// hand-held beats (≈1 s per frame in v154), which dropped the picture below 1 fps. Once the playhead rests (pause, end
// of a scrub, or load in the beat editor) the flag is cleared and that frame is drawn again exactly. Render, QC and
// beat-live never set it, so exported frames are unchanged. Pre-mounted whole-preview beats skip the settle on load:
// they share a renderer process with the beat that is playing.
function previewFastFlag(settleOnLoad: boolean): string {
    return `<script>(function () {
    var playing = false, last = null, timer = 0, own = false;
    window.__SV_PREVIEW_FAST = true;
    function settle() {
        clearTimeout(timer);
        timer = setTimeout(function () {
            if (playing) return;
            window.__SV_PREVIEW_FAST = false;
            own = true;
            try { dispatchEvent(new CustomEvent('hf-seek', { detail: last || { time: 0 } })); } finally { own = false; }
        }, 250);
    }
    addEventListener('hf-seek', function (e) {
        if (own) return;
        var prev = last; last = e.detail;
        if (playing) return;
        if (prev && last && prev.time === last.time && window.__SV_PREVIEW_FAST === false) return;
        window.__SV_PREVIEW_FAST = true;
        if (prev) settle();
    }, true);
    addEventListener('hf-model-audio-playback', function (e) {
        var next = !!(e.detail && e.detail.playing);
        if (next === playing) return;
        playing = next;
        if (playing) { clearTimeout(timer); window.__SV_PREVIEW_FAST = true; } else settle();
    }, true);
    ${settleOnLoad ? "addEventListener('load', function () { if (!playing) settle(); });" : ''}
})();</script>`;
}
export function withPreviewFastFlag(html: string, settleOnLoad = true): string {
    const flag = previewFastFlag(settleOnLoad);
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, tag => tag + flag) : flag + html;
}

/**
 * Origin chạy iframe beat ở TIẾN TRÌNH RIÊNG: srcdoc cùng origin chạy trên luồng chính của CMS, dựng một beat
 * Three.js mất vài giây (video 154: 9–14 s) nên kéo timeline sang beat khác làm cả trang đơ. Tên loopback còn lại
 * (localhost ↔ 127.0.0.1) là site khác → Chrome tách tiến trình, mà vẫn là mạng cục bộ nên tải được
 * /three.min.js, /sv-material-packs (iframe sandbox origin "null" bị Local Network Access chặn). Host khác
 * (tunnel…) và môi trường test giữ srcdoc cùng origin như cũ.
 */
// IPv6 loopback ([::1]) is a third site next to localhost / 127.0.0.1: odd beats go there (when the dev server listens on
// it) so the beat that is playing and the next one being built run in different renderer processes, in parallel.
// In one process the pre-mounted beat took ~22 s to build next to a playing beat (4–5 s alone) and playback stalled.
let loopbackV6: boolean | null = null;
function probeLoopbackV6(loc: { protocol: string; hostname: string; port: string }) {
    if (loopbackV6 !== null || process.env.NODE_ENV === 'test' || typeof fetch !== 'function') return;
    if (loc.hostname !== 'localhost' && loc.hostname !== '127.0.0.1') return;
    loopbackV6 = false;
    fetch(`${loc.protocol}//[::1]${loc.port ? `:${loc.port}` : ''}/beat-frame.html`, { mode: 'no-cors', cache: 'no-store' })
        .then(() => { loopbackV6 = true; }, () => { loopbackV6 = false; });
}
if (typeof window !== 'undefined') probeLoopbackV6(window.location);

export function isolatedBeatFrameOrigin(loc: { protocol: string; hostname: string; port: string } = window.location, slot = 0): string | null {
    if (process.env.NODE_ENV === 'test') return null;
    const other = loc.hostname === 'localhost' ? '127.0.0.1' : loc.hostname === '127.0.0.1' ? 'localhost' : null;
    if (!other) return null;
    const host = slot % 2 === 1 && loopbackV6 ? '[::1]' : other;
    return `${loc.protocol}//${host}${loc.port ? `:${loc.port}` : ''}`;
}

/**
 * Preview toàn video đang che khung chỉnh beat của video nào. Mọi iframe beat dùng chung MỘT tiến trình (origin
 * loopback còn lại), nên khi preview toàn video phát, iframe của khung chỉnh beat bên dưới (bị che, nhưng vẫn đổi
 * beat theo đầu phát) làm mỗi beat phải dựng hai lần → phát bị khựng ở mỗi lần đổi beat. Khung chỉnh beat bỏ iframe
 * trong lúc bị che.
 */
const wholePreviewCovering = new Set<number>();
const WHOLE_PREVIEW_EVENT = 'sv-whole-preview-visible';
export function setWholePreviewCovering(videoId: number, covering: boolean): void {
    if (covering) wholePreviewCovering.add(videoId); else wholePreviewCovering.delete(videoId);
    document.dispatchEvent(new CustomEvent(WHOLE_PREVIEW_EVENT, { detail: { videoId, covering } }));
}
function useWholePreviewCovering(videoId: number, enabled: boolean): boolean {
    const [covering, setCovering] = React.useState(() => enabled && wholePreviewCovering.has(videoId));
    React.useEffect(() => {
        if (!enabled) { setCovering(false); return undefined; }
        setCovering(wholePreviewCovering.has(videoId));
        const on = (event: Event) => {
            const d = (event as CustomEvent).detail;
            if (d?.videoId === videoId) setCovering(Boolean(d.covering));
        };
        document.addEventListener(WHOLE_PREVIEW_EVENT, on);
        return () => document.removeEventListener(WHOLE_PREVIEW_EVENT, on);
    }, [videoId, enabled]);
    return covering;
}

/** Hash ngắn cho chuỗi — dùng làm phần `key` của iframe (tránh key khổng lồ). */
function quickHash(input: string): string {
    let hash = 5381;
    for (let i = 0; i < input.length; i += 1) {
        hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
    }
    return (hash >>> 0).toString(36);
}

/** Đoán kích thước canvas beat HTML được thiết kế (khớp runner render). */
export function detectAuthoredSize(html: string): { w: number; h: number } | null {
    const dw = html.match(/data-width=["']?(\d+)/i);
    const dh = html.match(/data-height=["']?(\d+)/i);
    if (dw && dh) {
        const w = Number(dw[1]);
        const h = Number(dh[1]);
        if (w > 0 && h > 0) {
            return { w, h };
        }
    }
    const stage = html.match(/#stage\s*\{([^}]*)\}/i);
    if (stage) {
        const w = stage[1].match(/width\s*:\s*(\d+)px/i);
        const h = stage[1].match(/height\s*:\s*(\d+)px/i);
        if (w && h) {
            return { w: Number(w[1]), h: Number(h[1]) };
        }
    }
    const da = html.match(/data-aspect=["']?(\d+)\s*:\s*(\d+)/i);
    if (da) {
        const a = Number(da[1]);
        const b = Number(da[2]);
        if (a > 0 && b > 0) {
            const base = 1080;
            return a >= b
                ? { w: Math.round((base * a) / b), h: base }
                : { w: base, h: Math.round((base * b) / a) };
        }
    }
    // Legacy fixed-size Three.js beats may declare only renderer.setSize(...).
    const fixed = html.match(/\b\w+\.setSize\(\s*(\d+)\s*,\s*(\d+)\s*\)/);
    if (fixed && Number(fixed[1]) > 0 && Number(fixed[2]) > 0) {
        return { w: Number(fixed[1]), h: Number(fixed[2]) };
    }
    return null;
}

/**
 * Preview HTML motion 1 beat: render srcDoc trong iframe, seek theo playhead
 * (`timeSec`). Đặt TRONG khung geometry của editor nên zoom/pan + kéo timeline
 * (playhead) đều áp dụng lên preview.
 */
export default function BeatHtmlMotionPreview({ html, timeSec, durationSec, beatId, shortVideoId = 0, playing=false, onReady, publicAssets, inWholePreview = false, frameSlot = 0, storyOverlay }: Props) {
    const coveredByWholePreview = useWholePreviewCovering(shortVideoId, !inWholePreview && !publicAssets && shortVideoId > 0);
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const iframeRef = React.useRef<HTMLIFrameElement | null>(null);
    const latestTimeRef = React.useRef(0);
    const playingRef = React.useRef(playing); playingRef.current=playing;
    const readyObserverRef = React.useRef<MutationObserver|null>(null);
    React.useEffect(()=>()=>readyObserverRef.current?.disconnect(),[]);
    const [size, setSize] = React.useState({ w: 0, h: 0 });

    const duration = Math.max(0.2, Number(durationSec) || 0.2);
    const assetRevision = useModel3dBeatAssetRevision(shortVideoId, beatId || '');
    // Chosen once per mount: a later IPv6 probe result must not move a built beat to another origin (rebuild).
    const [isolatedOrigin] = React.useState(() => (publicAssets ? null : isolatedBeatFrameOrigin(window.location, frameSlot)));
    // Bridged = the iframe document is not reachable from here: seek / playback / ready go by postMessage.
    const bridged = Boolean(publicAssets) || Boolean(isolatedOrigin);
    const srcDoc = React.useMemo(() => {
        const raw = String(html || '');
        // Beat dùng asset library → dùng bundle Three.js r186 cùng bộ render,
        // và đổi 2 thẻ assets/ tương đối sang URL same-origin có token.
        const localized = localizeImportHtmlExternalScripts(raw);
        const withAssets = localizeImportHtmlAssetScripts(localized, { shortVideoId, beatId, revision: assetRevision, publicAssets });
        const normalized = withPreviewFastFlag(ensureImportHtmlDataDuration(withAssets, duration), !inWholePreview);
        if (!bridged) return normalized;
        // Seeks are coalesced: the parent posts one per animation frame while playing, and a Three.js beat in its
        // own process renders slower than that. Dispatching every queued message built a backlog (picture lagging
        // the audio and still moving long after pause); draining the queue and rendering only the newest time
        // per frame keeps the picture on the clock.
        const bridge = `<script>
            (function () {
                var pendingSeek = null, scheduled = false;
                function flushSeek() {
                    scheduled = false;
                    if (pendingSeek === null) return;
                    var detail = pendingSeek; pendingSeek = null;
                    dispatchEvent(new CustomEvent('hf-seek', { detail: detail }));
                }
                addEventListener('message', function(event) {
                    if (event.source !== parent) return;
                    var data = event.data || {};
                    if (data.type === 'hf-seek') {
                        pendingSeek = data.detail;
                        // rAF, with a timer fallback: a hidden (pre-mounted) frame may get no animation frames.
                        if (!scheduled) { scheduled = true; requestAnimationFrame(flushSeek); setTimeout(flushSeek, 100); }
                    } else if (data.type === 'hf-model-audio-playback') {
                        flushSeek();
                        dispatchEvent(new CustomEvent(data.type, { detail: data.detail }));
                    }
                });
            })();
            addEventListener('load', async function() {
                var root = document.documentElement;
                if (${/\bAssets\.start\s*\(/.test(withAssets)}
                    && root.getAttribute('data-hf-ready') !== '1') {
                    await new Promise(function(resolve) {
                        var observer = new MutationObserver(function() {
                            if (root.getAttribute('data-hf-ready') === '1') {
                                observer.disconnect();
                                resolve();
                            }
                        });
                        observer.observe(root, { attributes: true, attributeFilter: ['data-hf-ready'] });
                    });
                }
                if (document.fonts) await document.fonts.ready;
                parent.postMessage({ type: 'public-beat-ready' }, '*');
            });
        </script>`;
        return /<\/body>/i.test(normalized)
            ? normalized.replace(/<\/body>/i, tag => bridge + tag)
            : normalized + bridge;

    }, [html, duration, shortVideoId, beatId, assetRevision, publicAssets, bridged, inWholePreview]);
    const authored = React.useMemo(() => detectAuthoredSize(String(html || '')), [html]);

    // Đổi beat / đổi nội dung HTML → đổi key để React tạo iframe MỚI (buộc reload
    // srcDoc). Không có key, trình duyệt có thể giữ document cũ → preview dính beat trước.
    // useMemo: srcDoc có thể vài chục MB (PBR pack inline) — hash mỗi render (mỗi frame
    // playhead) tốn ~25ms/beat và làm preview giật.
    const srcDocHash = React.useMemo(() => quickHash(srcDoc), [srcDoc]);
    const iframeKey = `${beatId || 'beat'}:${assetRevision}:${srcDocHash}`;

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return undefined;
        }
        const update = () => setSize({ w: container.clientWidth, h: container.clientHeight });
        update();
        const observer = new ResizeObserver(update);
        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    const seek = React.useCallback((time: number) => {
        const clamped = Math.max(0, Math.min(duration, Number(time) || 0));
        latestTimeRef.current = clamped;
        if (bridged) {
            iframeRef.current?.contentWindow?.postMessage({ type: 'hf-seek', detail: { time: clamped } }, '*');
        } else {
            seekCustomHtmlIframe(iframeRef.current, clamped);
        }
    }, [duration, bridged]);

    React.useEffect(() => {
        seek(timeSec);
    }, [timeSec, seek, srcDoc]);

    const setPlayback = React.useCallback((value: boolean) => {
        if (bridged) {
            iframeRef.current?.contentWindow?.postMessage({ type: 'hf-model-audio-playback', detail: { playing: value } }, '*');
        } else {
            setModelAudioPlayback(iframeRef.current, value);
        }
    }, [bridged]);
    React.useEffect(() => {
        setPlayback(playing);
        return () => setPlayback(false);
    }, [playing, srcDoc, setPlayback]);
    const onReadyRef = React.useRef(onReady);
    onReadyRef.current = onReady;
    const srcDocRef = React.useRef(srcDoc); srcDocRef.current = srcDoc;
    React.useEffect(() => {
        if (!bridged) return;
        const ready = (event: MessageEvent) => {
            if (event.source !== iframeRef.current?.contentWindow) return;
            // Isolated host page (public/beat-frame.html) is up: hand it this beat's document.
            if (isolatedOrigin && event.origin === isolatedOrigin && event.data?.type === 'sv-beat-frame-ready') {
                iframeRef.current?.contentWindow?.postMessage({ type: 'sv-beat-html', html: srcDocRef.current }, isolatedOrigin);
                return;
            }
            if (isolatedOrigin && event.origin === isolatedOrigin && event.data?.type === 'sv-beat-error') {
                // eslint-disable-next-line no-console
                console.error(`[beat ${beatId || '?'}] ${event.data.message}${event.data.source ? ` (${event.data.source}:${event.data.line})` : ''}`);
                return;
            }
            if (event.data?.type === 'public-beat-ready') {
                setPlayback(playingRef.current);
                seek(latestTimeRef.current);
                onReadyRef.current?.();
            }
        };
        window.addEventListener('message', ready);
        return () => window.removeEventListener('message', ready);
    }, [bridged, isolatedOrigin, seek, setPlayback, beatId]);

    const fitScale = authored && size.w > 0 && size.h > 0
        ? Math.min(size.w / authored.w, size.h / authored.h)
        : 1;

    if (!String(html || '').trim()) {
        return (
            <Box
                sx={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.75,
                    color: 'common.white',
                }}
            >
                <CodeIcon sx={{ fontSize: 32, opacity: 0.85 }} />
                <Typography variant="caption">Chưa có HTML motion</Typography>
            </Box>
        );
    }

    return (
        <Box
            ref={containerRef}
            sx={{
                position: 'absolute',
                inset: 0,
                overflow: 'hidden',
                bgcolor: 'common.black',
                pointerEvents: 'none',
            }}
        >
            {coveredByWholePreview ? null : <Box
                component="iframe"
                key={iframeKey}
                ref={iframeRef}
                title="HTML motion beat"
                src={isolatedOrigin ? `${isolatedOrigin}/beat-frame.html` : undefined}
                srcDoc={isolatedOrigin ? undefined : srcDoc}
                sandbox={publicAssets ? "allow-scripts" : undefined}
                allow={bridged ? "autoplay *" : undefined}
                scrolling="no"
                onLoad={() => {
                    if (bridged) return;
                    setModelAudioPlayback(iframeRef.current,playing); seek(latestTimeRef.current);
                    const iframe=iframeRef.current, doc=iframe?.contentDocument;
                    if(!doc)return;
                    // iframe load includes scripts; Assets.start completes asynchronously after GLB loading.
                    const models=/\bAssets\.start\s*\(/.test(srcDoc) ? new Promise<void>(resolve=>{
                        if(doc.documentElement.getAttribute('data-hf-ready')==='1'){resolve();return;}
                        readyObserverRef.current?.disconnect();
                        const observer=new MutationObserver(()=>{if(doc.documentElement.getAttribute('data-hf-ready')==='1'){observer.disconnect();resolve();}});
                        readyObserverRef.current=observer;
                        observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-hf-ready']});
                        iframe?.addEventListener('load',()=>observer.disconnect(),{once:true});
                    }):Promise.resolve();
                    const images=Array.from(doc.images).map(image=>image.complete?Promise.resolve():new Promise<void>(resolve=>{image.addEventListener('load',()=>resolve(),{once:true});}));
                    void Promise.all([models,doc.fonts?.ready,...images]).then(()=>{if(iframeRef.current===iframe){setModelAudioPlayback(iframe,playingRef.current);seek(latestTimeRef.current);onReady?.();}});
                }}
                sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    width: authored ? authored.w : '100%',
                    height: authored ? authored.h : '100%',
                    transform: authored
                        ? `translate(-50%, -50%) scale(${fitScale})`
                        : 'translate(-50%, -50%)',
                    transformOrigin: 'center center',
                    border: 0,
                    bgcolor: 'common.black',
                    pointerEvents: 'none',
                }}
            />}
            {storyOverlay && !coveredByWholePreview ? <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: authored ? authored.w * fitScale : '100%', height: authored ? authored.h * fitScale : '100%', pointerEvents: 'none' }}>
                <StoryOverlay data={storyOverlay} sections={[{ id: beatId || 'beat_1', startSec: 0, endSec: durationSec } as never]} time={Math.min(timeSec, Math.max(0, durationSec - 0.01))} />
            </Box> : null}
        </Box>
    );
}
