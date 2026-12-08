import React from 'react';
import {
    Alert, Box, Button, Chip, CircularProgress, Collapse, Dialog, Paper, Stack, TextField, Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
    approvePreProduction, ASSET_KIND_LABEL, fetchPreProduction, sendPreProductionReview,
    type ConceptAsset, type Frame, type Need, type PartInfo, type PreScope, type PreView, type TreatmentBeat,
} from './preProductionApi';

type Marks = Record<PreScope, Record<string, string>>;
type Props = { shortVideoId: number; onChanged?: () => void };

const SCOPES: PreScope[] = ['treatment', 'storyboard', 'concepts'];
const TITLES: Record<PreScope, string> = {
    treatment: 'Kịch bản tổng và kịch bản từng beat',
    storyboard: 'Storyboard (mỗi shot một khung)',
    concepts: 'Ảnh concept cho asset mới',
};
const POLL_MS = 20000;

function formatTime(value: string | null): string {
    if (!value) return '';
    const date = new Date(value.replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

function emptyMarks(): Marks {
    return { treatment: {}, storyboard: {}, concepts: {} };
}

/** Một nút "Cần sửa" + ô ghi chú cho một mục (beat, khung, asset). Mặc định mục được coi là ổn. */
function FixToggle({ scope, refId, marks, onToggle, onComment }: {
    scope: PreScope; refId: string; marks: Marks; onToggle: (scope: PreScope, ref: string) => void; onComment: (scope: PreScope, ref: string, text: string) => void;
}) {
    const marked = refId in marks[scope];
    return (
        <Box sx={{ mt: 1 }}>
            <Button size="small" variant={marked ? 'contained' : 'outlined'} color="warning" onClick={() => onToggle(scope, refId)} sx={{ textTransform: 'none' }}>
                {marked ? 'Đã đánh dấu cần sửa (bấm để bỏ)' : 'Cần sửa'}
            </Button>
            <Collapse in={marked} unmountOnExit>
                <TextField
                    size="small" fullWidth multiline minRows={2} sx={{ mt: 1 }}
                    label="Cần sửa gì? (không bắt buộc)"
                    value={marks[scope][refId] ?? ''}
                    onChange={(e) => onComment(scope, refId, e.target.value)}
                />
            </Collapse>
        </Box>
    );
}

function NeedChips({ needs }: { needs?: Need[] }) {
    if (!needs?.length) return null;
    return (
        <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mt: 0.75 }}>
            {needs.map((n) => (
                <Chip
                    key={`${n.kind}:${n.code}`} size="small" variant="outlined"
                    color={n.status === 'new' ? 'warning' : 'success'}
                    label={`${n.status === 'new' ? 'Mới' : 'Có sẵn'} · ${ASSET_KIND_LABEL[n.kind] ?? n.kind}: ${n.name_vi}`}
                />
            ))}
        </Stack>
    );
}

