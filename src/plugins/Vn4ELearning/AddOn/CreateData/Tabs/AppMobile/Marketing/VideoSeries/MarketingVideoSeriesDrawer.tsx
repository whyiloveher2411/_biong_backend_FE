import React from 'react';
import {
    Alert, Box, Button, Chip, CircularProgress, List, ListItemButton, ListItemText, Stack, Tab, Table, TableBody, TableCell,
    TableHead, TableRow, Tabs, Tooltip, Typography,
} from '@mui/material';
import DrawerCustom from 'components/molecules/DrawerCustom';
import { useSearchParams } from 'react-router-dom';
import { openShortVideoAgentInSearchParams } from 'helpers/shortVideoAgentVideoDrawerUrl';
import { Series, SeriesEpisode, SeriesSummary, seriesCall } from './videoSeriesApi';
import SeriesFormDialog, { FormSpec } from './SeriesDialogs';
import SeriesBibleTab from './SeriesBibleTab';
import { VIDEO_SERIES_DRAWER_URL_PARAM, setVideoSeriesDrawer } from './videoSeriesUrl';

type Props = { open: boolean; onClose: () => void };

const SCOPES = [{ value: 'arc', label: 'Trong tuyến' }, { value: 'series', label: 'Cả series (vĩnh viễn)' }];

