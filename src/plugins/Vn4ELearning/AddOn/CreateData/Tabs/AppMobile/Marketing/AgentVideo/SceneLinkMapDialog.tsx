import React from 'react';
import {Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle} from '@mui/material';
import {sceneAssetsRequest} from 'helpers/shortVideoSceneAssets';
import SceneAssetHtmlPreview from './SceneAssetHtmlPreview';

type LinkMap = {
    success?: boolean; message?: unknown; html?: string; errors?: string[]; missing_environments?: string[];
    links?: Array<{id: string; timelapse?: boolean; segments?: Array<{env: string; repeat?: number}>; from: {env: string}; to: {env: string}}>;
};

/** "Bản đồ liên kết": how the separately built environments connect, with a 3D view of the linked sets. */
export default function SceneLinkMapDialog({shortVideoId, open, onClose}: {shortVideoId: number; open: boolean; onClose: () => void}) {
    const [data, setData] = React.useState<LinkMap | null>(null);
    const [error, setError] = React.useState('');
    React.useEffect(() => {
        if (!open) return;
        let active = true;
        setData(null); setError('');
        void sceneAssetsRequest(shortVideoId, 'link_map').then(res => {
            if (!active) return;
            const map = res as unknown as LinkMap;
            if (map.success === false) setError(typeof map.message === 'string' ? map.message : 'Không tải được bản đồ liên kết.');
            else setData(map);
        }).catch(e => {if (active) setError(e instanceof Error ? e.message : 'Không tải được bản đồ liên kết.');});
        return () => {active = false;};
    }, [open, shortVideoId]);
    return <Dialog open={open} onClose={onClose} fullWidth maxWidth="xl">
        <DialogTitle>Bản đồ liên kết bối cảnh</DialogTitle>
        <DialogContent>
            {error && <Alert severity="error">{error}</Alert>}
            {!error && !data && <Box sx={{display: 'grid', placeItems: 'center', height: '60vh'}}><CircularProgress aria-label="Đang tải bản đồ liên kết"/></Box>}
            {data && <>
                {!data.links?.length && <Alert severity="info" sx={{mb: 1}}>Video này chưa lưu sơ đồ liên kết. Các bối cảnh đang đứng riêng.</Alert>}
                {!!data.errors?.length && !!data.links?.length && <Alert severity="warning" sx={{mb: 1, whiteSpace: 'pre-line'}}>{data.errors.join('\n')}</Alert>}
                {!!data.missing_environments?.length && <Alert severity="info" sx={{mb: 1}}>Chưa dựng: {data.missing_environments.join(', ')}</Alert>}
                {!!data.links?.length && <Box sx={{mb: 1, fontSize: 12, columnCount: {xs: 1, md: 3}}}>
                    {data.links.map(link => <div key={link.id}>{link.timelapse ? '⏩ Tua nhanh' : '↔ Đi bộ'}: {[link.from.env, ...(link.segments || []).map(g => `${g.env} ×${g.repeat || 1}`), link.to.env].join(' → ')}</div>)}
                </Box>}
                {data.html ? <SceneAssetHtmlPreview html={data.html} title="Bản đồ liên kết 3D" height="68vh"/>
                    : <Alert severity="info">Chưa có bối cảnh nào đã dựng để xem.</Alert>}
            </>}
        </DialogContent>
        <DialogActions><Button onClick={onClose}>Đóng</Button></DialogActions>
    </Dialog>;
}
