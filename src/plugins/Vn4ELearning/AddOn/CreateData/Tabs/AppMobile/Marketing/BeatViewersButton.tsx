import React from 'react';
import {
    Alert, Badge, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
    Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import PreviewOutlinedIcon from '@mui/icons-material/PreviewOutlined';
import { ajax } from 'hook/useApi';

type BeatViewer = {
    pid: number;
    video: number | null;
    title: string;
    beat: string | null;
    file: string;
    gpu: boolean;
    busy: boolean;
    open_sec: number;
    idle_sec: number;
};

type BeatViewerList = { success?: boolean; max: number; idle_minutes: number; viewers: BeatViewer[] };

const duration = (sec: number) => (sec < 60 ? `${sec} giây` : `${Math.floor(sec / 60)} phút`);

/** "Trình xem thử": các Chrome xem thử beat (beat-live.mjs) đang mở trên máy, của video và beat nào. */
export default function BeatViewersButton({ sx }: { sx?: SxProps<Theme> }) {
    const [open, setOpen] = React.useState(false);
    const [data, setData] = React.useState<BeatViewerList | null>(null);
    const [error, setError] = React.useState<string | null>(null);

    const refresh = React.useCallback(async () => {
        try {
            const result = await ajax({
                url: 'plugin/vn4-e-learning/app-mobile/marketing/beat-live/list',
                method: 'POST',
                data: {},
            }) as BeatViewerList;
            if (!result?.success) throw new Error('Không đọc được danh sách trình xem');
            setData(result);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Lỗi');
        }
    }, []);

    React.useEffect(() => {
        void refresh();
        if (!open) return undefined;
        const timer = window.setInterval(() => { void refresh(); }, 5000);
        return () => window.clearInterval(timer);
    }, [open, refresh]);

    const viewers = data?.viewers ?? [];

    return (
        <>
            <Badge badgeContent={viewers.length} color="error" sx={{ flexShrink: 0 }}>
                <Button
                    size="small"
                    variant="contained"
                    color="info"
                    startIcon={<PreviewOutlinedIcon fontSize="small" />}
                    onClick={() => setOpen(true)}
                    sx={sx}
                >
                    Trình xem thử
                </Button>
            </Badge>
            <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle>Trình xem thử đang mở ({viewers.length}/{data?.max ?? 4})</DialogTitle>
                <DialogContent>
                    {error ? <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert> : null}
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Tự đóng khi beat được lưu, hoặc sau {data?.idle_minutes ?? 10} phút không dùng.
                    </Typography>
                    {viewers.length ? (
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>Video</TableCell>
                                    <TableCell>Beat</TableCell>
                                    <TableCell>Trạng thái</TableCell>
                                    <TableCell>Đã mở</TableCell>
                                    <TableCell>Chế độ</TableCell>
                                    <TableCell>PID</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {viewers.map((v) => (
                                    <TableRow key={v.pid}>
                                        <TableCell>{v.video ? `#${v.video} ${v.title}` : `Không phải beat (${v.file || 'chưa nạp trang'})`}</TableCell>
                                        <TableCell>{v.beat ?? '—'}</TableCell>
                                        <TableCell>
                                            <Chip
                                                size="small"
                                                color={v.busy ? 'success' : 'default'}
                                                label={v.busy ? 'Đang chạy lệnh' : `Rảnh ${duration(v.idle_sec)}`}
                                            />
                                        </TableCell>
                                        <TableCell>{duration(v.open_sec)}</TableCell>
                                        <TableCell>{v.gpu ? 'GPU' : 'Phần mềm'}</TableCell>
                                        <TableCell>{v.pid}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : <Typography variant="body2">Không có trình xem nào đang mở.</Typography>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => { void refresh(); }} sx={{ textTransform: 'none' }}>Làm mới</Button>
                    <Button onClick={() => setOpen(false)} sx={{ textTransform: 'none' }}>Đóng</Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
