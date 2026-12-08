import DrawerCustom from 'components/molecules/DrawerCustom';
import PreProductionReviewPanel from './PreProductionReviewPanel';

type Props = { open: boolean; shortVideoId: number; onClose: () => void; onChanged?: () => void };

/** Trang duyệt kịch bản + storyboard + asset mới của một video (mở từ ngăn workflow). */
export default function PreProductionReviewDrawer({ open, shortVideoId, onClose, onChanged }: Props) {
    return (
        <DrawerCustom
            open={open}
            onClose={onClose}
            title="Duyệt kịch bản & storyboard"
            width={1100}
            sx={{ zIndex: 1400, '& .MuiDrawer-paper': { width: 'min(1100px, 100vw)' } }}
        >
            {open ? <PreProductionReviewPanel shortVideoId={shortVideoId} onChanged={onChanged} /> : null}
        </DrawerCustom>
    );
}
