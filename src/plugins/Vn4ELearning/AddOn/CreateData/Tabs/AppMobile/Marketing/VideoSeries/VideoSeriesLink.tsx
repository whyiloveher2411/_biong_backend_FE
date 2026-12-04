import React from 'react';
import { Alert, Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Series, SeriesLabel, SeriesSummary, seriesCall } from './videoSeriesApi';

const menu = { MenuProps: { sx: { zIndex: 1600 } } };

/** Which series a video belongs to, with attach / detach (workflow drawer and calendar detail). */
export default function VideoSeriesLink({ videoId, onChanged }: { videoId: number; onChanged?: () => void }) {
    const [label, setLabel] = React.useState<SeriesLabel | null | undefined>(undefined);
    const [list, setList] = React.useState<SeriesSummary[] | null>(null);
    const [slug, setSlug] = React.useState('');
    const [series, setSeries] = React.useState<Series | null>(null);
    const [episode, setEpisode] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [message, setMessage] = React.useState<{ severity: 'error' | 'warning'; text: string } | null>(null);

    const fail = (e: unknown) => setMessage({ severity: 'error', text: e instanceof Error ? e.message : String(e) });

    React.useEffect(() => {
        let alive = true;
        setLabel(undefined); setList(null); setSlug(''); setMessage(null);
        seriesCall<{ label: SeriesLabel | null }>('of-video', { short_video_id: videoId })
            .then((r) => alive && setLabel(r.label)).catch((e) => alive && fail(e));
        return () => { alive = false; };
    }, [videoId]);

    React.useEffect(() => {
        let alive = true;
        setSeries(null); setEpisode('');
        if (slug) seriesCall('get', { slug }).then((r) => alive && setSeries(r.series)).catch((e) => alive && fail(e));
        return () => { alive = false; };
    }, [slug]);

    const send = async (operation: 'link' | 'unlink', body: Record<string, unknown>) => {
        setBusy(true); setMessage(null);
        try {
            const r = await seriesCall<{ label: SeriesLabel | null; drift: string[] }>(operation, { ...body, short_video_id: videoId });
            setLabel(r.label); setList(null); setSlug('');
            if (r.drift.length) {
                setMessage({ severity: 'warning', text: `Cấu hình video lệch series (sửa trước khi viết / đọc lời): ${r.drift.join('; ')}` });
            }
            onChanged?.();
        } catch (e) { fail(e); } finally { setBusy(false); }
    };

    const button = { textTransform: 'none' } as const;
    const free = (series?.episodes ?? []).filter((e) => !e.short_video_id);

    return (
        <Box sx={{ mb: 1.5, p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
            <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
                <Typography variant="subtitle2" sx={{ minWidth: 96 }}>Series</Typography>
                {label === undefined ? <Typography variant="body2" color="text.secondary">Đang xem…</Typography> : null}
                {label ? (
                    <>
                        <Chip size="small" color="primary" label={`${label.title} · tập ${label.episode}${label.position ? ` (#${label.position})` : ''}: ${label.episode_title}`} />
                        <Button size="small" color="inherit" sx={button} disabled={busy} onClick={() => {
                            if (window.confirm('Gỡ video khỏi series? Sự kiện đã ghi sổ của tập này sẽ bị xoá.')) send('unlink', {});
                        }}>Gỡ khỏi series</Button>
                    </>
                ) : null}
                {label === null && list === null ? (
                    <>
                        <Typography variant="body2" color="text.secondary">Không thuộc series nào</Typography>
                        <Button size="small" variant="outlined" sx={button} onClick={() => {
                            seriesCall<{ series: SeriesSummary[] }>('list').then((r) => setList(r.series)).catch(fail);
                        }}>Gắn vào series</Button>
                    </>
                ) : null}
                {label === null && list !== null ? (
                    list.length ? (
                        <>
                            <TextField select size="small" label="Series" value={slug} onChange={(e) => setSlug(e.target.value)} sx={{ minWidth: 200 }} SelectProps={menu}>
                                {list.map((s) => <MenuItem key={s.slug} value={s.slug}>{s.title}</MenuItem>)}
                            </TextField>
                            <TextField select size="small" label="Tập" value={episode} onChange={(e) => setEpisode(e.target.value)} sx={{ minWidth: 180 }} disabled={!series}
                                helperText={series && !free.length ? 'Mọi tập đã có video: thêm tập ở màn hình Series' : undefined} SelectProps={menu}>
                                {free.map((e) => <MenuItem key={e.key} value={e.key}>{`${e.key} · ${e.title}`}</MenuItem>)}
                            </TextField>
                            <Button size="small" variant="contained" sx={button} disabled={!episode || busy} onClick={() => send('link', { slug, episode })}>Gắn</Button>
                            <Button size="small" color="inherit" sx={button} onClick={() => { setList(null); setSlug(''); }}>Huỷ</Button>
                        </>
                    ) : <Typography variant="body2">Chưa có series nào: tạo ở nút “Series” của danh sách short video.</Typography>
                ) : null}
            </Stack>
            {message ? <Alert severity={message.severity} sx={{ mt: 1 }}>{message.text}</Alert> : null}
        </Box>
    );
}
