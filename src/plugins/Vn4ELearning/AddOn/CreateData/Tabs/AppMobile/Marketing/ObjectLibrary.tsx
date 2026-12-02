import React from 'react';
import {Alert, Box, Button, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import {postJson} from './AgentVideo/agentVideoApi';
import SceneAssetHtmlPreview from './AgentVideo/SceneAssetHtmlPreview';

/** Reviewed detailed objects shared between videos (scripts/beat-html/object-library, docs/short-video/object-assets.md). */
type ObjectItem = {
    code: string; name: string; tags?: string[]; size?: number[]; parts_count?: number; inner?: string[]; states?: string[];
    triangles?: number; sources?: {title?: string; url?: string}[]; from_video?: number; asset_id?: string; created_at?: string;
};

const BASE = 'plugin/vn4-e-learning/app-mobile/marketing/object-library';

export default function ObjectLibrary({open, onCount}: {open: boolean; onCount?: (n: number) => void}) {
    const [items, setItems] = React.useState<ObjectItem[] | null>(null);
    const [error, setError] = React.useState('');
    const [query, setQuery] = React.useState('');
    const [preview, setPreview] = React.useState<{code: string; name: string; html: string; spec: string} | null>(null);
    const [loadingCode, setLoadingCode] = React.useState('');

    React.useEffect(() => {
        if (!open) return;
        let alive = true;
        postJson(`${BASE}/list`, {}).then((res) => {
            const r = res as unknown as {success?: boolean; items?: ObjectItem[]};
            if (!alive) return;
            if (!r.success) { setError('Không đọc được kho đồ vật'); return; }
            setItems(r.items || []); onCount?.((r.items || []).length);
        }, () => alive && setError('Không đọc được kho đồ vật'));
        return () => { alive = false; };
    }, [open, onCount]);

    const openPreview = async (it: ObjectItem) => {
        setLoadingCode(it.code); setError('');
        try {
            const r = (await postJson(`${BASE}/preview`, {code: it.code})) as unknown as {success?: boolean; html?: string; spec?: string; message?: {content?: string}};
            if (!r.success || !r.html) throw new Error(r.message?.content || 'Không mở được preview');
            setPreview({code: it.code, name: it.name, html: r.html, spec: r.spec || ''});
        } catch (e) { setError(e instanceof Error ? e.message : 'Lỗi'); } finally { setLoadingCode(''); }
    };

    const q = query.trim().toLowerCase();
    const visible = (items || []).filter((it) => !q || `${it.code} ${it.name} ${(it.tags || []).join(' ')}`.toLowerCase().includes(q));

    return <Stack spacing={1.5}>
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        <TextField size="small" label="Tìm đồ vật (tên, mã, tag)" value={query} onChange={(e) => setQuery(e.target.value)}/>
        {items === null && !error && <CircularProgress size={22}/>}
        {items !== null && items.length === 0 && <Alert severity="info">Kho đồ vật chi tiết còn trống. Đồ vật dựng xong trong một video (qua kiểm tra + review độc lập) được thêm bằng <code>php scripts/beat-html/object-asset.php library-add</code>; video sau tìm bằng <code>library-find</code> và dùng lại bằng <code>library-use</code>.</Alert>}
        <Box sx={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 1.25}}>
            {visible.map((it) => <Box key={it.code} sx={{border: 1, borderColor: 'divider', borderLeft: '4px solid', borderLeftColor: 'warning.main', borderRadius: 1.5, p: 1.25}}>
                <Stack direction="row" spacing={1} alignItems="center">
                    <Inventory2OutlinedIcon color="warning"/>
                    <Box sx={{minWidth: 0, flex: 1}}>
                        <Typography variant="body2" fontWeight={700} noWrap>{it.name}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{fontFamily: 'monospace'}}>{it.code}</Typography>
                    </Box>
                </Stack>
                <Typography variant="caption" color="text.secondary" component="div" sx={{mt: .75}}>
                    {[it.size ? `${it.size.join(' × ')} m` : '', it.parts_count ? `${it.parts_count} bộ phận` : '', it.triangles ? `${it.triangles.toLocaleString('vi-VN')} tam giác` : '', it.from_video ? `từ video #${it.from_video}` : ''].filter(Boolean).join(' · ')}
                </Typography>
                {!!it.inner?.length && <Typography variant="caption" component="div">Bên trong: {it.inner.join(', ')}</Typography>}
                {!!it.states?.length && <Typography variant="caption" component="div">Chuyển động: {it.states.join(', ')}</Typography>}
                <Stack direction="row" gap={.5} flexWrap="wrap" sx={{mt: .75}}>{(it.tags || []).map((t) => <Chip key={t} size="small" label={t}/>)}</Stack>
                {!!it.sources?.length && <Box component="details" sx={{mt: .5, fontSize: 12}}><summary>{it.sources.length} nguồn tham chiếu</summary>
                    {it.sources.map((s, i) => <div key={i}><a href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a></div>)}</Box>}
                <Button size="small" variant="outlined" sx={{mt: 1, textTransform: 'none'}} disabled={loadingCode === it.code} onClick={() => void openPreview(it)}>
                    {loadingCode === it.code ? 'Đang mở…' : 'Xem 3D (state, tách rời, mặt cắt)'}
                </Button>
            </Box>)}
        </Box>
        <Dialog open={!!preview} onClose={() => setPreview(null)} maxWidth="lg" fullWidth>
            <DialogTitle sx={{pr: 6}}>{preview?.name} <Typography component="span" variant="caption" sx={{fontFamily: 'monospace', ml: 1}}>{preview?.code}</Typography>
                <IconButton aria-label="Đóng" onClick={() => setPreview(null)} sx={{position: 'absolute', right: 8, top: 8}}><CloseIcon/></IconButton></DialogTitle>
            <DialogContent dividers>
                {preview && <SceneAssetHtmlPreview html={preview.html} title={`Xem trước ${preview.name}`} kind="object" height="60vh"/>}
                {preview?.spec && <Box component="details" sx={{mt: 1, fontSize: 12}}><summary>Đặc tả + nguồn nghiên cứu</summary><Box sx={{whiteSpace: 'pre-wrap', mt: .5}}>{preview.spec}</Box></Box>}
            </DialogContent>
        </Dialog>
    </Stack>;
}
