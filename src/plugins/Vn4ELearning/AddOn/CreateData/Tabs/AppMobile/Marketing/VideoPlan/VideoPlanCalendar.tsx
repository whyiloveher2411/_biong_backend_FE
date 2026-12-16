import React from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    LinearProgress,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
    alpha,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import RefreshIcon from '@mui/icons-material/Refresh';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import ParkIcon from '@mui/icons-material/Park';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import LiveTvOutlinedIcon from '@mui/icons-material/LiveTvOutlined';
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ShortVideoAgentAudioDrawer from 'components/atoms/PostType/ShortVideoAgentAudioDrawer';
import { useSearchParams } from 'react-router-dom';
import {
    clearShortVideoAgentSearchParams,
    openShortVideoAgentInSearchParams,
    parseShortVideoAgentIdFromSearch,
    parseShortVideoAgentTabFromSearch,
} from 'helpers/shortVideoAgentVideoDrawerUrl';
import VideoSeriesLink from '../VideoSeries/VideoSeriesLink';
import VideoLibraryOutlinedIcon from '@mui/icons-material/VideoLibraryOutlined';
import { isVideoSeriesDrawerOpen, setVideoSeriesDrawer } from '../VideoSeries/videoSeriesUrl';
import StorageCleanupButton from '../StorageCleanupButton';
import {
    FORMAT_NAMES,
    HEALTH,
    WEEKDAY_NAMES,
    daysLeftText,
    fetchPlanCalendar,
    formatPlanned,
    monthGrid,
    refreshPlanItem,
    removePlanItem,
    savePlanSettings,
    setPlanDate,
    ymd,
    type PlanBatch,
    type PlanCalendar,
    type PlanDetail,
    type PlanItem,
    type PlanSettings,
    type UnscheduledVideo,
} from './videoPlanApi';

const STALE_MS = 15 * 60 * 1000;

/** Opens the agent video workspace (settings + quick preview) of a video straight from the calendar. */
const OpenAgentContext = React.createContext<(videoId: number) => void>(() => undefined);

function OpenAgentButton({ videoId, variant = 'icon' }: { videoId: number; variant?: 'icon' | 'button' }) {
    const open = React.useContext(OpenAgentContext);
    const onClick = (e: React.MouseEvent) => { e.stopPropagation(); open(videoId); };
    if (variant === 'button') {
        return (
            <Button size="small" variant="outlined" startIcon={<OpenInNewIcon fontSize="small" />} onClick={onClick} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                Mở agent video
            </Button>
        );
    }
    return (
        <Tooltip title="Mở agent video (cấu hình + preview)">
            <IconButton size="small" onClick={onClick} onMouseDown={(e) => e.stopPropagation()} draggable={false}
                sx={{ p: 0.25, ml: 'auto', color: 'text.secondary', bgcolor: 'rgba(255,255,255,0.7)', '&:hover': { bgcolor: '#fff', color: 'primary.main' } }}>
                <OpenInNewIcon sx={{ fontSize: 14 }} />
            </IconButton>
        </Tooltip>
    );
}
const MONTH_NAMES = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

function healthOf(item: PlanItem) {
    return HEALTH[item.health?.key ?? 'not_started'];
}

// Two states that must stand out, each with its own look: published = calm solid green; ready to publish (uploaded, not
// published yet, even when late) = solid purple with a pulsing glow.
type Highlight = 'published' | 'ready';
const HIGHLIGHT: Record<Highlight, { label: string; color: string; bg: string; Icon: typeof WhatshotIcon }> = {
    published: { label: 'Đã đăng', color: HEALTH.published.color, bg: '#c8e6c9', Icon: CheckCircleIcon },
    ready: { label: 'Sẵn sàng', color: '#8e24aa', bg: '#f3d9fa', Icon: RocketLaunchIcon },
};

function highlightOf(item: PlanItem): Highlight | null {
    const key = item.health?.key;
    if (key === 'published' || item.progress?.published) {
        return 'published';
    }
    return key === 'ready' || item.progress?.uploaded ? 'ready' : null;
}

const READY_PULSE = {
    '@keyframes vpReadyPulse': { '0%, 100%': { boxShadow: '0 0 0 0 rgba(142,36,170,0.55)' }, '50%': { boxShadow: '0 0 0 4px rgba(142,36,170,0.15)' } },
    animation: 'vpReadyPulse 1.6s ease-in-out infinite',
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', boxShadow: '0 0 0 3px rgba(142,36,170,0.35)' },
};

function HighlightRibbon({ kind }: { kind: Highlight }) {
    const x = HIGHLIGHT[kind];
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 0.25, bgcolor: x.color, color: '#fff', fontSize: 10.5, fontWeight: 800, lineHeight: '15px', whiteSpace: 'nowrap' }}>
            <x.Icon sx={{ fontSize: 12 }} />{x.label}
        </Box>
    );
}

// Topic kind (trend vs evergreen) and video format each get their own mark, separate from the health colour (left border + fill).
const KIND_STYLE: Record<string, { label: string; color: string; bg: string; Icon: typeof WhatshotIcon }> = {
    trend: { label: 'Trend', color: '#d84315', bg: 'rgba(216,67,21,0.12)', Icon: WhatshotIcon },
    evergreen: { label: 'Evergreen', color: '#2e7d32', bg: 'rgba(46,125,50,0.14)', Icon: ParkIcon },
};
const FORMAT_STYLE: Record<string, { color: string; Icon: typeof WhatshotIcon }> = {
    explainer: { color: '#00838f', Icon: LightbulbOutlinedIcon },
    story: { color: '#5d4037', Icon: MenuBookOutlinedIcon },
    watch_talk: { color: '#6a1b9a', Icon: LiveTvOutlinedIcon },
    pov: { color: '#ad1457', Icon: VisibilityOutlinedIcon },
    showcase: { color: '#37474f', Icon: LeaderboardOutlinedIcon },
};
const EXPLAINER_OUTLINE = '#00838f';

