import React from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Link,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useFloatingMessages } from 'hook/useFloatingMessages';
import { fetchShortVariants, type ShortPart, type ShortVariantsResponse } from './shortVariantsApi';
import type { useAgentVideoContent } from './useAgentVideoContent';

type Props = {
    state: ReturnType<typeof useAgentVideoContent>;
};

const PLATFORM_LABELS: Record<string, string> = {
    youtube_shorts: 'YouTube Shorts',
};

function formatTime(value?: string): string {
    if (!value) {
        return '';
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

function formatSec(sec: number | null): string {
    if (sec == null) {
        return '';
    }
    const total = Math.round(sec);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function blockedText(part: ShortPart): string {
    const lines: string[] = [];
    if (part.blocked.not_built?.length) {
        lines.push(`Chưa dựng HTML: ${part.blocked.not_built.join(', ')}`);
    }
    if (part.blocked.missing_audio?.length) {
        lines.push(`Chưa có giọng: ${part.blocked.missing_audio.join(', ')}`);
    }
    return lines.join(' · ');
}

export default function ShortVideoAgentShortsPanel({ state }: Props) {
    const { showMessage } = useFloatingMessages();
    const id = state.shortVideoId;
    const [data, setData] = React.useState<ShortVariantsResponse | null>(null);
    const [error, setError] = React.useState('');
    const [loading, setLoading] = React.useState(false);

    const load = React.useCallback(() => {
        if (id <= 0) {
            return;
        }
        setLoading(true);
        setError('');
        fetchShortVariants(id)
            .then(setData)
            .catch((err: unknown) => { setError(err instanceof Error ? err.message : String(err)); })
            .finally(() => { setLoading(false); });
    }, [id]);

    React.useEffect(() => { load(); }, [load]);

    const copy = (text: string, label: string) => {
        void navigator.clipboard.writeText(text).then(
            () => { showMessage(`Đã copy ${label}`, 'success'); },
            () => { showMessage('Không copy được', 'error'); },
        );
    };

    return (
        <Box sx={{ p: 2, height: '100%', overflow: 'auto' }}>
            <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                        {data
                            ? `Giới hạn cứng: ${data.limits.platform === 'youtube_shorts' ? 'YouTube Shorts' : data.limits.platform} ${data.limits.hard_max_sec} s tính cả thẻ kết (${data.limits.endcard_sec} s); mong muốn từ ${data.limits.soft_min_sec} s. Khung mặc định 4:5. Render và đăng do agent làm: copy prompt rồi dán vào Claude.`
                            : 'Các phần Short 9:16 của video: đã làm, đã đăng ở đâu, prompt để render / đăng.'}
                    </Typography>
                    <Button size="small" startIcon={<RefreshIcon fontSize="small" />} onClick={load} disabled={loading} sx={{ textTransform: 'none', flexShrink: 0 }}>
                        Tải lại
                    </Button>
                </Stack>
                {loading && !data ? <CircularProgress size={24} sx={{ alignSelf: 'center' }} /> : null}
                {error ? <Alert severity="error">{error}</Alert> : null}
                {data && !data.enabled ? (
                    <Alert severity="info">
                        {data.ineligible || 'Video chưa bật biến thể Short.'} Bật bằng short_variant enable (MCP) hoặc
                        {' `php scripts/social-publish/short-variant.php enable --video='}{id}{'`.'}
                    </Alert>
                ) : null}
                {data?.hint ? <Alert severity="warning">{data.hint}</Alert> : null}
                {data && data.parts.length === 0 && !data.hint ? (
                    <Alert severity="info">Chưa có kế hoạch phần Short (video chưa chia beat).</Alert>
                ) : null}
                {data?.parts.map((part) => {
                    const made = part.status === 'made';
                    const blocked = blockedText(part);
                    const postedEntries = Object.entries(part.posted ?? {});
                    return (
                        <Box key={part.part} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
                                <Typography variant="subtitle2" sx={{ flex: 1, minWidth: 140 }}>
                                    {`Short phần ${part.part}/${part.of}`}
                                </Typography>
                                <Chip
                                    size="small"
                                    color={made ? 'success' : part.status === 'file_missing' ? 'error' : 'default'}
                                    label={made ? 'Đã làm' : part.status === 'file_missing' ? 'Mất file' : 'Chưa làm'}
                                />
                                <Chip size="small" variant="outlined" label={formatSec(made ? part.duration_sec : part.total_sec) || '—'} />
                            </Stack>
                            <Typography variant="caption" color="text.secondary" component="div">
                                {`Beat: ${part.beats.join(', ')}`}
                                {part.soft_note ? ` · ${part.soft_note}` : ''}
                                {made && part.made_at ? ` · làm lúc ${formatTime(part.made_at)}` : ''}
                            </Typography>
                            {made && part.video_url ? (
                                <Box sx={{ mt: 1 }}>
                                    <video
                                        src={part.video_url}
                                        controls
                                        preload="none"
                                        style={{ maxHeight: 320, maxWidth: '100%', borderRadius: 4, background: '#000' }}
                                    />
                                </Box>
                            ) : null}
                            {!made && blocked ? (
                                <Alert severity="warning" sx={{ mt: 1 }}>{blocked}</Alert>
                            ) : null}
                            {!made && !blocked && part.needs_beat_render.length ? (
                                <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
                                    {`Cần render lại beat trước: ${part.needs_beat_render.join(', ')} (prompt bên dưới tự làm).`}
                                </Typography>
                            ) : null}
                            <Box sx={{ mt: 1 }}>
                                <Typography variant="caption" color="text.secondary" component="div">Đã đăng</Typography>
                                {postedEntries.length === 0 ? (
                                    <Chip size="small" variant="outlined" label="Chưa đăng nền tảng nào" sx={{ mt: 0.25 }} />
                                ) : (
                                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.25 }}>
                                        {postedEntries.map(([platform, post]) => (
                                            <Chip
                                                key={platform}
                                                size="small"
                                                color={post.scheduled ? 'warning' : 'success'}
                                                component="a"
                                                clickable
                                                href={post.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                label={`${PLATFORM_LABELS[platform] ?? platform}: ${post.scheduled ? `hẹn lịch ${formatTime(post.scheduled_at)}` : `đã đăng ${formatTime(post.posted_at)}`}`}
                                            />
                                        ))}
                                    </Stack>
                                )}
                                {postedEntries.map(([platform, post]) => (
                                    <Link key={`${platform}-url`} href={post.url} target="_blank" rel="noopener noreferrer" variant="caption" sx={{ display: 'block', wordBreak: 'break-all' }}>
                                        {post.url}
                                    </Link>
                                ))}
                            </Box>
                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
                                <Tooltip title="Dán vào Claude để làm (hoặc làm lại) Short phần này; không đăng">
                                    <Button size="small" variant={made ? 'outlined' : 'contained'} startIcon={<ContentCopyIcon fontSize="small" />} onClick={() => { copy(part.prompts.render, 'prompt render'); }} sx={{ textTransform: 'none' }}>
                                        {made ? 'Copy prompt làm lại' : 'Copy prompt render'}
                                    </Button>
                                </Tooltip>
                                <Tooltip title="Chỉ kiểm / render lại beat của phần này, chạy trong thư mục _biong_backend">
                                    <Button size="small" variant="outlined" startIcon={<ContentCopyIcon fontSize="small" />} onClick={() => { copy(part.prompts.render_shell, 'lệnh shell'); }} sx={{ textTransform: 'none' }}>
                                        Copy lệnh shell
                                    </Button>
                                </Tooltip>
                                <Tooltip title={made ? 'Dán vào Claude để đăng phần này lên YouTube Shorts' : 'Cần làm Short phần này trước'}>
                                    <span>
                                        <Button size="small" variant="outlined" disabled={!made} startIcon={<ContentCopyIcon fontSize="small" />} onClick={() => { copy(part.prompts.publish, 'prompt đăng'); }} sx={{ textTransform: 'none' }}>
                                            Copy prompt đăng
                                        </Button>
                                    </span>
                                </Tooltip>
                            </Stack>
                        </Box>
                    );
                })}
            </Stack>
        </Box>
    );
}
