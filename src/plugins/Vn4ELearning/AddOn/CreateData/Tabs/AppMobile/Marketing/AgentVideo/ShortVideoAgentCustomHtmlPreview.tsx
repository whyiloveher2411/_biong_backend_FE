import {useVoiceMedia,voicePreviewUrl} from 'helpers/timelineVoice';
import React from 'react';
import { Box, Typography } from '@mui/material';
import { resolveActiveBeatSection, type BeatMap } from './agentVideoBeatMap';
import { createHtmlBeatMediaProxy, type HtmlBeatMediaProxy } from './agentVideoHtmlBeatMediaProxy';
import {
    computeContainScale,
    getClipStageDimensions,
    type ClipAspect,
} from './agentVideoHtmlBeatPreviewScale';
import {
    localizeImportHtmlAssetScripts,
    localizeImportHtmlExternalScripts,
    seekCustomHtmlIframe,
    setModelAudioPlayback,
    useModel3dBeatAssetRevision,
} from './agentVideoCustomHtmlPreview';
import StoryOverlay, { type StoryOverlayData } from './StoryOverlay';
import ShortVideoAgentAvatarPipOverlay from './ShortVideoAgentAvatarPipOverlay';
import type { AvatarPipAnchor } from './agentVideoApi';
import type { BeatImageEntry } from './agentVideoBeatMap';

type Props = {
    beatMap: BeatMap | null;
    beatHtml: Record<string, { html?: string; updated_at?: string }>;
    beatImage?: Record<string, BeatImageEntry>;
    isWhiteboardMode?: boolean;
    audioUrl: string;
    audioDurationSec: number | null;
    videoRef: React.Ref<HTMLVideoElement>;
    showAvatarPip?: boolean;
    avatarMasterUrl?: string;
    avatarAnchor?: AvatarPipAnchor | string;
    showKaraoke?: boolean;
    clipAspect?: ClipAspect;
    /** Short video id — cần khi beat dùng model 3D (asset config same-origin). */
    shortVideoId?: number;
    storyOverlay?: StoryOverlayData | null;
};

const EMPTY_HTML = '<html><body style="margin:0;background:#111;color:#666;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif">Chưa có HTML beat</body></html>';