function KindBadge({ kind, compact = false }: { kind: string; compact?: boolean }) {
    const k = KIND_STYLE[kind];
    if (!k) {
        return null;
    }
    return (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, px: 0.5, borderRadius: 1, bgcolor: k.bg, color: k.color, fontSize: 10.5, fontWeight: 700, lineHeight: '16px', flexShrink: 0 }}>
            <k.Icon sx={{ fontSize: 13 }} />{compact ? null : k.label}
        </Box>
    );
}

function FormatBadge({ format, compact = false }: { format: string; compact?: boolean }) {
    const f = FORMAT_STYLE[format];
    if (!f) {
        return null;
    }
    const strong = format === 'explainer';
    return (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, px: 0.5, borderRadius: 1, fontSize: 10.5, fontWeight: strong ? 700 : 500, lineHeight: '16px', flexShrink: 0,
            color: strong ? '#fff' : f.color, bgcolor: strong ? f.color : 'transparent', border: strong ? undefined : `1px solid ${f.color}55` }}>
            <f.Icon sx={{ fontSize: 13 }} />{compact ? null : (FORMAT_NAMES[format] ?? format)}
        </Box>
    );
}

function MetaBadges({ item, compact = false }: { item: PlanItem; compact?: boolean }) {
    // compact (calendar cell): kind keeps its word, the format shows only its icon (explainer stays a filled teal box).
    return (
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0, overflow: 'hidden' }}>
            <KindBadge kind={item.kind} />
            <FormatBadge format={item.video_format} compact={compact} />
        </Stack>
    );
}

/**
 * Progress bar of one video: 12 segments, one per production stage (done = health colour, current = half tone, pending = grey),
 * each segment as wide as the stage weighs, + the % on the right. Hover a segment for its stage. Falls back to a plain bar
 * when the progress cache has no stages yet.
 */
const STAGE_WEIGHT: Record<string, number> = { settings: 1, script: 4, script_review: 3, policy_check: 2, beats: 2, audio: 5, assets: 8, visuals: 10, html: 45, sound: 5, render_upload: 10, publish: 5 };

function ProgressLine({ item, size = 'small' }: { item: PlanItem; size?: 'small' | 'medium' }) {
    const pct = item.progress?.pct ?? 0;
    const h = healthOf(item);
    const stages = item.progress?.stages ?? [];
    const height = size === 'medium' ? 10 : 7;
    return (
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.4 }}>
            {stages.length ? (
                <Box sx={{ flex: 1, display: 'flex', gap: '1px', height, borderRadius: height / 2, overflow: 'hidden', bgcolor: 'rgba(0,0,0,0.04)' }}>
                    {stages.map((st) => (
                        <Box
                            key={st.key}
                            title={`${st.label}${st.detail ? ` · ${st.detail}` : ''} — ${st.status === 'done' ? 'xong' : st.status === 'current' ? 'đang làm' : 'chưa làm'}`}
                            sx={{
                                flex: STAGE_WEIGHT[st.key] ?? 1, minWidth: 3,
                                bgcolor: st.status === 'done' ? h.color : st.status === 'current' ? `${h.color}66` : 'rgba(0,0,0,0.12)',
                                backgroundImage: st.status === 'current' ? 'repeating-linear-gradient(45deg, rgba(255,255,255,.45) 0 3px, transparent 3px 6px)' : undefined,
                            }}
                        />
                    ))}
                </Box>
            ) : (
                <LinearProgress
                    variant="determinate"
                    value={pct}
                    sx={{ flex: 1, height, borderRadius: height / 2, bgcolor: 'rgba(0,0,0,0.12)', '& .MuiLinearProgress-bar': { bgcolor: h.color } }}
                />
            )}
            <Typography variant="caption" sx={{ fontWeight: 700, color: h.color, fontSize: size === 'medium' ? 12 : 10.5, minWidth: 28, textAlign: 'right', lineHeight: 1 }}>
                {`${pct}%`}
            </Typography>
        </Stack>
    );
}

/** "Series title · episode" of a video that belongs to a series. */
function SeriesLine({ item }: { item: PlanItem }) {
    if (!item.series) {
        return null;
    }
    return (
        <Typography variant="caption" component="div" noWrap sx={{ lineHeight: 1.3, fontSize: 11, fontWeight: 700, color: 'primary.main' }}>
            {`▸ ${item.series.title} · ${item.series.episode}`}
        </Typography>
    );
}

function VideoChip({ item, onOpen }: { item: PlanItem; onOpen: (item: PlanItem) => void }) {
    const h = healthOf(item);
    const p = item.progress ?? {};
    const mark = highlightOf(item);
    return (
        <Tooltip
            arrow
            title={(
                <Box>
                    <div>{`#${item.short_video_id} · ${item.title}`}</div>
                    {item.series ? <div>{`Series: ${item.series.title} · tập ${item.series.episode} (${item.series.episode_title})`}</div> : null}
                    <div>{[KIND_STYLE[item.kind]?.label, FORMAT_NAMES[item.video_format] ?? item.video_format].filter(Boolean).join(' · ')}</div>
                    <div>{`${h.label} · ${p.pct ?? 0}% · ${p.current_label ?? 'chưa tính tiến độ'}`}</div>
                    <div>Bấm thẻ: tiến độ + context · nút ↗: mở agent video · kéo sang ngày khác để đổi lịch</div>
                </Box>
            )}
        >
            <Box
                draggable
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(item.short_video_id)); e.dataTransfer.effectAllowed = 'move'; }}
                onClick={() => onOpen(item)}
                sx={{
                    cursor: 'grab', borderRadius: 1, mb: 0.5, overflow: 'hidden',
                    ...(mark
                        ? { bgcolor: HIGHLIGHT[mark].bg, border: `2px solid ${HIGHLIGHT[mark].color}` }
                        : { bgcolor: h.bg, borderLeft: `3px solid ${h.color}` }),
                    // Explainer: dashed teal frame so it reads apart from story videos at a glance.
                    outline: !mark && item.video_format === 'explainer' ? `1.5px dashed ${EXPLAINER_OUTLINE}` : undefined, outlineOffset: -1.5,
                    '&:hover': { boxShadow: 1 },
                    ...(mark === 'ready' ? READY_PULSE : {}),
                }}
            >
                {mark ? <HighlightRibbon kind={mark} /> : null}
                <Box sx={{ px: 0.75, py: 0.5 }}>
                    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mb: 0.25 }}>
                        <MetaBadges item={item} compact />
                        {item.exists !== false ? <OpenAgentButton videoId={item.short_video_id} /> : null}
                    </Stack>
                    <Typography variant="caption" component="div" noWrap sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                        {`#${item.short_video_id} ${item.title}`}
                    </Typography>
                    <SeriesLine item={item} />
                    <Typography variant="caption" component="div" noWrap color="text.secondary" sx={{ lineHeight: 1.3, fontSize: 11 }}>
                        {`${(item.planned_at ?? '').slice(11, 16)} · ${p.current_label ?? 'chưa tính tiến độ'}${p.done !== undefined ? ` (${p.done}/${p.total})` : ''}`}
                    </Typography>
                    <ProgressLine item={item} />
                </Box>
            </Box>
        </Tooltip>
    );
}