/** Series screen (button "Series" on the short video list, docs/short-video/series.md). */
export default function MarketingVideoSeriesDrawer({ open, onClose }: Props) {
    const [searchParams, setSearchParams] = useSearchParams();
    const param = searchParams.get(VIDEO_SERIES_DRAWER_URL_PARAM);
    const slug = param && param !== '1' ? param : '';
    const [list, setList] = React.useState<SeriesSummary[] | null>(null);
    const [series, setSeries] = React.useState<Series | null>(null);
    const [tab, setTab] = React.useState(0);
    const [form, setForm] = React.useState<FormSpec | null>(null);
    const [error, setError] = React.useState('');
    const [notice, setNotice] = React.useState('');

    const select = (value: string) => setSearchParams(setVideoSeriesDrawer(searchParams, value), { replace: true });
    const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

    const loadList = React.useCallback(() => seriesCall<{ series: SeriesSummary[] }>('list').then((r) => setList(r.series)).catch(fail), []);

    React.useEffect(() => {
        if (open) loadList();
    }, [open, loadList]);

    React.useEffect(() => {
        let alive = true;
        setSeries(null);
        setError('');
        setNotice('');
        if (open && slug) {
            seriesCall('get', { slug }).then((r) => alive && setSeries(r.series)).catch((e) => alive && fail(e));
        }
        return () => { alive = false; };
    }, [open, slug]);

    /** Run a write operation and show the series it returns. */
    const run = async (operation: string, body: Record<string, unknown>) => {
        setError('');
        const result = await seriesCall<ANY>(operation, { slug, ...body });
        if (result.series) setSeries(result.series);
        else setSeries((await seriesCall('get', { slug })).series);
        loadList();
        return result;
    };

    const createSeries = () => setForm({
        title: 'Series mới',
        fields: [
            { name: 'slug', label: 'Mã series', helper: 'Chữ thường, số, gạch (2–40 ký tự)' },
            { name: 'title', label: 'Tên series' },
        ],
        onSubmit: async (v) => {
            await seriesCall('create', { slug: v.slug, title: v.title });
            await loadList();
            select(v.slug);
        },
    });

    const editArc = (id = '') => {
        const arc = series?.arcs.find((a) => a.id === id);
        setForm({
            title: arc ? `Tuyến ${arc.id}` : 'Tuyến truyện mới',
            initial: arc ? { id: arc.id, title: arc.title, summary: arc.summary } : {},
            fields: [
                { name: 'id', label: 'Mã tuyến', disabled: Boolean(arc) },
                { name: 'title', label: 'Tên tuyến' },
                { name: 'summary', label: 'Tóm tắt', multiline: true },
            ],
            onSubmit: async (v) => { await run('update', { arcs: [v] }); },
        });
    };

    const editEpisode = (episode?: SeriesEpisode) => setForm({
        title: episode ? `Tập ${episode.key}` : 'Tập mới',
        initial: episode
            ? {
                key: episode.key, title: episode.title, mode: episode.mode, arc: episode.arc ?? '', position: String(episode.position ?? ''),
                after: episode.after ?? '', synopsis: episode.synopsis, plants: episode.plants,
            }
            : { mode: 'standalone' },
        fields: (values) => [
            { name: 'key', label: 'Mã tập', disabled: Boolean(episode) },
            { name: 'title', label: 'Tên tập' },
            { name: 'mode', label: 'Kiểu tập', options: [{ value: 'serial', label: 'Nối tiếp' }, { value: 'standalone', label: 'Độc lập' }] },
            ...(values.mode === 'serial'
                ? [
                    { name: 'arc', label: 'Tuyến', options: (series?.arcs ?? []).map((a) => ({ value: a.id, label: a.title })) },
                    { name: 'position', label: 'Vị trí trong tuyến (1, 2, 3…)' },
                ]
                : [{ name: 'after', label: 'Diễn ra sau tập (mã, có thể để trống)' }]),
            { name: 'synopsis', label: 'Tóm tắt', multiline: true },
            { name: 'plants', label: 'Gài / trả chi tiết', multiline: true },
        ],
        onSubmit: async (v) => { await run('update', { episodes: [{ ...v, position: Number(v.position || 0) }] }); },
    });

    const recordFacts = (episode: SeriesEpisode) => {
        const old = (series?.canon ?? []).filter((f) => f.episode === episode.key);
        const lines = (scope: string) => old.filter((f) => f.scope === scope).map((f) => f.fact).join('\n');
        setForm({
            title: `Ghi sổ sự kiện — ${episode.title}`,
            initial: { arc: lines('arc'), series: lines('series') },
            fields: [
                ...(episode.mode === 'serial' ? [{ name: 'arc', label: SCOPES[0].label, multiline: true, helper: 'Mỗi dòng một thay đổi lâu dài' }] : []),
                { name: 'series', label: SCOPES[1].label, multiline: true, helper: 'Mọi tập sau đều phải theo. Bấm Lưu là bạn đồng ý ghi.' },
            ],
            onSubmit: async (v) => {
                const facts = ['arc', 'series'].flatMap((scope) => (v[scope] ?? '').split('\n').map((fact) => fact.trim()).filter(Boolean)
                    .map((fact) => ({ fact, scope })));
                const confirmation = facts.some((f) => f.scope === 'series')
                    ? `Người dùng ghi trên màn hình Series (CMS): ${facts.filter((f) => f.scope === 'series').map((f) => f.fact).join(' | ')}`
                    : '';
                await run('record', { episode: episode.key, facts, user_confirmation: confirmation });
            },
        });
    };

    const publishAsset = (episode: SeriesEpisode) => setForm({
        title: `Phát hành asset từ video ${episode.short_video_id}`,
        submitLabel: 'Phát hành',
        fields: [
            { name: 'asset_id', label: 'Id hồ sơ trong video', helper: 'Id này là mã dùng chung: tập sau ghi đúng id là nhận sẵn.' },
            { name: 'note', label: 'Bản này có gì (tuỳ chọn)', multiline: true },
        ],
        onSubmit: async (v) => {
            const r = await run('asset-publish', { short_video_id: episode.short_video_id, asset_id: v.asset_id, note: v.note });
            setNotice(r.created ? `Đã phát hành ${v.asset_id} bản v${r.version}.` : `${v.asset_id} trùng bản v${r.version} đã có.`);
        },
    });

    const useAsset = (code: string) => setForm({
        title: `Đổi bản ${code} của một tập`,
        submitLabel: 'Áp dụng',
        fields: [
            {
                name: 'video', label: 'Tập',
                options: (series?.episodes ?? []).filter((e) => e.short_video_id).map((e) => ({ value: String(e.short_video_id), label: `${e.key} · video ${e.short_video_id}` })),
            },
            {
                name: 'version', label: 'Bản',
                options: (series?.assets.find((a) => a.code === code)?.versions ?? []).map((v) => ({ value: String(v.v), label: `v${v.v} ${v.note}` })),
            },
        ],
        onSubmit: async (v) => {
            const r = await run('asset-use', { short_video_id: Number(v.video), asset_id: code, version: Number(v.version || 0) || null });
            setNotice(`Video ${v.video}: ${r.applied.join(', ')}. Beat đã lưu dùng asset này cần dựng/lưu lại.`);
        },
    });

    const arrange = async () => {
        try {
            const r = await run('schedule', {});
            const moved = Object.keys(r.moved ?? {});
            setNotice(moved.length ? `Đã đổi ngày: ${moved.join(', ')}.` : 'Lịch đã đúng thứ tự, không đổi gì.');
        } catch (e) { fail(e); }
    };

    const openVideo = (id: number) => setSearchParams(openShortVideoAgentInSearchParams(searchParams, id));
    const arcName = (episode: SeriesEpisode) => (episode.mode === 'serial'
        ? `${series?.arcs.find((a) => a.id === episode.arc)?.title ?? episode.arc} · ${episode.position}`
        : `Độc lập${episode.after ? ` · sau ${episode.after}` : ''}`);

    const status = (e: SeriesEpisode) => {
        if (e.needs_review) return <Tooltip title={e.needs_review}><Chip size="small" color="warning" label="Cần xem lại" /></Tooltip>;
        if (e.recorded_at) return <Chip size="small" color="success" label="Đã ghi sổ" />;
        if (e.blocked) return <Tooltip title={e.blocked}><Chip size="small" label="Chờ tập trước" /></Tooltip>;
        return <Chip size="small" variant="outlined" label={e.short_video_id ? 'Đang làm' : 'Chưa làm'} />;
    };

    const button = { textTransform: 'none' } as const;

    const episodesTab = series && (
        <Stack spacing={2}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                <Button variant="contained" size="small" sx={button} onClick={() => editEpisode()}>Thêm tập</Button>
                <Button variant="outlined" size="small" sx={button} onClick={() => editArc()}>Thêm tuyến</Button>
                <Button variant="outlined" size="small" sx={button} onClick={arrange}>Xếp lịch theo tuyến</Button>
                {series.arcs.map((a) => (
                    <Tooltip key={a.id} title={a.summary || 'Sửa tuyến'}><Chip label={`Tuyến: ${a.title}`} onClick={() => editArc(a.id)} /></Tooltip>
                ))}
            </Box>
            {series.warnings.map((w) => <Alert key={w} severity="warning">{w}</Alert>)}
            <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Tập</TableCell><TableCell>Tuyến</TableCell><TableCell>Trạng thái</TableCell>
                            <TableCell>Lịch đăng</TableCell><TableCell>Video</TableCell><TableCell align="right">Việc</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {series.episodes.map((e) => (
                            <TableRow key={e.key} hover>
                                <TableCell>
                                    <Typography variant="body2" fontWeight={600}>{e.title}</Typography>
                                    <Typography variant="caption" color="text.secondary">{e.key}</Typography>
                                </TableCell>
                                <TableCell>{arcName(e)}</TableCell>
                                <TableCell>{status(e)}</TableCell>
                                <TableCell>{e.planned_at ?? '—'}</TableCell>
                                <TableCell>
                                    {e.short_video_id
                                        ? <Button size="small" sx={button} onClick={() => openVideo(e.short_video_id as number)}>#{e.short_video_id}</Button>
                                        : (
                                            <Tooltip title="Sao chép lệnh để agent tạo video của tập này">
                                                <Button size="small" sx={button} onClick={() => {
                                                    navigator.clipboard.writeText(`/biong-video-html-3d làm tập ${e.key} của series ${series.slug}`);
                                                    setNotice('Đã sao chép lệnh tạo video.');
                                                }}>Sao chép lệnh</Button>
                                            </Tooltip>
                                        )}
                                </TableCell>
                                <TableCell align="right">
                                    <Button size="small" sx={button} onClick={() => editEpisode(e)}>Sửa</Button>
                                    {e.short_video_id ? <Button size="small" sx={button} onClick={() => recordFacts(e)}>Ghi sổ</Button> : null}
                                    {e.short_video_id ? <Button size="small" sx={button} onClick={() => publishAsset(e)}>Phát hành asset</Button> : null}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Box>
            {!series.episodes.length ? <Typography color="text.secondary">Chưa có tập nào.</Typography> : null}
        </Stack>
    );

    const assetsTab = series && (series.assets.length ? (
        <Table size="small">
            <TableHead><TableRow><TableCell>Mã</TableCell><TableCell>Loại</TableCell><TableCell>Các bản</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
                {series.assets.map((a) => (
                    <TableRow key={a.code}>
                        <TableCell><Typography variant="body2" fontWeight={600}>{a.name}</Typography><Typography variant="caption">{a.code}</Typography></TableCell>
                        <TableCell>{({ character: 'Nhân vật', environment: 'Bối cảnh', object: 'Đồ vật' } as Record<string, string>)[a.kind] ?? a.kind}</TableCell>
                        <TableCell>{a.versions.map((v) => <Typography key={v.v} variant="body2">v{v.v} · video {v.from_video}{v.note ? ` · ${v.note}` : ''}</Typography>)}</TableCell>
                        <TableCell align="right"><Button size="small" sx={button} onClick={() => useAsset(a.code)}>Đổi bản cho tập</Button></TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    ) : <Typography color="text.secondary">Chưa có asset dùng chung. Dựng trong một tập rồi bấm “Phát hành asset” ở tab Tập.</Typography>);

    const canonTab = series && (series.canon.length ? (
        <Table size="small">
            <TableHead><TableRow><TableCell>Tập</TableCell><TableCell>Phạm vi</TableCell><TableCell>Sự kiện</TableCell></TableRow></TableHead>
            <TableBody>
                {series.canon.map((f) => (
                    <TableRow key={`${f.episode}-${f.scope}-${f.fact}`}>
                        <TableCell>{f.episode}</TableCell>
                        <TableCell>{f.scope === 'series' ? 'Cả series' : 'Trong tuyến'}</TableCell>
                        <TableCell>{f.fact}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    ) : <Typography color="text.secondary">Sổ sự kiện còn trống.</Typography>);

    return (
        <DrawerCustom
            open={open}
            onClose={onClose}
            title="Series video"
            width={1280}
            sx={{ zIndex: 1250, '& .MuiDrawer-paper': { width: 'min(1280px, 100vw)' } }}
        >
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, p: 2 }}>
                <Box sx={{ width: { xs: '100%', md: 240 }, flexShrink: 0 }}>
                    <Button variant="contained" fullWidth sx={button} onClick={createSeries}>Series mới</Button>
                    {list === null ? <Box sx={{ p: 2, textAlign: 'center' }}><CircularProgress size={24} /></Box> : (
                        <List dense>
                            {list.map((s) => (
                                <ListItemButton key={s.slug} selected={s.slug === slug} onClick={() => select(s.slug)}>
                                    <ListItemText primary={s.title} secondary={`${s.episodes} tập · ${s.arcs} tuyến`} />
                                </ListItemButton>
                            ))}
                        </List>
                    )}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    {error ? <Alert severity="error" sx={{ mb: 1 }} onClose={() => setError('')}>{error}</Alert> : null}
                    {notice ? <Alert severity="info" sx={{ mb: 1 }} onClose={() => setNotice('')}>{notice}</Alert> : null}
                    {!slug ? <Typography color="text.secondary">{list?.length ? 'Chọn một series ở bên trái.' : 'Chưa có series nào.'}</Typography> : null}
                    {slug && !series && !error ? <CircularProgress size={24} /> : null}
                    {series ? (
                        <>
                            <Typography variant="h4">{series.title}</Typography>
                            <Typography variant="caption" color="text.secondary">{series.slug}</Typography>
                            <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{ mb: 2 }}>
                                <Tab label={`Tập (${series.episodes.length})`} sx={button} />
                                <Tab label="Hồ sơ chung" sx={button} />
                                <Tab label={`Asset dùng chung (${series.assets.length})`} sx={button} />
                                <Tab label={`Sổ sự kiện (${series.canon.length})`} sx={button} />
                            </Tabs>
                            {tab === 0 ? episodesTab : null}
                            {tab === 1 ? <SeriesBibleTab key={series.slug} series={series} onSave={async (body) => { await run('update', body); setNotice('Đã lưu hồ sơ series.'); }} /> : null}
                            {tab === 2 ? assetsTab : null}
                            {tab === 3 ? canonTab : null}
                        </>
                    ) : null}
                </Box>
            </Box>
            {form ? <SeriesFormDialog key={form.title} spec={form} onClose={() => setForm(null)} onError={() => undefined} /> : null}
        </DrawerCustom>
    );
}
