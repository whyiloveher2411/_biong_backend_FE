import React from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';

export type Field = {
    name: string;
    label: string;
    multiline?: boolean;
    options?: { value: string; label: string }[];
    disabled?: boolean;
    helper?: string;
};

export type FormSpec = {
    title: string;
    fields: Field[] | ((values: Record<string, string>) => Field[]);
    initial?: Record<string, string>;
    submitLabel?: string;
    /** Throw to keep the dialog open (the screen shows the error). */
    onSubmit: (values: Record<string, string>) => Promise<void>;
};

/** One small form dialog shared by every action of the series screen. */
export default function SeriesFormDialog({ spec, onClose, onError }: { spec: FormSpec; onClose: () => void; onError: (message: string) => void }) {
    const [values, setValues] = React.useState<Record<string, string>>(spec.initial ?? {});
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState('');
    const fields = typeof spec.fields === 'function' ? spec.fields(values) : spec.fields;

    const submit = async () => {
        setSaving(true);
        setError('');
        try {
            await spec.onSubmit(values);
            onClose();
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            setError(message);
            onError(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm" sx={{ zIndex: 1350 }}>
            <DialogTitle>{spec.title}</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 1 }}>
                    {fields.map((field) => (
                        <TextField
                            key={field.name}
                            label={field.label}
                            size="small"
                            fullWidth
                            select={Boolean(field.options)}
                            multiline={field.multiline}
                            minRows={field.multiline ? 3 : undefined}
                            disabled={field.disabled}
                            helperText={field.helper}
                            value={values[field.name] ?? ''}
                            onChange={(event) => setValues((old) => ({ ...old, [field.name]: event.target.value }))}
                            SelectProps={field.options ? { MenuProps: { sx: { zIndex: 1400 } } } : undefined}
                        >
                            {field.options?.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                        </TextField>
                    ))}
                    {error ? <TextField value={error} error multiline size="small" InputProps={{ readOnly: true }} label="Lỗi" /> : null}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Huỷ</Button>
                <Button variant="contained" onClick={submit} disabled={saving}>{spec.submitLabel ?? 'Lưu'}</Button>
            </DialogActions>
        </Dialog>
    );
}