function MonthView({ anchor, data, onOpen, onDrop }: {
    anchor: Date;
    data: PlanCalendar;
    onOpen: (item: PlanItem) => void;
    onDrop: (videoId: number, day: string) => void;
}) {
    const [over, setOver] = React.useState<string | null>(null);
    const byDay = React.useMemo(() => {
        const map = new Map<string, PlanItem[]>();
        data.items.forEach((it) => {
            const day = (it.planned_at ?? '').slice(0, 10);
            map.set(day, [...(map.get(day) ?? []), it]);
        });
        return map;
    }, [data.items]);
    const cadence = new Set(data.settings.weekdays);
    // The viewer's own date: the server one can lag a day behind when PHP runs in another time zone.
    const today = ymd(new Date());
    return (
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', bgcolor: 'action.hover' }}>
                {WEEKDAY_NAMES.map((name, i) => (
                    <Typography key={name} variant="caption" sx={{ p: 0.75, textAlign: 'center', fontWeight: 600 }}>
                        {name}{cadence.has(i + 1) ? ' •' : ''}
                    </Typography>
                ))}
            </Box>
            {monthGrid(anchor).map((week) => (
                <Box key={ymd(week[0])} sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                    {week.map((day) => {
                        const key = ymd(day);
                        const inMonth = day.getMonth() === anchor.getMonth();
                        const isToday = key === today;
                        const isCadence = cadence.has(((day.getDay() + 6) % 7) + 1);
                        const items = byDay.get(key) ?? [];
                        return (
                            <Box
                                key={key}
                                aria-current={isToday ? 'date' : undefined}
                                onDragOver={(e) => { e.preventDefault(); setOver(key); }}
                                onDragLeave={() => setOver((o) => (o === key ? null : o))}
                                onDrop={(e) => { e.preventDefault(); setOver(null); const id = Number(e.dataTransfer.getData('text/plain')); if (id) { onDrop(id, key); } }}
                                sx={{
                                    minHeight: 108, p: 0.5, borderTop: 1, borderLeft: 1, borderColor: 'divider',
                                    bgcolor: over === key ? 'primary.50' : isToday ? (t) => alpha(t.palette.primary.main, 0.1) : isCadence && inMonth ? 'rgba(25,118,210,0.035)' : undefined,
                                    // Today: thick inner frame (box-shadow, so the drag outline stays free).
                                    boxShadow: isToday ? (t) => `inset 0 0 0 3px ${t.palette.primary.main}` : undefined,
                                    outline: over === key ? '2px dashed' : undefined, outlineColor: 'primary.main', outlineOffset: -2,
                                    opacity: inMonth || isToday ? 1 : 0.45, minWidth: 0,
                                }}
                            >
                                <Stack direction="row" alignItems="center" flexWrap="wrap" columnGap={0.5} sx={{ mb: 0.5 }}>
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            display: 'inline-block', minWidth: isToday ? 22 : undefined, textAlign: 'center', px: 0.6, borderRadius: 3, fontWeight: isToday ? 700 : 400,
                                            bgcolor: isToday ? 'primary.main' : undefined, color: isToday ? 'primary.contrastText' : 'text.secondary',
                                        }}
                                    >
                                        {day.getDate()}
                                    </Typography>
                                    {isToday ? (
                                        <Typography variant="caption" sx={{ fontWeight: 800, color: 'primary.main', fontSize: 10.5, whiteSpace: 'nowrap' }}>
                                            Hôm nay
                                        </Typography>
                                    ) : null}
                                </Stack>
                                {items.map((it) => <VideoChip key={it.short_video_id} item={it} onOpen={onOpen} />)}
                            </Box>
                        );
                    })}
                </Box>
            ))}
        </Box>
    );
}

/**
 * Videos that are not on the calendar, kept in the bottom right corner: click to open, drag one onto a day to schedule it.
 * Stays in view while the month grid scrolls (zero-height sticky anchor, so it takes no room in the layout).
 */
