import React from 'react';
import { Box, Button, Chip, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { LoadingButton } from '@mui/lab';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ClearIcon from '@mui/icons-material/Clear';
import EditIcon from '@mui/icons-material/Edit';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import useAjax from 'hook/useApi';

/**
 * Feedback nhanh trên video beat (09/12/2026, docs/short-video/beat-feedback.md).
 * User vừa xem vừa gõ feedback gắn với một giây / một khoảng giây / không gắn thời điểm; agent đọc bằng
 * `scripts/beat-html/beat-feedback.php`, chụp khung hình đúng giây, sửa xong thì xoá hẳn feedback.
 */
type FeedbackKind = 'point' | 'range' | 'general';

export type BeatFeedbackItem = {
    id: string;
    beat: string;
    kind: FeedbackKind;
    at?: number;
    from?: number;
    to?: number;
    text: string;
};

const API = 'plugin/vn4-e-learning/app-mobile/marketing/beat-feedback';

export function formatFeedbackTime(item: Pick<BeatFeedbackItem, 'kind' | 'at' | 'from' | 'to'>): string {
    const f = (n?: number) => `${(n ?? 0).toFixed(1)}s`;
    if (item.kind === 'point') return f(item.at);
    if (item.kind === 'range') return `${f(item.from)} – ${f(item.to)}`;
    return 'Chung';
}

type Props = {
    shortVideoId: number;
    beatId: string;
    videoRef: React.RefObject<HTMLVideoElement>;
};

export default function BeatVideoFeedbackPanel({ shortVideoId, beatId, videoRef }: Props) {
    const api = useAjax();
    const ajaxRef = React.useRef(api.ajax);
    ajaxRef.current = api.ajax;

    const [items, setItems] = React.useState<BeatFeedbackItem[]>([]);
    // Hai ô giây: trống cả hai = chung; chỉ ô đầu = một điểm; đủ hai ô = khoảng.
    const [from, setFrom] = React.useState('');
    const [to, setTo] = React.useState('');
    const num = (v: string) => (v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
    const a = num(from);
    const b = num(to);
    const kind: FeedbackKind = a === null && b === null ? 'general' : a !== null && b !== null ? 'range' : 'point';
    const pointAt = a !== null ? a : b;
    const [text, setText] = React.useState('');
    const [editingId, setEditingId] = React.useState<string | null>(null);
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState('');

    const currentSec = React.useCallback(() => {
        const t = videoRef.current?.currentTime ?? 0;
        return (Math.round(t * 10) / 10).toFixed(1);
    }, [videoRef]);

    const load = React.useCallback(() => {
        ajaxRef.current({
            url: `${API}/get`,
            method: 'POST',
            data: { short_video_id: shortVideoId, beat_id: beatId },
            loading: false,
            success: (res: { success?: boolean; items?: BeatFeedbackItem[] }) => {
                if (res?.success) setItems(Array.isArray(res.items) ? res.items : []);
            },
        });
    }, [shortVideoId, beatId]);

    // Mở lại popup / agent đã xoá feedback → danh sách luôn lấy lại từ server.
    React.useEffect(() => {
        load();
    }, [load]);

    const resetForm = React.useCallback(() => {
        setText('');
        setFrom('');
        setTo('');
        setEditingId(null);
        setError('');
    }, []);

    // Bấm vào ô nhập: tạm dừng video và điền sẵn giây hiện tại (chỉ khi ô còn trống).
    const handleFocusText = React.useCallback(() => {
        const v = videoRef.current;
        if (v && !v.paused) v.pause();
        if (from === '' && to === '' && !editingId) setFrom(currentSec());
    }, [videoRef, currentSec, from, to, editingId]);

    const handleSave = React.useCallback(() => {
        const body = text.trim();
        if (!body) {
            setError('Nhập nội dung feedback');
            return;
        }
        setError('');
        setSaving(true);
        ajaxRef.current({
            url: `${API}/save`,
            method: 'POST',
            data: {
                short_video_id: shortVideoId,
                beat_id: beatId,
                id: editingId || '',
                kind,
                at: kind === 'point' ? pointAt : undefined,
                from: kind === 'range' ? a : undefined,
                to: kind === 'range' ? b : undefined,
                text: body,
            },
            loading: false,
            success: (res: { success?: boolean; items?: BeatFeedbackItem[] }) => {
                setSaving(false);
                if (!res?.success) return;
                setItems(Array.isArray(res.items) ? res.items : []);
                resetForm();
            },
            error: () => setSaving(false),
        });
    }, [text, kind, pointAt, a, b, editingId, shortVideoId, beatId, resetForm]);

    const handleDelete = React.useCallback(
        (id: string) => {
            ajaxRef.current({
                url: `${API}/delete`,
                method: 'POST',
                data: { short_video_id: shortVideoId, beat_id: beatId, id },
                loading: false,
                success: (res: { success?: boolean; items?: BeatFeedbackItem[] }) => {
                    if (res?.success) setItems(Array.isArray(res.items) ? res.items : []);
                    if (editingId === id) resetForm();
                },
            });
        },
        [shortVideoId, beatId, editingId, resetForm],
    );

    const handleEdit = React.useCallback((item: BeatFeedbackItem) => {
        setEditingId(item.id);
        setFrom(item.kind === 'point' ? String(item.at ?? '') : item.from != null ? String(item.from) : '');
        setTo(item.to != null ? String(item.to) : '');
        setText(item.text);
        setError('');
    }, []);

    const handleSeek = React.useCallback(
        (item: BeatFeedbackItem) => {
            const v = videoRef.current;
            const t = item.kind === 'point' ? item.at : item.kind === 'range' ? item.from : undefined;
            if (v && t != null) {
                v.currentTime = t;
                v.pause();
            }
        },
        [videoRef],
    );

    const timeField = (label: string, value: string, set: (v: string) => void) => (
        <TextField
            size="small"
            label={label}
            value={value}
            onChange={(e) => set(e.target.value.replace(/[^0-9.]/g, ''))}
            sx={{ width: 150 }}
            inputProps={{ inputMode: 'decimal' }}
            InputProps={{
                endAdornment: (
                    <>
                        <Tooltip title="Lấy giây đang xem">
                            <IconButton size="small" onClick={() => set(currentSec())}>
                                <MyLocationIcon fontSize="inherit" />
                            </IconButton>
                        </Tooltip>
                        {value !== '' && (
                            <Tooltip title="Xoá">
                                <IconButton size="small" edge="end" onClick={() => set('')}>
                                    <ClearIcon fontSize="inherit" />
                                </IconButton>
                            </Tooltip>
                        )}
                    </>
                ),
            }}
        />
    );

    return (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                {timeField('Từ giây', from, setFrom)}
                {timeField('Đến giây', to, setTo)}
                <Typography variant="caption" color="text.secondary">
                    {kind === 'general'
                        ? 'Không chọn giây = feedback chung'
                        : kind === 'point'
                          ? `Tại ${pointAt?.toFixed(1)}s (thêm "Đến giây" nếu là một khoảng)`
                          : `Khoảng ${Math.min(a as number, b as number).toFixed(1)}s – ${Math.max(a as number, b as number).toFixed(1)}s`}
                </Typography>
            </Stack>
            <TextField
                multiline
                minRows={2}
                maxRows={6}
                fullWidth
                size="small"
                placeholder="Gõ feedback (Ctrl/Cmd + Enter để lưu)"
                value={text}
                error={Boolean(error)}
                helperText={error || ' '}
                onFocus={handleFocusText}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        handleSave();
                    }
                    e.stopPropagation();
                }}
            />
            <Stack direction="row" spacing={1} justifyContent="flex-end">
                {editingId && (
                    <Button size="small" onClick={resetForm} sx={{ textTransform: 'none' }}>
                        Huỷ sửa
                    </Button>
                )}
                <LoadingButton size="small" variant="contained" loading={saving} onClick={handleSave} sx={{ textTransform: 'none' }}>
                    {editingId ? 'Cập nhật feedback' : 'Lưu feedback'}
                </LoadingButton>
            </Stack>

            <Typography variant="subtitle2">
                Feedback chưa sửa ({items.length})
            </Typography>
            {items.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                    Không có. Agent xoá feedback khỏi danh sách ngay khi sửa xong.
                </Typography>
            ) : (
                <Stack spacing={1} sx={{ maxHeight: 220, overflowY: 'auto' }}>
                    {items.map((item) => (
                        <Box
                            key={item.id}
                            sx={{
                                display: 'flex',
                                gap: 1,
                                alignItems: 'flex-start',
                                p: 1,
                                borderRadius: 1,
                                border: 1,
                                borderColor: editingId === item.id ? 'primary.main' : 'divider',
                            }}
                        >
                            <Chip
                                size="small"
                                label={formatFeedbackTime(item)}
                                color={item.kind === 'general' ? 'default' : 'primary'}
                                variant={item.kind === 'general' ? 'outlined' : 'filled'}
                                onClick={item.kind === 'general' ? undefined : () => handleSeek(item)}
                                sx={{ flexShrink: 0 }}
                            />
                            <Typography variant="body2" sx={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                {item.text}
                            </Typography>
                            <IconButton size="small" onClick={() => handleEdit(item)}>
                                <EditIcon fontSize="inherit" />
                            </IconButton>
                            <IconButton size="small" onClick={() => handleDelete(item.id)}>
                                <DeleteOutlineIcon fontSize="inherit" />
                            </IconButton>
                        </Box>
                    ))}
                </Stack>
            )}
        </Box>
    );
}
