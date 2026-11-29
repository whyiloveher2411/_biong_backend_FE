import React from 'react';
import {Alert, Box, Button, Chip, Menu, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography} from '@mui/material';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import {BookCharacter, characterMatches, charactersMessage, charactersRequest} from 'helpers/characters';
import SupportingCastLibrary from './SupportingCastLibrary';
import MeshCastLibrary from './MeshCastLibrary';

/**
 * Tab "Nhân vật" của Thư viện hình ảnh = sổ nhân vật chung: mọi nhân vật theo MÃ, beat gọi một kiểu duy nhất
 * SVPeople.create('<mã>', THREE, {}). Cách dựng (thiết kế / từ ảnh / nhập model) chỉ quyết định cách tạo và chỉnh nhân vật.
 */
export default function CharacterBook({open, runtime, data, onCount}: {open: boolean; runtime: string; data: unknown; onCount?: (n: number) => void}) {
    const [book, setBook] = React.useState<BookCharacter[] | null>(null), [error, setError] = React.useState('');
    const [query, setQuery] = React.useState(''), [role, setRole] = React.useState<'all' | 'main' | 'extra'>('all'), [method, setMethod] = React.useState<'all' | 'designer' | 'photo' | 'model'>('all');
    const [menu, setMenu] = React.useState<HTMLElement | null>(null), [extraSignal, setExtraSignal] = React.useState(0), [photoSignal, setPhotoSignal] = React.useState(0), [modelSignal, setModelSignal] = React.useState(0);
    const reload = React.useCallback(async () => {
        try {
            const r = await charactersRequest('list', {include_archived: true});
            if (!r.success) throw new Error(charactersMessage(r));
            setBook(r.characters || []);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được sổ nhân vật.'); }
    }, []);
    React.useEffect(() => { if (open) void reload(); }, [open, reload]);
    React.useEffect(() => { if (book) onCount?.(book.filter((c) => c.status === 'active').length); }, [book, onCount]);

    const visible = React.useMemo(() => (book || []).filter((c) => (role === 'all' || c.role === role) && (method === 'all' || c.method === method) && characterMatches(c, query)), [book, role, method, query]);
    const allow = React.useMemo(() => (book ? new Set(visible.map((c) => c.code)) : null), [book, visible]);
    const count = (store: BookCharacter['store']) => visible.filter((c) => c.store === store).length;
    const section = (title: string, n: number, hint: string) => <Stack direction="row" spacing={1} alignItems="baseline" sx={{pt: 1}}>
        <Typography variant="subtitle1" fontWeight={700}>{title}</Typography><Chip size="small" label={n}/>
        <Typography variant="caption" sx={{color: 'text.secondary'}}>{hint}</Typography>
    </Stack>;

    return <Stack spacing={1.5}>
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        <Stack direction={{xs: 'column', md: 'row'}} spacing={1} alignItems={{md: 'center'}}>
            <TextField size="small" label="Tìm nhân vật (mã, tên, nghề, áo, tag…)" value={query} onChange={(e) => setQuery(e.target.value)} sx={{flex: 1}}/>
            <ToggleButtonGroup size="small" exclusive value={role} onChange={(_, v) => v && setRole(v)} aria-label="Vai">
                <ToggleButton value="all">Mọi vai</ToggleButton><ToggleButton value="main">Chính</ToggleButton><ToggleButton value="extra">Phụ</ToggleButton>
            </ToggleButtonGroup>
            <ToggleButtonGroup size="small" exclusive value={method} onChange={(_, v) => v && setMethod(v)} aria-label="Cách dựng">
                <ToggleButton value="all">Mọi cách dựng</ToggleButton><ToggleButton value="designer">Thiết kế</ToggleButton><ToggleButton value="photo">Từ ảnh</ToggleButton><ToggleButton value="model">Từ model</ToggleButton>
            </ToggleButtonGroup>
            <Chip label={book ? `${visible.length} nhân vật` : '…'}/>
            <Button variant="contained" startIcon={<AddOutlinedIcon/>} onClick={(e) => setMenu(e.currentTarget)}>Thêm nhân vật</Button>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
                <MenuItem onClick={() => { setMenu(null); setModelSignal((n) => n + 1); }}>Nhập model GLB/FBX có sẵn (vài giây)</MenuItem>
                <MenuItem onClick={() => { setMenu(null); setPhotoSignal((n) => n + 1); }}>Từ ảnh 4–5 góc (tự dựng 3D, ~5 phút)</MenuItem>
                <MenuItem onClick={() => { setMenu(null); setExtraSignal((n) => n + 1); }}>Thiết kế bằng Character Designer</MenuItem>
            </Menu>
        </Stack>
        <Typography variant="caption" sx={{color: 'text.secondary'}}>
            Mọi nhân vật gọi trong beat bằng một cách: <b>SVPeople.create('&lt;mã&gt;', THREE, {'{}'})</b>. Cách dựng chỉ khác ở cách tạo/chỉnh: nhân vật từ ảnh / từ model giữ ngoại hình gốc (chưa có biểu cảm, ngón tay); nhân vật thiết kế theo style nhân vật của video. Gắn tag (nghề, tuổi, quốc gia…) để agent tìm được.
        </Typography>

        {method !== 'designer' && <>
            {section('Từ ảnh / model', count('photo'), 'da liền, chuyển động mềm, giữ ngoại hình gốc')}
            <MeshCastLibrary open={open} runtime={runtime} data={data} allow={allow} createSignal={photoSignal} modelSignal={modelSignal} onBookChanged={reload}/>
        </>}
        {(method === 'all' || method === 'designer') && <>
            {section('Thiết kế', count('supporting'), 'Character Designer, theo style nhân vật của video')}
            <SupportingCastLibrary open={open} runtime={runtime} allow={allow} createSignal={extraSignal} onBookChanged={reload}/>
        </>}
        <Box/>
    </Stack>;
}