function UnscheduledTray({ videos }: { videos: UnscheduledVideo[] }) {
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    if (videos.length === 0) {
        return null;
    }
    const q = query.trim().toLowerCase();
    const shown = q ? videos.filter((v) => `#${v.short_video_id} ${v.title}`.toLowerCase().includes(q)) : videos;
    return (
        <Box sx={{ position: 'sticky', bottom: 12, height: 0, zIndex: 5 }}>
            <Box sx={{ position: 'absolute', right: 8, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.75 }}>
                {open ? (
                    <Box sx={{ width: 300, maxHeight: '45vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1, boxShadow: 6 }}>
                        <Box sx={{ p: 1, borderBottom: 1, borderColor: 'divider' }}>
                            <Typography variant="caption" component="div" color="text.secondary" sx={{ mb: 0.5 }}>Kéo video vào ngày muốn đăng</Typography>
                            <TextField size="small" fullWidth placeholder="Tìm theo tên hoặc số" value={query} onChange={(e) => setQuery(e.target.value)} />
                        </Box>
                        <Box sx={{ overflowY: 'auto', p: 0.75 }}>
                            {shown.map((v) => (
                                <Box
                                    key={v.short_video_id}
                                    draggable
                                    onDragStart={(e: React.DragEvent) => { e.dataTransfer.setData('text/plain', String(v.short_video_id)); e.dataTransfer.effectAllowed = 'move'; }}
                                    sx={{ cursor: 'grab', borderRadius: 1, border: 1, borderColor: 'divider', px: 0.75, py: 0.5, mb: 0.5, '&:hover': { boxShadow: 1 } }}
                                >
                                    <Stack direction="row" alignItems="center" spacing={0.5}>
                                        <FormatBadge format={v.video_format} />
                                        {v.published ? <Chip size="small" label={HEALTH.published.label} sx={{ height: 16, fontSize: 10.5, bgcolor: HEALTH.published.bg, color: HEALTH.published.color }} /> : null}
                                        <OpenAgentButton videoId={v.short_video_id} />
                                    </Stack>
                                    <Typography variant="caption" component="div" sx={{ fontWeight: 600, lineHeight: 1.3 }}>{`#${v.short_video_id} ${v.title}`}</Typography>
                                    {v.series ? (
                                        <Typography variant="caption" component="div" noWrap color="primary" sx={{ fontSize: 11, fontWeight: 700 }}>
                                            {`▸ ${v.series.title} · ${v.series.episode}`}
                                        </Typography>
                                    ) : null}
                                </Box>
                            ))}
                            {shown.length === 0 ? <Typography variant="caption" color="text.secondary">Không có video khớp.</Typography> : null}
                        </Box>
                    </Box>
                ) : null}
                <Button variant="contained" size="small" sx={{ textTransform: 'none', boxShadow: 4 }} onClick={() => setOpen((o) => !o)}>
                    {`Chưa lên lịch · ${videos.length}${open ? ' ▾' : ' ▴'}`}
                </Button>
            </Box>
        </Box>
    );
}

function ListView({ items, onOpen }: { items: PlanItem[]; onOpen: (item: PlanItem) => void }) {
    if (items.length === 0) {
        return <Alert severity="info">Chưa có video nào trong khoảng này.</Alert>;
    }
    return (
        <Table size="small" sx={{ border: 1, borderColor: 'divider' }}>
            <TableHead>
                <TableRow>
                    <TableCell>Ngày đăng dự kiến</TableCell>
                    <TableCell>Video</TableCell>
                    <TableCell sx={{ minWidth: 220 }}>Tiến độ</TableCell>
                    <TableCell>Trạng thái</TableCell>
                    <TableCell align="right" />
                </TableRow>
            </TableHead>
            <TableBody>
                {items.map((it) => {
                    const h = healthOf(it);
                    const mark = highlightOf(it);
                    return (
                        <TableRow key={it.short_video_id} hover onClick={() => onOpen(it)}
                            sx={{ cursor: 'pointer', bgcolor: mark ? HIGHLIGHT[mark].bg : undefined }}>
                            <TableCell sx={{ whiteSpace: 'nowrap', boxShadow: mark ? `inset 5px 0 0 ${HIGHLIGHT[mark].color}` : undefined }}>
                                <div>{formatPlanned(it.planned_at)}</div>
                                {mark === 'published' ? null : <Typography variant="caption" color="text.secondary">{daysLeftText(it.health?.days_left)}</Typography>}
                            </TableCell>
                            <TableCell>
                                <Typography variant="body2">{`#${it.short_video_id} · ${it.title}`}</Typography>
                                <SeriesLine item={it} />
                                <Box sx={{ mt: 0.25 }}><MetaBadges item={it} /></Box>
                            </TableCell>
                            <TableCell>
                                <Typography variant="caption">{`${it.progress?.current_label ?? 'chưa tính'}${it.progress?.done !== undefined ? ` · ${it.progress.done}/${it.progress.total} bước` : ''}`}</Typography>
                                <ProgressLine item={it} size="medium" />
                            </TableCell>
                            <TableCell>
                                <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
                                    {mark ? <Box sx={{ borderRadius: 1, overflow: 'hidden', px: 0.75, py: 0.25, bgcolor: HIGHLIGHT[mark].color }}><HighlightRibbon kind={mark} /></Box> : null}
                                    {/* Keep the health chip when it says something else (e.g. late). */}
                                    {!mark || (it.health?.key !== 'published' && it.health?.key !== 'ready')
                                        ? <Chip size="small" label={h.label} sx={{ bgcolor: h.bg, color: h.color, fontWeight: 600 }} /> : null}
                                </Stack>
                            </TableCell>
                            <TableCell align="right">{it.exists !== false ? <OpenAgentButton videoId={it.short_video_id} variant="button" /> : null}</TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
}

/** `hidden`: the agent video is open on top; the popup steps aside and comes back when that is closed (only the user closes it). */
function DetailDialog({ item, hidden, onClose, onChanged }: { item: PlanItem | null; hidden: boolean; onClose: () => void; onChanged: () => void }) {
    const [detail, setDetail] = React.useState<PlanDetail | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [date, setDate] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [copied, setCopied] = React.useState(false);
    const openAgent = React.useContext(OpenAgentContext);

    React.useEffect(() => {
        if (!item) {
            return undefined;
        }
        let alive = true;
        setDetail(null); setError(null); setCopied(false);
        setDate((item.planned_at ?? '').replace(' ', 'T'));
        refreshPlanItem(item.short_video_id).then(
            (d) => { if (alive) { setDetail(d); } },
            (e: unknown) => { if (alive) { setError(e instanceof Error ? e.message : 'Lỗi'); } },
        );
        return () => { alive = false; };
    }, [item]);

    // Back from the agent video: settings / progress may have changed there.
    const wasHiddenRef = React.useRef(hidden);
    React.useEffect(() => {
        const wasHidden = wasHiddenRef.current;
        wasHiddenRef.current = hidden;
        if (!item || hidden || !wasHidden) {
            return undefined;
        }
        let alive = true;
        refreshPlanItem(item.short_video_id).then(
            (d) => { if (alive) { setDetail(d); } },
            () => { /* keep what is shown */ },
        );
        return () => { alive = false; };
    }, [hidden, item]);

    if (!item) {
        return null;
    }
    const progress = detail?.progress ?? item.progress;
    const ctx = detail?.context;
    const current = detail?.item ?? item;
    const h = healthOf(current);
    const command = detail?.resume_command ?? `/biong-video-html-3d ${item.short_video_id} tiếp tục hoàn thành video`;
    const stageSummaries = ctx ? Object.entries(ctx.stages) : [];

    const act = async (fn: () => Promise<unknown>) => {
        setBusy(true); setError(null);
        try { await fn(); onChanged(); setDetail(await refreshPlanItem(item.short_video_id)); } catch (e) { setError(e instanceof Error ? e.message : 'Lỗi'); } finally { setBusy(false); }
    };

    return (
        <Dialog open={!hidden} onClose={onClose} maxWidth="md" fullWidth sx={{ zIndex: 1400 }}>
            <DialogTitle sx={{ pr: 6 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                    <span>{`#${item.short_video_id} · ${current.title}`}</span>
                    <Chip size="small" label={h.label} sx={{ bgcolor: '#fff', color: h.color, fontWeight: 700 }} />
                    <Box sx={{ bgcolor: '#fff', borderRadius: 1, px: 0.25 }}><MetaBadges item={current} /></Box>
                </Stack>
                <Typography variant="caption" component="div" sx={{ opacity: 0.85 }}>
                    {`Đăng dự kiến ${formatPlanned(current.planned_at)} ${highlightOf(current) === 'published' ? '' : ` (${daysLeftText(current.health?.days_left)})`} · ${FORMAT_NAMES[current.video_format] ?? current.video_format}`}
                </Typography>
            </DialogTitle>
            <DialogContent dividers>
                <Stack spacing={2}>
                    {error ? <Alert severity="error">{error}</Alert> : null}
                    <VideoSeriesLink videoId={item.short_video_id} onChanged={onChanged} />
                    {detail?.settings_confirmation?.required && !detail.settings_confirmation.confirmed
                        ? <Alert severity="warning">Cấu hình video chưa được bạn kiểm tra trên CMS — bước đầu tiên khi tiếp tục.</Alert> : null}
                    {detail?.settings_confirmation?.changed_since_confirm
                        ? <Alert severity="warning">Cấu hình đã đổi sau khi bạn xác nhận: agent sẽ hỏi xác nhận lại.</Alert> : null}

                    <Box>
                        <Typography variant="subtitle2">{`Tiến độ ${progress?.pct ?? 0}%`}</Typography>
                        <Box sx={{ mb: 1 }}><ProgressLine item={{ ...current, progress: progress ?? current.progress }} size="medium" /></Box>
                        {!detail && !error && !(progress?.stages ?? []).length ? <CircularProgress size={18} /> : (
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 0.75 }}>
                                {(progress?.stages ?? []).map((s) => (
                                    <Stack key={s.key} direction="row" spacing={0.75} alignItems="flex-start"
                                        sx={{ p: 0.75, borderRadius: 1, bgcolor: s.status === 'current' ? 'rgba(25,118,210,0.08)' : undefined }}>
                                        {s.status === 'done' ? <CheckCircleIcon fontSize="small" color="success" />
                                            : s.status === 'current' ? <PlayCircleIcon fontSize="small" color="primary" />
                                                : <RadioButtonUncheckedIcon fontSize="small" color="disabled" />}
                                        <Box sx={{ minWidth: 0 }}>
                                            <Typography variant="body2" sx={{ fontWeight: s.status === 'current' ? 700 : 400, lineHeight: 1.3 }}>{s.label}</Typography>
                                            {s.detail ? <Typography variant="caption" color="text.secondary">{s.detail}</Typography> : null}
                                        </Box>
                                    </Stack>
                                ))}
                            </Box>
                        )}
                    </Box>

                    {progress?.next_action ? (
                        <Alert severity="info" icon={false}>
                            <Typography variant="subtitle2">Bước tiếp theo</Typography>
                            <Typography variant="body2">{ctx?.next?.text ?? progress.next_action}</Typography>
                        </Alert>
                    ) : null}

                    <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace', flex: 1, wordBreak: 'break-all' }}>{command}</Typography>
                        <Button size="small" startIcon={<ContentCopyIcon fontSize="small" />} sx={{ textTransform: 'none', flexShrink: 0 }}
                            onClick={() => { navigator.clipboard?.writeText(command).then(() => setCopied(true)); }}>
                            {copied ? 'Đã chép' : 'Chép lệnh tiếp tục'}
                        </Button>
                    </Stack>

                    {ctx && ctx.open_issues.length > 0 ? (
                        <Box>
                            <Typography variant="subtitle2">Việc còn mở</Typography>
                            {ctx.open_issues.map((x) => <Typography key={x} variant="body2">{`• ${x}`}</Typography>)}
                        </Box>
                    ) : null}

                    {stageSummaries.length > 0 ? (
                        <Box>
                            <Typography variant="subtitle2" gutterBottom>Agent đã lưu sau từng bước</Typography>
                            <Stack spacing={0.75}>
                                {stageSummaries.map(([key, s]) => (
                                    <Box key={key} sx={{ borderLeft: 2, borderColor: 'divider', pl: 1 }}>
                                        <Typography variant="caption" color="text.secondary">{`${(progress?.stages ?? []).find((x) => x.key === key)?.label ?? key} · ${s.at}`}</Typography>
                                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{s.summary}</Typography>
                                        {s.files?.length ? <Typography variant="caption" color="text.secondary">{s.files.join(' · ')}</Typography> : null}
                                    </Box>
                                ))}
                            </Stack>
                        </Box>
                    ) : detail ? <Typography variant="body2" color="text.secondary">Agent chưa lưu context cho video này.</Typography> : null}

                    {ctx && ctx.decisions.length > 0 ? (
                        <Box>
                            <Typography variant="subtitle2">Quyết định đã chốt</Typography>
                            {ctx.decisions.slice(-10).map((d) => <Typography key={`${d.at}${d.text}`} variant="body2">{`• ${d.text}`}</Typography>)}
                        </Box>
                    ) : null}

                    <Box>
                        <Typography variant="subtitle2" gutterBottom>Đổi ngày đăng dự kiến</Typography>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <TextField type="datetime-local" size="small" value={date} onChange={(e) => setDate(e.target.value)} />
                            <Button variant="contained" size="small" disabled={busy || !date} sx={{ textTransform: 'none' }}
                                onClick={() => act(() => setPlanDate(item.short_video_id, date.replace('T', ' ')))}>Lưu ngày</Button>
                            <Button size="small" disabled={busy} sx={{ textTransform: 'none' }}
                                onClick={() => act(() => setPlanDate(item.short_video_id, ''))}>Xếp vào slot trống kế tiếp</Button>
                        </Stack>
                        {current.history.length > 0 ? (
                            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
                                {`Lịch sử: ${current.history.slice(-4).map((x) => `${x.from ? formatPlanned(x.from) : 'mới'} → ${formatPlanned(x.to)} (${x.by})`).join('; ')}`}
                            </Typography>
                        ) : null}
                    </Box>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button color="error" disabled={busy} sx={{ textTransform: 'none', mr: 'auto' }}
                    onClick={() => { if (window.confirm('Gỡ video này khỏi lịch? (video vẫn còn trong CMS)')) { act(async () => { await removePlanItem(item.short_video_id); onClose(); }); } }}>
                    Gỡ khỏi lịch
                </Button>
                <Button onClick={onClose} sx={{ textTransform: 'none' }}>Đóng</Button>
                {current.exists !== false ? (
                    <Button variant="contained" startIcon={<OpenInNewIcon fontSize="small" />} sx={{ textTransform: 'none' }}
                        onClick={() => openAgent(item.short_video_id)}>
                        Mở agent video (cấu hình + preview)
                    </Button>
                ) : null}
            </DialogActions>
        </Dialog>
    );
}

function SettingsBox({ settings, onSaved }: { settings: PlanSettings; onSaved: () => void }) {
    const [value, setValue] = React.useState(settings);
    const [busy, setBusy] = React.useState(false);
    React.useEffect(() => setValue(settings), [settings]);
    return (
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="subtitle2">Nhịp đăng (xếp ngày cho video mới)</Typography>
            <ToggleButtonGroup size="small" value={value.weekdays} onChange={(_, v: number[]) => v.length && setValue({ ...value, weekdays: v })}>
                {WEEKDAY_NAMES.map((n, i) => <ToggleButton key={n} value={i + 1} sx={{ px: 1, py: 0.25 }}>{n}</ToggleButton>)}
            </ToggleButtonGroup>
            <TextField type="time" size="small" label="Giờ" value={value.time} onChange={(e) => setValue({ ...value, time: e.target.value })} sx={{ width: 120 }} />
            <TextField type="number" size="small" label="Cách hôm nay ≥ (ngày)" value={value.lead_days}
                onChange={(e) => setValue({ ...value, lead_days: Number(e.target.value) })} sx={{ width: 170 }} />
            <Button size="small" variant="outlined" disabled={busy} sx={{ textTransform: 'none' }}
                onClick={async () => { setBusy(true); try { await savePlanSettings(value); onSaved(); } finally { setBusy(false); } }}>Lưu nhịp</Button>
        </Stack>
    );
}

function Batches({ batches }: { batches: PlanBatch[] }) {
    if (batches.length === 0) {
        return null;
    }
    return (
        <Box>
            <Typography variant="subtitle2" gutterBottom>Các đợt gợi ý gần đây</Typography>
            <Stack spacing={1.5}>
                {batches.slice(0, 4).map((b) => (
                    <Box key={b.uid} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{`${b.title} · ${b.created_at.slice(0, 16)}`}</Typography>
                        {b.arrangement?.order.length ? (
                            <Box sx={{ my: 0.75, p: 0.75, borderRadius: 1, bgcolor: 'action.hover' }}>
                                <Typography variant="caption" sx={{ fontWeight: 700 }}>Thứ tự đăng theo độ gấp (việc gấp làm trước)</Typography>
                                {b.arrangement.order.map((o, i) => {
                                    const sg = b.suggestions.find((x) => x.n === o.n);
                                    return (
                                        <Stack key={o.n} direction="row" spacing={1} alignItems="center" sx={{ py: 0.25 }}>
                                            <Typography variant="caption" sx={{ width: 18, textAlign: 'right', fontWeight: 700 }}>{i + 1}</Typography>
                                            <Typography variant="caption" sx={{ width: 92, flexShrink: 0 }}>{formatPlanned(o.slot)}</Typography>
                                            {sg ? <KindBadge kind={sg.kind} /> : null}
                                            <Typography variant="caption" sx={{ fontWeight: 600, flexShrink: 0 }}>{`#${o.n} ${(sg?.topic ?? o.topic ?? '').slice(0, 48)}`}</Typography>
                                            <Typography variant="caption" color={o.late ? 'error' : 'text.secondary'} noWrap sx={{ minWidth: 0 }}>{o.reason}</Typography>
                                        </Stack>
                                    );
                                })}
                            </Box>
                        ) : null}
                        {b.suggestions.map((s) => (
                            <Stack key={s.n} direction="row" spacing={1} alignItems="center" sx={{ py: 0.25, opacity: s.created_video_id ? 1 : 0.7 }}>
                                <Typography variant="caption" sx={{ width: 20, textAlign: 'right' }}>{s.n}</Typography>
                                <KindBadge kind={s.kind} />
                                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{s.topic}</Typography>
                                <FormatBadge format={s.video_format} />
                                {s.publish_by ? <Typography variant="caption" color="warning.main" sx={{ flexShrink: 0 }}>{`hạn ${formatPlanned(s.publish_by)}`}</Typography> : null}
                                {s.impact ? <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{`tác động ${s.impact}/5`}</Typography> : null}
                                {s.created_video_id
                                    ? <Chip size="small" color="primary" label={`#${s.created_video_id}`} />
                                    : <Chip size="small" label="chưa chọn" variant="outlined" />}
                            </Stack>
                        ))}
                    </Box>
                ))}
            </Stack>
        </Box>
    );
}

export { VIDEO_PLAN_PAGE_PATH } from './videoPlanUrl';

type Props = {
    /** false = do not load (drawer closed). */
    active?: boolean;
    /**
     * Who renders the agent video opened from the calendar (its id is always in the URL: short_video_agent_id, so a refresh
     * keeps it open). 'own' (full page): this component. 'host' (drawer on the short video list): the list already opens the
     * agent video of that URL param (ActionOnPost / ShortVideoAgentVideoDrawerUrlFallback), so we only write the URL.
     */
    agentDrawer?: 'own' | 'host';
};

const MarketingVideoSeriesDrawer = React.lazy(() => import('../VideoSeries/MarketingVideoSeriesDrawer'));

/**
 * The publish calendar of planned videos — ONE component shared by the drawer (button "Lịch video" on the short video list)
 * and the full page (Tools → "Lịch video (trang riêng)"). docs/short-video/video-plan-schedule.md
 */
export default function VideoPlanCalendar({ active = true, agentDrawer = 'own' }: Props) {
    const open = active;
    const [anchor, setAnchor] = React.useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
    const [view, setView] = React.useState<'month' | 'list'>('month');
    const [data, setData] = React.useState<PlanCalendar | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [selected, setSelected] = React.useState<PlanItem | null>(null);
    const [refreshing, setRefreshing] = React.useState<string | null>(null);
    const [nonce, setNonce] = React.useState(0);
    const [searchParams, setSearchParams] = useSearchParams();
    const agentVideoId = parseShortVideoAgentIdFromSearch(searchParams.toString());
    const agentTab = parseShortVideoAgentTabFromSearch(searchParams.toString());
    const openAgent = React.useCallback((videoId: number) => {
        setSearchParams(openShortVideoAgentInSearchParams(searchParams, videoId));
    }, [searchParams, setSearchParams]);
    const closeAgent = React.useCallback(() => {
        setSearchParams(clearShortVideoAgentSearchParams(searchParams), { replace: true });
    }, [searchParams, setSearchParams]);
    const refreshedRef = React.useRef(new Set<number>());
    // Series screen (?video_series): in 'host' mode the short video list already renders it from the same URL param.
    const seriesOpen = isVideoSeriesDrawerOpen(searchParams);

    const range = React.useMemo(() => {
        const weeks = monthGrid(anchor);
        return view === 'month'
            ? { from: ymd(weeks[0][0]), to: ymd(weeks[weeks.length - 1][6]) }
            : { from: ymd(new Date(anchor.getFullYear(), anchor.getMonth(), 1)), to: ymd(new Date(anchor.getFullYear(), anchor.getMonth() + 3, 0)) };
    }, [anchor, view]);

    const reload = React.useCallback(() => setNonce((n) => n + 1), []);

    // Series screen closed: episodes may have been linked or rescheduled there.
    const prevSeriesRef = React.useRef(seriesOpen);
    React.useEffect(() => {
        if (prevSeriesRef.current && !seriesOpen) reload();
        prevSeriesRef.current = seriesOpen;
    }, [seriesOpen, reload]);

    // The agent video was closed (URL param gone): progress may have changed there, read the calendar again.
    const prevAgentRef = React.useRef(agentVideoId);
    React.useEffect(() => {
        if (prevAgentRef.current && !agentVideoId) reload();
        prevAgentRef.current = agentVideoId;
    }, [agentVideoId, reload]);

    React.useEffect(() => {
        if (!open) {
            return undefined;
        }
        let alive = true;
        setLoading(true); setError(null);
        fetchPlanCalendar(range.from, range.to).then(
            (d) => { if (alive) { setData(d); setLoading(false); } },
            (e: unknown) => { if (alive) { setError(e instanceof Error ? e.message : 'Lỗi'); setLoading(false); } },
        );
        return () => { alive = false; };
    }, [open, range, nonce]);

    // Progress is a cache written when the agent reads/saves the resume context; refresh stale ones one by one (once per open).
    React.useEffect(() => {
        if (!open || !data) {
            return undefined;
        }
        const stale = [...data.items, ...data.overdue_before].filter((it) => it.exists !== false && !refreshedRef.current.has(it.short_video_id)
            && (!it.progress_at || Date.now() - new Date(it.progress_at.replace(' ', 'T')).getTime() > STALE_MS));
        if (stale.length === 0) {
            return undefined;
        }
        let alive = true;
        (async () => {
            for (const it of stale.slice(0, 12)) {
                if (!alive) { return; }
                refreshedRef.current.add(it.short_video_id);
                setRefreshing(`Đang tính tiến độ #${it.short_video_id}…`);
                try { await refreshPlanItem(it.short_video_id); } catch { /* keep the cached value */ }
            }
            if (alive) { setRefreshing(null); reload(); }
        })();
        return () => { alive = false; };
    }, [open, data, reload]);

    const move = async (videoId: number, day: string) => {
        const item = data?.items.find((x) => x.short_video_id === videoId) ?? data?.overdue_before.find((x) => x.short_video_id === videoId);
        const time = (item?.planned_at ?? '').slice(11, 16) || data?.settings.time || '19:00';
        if (item && (item.planned_at ?? '').slice(0, 10) === day) {
            return;
        }
        try { await setPlanDate(videoId, `${day} ${time}`); reload(); } catch (e) { setError(e instanceof Error ? e.message : 'Lỗi'); }
    };

    const shift = (months: number) => setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + months, 1));
    const counts = React.useMemo(() => {
        const c: Record<string, number> = {};
        (data?.items ?? []).forEach((it) => { const k = it.health?.key ?? 'not_started'; c[k] = (c[k] ?? 0) + 1; });
        return c;
    }, [data]);

    return (
        <OpenAgentContext.Provider value={openAgent}>
            <Stack spacing={2} sx={{ py: 2 }}>
                <Alert severity="info" sx={{ py: 0 }}>
                    Lịch <b>dự kiến</b>: ngày đăng là kế hoạch, bạn chủ động thời gian hoàn thành. Kéo thả video sang ngày khác để đổi lịch; video chưa lên lịch nằm ở góc dưới bên phải; bấm vào video để xem tiến độ, context agent đã lưu và lệnh tiếp tục.
                </Alert>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <IconButton size="small" onClick={() => shift(-1)}><ChevronLeftIcon /></IconButton>
                    <Typography variant="h6" sx={{ minWidth: 150, textAlign: 'center' }}>
                        {view === 'month' ? `${MONTH_NAMES[anchor.getMonth()]} ${anchor.getFullYear()}` : `${MONTH_NAMES[anchor.getMonth()]} – ${MONTH_NAMES[(anchor.getMonth() + 2) % 12]}`}
                    </Typography>
                    <IconButton size="small" onClick={() => shift(1)}><ChevronRightIcon /></IconButton>
                    <Button size="small" sx={{ textTransform: 'none' }} onClick={() => { const d = new Date(); setAnchor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hôm nay</Button>
                    <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
                        <ToggleButton value="month" sx={{ textTransform: 'none', py: 0.25 }}>Tháng</ToggleButton>
                        <ToggleButton value="list" sx={{ textTransform: 'none', py: 0.25 }}>Danh sách 3 tháng</ToggleButton>
                    </ToggleButtonGroup>
                    <Box sx={{ flex: 1 }} />
                    {(Object.keys(HEALTH) as (keyof typeof HEALTH)[]).map((k) => (
                        <Chip key={k} size="small" label={`${HEALTH[k].label}${counts[k] ? ` · ${counts[k]}` : ''}`}
                            icon={k === 'published' || k === 'ready' ? React.createElement(HIGHLIGHT[k].Icon) : undefined}
                            sx={k === 'published' || k === 'ready'
                                ? { bgcolor: HIGHLIGHT[k].color, color: '#fff', fontWeight: 700, '& .MuiChip-icon': { color: '#fff', fontSize: 14 } }
                                : { bgcolor: HEALTH[k].bg, color: HEALTH[k].color, fontWeight: 600 }} />
                    ))}
                    <Button size="small" variant="outlined" startIcon={<VideoLibraryOutlinedIcon fontSize="small" />} sx={{ textTransform: 'none' }}
                        onClick={() => setSearchParams(setVideoSeriesDrawer(searchParams, '1'))}>
                        Series
                    </Button>
                    <Button size="small" startIcon={<RefreshIcon fontSize="small" />} disabled={loading} sx={{ textTransform: 'none' }}
                        onClick={() => { refreshedRef.current.clear(); setData((d) => (d ? { ...d, items: d.items.map((x) => ({ ...x, progress_at: null })) } : d)); }}>
                        Cập nhật tiến độ
                    </Button>
                    <StorageCleanupButton />
                </Stack>
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="caption" color="text.secondary">Ký hiệu:</Typography>
                    <KindBadge kind="trend" /><KindBadge kind="evergreen" />
                    {Object.keys(FORMAT_STYLE).map((f) => <FormatBadge key={f} format={f} />)}
                    <Typography variant="caption" color="text.secondary">· viền nét đứt = video giải thích · màu nền + vạch trái = trạng thái</Typography>
                </Stack>
                {refreshing ? <Typography variant="caption" color="text.secondary">{refreshing}</Typography> : null}
                {error ? <Alert severity="error" onClose={() => setError(null)}>{error}</Alert> : null}
                {data && data.overdue_before.length > 0 ? (
                    <Alert severity="error">
                        {`${data.overdue_before.length} video trễ lịch từ trước: `}
                        {data.overdue_before.map((it) => (
                            <Chip key={it.short_video_id} size="small" sx={{ ml: 0.5, cursor: 'pointer' }} onClick={() => setSelected(it)}
                                label={`#${it.short_video_id} ${it.title.slice(0, 30)} (${formatPlanned(it.planned_at)})`} />
                        ))}
                    </Alert>
                ) : null}
                {loading && !data ? <CircularProgress size={24} sx={{ alignSelf: 'center' }} /> : null}
                {data ? (view === 'month'
                    ? <MonthView anchor={anchor} data={data} onOpen={setSelected} onDrop={move} />
                    : <ListView items={data.items} onOpen={setSelected} />) : null}
                {data && view === 'month' ? <UnscheduledTray videos={data.unscheduled ?? []} /> : null}
                {data ? <SettingsBox settings={data.settings} onSaved={reload} /> : null}
                {data ? <Batches batches={data.batches} /> : null}
            </Stack>
            <DetailDialog item={selected} hidden={Boolean(agentVideoId)} onClose={() => setSelected(null)} onChanged={reload} />
            {agentDrawer === 'own' && seriesOpen ? (
                <React.Suspense fallback={null}>
                    <MarketingVideoSeriesDrawer open onClose={() => setSearchParams(setVideoSeriesDrawer(searchParams, null), { replace: true })} />
                </React.Suspense>
            ) : null}
            {agentDrawer === 'own' && agentVideoId ? (
                <ShortVideoAgentAudioDrawer
                    open
                    shortVideoId={agentVideoId}
                    initialTab={agentTab}
                    onClose={closeAgent}
                    onUploaded={reload}
                />
            ) : null}
        </OpenAgentContext.Provider>
    );
}
