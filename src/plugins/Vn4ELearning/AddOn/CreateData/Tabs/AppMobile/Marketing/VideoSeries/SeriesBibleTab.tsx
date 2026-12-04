import React from 'react';
import { Alert, Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Series } from './videoSeriesApi';

type Character = Record<string, string>;
const CHARACTER_FIELDS: [string, string][] = [
    ['code', 'Mã nhân vật'], ['name', 'Tên'], ['speaker', 'ID lời đọc (giong-…)'], ['voice', 'Giọng khoá (vd. gemini:Kore)'], ['personality', 'Tính cách, cách nói'],
];

/** string | list → textarea text, one item per line. */
const toLines = (value: unknown) => (Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join('\n')
    : String(value ?? ''));
const fromLines = (text: string) => {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    return lines.length ? lines.map((line) => (line.startsWith('{') ? JSON.parse(line) : line)) : null;
};
const toJson = (value: unknown) => (value === undefined || value === null ? '' : JSON.stringify(value, null, 2));

export default function SeriesBibleTab({ series, onSave }: { series: Series; onSave: (body: Record<string, unknown>) => Promise<void> }) {
    const bible = series.bible ?? {};
    const [premise, setPremise] = React.useState(toLines(bible.premise));
    const [rules, setRules] = React.useState(toLines(bible.world_rules));
    const [frame, setFrame] = React.useState(toLines(bible.script_frame));
    const [never, setNever] = React.useState(toLines(bible.never));
    const [places, setPlaces] = React.useState(toLines(bible.places));
    const [objects, setObjects] = React.useState(toLines(bible.objects));
    const [characters, setCharacters] = React.useState<Character[]>(Array.isArray(bible.characters) ? (bible.characters as Character[]) : []);
    const [config, setConfig] = React.useState(toJson(Array.isArray(series.config) ? {} : series.config));
    const [error, setError] = React.useState('');

    const save = async () => {
        setError('');
        try {
            const nextConfig = config.trim() ? JSON.parse(config) : {};
            // A key removed from the JSON is unlocked (the server removes keys sent as null).
            Object.keys(series.config ?? {}).forEach((key) => {
                if (!(key in nextConfig)) nextConfig[key] = null;
            });
            const people = characters.filter((c) => Object.values(c).some((v) => String(v).trim() !== ''));
            await onSave({
                config: nextConfig,
                bible: {
                    premise: premise.trim() || null,
                    world_rules: fromLines(rules),
                    script_frame: frame.trim() || null,
                    never: fromLines(never),
                    places: fromLines(places),
                    objects: fromLines(objects),
                    characters: people.length ? people : null,
                },
            });
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    };

    const area = (label: string, value: string, set: (v: string) => void, helper = '') => (
        <TextField label={label} value={value} onChange={(e) => set(e.target.value)} multiline minRows={2} fullWidth size="small" helperText={helper} />
    );

    return (
        <Stack spacing={2}>
            {area('Tiền đề', premise, setPremise)}
            {area('Luật thế giới', rules, setRules, 'Mỗi dòng một luật')}
            {area('Khung kịch bản chung (mở đầu, cấu trúc, kết)', frame, setFrame)}
            {area('Không bao giờ', never, setNever, 'Mỗi dòng một điều')}
            <Box>
                <Typography variant="h6" sx={{ mb: 1 }}>Nhân vật cố định</Typography>
                <Stack spacing={1}>
                    {characters.map((character, index) => (
                        <Box key={index} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr 1fr 2fr auto' }, gap: 1 }}>
                            {CHARACTER_FIELDS.map(([name, label]) => (
                                <TextField key={name} size="small" label={label} value={character[name] ?? ''}
                                    onChange={(e) => setCharacters((old) => old.map((c, i) => (i === index ? { ...c, [name]: e.target.value } : c)))} />
                            ))}
                            <IconButton aria-label="Xoá nhân vật" onClick={() => setCharacters((old) => old.filter((_, i) => i !== index))}>
                                <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    ))}
                </Stack>
                <Button size="small" sx={{ mt: 1, textTransform: 'none' }} onClick={() => setCharacters((old) => [...old, {}])}>Thêm nhân vật</Button>
            </Box>
            {area('Địa điểm lặp lại', places, setPlaces, 'Mỗi dòng một địa điểm')}
            {area('Đồ vật lặp lại', objects, setObjects, 'Mỗi dòng một đồ vật')}
            <TextField label="Cấu hình khoá cho mọi tập (JSON)" value={config} onChange={(e) => setConfig(e.target.value)} multiline minRows={4}
                fullWidth size="small" inputProps={{ style: { fontFamily: 'monospace' } }}
                helperText='Vd. {"video_format": "pov", "language": "en", "video_look": "cinematic"}' />
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Box><Button variant="contained" onClick={save}>Lưu hồ sơ series</Button></Box>
        </Stack>
    );
}
