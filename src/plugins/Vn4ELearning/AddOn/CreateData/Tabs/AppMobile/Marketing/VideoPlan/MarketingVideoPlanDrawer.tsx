import { Button } from '@mui/material';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import DrawerCustom from 'components/molecules/DrawerCustom';
import { Link } from 'react-router-dom';
import VideoPlanCalendar, { VIDEO_PLAN_PAGE_PATH } from './VideoPlanCalendar';

type Props = { open: boolean; onClose: () => void };

/** Drawer around the shared VideoPlanCalendar (button "Lịch video" on the short video list). */
export default function MarketingVideoPlanDrawer({ open, onClose }: Props) {
    return (
        <DrawerCustom
            open={open}
            onClose={onClose}
            title="Lịch video"
            width={1280}
            sx={{ '& .MuiDrawer-paper': { width: 'min(1280px, 100vw)' } }}
            headerAction={(
                <Button component={Link} to={VIDEO_PLAN_PAGE_PATH} onClick={onClose} color="inherit" size="small"
                    startIcon={<OpenInFullIcon fontSize="small" />} sx={{ textTransform: 'none' }}>
                    Mở trang riêng
                </Button>
            )}
        >
            {open ? <VideoPlanCalendar /> : null}
        </DrawerCustom>
    );
}
