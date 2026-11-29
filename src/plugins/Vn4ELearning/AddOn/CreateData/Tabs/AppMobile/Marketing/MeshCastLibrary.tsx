import React from 'react';
import CharacterTags from './CharacterTags';
import {Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, MenuItem, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography} from '@mui/material';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import {fetchSource} from 'helpers/visualLibrary';
import {MESH_CAST_STEPS, MeshCastCharacter, meshCastCodeFrom, meshCastCreate, meshCastMessage, meshCastPreviewDocument, meshCastRequest, meshCastUsage} from 'helpers/meshCast';

type MocapData = {clips: Array<{id: string; name: string; loop: boolean}>; runtime: string};
type Role = 'sheet' | 'front' | 'right' | 'back' | 'left';
const ROLE_LABEL: Record<Role, string> = {sheet: 'Bảng nhiều góc (một ảnh)', front: 'Trước', right: 'Nghiêng phải (mặt quay sang phải khung)', back: 'Sau', left: 'Nghiêng trái (mặt quay sang trái khung)'};

function statusChip(c: MeshCastCharacter) {
    const s = c.status || {};
    if (s.state === 'running') return <Chip size="small" color="info" label={`Đang dựng ${s.step_index || 0}/${s.steps || 4}`}/>;
    if (s.state === 'failed') return <Chip size="small" color="error" label="Lỗi"/>;
    if (c.archived) return <Chip size="small" color="warning" label="Lưu trữ"/>;
    return null;
}