function ImageBox({ url, alt, onZoom }: { url?: string; alt: string; onZoom: (url: string) => void }) {
    if (!url) {
        return (
            <Box sx={{ aspectRatio: '16 / 9', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', borderRadius: 1, color: 'text.secondary', typography: 'caption' }}>
                Đang chờ ảnh
            </Box>
        );
    }
    return (
        <Box
            component="img" src={url} alt={alt} loading="lazy" onClick={() => onZoom(url)}
            sx={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, border: 1, borderColor: 'divider', cursor: 'zoom-in', display: 'block' }}
        />
    );
}

/** Khung một phần (1/2/3): tiêu đề + trạng thái, nội dung, và MỘT nút chính ở cuối (Duyệt phần này, hoặc Gửi ghi chú khi có mục cần sửa). */
function Section({ index, scope, info, prevLabel, prevDone, markCount, busy, notice, onApprove, onSend, viewOnly, children }: {
    index: number; scope: PreScope; info: PartInfo; prevLabel: string | null; prevDone: boolean; markCount: number; busy: boolean; notice?: string;
    onApprove: () => void; onSend: () => void; viewOnly?: boolean; children: React.ReactNode;
}) {
    const approved = info.status === 'approved';
    const notNeeded = info.status === 'not_needed';
    const changed = info.status === 'changed';
    const locked = !prevDone;
    const color = approved || notNeeded ? 'success' : changed ? 'warning' : info.stored ? 'primary' : 'default';
    const statusLabel = approved ? 'Đã duyệt' : notNeeded ? 'Không cần' : changed ? 'Đã đổi, cần duyệt lại' : info.stored ? 'Chờ bạn duyệt' : 'Agent chưa làm';
    return (
        <Paper variant="outlined" sx={{ p: 2, opacity: !info.stored && !notNeeded ? 0.7 : 1 }} data-testid={`section-${scope}`}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mb: 1.5 }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{index}. {TITLES[scope]}</Typography>
                <Chip size="small" color={color as 'default'} label={statusLabel} icon={approved ? <CheckCircleIcon /> : undefined} />
                {approved && <Typography variant="caption" color="text.secondary">lúc {formatTime(info.approved_at)}</Typography>}
            </Stack>
            {!info.stored && !notNeeded && (
                <Alert severity="info">Agent chưa viết phần này. Khi xong, nội dung hiện ở đây để bạn duyệt (trang tự cập nhật).</Alert>
            )}
            {changed && <Alert severity="warning" sx={{ mb: 1.5 }}>Nội dung (hoặc phần trước) đã đổi sau khi bạn duyệt. Xem lại và duyệt lại.</Alert>}
            {info.fix_count > 0 && markCount === 0 && (
                <Alert severity="info" sx={{ mb: 1.5 }}>Bạn đã gửi {info.fix_count} ghi chú cần sửa. Chờ agent sửa xong, nội dung mới sẽ hiện ở đây.</Alert>
            )}
            {children}
            {info.stored && !approved && !viewOnly && (
                <Box sx={{ mt: 2, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                    {markCount > 0 ? (
                        <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap">
                            <Button variant="contained" color="warning" disabled={busy} onClick={onSend} sx={{ textTransform: 'none' }}>
                                Gửi ghi chú cho agent ({markCount} mục)
                            </Button>
                            <Typography variant="body2" color="text.secondary">Gửi xong, nhắn agent trong chat: “Đã review”.</Typography>
                        </Stack>
                    ) : (
                        <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap">
                            <Button variant="contained" color="success" disabled={busy || locked || info.images_missing > 0} onClick={onApprove} sx={{ textTransform: 'none' }}>
                                {busy ? <CircularProgress size={18} /> : 'Duyệt phần này'}
                            </Button>
                            {locked && <Typography variant="body2" color="text.secondary">Duyệt phần "{prevLabel}" trước.</Typography>}
                            {!locked && info.images_missing > 0 && <Typography variant="body2" color="text.secondary">Còn {info.images_missing} mục chưa có ảnh, chờ agent sinh xong.</Typography>}
                        </Stack>
                    )}
                    {notice && <Alert severity="success" sx={{ mt: 1.5 }}>{notice}</Alert>}
                </Box>
            )}
        </Paper>
    );
}

export default function PreProductionReviewPanel({ shortVideoId, onChanged }: Props) {
    const [view, setView] = React.useState<PreView | null>(null);
    const [error, setError] = React.useState('');
    const [loading, setLoading] = React.useState(true);
    const [busy, setBusy] = React.useState<PreScope | null>(null);
    const [marks, setMarks] = React.useState<Marks>(emptyMarks());
    const [notices, setNotices] = React.useState<Partial<Record<PreScope, string>>>({});
    const [zoom, setZoom] = React.useState('');
    const inited = React.useRef(false);

    const load = React.useCallback(async (silent: boolean) => {
        if (!silent) setLoading(true);
        try {
            const next = await fetchPreProduction(shortVideoId);
            setView(next);
            setError('');
            if (!inited.current) {
                inited.current = true;
                // Ghi chú đã gửi trước đó hiện lại để user thấy mình đã đánh dấu gì.
                const restored = emptyMarks();
                SCOPES.forEach((scope) => (next.review?.[scope] ?? []).forEach((item) => { restored[scope][item.ref] = item.comment_vi; }));
                setMarks(restored);
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Không đọc được dữ liệu duyệt');
        } finally {
            if (!silent) setLoading(false);
        }
    }, [shortVideoId]);

    React.useEffect(() => { inited.current = false; setMarks(emptyMarks()); void load(false); }, [load]);
    React.useEffect(() => {
        const timer = window.setInterval(() => { if (!document.hidden && busy === null) void load(true); }, POLL_MS);
        return () => window.clearInterval(timer);
    }, [load, busy]);

    const toggle = (scope: PreScope, ref: string) => setMarks((m) => {
        const next = { ...m, [scope]: { ...m[scope] } };
        if (ref in next[scope]) delete next[scope][ref]; else next[scope][ref] = '';
        return next;
    });
    const comment = (scope: PreScope, ref: string, text: string) => setMarks((m) => ({ ...m, [scope]: { ...m[scope], [ref]: text } }));

    const approve = async (scope: PreScope) => {
        setBusy(scope);
        try {
            await approvePreProduction(shortVideoId, scope);
            setNotices((n) => ({ ...n, [scope]: '' }));
            await load(true);
            onChanged?.();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Không duyệt được');
        } finally { setBusy(null); }
    };
    const send = async (scope: PreScope) => {
        setBusy(scope);
        try {
            const items = Object.entries(marks[scope]).map(([ref, text]) => ({ ref, status: 'fix' as const, comment_vi: text.trim() }));
            const res = await sendPreProductionReview(shortVideoId, scope, items);
            setNotices((n) => ({ ...n, [scope]: `Đã gửi ${res.fix_count} ghi chú. Nhắn agent trong chat: “Đã review”.` }));
            await load(true);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Không gửi được ghi chú');
        } finally { setBusy(null); }
    };

    if (loading && !view) return <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress /></Box>;
    if (!view) return <Alert severity="error" sx={{ m: 2 }}>{error || 'Không đọc được dữ liệu duyệt'}</Alert>;
    const info = view.preproduction;
    const viewOnly = !info.required;
    if (viewOnly && !info.parts?.treatment?.stored && !info.parts?.storyboard?.stored) return <Alert severity="info" sx={{ m: 2 }}>Video này không dùng bước duyệt kịch bản và storyboard (tạo trước khi có tính năng này hoặc đã tắt).</Alert>;

    const { treatment, storyboard, concepts } = view.data;
    const framesByShot = new Map<string, Frame>((storyboard?.frames ?? []).map((f) => [f.shot_id, f]));
    const status = (scope: PreScope) => info.parts[scope].status;
    const done = (scope: PreScope) => status(scope) === 'approved' || status(scope) === 'not_needed';
    const firstOpen = SCOPES.find((scope) => !done(scope));
    const guide = !firstOpen ? 'Bạn đã duyệt hết. Agent sẽ làm tiếp các bước dựng.'
        : !info.parts[firstOpen].stored ? `Đang chờ agent làm phần "${TITLES[firstOpen]}".`
            : `Việc của bạn: xem và duyệt phần "${TITLES[firstOpen]}".`;
    const markCount = (scope: PreScope) => Object.keys(marks[scope]).length;
    const prev = (scope: PreScope) => { const i = SCOPES.indexOf(scope); return i === 0 ? null : SCOPES[i - 1]; };
    const sectionProps = (scope: PreScope, index: number) => {
        const p = prev(scope);
        return {
            index, scope, info: info.parts[scope], prevLabel: p ? TITLES[p] : null, prevDone: p === null || done(p), markCount: markCount(scope),
            viewOnly, busy: busy === scope, notice: notices[scope], onApprove: () => void approve(scope), onSend: () => void send(scope),
        };
    };

    const beatCard = (beat: TreatmentBeat, i: number) => (
        <Paper key={beat.beat_id} variant="outlined" sx={{ p: 1.5 }} data-testid={`beat-${beat.beat_id}`}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                <Typography sx={{ fontWeight: 700 }}>Beat {i + 1}</Typography>
                <Chip size="small" variant="outlined" label={beat.purpose_vi} />
            </Stack>
            <Typography sx={{ mt: 0.75 }}>{beat.summary_vi}</Typography>
            <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5 }}>
                {beat.shots.map((s, n) => (
                    <li key={s.shot_id}><Typography variant="body2"><b>Shot {n + 1}</b> · {s.framing_vi}: {s.action_vi} <i>({s.emotion_vi})</i></Typography></li>
                ))}
            </Box>
            <FixToggle scope="treatment" refId={beat.beat_id} marks={marks} onToggle={toggle} onComment={comment} />
        </Paper>
    );

    return (
        <Stack gap={2} sx={{ p: { xs: 1.5, md: 3 } }}>
            <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap">
                <Typography variant="h5" sx={{ fontWeight: 700, flex: 1 }}>{view.title || `Video ${shortVideoId}`}</Typography>
                <Button size="small" startIcon={<RefreshIcon />} onClick={() => void load(true)} sx={{ textTransform: 'none' }}>Làm mới</Button>
            </Stack>
            <Stack direction="row" gap={1} flexWrap="wrap">
                {SCOPES.map((scope, i) => (
                    <Chip key={scope} label={`${i + 1}. ${info.parts[scope].label}: ${status(scope) === 'approved' ? 'đã duyệt' : status(scope) === 'not_needed' ? 'không cần' : status(scope) === 'changed' ? 'cần duyệt lại' : info.parts[scope].stored ? 'chờ bạn' : 'chờ agent'}`}
                        color={done(scope) ? 'success' : status(scope) === 'changed' ? 'warning' : info.parts[scope].stored ? 'primary' : 'default'} variant={done(scope) ? 'filled' : 'outlined'} />
                ))}
            </Stack>
            {viewOnly
                ? <Alert severity="warning">Bản xem thử: video này không bắt buộc duyệt tiền kỳ, nên không có nút duyệt và không chặn bước nào. Bạn chỉ đọc để đánh giá chất lượng.</Alert>
                : <Alert severity={firstOpen ? 'info' : 'success'}>{guide}</Alert>}
            {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

            <Section {...sectionProps('treatment', 1)}>
                {treatment && (
                    <Stack gap={1.5}>
                        <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'action.hover' }}>
                            <Typography variant="subtitle2" color="text.secondary">Kịch bản tổng</Typography>
                            <Typography sx={{ whiteSpace: 'pre-line' }}>{treatment.overall_vi}</Typography>
                        </Paper>
                        {treatment.beats.map(beatCard)}
                    </Stack>
                )}
            </Section>

            <Section {...sectionProps('storyboard', 2)}>
                {storyboard && treatment && (
                    <Stack gap={2}>
                        {treatment.beats.map((beat, i) => (
                            <Box key={beat.beat_id}>
                                <Typography sx={{ fontWeight: 700, mb: 0.5 }}>Beat {i + 1} <Typography component="span" variant="body2" color="text.secondary">· {beat.purpose_vi}</Typography></Typography>
                                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } }}>
                                    {beat.shots.map((shot, n) => {
                                        const frame = framesByShot.get(shot.shot_id);
                                        return (
                                            <Paper key={shot.shot_id} variant="outlined" sx={{ p: 1 }} data-testid={`frame-${shot.shot_id}`}>
                                                <ImageBox url={frame?.image_url} alt={`Beat ${i + 1} shot ${n + 1}`} onZoom={setZoom} />
                                                <Typography variant="body2" sx={{ mt: 0.75 }}><b>Shot {n + 1}.</b> {frame?.caption_vi ?? shot.action_vi}</Typography>
                                                <NeedChips needs={frame?.needs} />
                                                <FixToggle scope="storyboard" refId={shot.shot_id} marks={marks} onToggle={toggle} onComment={comment} />
                                            </Paper>
                                        );
                                    })}
                                </Box>
                            </Box>
                        ))}
                    </Stack>
                )}
            </Section>

            <Section {...sectionProps('concepts', 3)}>
                {status('concepts') === 'not_needed' && <Alert severity="success">Storyboard không có asset mới: mọi nhân vật, bối cảnh, đồ vật đều dùng lại từ kho. Bỏ qua phần này.</Alert>}
                {concepts && status('concepts') !== 'not_needed' && (
                    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
                        {concepts.assets.map((asset: ConceptAsset) => {
                            const key = `${asset.kind}:${asset.code}`;
                            return (
                                <Paper key={key} variant="outlined" sx={{ p: 1.5 }} data-testid={`asset-${key}`}>
                                    <Stack direction="row" gap={1} alignItems="center">
                                        <Chip size="small" label={ASSET_KIND_LABEL[asset.kind] ?? asset.kind} />
                                        <Typography sx={{ fontWeight: 700 }}>{asset.name_vi}</Typography>
                                    </Stack>
                                    {asset.note_vi && <Typography variant="body2" sx={{ mt: 0.5 }}>{asset.note_vi}</Typography>}
                                    <Box sx={{ display: 'grid', gap: 1, mt: 1, gridTemplateColumns: (asset.images?.length ?? 0) > 1 ? 'repeat(2, 1fr)' : '1fr' }}>
                                        {(asset.images?.length ? asset.images : [undefined]).map((url, n) => <ImageBox key={n} url={url} alt={`${asset.name_vi} ${n + 1}`} onZoom={setZoom} />)}
                                    </Box>
                                    <FixToggle scope="concepts" refId={key} marks={marks} onToggle={toggle} onComment={comment} />
                                </Paper>
                            );
                        })}
                    </Box>
                )}
            </Section>

            <Dialog open={Boolean(zoom)} onClose={() => setZoom('')} maxWidth="xl">
                <Box component="img" src={zoom} alt="Ảnh phóng to" onClick={() => setZoom('')} sx={{ maxWidth: '92vw', maxHeight: '90vh', display: 'block', cursor: 'zoom-out' }} />
            </Dialog>
        </Stack>
    );
}
