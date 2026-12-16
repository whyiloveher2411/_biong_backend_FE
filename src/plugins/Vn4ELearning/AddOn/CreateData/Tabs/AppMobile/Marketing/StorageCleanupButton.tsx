import React from 'react';
import moment from 'moment';
import { Alert, Button, CircularProgress } from '@mui/material';
import DeleteSweepOutlinedIcon from '@mui/icons-material/DeleteSweepOutlined';
import useConfirmDialog from 'hook/useConfirmDialog';
import {
    enqueueShortVideoStorageCleanup,
    getShortVideoStorageCleanupPreview,
    getShortVideoStorageCleanupStatus,
    type StorageCleanupPreview,
    type StorageCleanupState,
} from 'helpers/marketingShortVideoStorageCleanupApi';

const KIND_LABELS: Record<keyof StorageCleanupPreview['kinds'], string> = {
    posted: 'toàn bộ file local của video đã post social',
    intermediate: 'file trung gian',
    duplicate: 'bản trùng của video cuối',
    'short-work': 'file làm việc của Short',
    'publish-copy': 'bản tải về để đăng',
    orphan: 'folder mồ côi',
};

function confirmMessage(preview: StorageCleanupPreview) {
    const kinds = Object.entries(preview.kinds)
        .map(([kind, size]) => `${KIND_LABELS[kind as keyof StorageCleanupPreview['kinds']] ?? kind} ${size}`)
        .join('; ');
    const videos = preview.videos.map((v) => `#${v.id} (${v.size})`).join(', ');

    return `Sẽ giải phóng ${preview.total_human}: ${kinds}. Video: ${videos || 'không có'}. `
        + 'Video đã có file cuối vẫn giữ video, beat có tiếng và short.mp4; video đã post social bị xóa hết file local. '
        + 'Không thể hoàn tác. Tiếp tục?';
}

/** "Dọn file local": xem trước dung lượng → xác nhận → job nền; dùng ở danh sách Marketing và Lịch video. */
export default function StorageCleanupButton() {
    const [running, setRunning] = React.useState(false);
    const [checking, setChecking] = React.useState(false);
    const [state, setState] = React.useState<StorageCleanupState | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const confirm = useConfirmDialog();
    const pollRef = React.useRef<number | null>(null);

    const stopPoll = React.useCallback(() => {
        if (pollRef.current !== null) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
        }
    }, []);

    const refresh = React.useCallback(async () => {
        try {
            const result = await getShortVideoStorageCleanupStatus();
            if (result.state) {
                setState(result.state);
            }
            setRunning(Boolean(result.running));
            if (!result.running) {
                stopPoll();
            } else if (pollRef.current === null) {
                pollRef.current = window.setInterval(() => { void refresh(); }, 5000);
            }
        } catch {
            /* bỏ qua lỗi mạng tạm thời */
        }
    }, [stopPoll]);

    React.useEffect(() => {
        void refresh();
        return stopPoll;
    }, [refresh, stopPoll]);

    const run = async () => {
        try {
            await enqueueShortVideoStorageCleanup();
            setRunning(true);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Lỗi');
        } finally {
            void refresh();
        }
    };

    const handleClick = async () => {
        setChecking(true);
        setError(null);
        try {
            const preview = await getShortVideoStorageCleanupPreview();
            if (!preview.total_bytes) {
                setError('Không còn file nào cần dọn.');
                return;
            }
            confirm.onConfirm(() => { void run(); }, {
                title: 'Dọn file local short video',
                message: confirmMessage(preview),
                icon: 'DeleteSweepOutlined',
            });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Lỗi');
        } finally {
            setChecking(false);
        }
    };

    const busy = running || checking;

    return (
        <>
            <Button
                size="small"
                variant="contained"
                color="error"
                startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <DeleteSweepOutlinedIcon fontSize="small" />}
                onClick={() => { void handleClick(); }}
                disabled={busy}
                sx={{ textTransform: 'none', flexShrink: 0 }}
            >
                {running ? 'Đang dọn file…' : checking ? 'Đang tính…' : 'Dọn file local'}
            </Button>
            {error ? <Alert severity="info" onClose={() => setError(null)} sx={{ width: '100%', py: 0 }}>{error}</Alert> : null}
            {state?.ran_at ? (
                <Alert severity={state.status === 'completed_with_errors' ? 'warning' : 'info'} sx={{ width: '100%', py: 0 }}>
                    {`Lần dọn gần nhất (${moment(state.ran_at).format('DD/MM/YYYY HH:mm')}): giải phóng ${state.freed_human || '0 B'} — ${state.videos_cleaned || 0} video, ${state.orphans_removed || 0} folder mồ côi.`}
                    {running ? ' Đang chạy…' : ''}
                </Alert>
            ) : null}
            {confirm.component}
        </>
    );
}