function CreateDialog({open, kind = 'photo', onClose, onCreated}: {open: boolean; kind?: 'photo' | 'model'; onClose: () => void; onCreated: (code: string) => void}) {
    const isModel = kind === 'model', prefix = isModel ? 'nvm_' : 'nva_', codeRe = isModel ? /^nvm_[a-z0-9_]{2,60}$/ : /^nva_[a-z0-9_]{2,60}$/;
    const [modelFile, setModelFile] = React.useState<File | null>(null);
    const [name, setName] = React.useState(''), [code, setCode] = React.useState(''), [codeTouched, setCodeTouched] = React.useState(false);
    const [height, setHeight] = React.useState(isModel ? '' : '1.65'), [mode, setMode] = React.useState<'sheet' | 'single'>('sheet'), [order, setOrder] = React.useState('');
    const [files, setFiles] = React.useState<Partial<Record<Role, File>>>({}), [previews, setPreviews] = React.useState<Partial<Record<Role, string>>>({});
    const [busy, setBusy] = React.useState(false), [error, setError] = React.useState('');
    React.useEffect(() => { if (!codeTouched) setCode(meshCastCodeFrom(name).replace(/^nva_/, prefix)); }, [name, codeTouched, prefix]);
    React.useEffect(() => { setHeight(isModel ? '' : '1.65'); setCodeTouched(false); }, [isModel]);
    const pick = (role: Role, f: File | undefined) => {
        setFiles((x) => ({...x, [role]: f}));
        setPreviews((x) => { if (x[role]) URL.revokeObjectURL(x[role] as string); return {...x, [role]: f ? URL.createObjectURL(f) : undefined}; });
    };
    const roles: Role[] = mode === 'sheet' ? ['sheet'] : ['front', 'right', 'back', 'left'];
    const submit = async () => {
        setBusy(true); setError('');
        try {
            const send = isModel ? {model: modelFile || undefined} : mode === 'sheet' ? {sheet: files.sheet} : {front: files.front, right: files.right, back: files.back, left: files.left};
            const res = await meshCastCreate({code, name: name || code, ...(height.trim() ? {height: Number(height)} : {}), order: !isModel && mode === 'sheet' ? order : ''}, send);
            if (!res.success) throw new Error(meshCastMessage(res));
            onCreated(code); onClose();
            setName(''); setCode(''); setCodeTouched(false); setFiles({}); setPreviews({}); setModelFile(null);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không tạo được nhân vật.'); } finally { setBusy(false); }
    };
    const heightOk = (isModel && !height.trim()) || (Number(height) >= 0.4 && Number(height) <= 3);
    const ready = codeRe.test(code) && (isModel ? !!modelFile : mode === 'sheet' ? !!files.sheet : !!files.front) && heightOk;
    return <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
        <DialogTitle>{isModel ? 'Nhập nhân vật từ model GLB/FBX' : 'Tạo nhân vật từ ảnh các góc'}</DialogTitle>
        <DialogContent>
            <Stack spacing={2} sx={{pt: 1}}>
                {isModel ? <Alert severity="info">
                    Chọn file <b>.glb, .fbx, .gltf hoặc .obj</b> của một nhân vật. Texture để rời (thư mục ảnh, .fbm, .bin) thì nén <b>model + thư mục ảnh thành một file .zip</b> rồi chọn file zip.
                    Model đã có khung xương (Mixamo, Unreal, Blender…) được dùng luôn, tư thế T hay A đều được; chưa có xương thì máy tự gắn xương (cần tư thế chữ T/A).
                    Màu/texture giữ như model gốc, chạy mọi động tác Mixamo trong kho. Mất vài giây tới một phút. Model tải trên mạng: nhớ kiểm giấy phép và ghi nguồn.
                </Alert> : <Alert severity="info">
                    Ảnh tốt nhất: <b>một nhân vật toàn thân, tư thế chữ T</b> (hai tay dang ngang, hai chân hơi tách), nền trơn sáng, không chữ, cùng tỉ lệ ở mọi góc.
                    Bảng 3–5 góc trong một ảnh (trước, nghiêng, sau, nghiêng) được tự tách và tự đoán hướng. Máy tự dựng khối 3D, tô màu theo ảnh, gắn xương và
                    trọng số da để chạy được mọi động tác Mixamo trong kho. Mất khoảng 3–8 phút, chạy hoàn toàn trên máy này (ảnh không gửi đi đâu).
                </Alert>}
                {error && <Alert severity="error">{error}</Alert>}
                <Stack direction={{xs: 'column', sm: 'row'}} spacing={1.5}>
                    <TextField label="Tên nhân vật" value={name} onChange={(e) => setName(e.target.value)} fullWidth size="small" placeholder="Shipper Lan"/>
                    <TextField label="Mã" value={code} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toLowerCase()); }} size="small" sx={{minWidth: 240}}
                        error={!!code && !codeRe.test(code)} helperText={`${prefix}<chữ thường, số, _>`}/>
                    <TextField label="Cao (m)" value={height} onChange={(e) => setHeight(e.target.value)} size="small" type="number" inputProps={{step: 0.01, min: 0.4, max: 3}} sx={{width: 130}}
                        placeholder={isModel ? 'theo model' : undefined} helperText={isModel ? 'trống = theo model' : undefined}/>
                </Stack>
                {isModel ? <Box component="label" sx={{border: '1px dashed', borderColor: modelFile ? 'primary.main' : 'divider', borderRadius: 1.5, p: 2, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, bgcolor: '#F4F6F8'}}>
                    <input type="file" accept=".glb,.gltf,.fbx,.obj,.zip,model/gltf-binary,application/zip" hidden onChange={(e) => setModelFile(e.target.files?.[0] || null)} data-mesh-cast-role="model"/>
                    <Typography variant="body2" fontWeight={600}>{modelFile ? `${modelFile.name} · ${(modelFile.size / 1048576).toFixed(1)} MB` : 'Bấm để chọn file model *'}</Typography>
                </Box> : <>
                <ToggleButtonGroup size="small" exclusive value={mode} onChange={(_, v) => v && setMode(v)}>
                    <ToggleButton value="sheet">Một ảnh bảng nhiều góc</ToggleButton>
                    <ToggleButton value="single">Từng ảnh riêng</ToggleButton>
                </ToggleButtonGroup>
                <Box sx={{display: 'grid', gridTemplateColumns: mode === 'sheet' ? '1fr' : 'repeat(4, 1fr)', gap: 1.5}}>
                    {roles.map((role) => <Box key={role} component="label" sx={{border: '1px dashed', borderColor: files[role] ? 'primary.main' : 'divider', borderRadius: 1.5, p: 1, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, minHeight: mode === 'sheet' ? 220 : 180, bgcolor: '#F4F6F8'}}>
                        <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(role, e.target.files?.[0])} data-mesh-cast-role={role}/>
                        <Typography variant="caption" fontWeight={600}>{ROLE_LABEL[role]}{role === 'front' || role === 'sheet' ? ' *' : ''}</Typography>
                        {previews[role] ? <Box component="img" src={previews[role]} alt="" sx={{maxWidth: '100%', maxHeight: mode === 'sheet' ? 260 : 150, objectFit: 'contain'}}/>
                            : <Typography variant="caption" sx={{color: 'text.secondary', mt: 'auto', mb: 'auto'}}>Bấm để chọn ảnh</Typography>}
                    </Box>)}
                </Box>
                {mode === 'sheet' && <TextField select size="small" label="Thứ tự các hình trong bảng (trái → phải)" value={order} onChange={(e) => setOrder(e.target.value)}>
                    <MenuItem value="">Tự đoán (hình rộng = trước/sau, hình hẹp = nghiêng, hướng theo mũi)</MenuItem>
                    <MenuItem value="front,right,back,left">Trước, nghiêng phải, sau, nghiêng trái</MenuItem>
                    <MenuItem value="front,left,back,right">Trước, nghiêng trái, sau, nghiêng phải</MenuItem>
                    <MenuItem value="front,right,back">Trước, nghiêng phải, sau</MenuItem>
                    <MenuItem value="front,back">Trước, sau</MenuItem>
                </TextField>}
                </>}
            </Stack>
        </DialogContent>
        <DialogActions>
            <Button onClick={onClose} disabled={busy}>Huỷ</Button>
            <Button variant="contained" onClick={submit} disabled={!ready || busy} startIcon={busy ? <CircularProgress size={14}/> : undefined}>Bắt đầu dựng</Button>
        </DialogActions>
    </Dialog>;
}