export default function ShortVideoAgentCustomHtmlPreview({
    beatMap,
    beatHtml,
    beatImage = {},
    isWhiteboardMode = false,
    audioUrl,
    audioDurationSec,
    videoRef,
    showAvatarPip = false,
    avatarMasterUrl = '',
    avatarAnchor = 'bottom_right',
    showKaraoke = true,
    clipAspect = '9:16',
    shortVideoId = 0,
    storyOverlay,
}: Props) {
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const iframeRef = React.useRef<HTMLIFrameElement | null>(null);
    const audioRef = React.useRef<HTMLAudioElement | null>(null);
    useVoiceMedia(audioRef,shortVideoId);
    const beatMapRef = React.useRef(beatMap);
    const audioDurationSecRef = React.useRef(audioDurationSec);
    const [localTimeSec, setLocalTimeSec] = React.useState(0);
    const [containerWidth, setContainerWidth] = React.useState(0);
    const [containerHeight, setContainerHeight] = React.useState(0);

    beatMapRef.current = beatMap;
    audioDurationSecRef.current = audioDurationSec;

    const mediaProxyRef = React.useRef<HtmlBeatMediaProxy | null>(null);
    if (!mediaProxyRef.current) {
        mediaProxyRef.current = createHtmlBeatMediaProxy({
            getAudio: () => audioRef.current,
            getIframe: () => iframeRef.current,
            getBeatMap: () => beatMapRef.current,
            getFallbackDuration: () => audioDurationSecRef.current ?? 0,
        });
    }

    const activeBeat = React.useMemo(
        () => resolveActiveBeatSection(beatMap, localTimeSec),
        [beatMap, localTimeSec],
    );

    const activeHtml = activeBeat ? (beatHtml[activeBeat.id]?.html || '') : '';
    const assetRevision = useModel3dBeatAssetRevision(shortVideoId, activeBeat?.id || '');
    const activeHtmlLocalized = React.useMemo(() => {
        // Beat dùng asset library → giữ three/loader CDN (khớp runtime) + rewrite 2 thẻ assets/ tương đối.
        const useAssetLibrary = activeHtml.includes('assets/assets-runtime.js');
        const localized = useAssetLibrary ? activeHtml : localizeImportHtmlExternalScripts(activeHtml);
        return localizeImportHtmlAssetScripts(localized, {
            shortVideoId,
            beatId: activeBeat?.id || '',
            revision: assetRevision,
        });
    }, [activeHtml, shortVideoId, activeBeat?.id, assetRevision]);
    const activeImageUrl = activeBeat ? (beatImage[activeBeat.id]?.image_url || '') : '';
    const activeHtmlRevision = activeBeat
        ? `${activeBeat.id}:${beatHtml[activeBeat.id]?.updated_at || ''}:${activeHtml.length}`
        : 'empty';
    const activeImageRevision = activeBeat
        ? `${activeBeat.id}:${beatImage[activeBeat.id]?.updated_at || ''}:${activeImageUrl.length}`
        : 'empty';

    React.useImperativeHandle(videoRef, () => mediaProxyRef.current as HtmlBeatMediaProxy, []);

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return undefined;
        }

        const updateSize = () => {
            setContainerWidth(container.clientWidth);
            setContainerHeight(container.clientHeight);
        };

        updateSize();
        const observer = new ResizeObserver(updateSize);
        observer.observe(container);
        return () => {
            observer.disconnect();
        };
    }, []);

    const stage = getClipStageDimensions(clipAspect);
    const containScale = computeContainScale(
        containerWidth || 360,
        containerHeight > 0 ? containerHeight : undefined,
        clipAspect,
    );

    React.useEffect(() => {
        const audio = audioRef.current;
        const proxy = mediaProxyRef.current;
        if (!audio || !proxy) {
            return undefined;
        }

        proxy.bindAudio(audio);

        const syncSeek = () => {
            setModelAudioPlayback(iframeRef.current,!audio.paused);
            const globalT = audio.currentTime;
            setLocalTimeSec(globalT);
            const beat = resolveActiveBeatSection(beatMapRef.current, globalT);
            const localT = beat ? Math.max(0, globalT - beat.startSec) : globalT;
            seekCustomHtmlIframe(iframeRef.current, localT);
        };

        audio.addEventListener('timeupdate', syncSeek);
        audio.addEventListener('play', syncSeek);
        audio.addEventListener('pause',syncSeek);
        audio.addEventListener('seeked', syncSeek);

        return () => {
            audio.removeEventListener('timeupdate', syncSeek);
            audio.removeEventListener('play', syncSeek);
            audio.removeEventListener('pause',syncSeek);
            audio.removeEventListener('seeked', syncSeek);
            proxy.unbindAudio();
        };
    }, [audioUrl]);

    React.useEffect(() => {
        if (isWhiteboardMode) {
            return;
        }
        const beat = resolveActiveBeatSection(beatMap, localTimeSec);
        const localT = beat ? Math.max(0, localTimeSec - beat.startSec) : 0;
        seekCustomHtmlIframe(iframeRef.current, localT);
    }, [activeHtml, beatMap, isWhiteboardMode, localTimeSec]);

    const imagePreview = isWhiteboardMode ? (
        <Box
            key={activeImageRevision}
            sx={{
                width: stage.width,
                height: stage.height,
                position: 'relative',
                bgcolor: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            {activeImageUrl ? (
                <Box
                    component="img"
                    src={activeImageUrl}
                    alt={`Preview ${activeBeat?.id || 'beat'}`}
                    sx={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        display: 'block',
                    }}
                />
            ) : (
                <Typography variant="body2" color="text.secondary">
                    Chưa có ảnh beat
                </Typography>
            )}
            <ShortVideoAgentAvatarPipOverlay
                show={Boolean(showAvatarPip)}
                masterUrl={avatarMasterUrl}
                anchor={avatarAnchor}
                showKaraoke={showKaraoke}
                stageMode
            />
        </Box>
    ) : (
        <Box
            component="iframe"
            key={`${activeHtmlRevision}:${assetRevision}`}
            ref={iframeRef}
            title="HTML beat preview"
            sandbox="allow-scripts allow-same-origin"
            srcDoc={activeHtmlLocalized || EMPTY_HTML}
            sx={{
                width: stage.width,
                height: stage.height,
                border: 0,
                display: 'block',
            }}
        />
    );

    return (
        <Box
            ref={containerRef}
            sx={{
                width: '100%',
                height: '100%',
                borderRadius: 2,
                overflow: 'hidden',
                boxShadow: 3,
                position: 'relative',
            }}
        >
            <Box
                sx={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                }}
            >
                <Box
                    sx={{
                        width: stage.width * containScale,
                        height: stage.height * containScale,
                        position: 'relative',
                        flexShrink: 0,
                    }}
                >
                        <Box
                            sx={{
                                width: stage.width,
                                height: stage.height,
                                transform: `scale(${containScale})`,
                                transformOrigin: 'top left',
                                position: 'absolute',
                                top: 0,
                                left: 0,
                            }}
                        >
                            {imagePreview}
                        </Box>
                        {storyOverlay && activeBeat ? <StoryOverlay data={storyOverlay} sections={beatMap?.sections || []} time={localTimeSec}/> : null}
                </Box>
            </Box>
            <Box
                component="audio"
                ref={audioRef}
                crossOrigin="anonymous" src={voicePreviewUrl(audioUrl,shortVideoId)}
                preload="auto"
                sx={{ display: 'none' }}
            />
        </Box>
    );
}
