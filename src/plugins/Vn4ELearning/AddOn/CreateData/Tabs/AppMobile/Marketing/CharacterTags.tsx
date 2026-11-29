import React from 'react';
import {Autocomplete, Chip, Stack, TextField, Typography} from '@mui/material';
import {BookCharacter, charactersMessage, charactersRequest} from 'helpers/characters';

/** Tag + vai của một mã trong sổ nhân vật (agent tìm nhân vật bằng tag: nghề, tuổi, quốc gia…). */
export default function CharacterTags({code, onChanged}: {code: string; onChanged?: (c: BookCharacter) => void}) {
    const [c, setC] = React.useState<BookCharacter | null>(null), [error, setError] = React.useState(''), [busy, setBusy] = React.useState(false);
    React.useEffect(() => {
        let active = true; setC(null); setError('');
        charactersRequest('find', {query: code}).then((r) => { if (active) setC((r.characters || []).find((x) => x.code === code) || null); });
        return () => { active = false; };
    }, [code]);
    const save = async (data: Record<string, unknown>) => {
        setBusy(true); setError('');
        try {
            const r = await charactersRequest('tag', {code, ...data});
            if (!r.success || !r.character) throw new Error(charactersMessage(r));
            setC(r.character); onChanged?.(r.character);
        } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được tag.'); }
        finally { setBusy(false); }
    };
    if (!c) return null;
    const auto = c.tags.filter((t) => !c.custom_tags.includes(t));
    return <Stack spacing={0.75}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="caption" sx={{color: 'text.secondary'}}>Sổ nhân vật:</Typography>
            <Chip size="small" color="primary" label={c.call}/>
            <TextField select size="small" SelectProps={{native: true}} value={c.role} disabled={busy} onChange={(e) => void save({role: e.target.value})} sx={{minWidth: 150}} inputProps={{'aria-label': 'Vai'}}>
                <option value="main">Nhân vật chính</option>
                <option value="extra">Nhân vật phụ</option>
            </TextField>
            {c.store === 'photo' && <TextField select size="small" SelectProps={{native: true}} value={c.gender} disabled={busy} onChange={(e) => void save({gender: e.target.value})} sx={{minWidth: 110}} inputProps={{'aria-label': 'Giới tính'}}>
                <option value="">Giới tính?</option><option value="female">Nữ</option><option value="male">Nam</option>
            </TextField>}
            {auto.map((t) => <Chip key={t} size="small" variant="outlined" label={t}/>)}
        </Stack>
        <Autocomplete multiple freeSolo size="small" options={[] as string[]} value={c.custom_tags} disabled={busy}
            onChange={(_, value) => void save({tags: value.length ? value : ['']})}
            renderTags={(value, getTagProps) => value.map((t, i) => <Chip size="small" label={t} {...getTagProps({index: i})} key={t}/>)}
            renderInput={(params) => <TextField {...params} label="Tag để tìm (nghề, tuổi, quốc gia… — Enter để thêm)" error={!!error} helperText={error || undefined}/>}/>
    </Stack>;
}