function Detail({c, runtime, mocap, onClose, onChanged, onBookChanged}: {c: MeshCastCharacter | null; runtime: string; mocap?: MocapData; onClose: () => void; onChanged: () => void; onBookChanged?: () => void}) {
    const [pack, setPack] = React.useState(''), [views, setViews] = React.useState<Record<string, string>>({}), [clip, setClip] = React.useState('mx_idle');
    const [skeleton, setSkeleton] = React.useState(false), [html, setHtml] = React.useState(''), [error, setError] = React.useState(''), [log, setLog] = React.useState('');
    const done = !!c && !c.building && c.status?.state !== 'running' && c.status?.state !== 'failed';
    React.useEffect(() => {
        setPack(''); setHtml(''); setError(''); setViews({}); setLog('');
        if (!c) return undefined;
        let active = true;
        meshCastRequest('views', {code: c.code}).then((r) => { if (active && r.success) setViews(r.views || {}); });
        if (c.status?.state === 'failed') meshCastRequest('status', {code: c.code}).then((r) => { if (active) setLog(r.log_tail || ''); });
        if (done) meshCastRequest('pack', {code: c.code}).then((r) => { if (!active) return; if (!r.success) setError(meshCastMessage(r)); else setPack(r.pack || ''); })
            .catch((e) => active && setError(e instanceof Error ? e.message : 'Không tải được gói.'));
        return () => { active = false; };
    }, [c, done]);
    React.useEffect(() => {
        if (!c || !pack || !runtime || !mocap) return undefined;
        let active = true;
        const go = (json: string) => active && setHtml(meshCastPreviewDocument(runtime, mocap.runtime, pack, c.code, json, {skeleton, rest: clip === ''}));
        if (clip) fetchSource(`/sv-mocap/${clip}.json`).then(go).catch((e) => active && setError(e instanceof Error ? e.message : 'Không tải được động tác.'));
        else go('');
        return () => { active = false; };
    }, [c, pack, runtime, mocap, clip, skeleton]);
    const isModel = c?.source === 'model' || (c?.code || '').startsWith('nvm_');
    const rebuild = async (from: string) => {
        if (!c) return;
        const r = await meshCastRequest('rebuild', {code: c.code, name: c.name, ...(c.height_m ? {height: c.height_m} : {}), from});
        if (!r.success) setError(meshCastMessage(r)); else { onChanged(); onClose(); }
    };
    const archive = async () => { if (!c) return; const r = await meshCastRequest(c.archived ? 'restore' : 'archive', {code: c.code}); if (!r.success) setError(meshCastMessage(r)); else { onChanged(); onClose(); } };
    return <Dialog open={!!c} onClose={onClose} maxWidth="lg" fullWidth>
        <DialogTitle>{c?.name} <Typography component="span" variant="body2" sx={{fontFamily: 'monospace', color: 'text.secondary', ml: 1}}>{c?.code}</Typography></DialogTitle>
        <DialogContent>
            <Stack spacing={1.5}>
                {error && <Alert severity="error">{error}</Alert>}
                {c?.status?.state === 'running' && <Alert severity="info">Đang dựng: {MESH_CAST_STEPS[c.status.step || ''] || c.status.step} ({c.status.step_index || 0}/{c.status.steps || 4})</Alert>}
                {c?.status?.state === 'failed' && <Alert severity="error">Dựng lỗi ở bước {c.status.step}: {c.status.error}<Box component="pre" sx={{whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 160, overflow: 'auto', m: 0, mt: 1}}>{log}</Box></Alert>}
                {!!c?.warnings?.length && <Alert severity="warning">{c.warnings.join(' · ')}</Alert>}
                {done && <Stack direction={{xs: 'column', sm: 'row'}} spacing={1.5} alignItems={{sm: 'center'}}>
                    <TextField select size="small" label="Động tác Mixamo" value={clip} onChange={(e) => setClip(e.target.value)} sx={{minWidth: 280}}>
                        <MenuItem value="">Tư thế dựng (chữ T, chưa áp động tác)</MenuItem>
                        {(mocap?.clips || []).map((m) => <MenuItem key={m.id} value={m.id}>{m.name} ({m.id})</MenuItem>)}
                    </TextField>
                    <FormControlLabel control={<Switch checked={skeleton} onChange={(e) => setSkeleton(e.target.checked)}/>} label="Hiện xương"/>
                    <Typography variant="caption" sx={{color: 'text.secondary'}}>{c?.vertices?.toLocaleString('vi-VN')} đỉnh · {c?.triangles?.toLocaleString('vi-VN')} tam giác · gói {((c?.pack_bytes || 0) / 1048576).toFixed(1)} MB · cao {c?.height_m} m</Typography>
                </Stack>}
                <Box sx={{display: 'grid', gridTemplateColumns: {xs: '1fr', md: '2fr 1fr'}, gap: 1.5}}>
                    <Box sx={{height: 460, bgcolor: '#E9EDF2', borderRadius: 1.5, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                        {html ? <iframe title={`Xem trước ${c?.name || ''}`} sandbox="allow-scripts" srcDoc={html} style={{width: '100%', height: '100%', border: 0, display: 'block'}}/>
                            : done ? <CircularProgress size={28}/> : <Typography variant="body2" sx={{color: 'text.secondary'}}>Chưa dựng xong.</Typography>}
                    </Box>
                    <Stack spacing={1}>
                        {isModel ? <>
                            <Typography variant="subtitle2">Model gốc</Typography>
                            {c?.thumb && <Box component="img" src={c.thumb} alt="" sx={{width: '100%', aspectRatio: '1', objectFit: 'contain', bgcolor: '#F4F6F8', borderRadius: 1}}/>}
                            <Typography variant="caption" sx={{color: 'text.secondary'}}>{c?.model} · {c?.textured ? 'giữ texture của model' : 'màu theo vật liệu của model'} · {String((c as {generator?: {rig?: string}} | null)?.generator?.rig || '')}</Typography>
                        </> : <Typography variant="subtitle2">Ảnh các góc (đã tách nền)</Typography>}
                        <Box sx={{display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1}}>
                            {Object.entries(views).map(([k, u]) => <Box key={k} sx={{bgcolor: '#F4F6F8', borderRadius: 1, p: 0.5, textAlign: 'center'}}>
                                <Box component="img" src={u} alt={k} sx={{width: '100%', aspectRatio: '1', objectFit: 'contain'}}/>
                                <Typography variant="caption">{({front: 'Trước', right: 'Nghiêng phải', back: 'Sau', left: 'Nghiêng trái'} as Record<string, string>)[k] || k}</Typography>
                            </Box>)}
                        </Box>
                    </Stack>
                </Box>
                {c && <CharacterTags code={c.code} onChanged={onBookChanged}/>}
                {done && c && <Box component="pre" sx={{bgcolor: '#0f172a', color: '#e2e8f0', p: 1.5, borderRadius: 1, fontSize: 12, overflow: 'auto', m: 0}}>{meshCastUsage(c.code)}</Box>}
                <Typography variant="caption" sx={{color: 'text.secondary'}}>Giới hạn bản đầu: {isModel ? 'mặt giữ như model (chưa nối biểu cảm/khẩu hình của model)' : 'mặt là màu chiếu từ ảnh (chưa có biểu cảm, khẩu hình)'}; bàn tay không có ngón riêng (cầm vật bằng SVHold chưa dùng được).</Typography>
            </Stack>
        </DialogContent>
        <DialogActions>
            {c && c.status?.state !== 'running' && <>
                {isModel ? <Button onClick={() => rebuild('model')}>Nhập lại từ model</Button> : <>
                <Button onClick={() => rebuild('views')}>Dựng lại từ đầu</Button>
                <Button onClick={() => rebuild('rig')}>Dựng lại xương + màu</Button></>}
                {!c.building && <Button color="warning" onClick={archive}>{c.archived ? 'Khôi phục' : 'Lưu trữ'}</Button>}
            </>}
            <Button variant="contained" onClick={onClose}>Đóng</Button>
        </DialogActions>
    </Dialog>;
}

/**
 * Tab "Nhân vật từ ảnh" của Thư viện hình ảnh: tạo nhân vật da liền có xương từ ảnh 4–5 góc (THREE.SVMeshCast), theo dõi
 * tiến trình dựng, xem 3D với động tác Mixamo của kho SVMocap.
 */
export default function MeshCastLibrary({open, runtime, data, onCount, allow, createSignal = 0, modelSignal = 0, onBookChanged}: {open: boolean; runtime: string; data: unknown; onCount?: (n: number) => void;
    /** Nhúng trong tab "Nhân vật" (xem SupportingCastLibrary). */ allow?: Set<string> | null; createSignal?: number; modelSignal?: number; onBookChanged?: () => void}) {
    const embedded = allow !== undefined;
    const [items, setItems] = React.useState<MeshCastCharacter[] | null>(null), [error, setError] = React.useState('');
    const [creating, setCreating] = React.useState(false), [selected, setSelected] = React.useState<MeshCastCharacter | null>(null), [query, setQuery] = React.useState('');
    const mocap = (data as {mocap?: MocapData} | null)?.mocap;
    const reload = React.useCallback(async () => {
        try {
            const r = await meshCastRequest('list');
            if (!r.success) throw new Error(meshCastMessage(r));
            setItems(r.characters || []); onCount?.((r.characters || []).length);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được danh sách.'); }
    }, [onCount]);
    React.useEffect(() => { if (open) void reload(); }, [open, reload]);
    const running = (items || []).some((c) => c.status?.state === 'running');
    React.useEffect(() => {
        if (!open || !running) return undefined;
        const id = window.setInterval(() => { void reload(); }, 4000);
        return () => window.clearInterval(id);
    }, [open, running, reload]);
    const q = query.trim().toLowerCase();
    const list = (items || []).filter((c) => embedded ? !allow || allow.has(c.code) : !q || `${c.code} ${c.name} ${c.note || ''}`.toLowerCase().includes(q));
    const [createKind, setCreateKind] = React.useState<'photo' | 'model'>('photo');
    React.useEffect(() => { if (createSignal > 0) { setCreateKind('photo'); setCreating(true); } }, [createSignal]);
    React.useEffect(() => { if (modelSignal > 0) { setCreateKind('model'); setCreating(true); } }, [modelSignal]);
    return <Stack spacing={1.5}>
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        {!embedded && <Stack direction={{xs: 'column', sm: 'row'}} spacing={1} alignItems={{sm: 'center'}}>
            <TextField size="small" label="Tìm nhân vật" value={query} onChange={(e) => setQuery(e.target.value)} sx={{flex: 1}}/>
            <Button variant="contained" startIcon={<AddOutlinedIcon/>} onClick={() => setCreating(true)}>Tạo nhân vật từ ảnh</Button>
        </Stack>}
        {!items && <Stack alignItems="center" sx={{py: 4}}><CircularProgress size={28}/></Stack>}
        {items && !list.length && <Typography variant="body2" sx={{py: 3, textAlign: 'center', color: 'text.secondary'}}>{embedded ? 'Không có nhân vật từ ảnh nào khớp.' : 'Chưa có nhân vật nào. Bấm "Tạo nhân vật từ ảnh".'}</Typography>}
        <Box role="list" aria-label="Nhân vật từ ảnh" sx={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 1.25}}>
            {list.map((c) => <Box key={c.code} role="listitem">
                <Box component="button" type="button" onClick={() => setSelected(c)} title={c.code}
                    sx={{all: 'unset', boxSizing: 'border-box', width: '100%', cursor: 'pointer', display: 'block', border: '1px solid', borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden', bgcolor: 'background.paper', opacity: c.archived ? 0.55 : 1, '&:hover, &:focus-visible': {borderColor: 'primary.main', boxShadow: 2}}}>
                    <Box sx={{position: 'relative', aspectRatio: '1', bgcolor: '#E9EDF2', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                        <Box sx={{position: 'absolute', top: 6, left: 6}}>{statusChip(c)}</Box>
                        {c.thumb ? <Box component="img" src={c.thumb} alt="" sx={{width: '100%', height: '100%', objectFit: 'contain'}}/> : <CircularProgress size={18} sx={{opacity: 0.5}}/>}
                    </Box>
                    {c.status?.state === 'running' && <LinearProgress variant="determinate" value={((c.status.step_index || 0) / (c.status.steps || 4)) * 100}/>}
                    <Box sx={{px: 1, py: 0.75}}>
                        <Typography variant="body2" fontWeight={600} noWrap>{c.name}</Typography>
                        <Typography variant="caption" noWrap sx={{display: 'block', color: 'text.secondary', fontFamily: 'monospace'}}>{c.code}</Typography>
                        {c.status?.state === 'running' && <Typography variant="caption" noWrap sx={{display: 'block', color: 'info.main'}}>{MESH_CAST_STEPS[c.status.step || ''] || c.status.step}</Typography>}
                    </Box>
                </Box>
            </Box>)}
        </Box>
        <CreateDialog open={creating} kind={createKind} onClose={() => setCreating(false)} onCreated={() => { void reload(); onBookChanged?.(); }}/>
        <Detail c={selected} runtime={runtime} mocap={mocap} onClose={() => setSelected(null)} onChanged={() => { void reload(); onBookChanged?.(); }} onBookChanged={onBookChanged}/>
    </Stack>;
}
