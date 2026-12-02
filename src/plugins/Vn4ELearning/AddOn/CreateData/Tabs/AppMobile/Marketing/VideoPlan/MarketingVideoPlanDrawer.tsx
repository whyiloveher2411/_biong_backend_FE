import { Button } from '@mui/material';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import DrawerCustom from 'components/molecules/DrawerCustom';
import { Link } from 'react-router-dom';
import VideoPlanCalendar from './VideoPlanCalendar';
import { VIDEO_PLAN_PAGE_PATH } from './videoPlanUrl';

type Props = { open: boolean; onClose: () => void };

/** Drawer around the shared VideoPlanCalendar (button "Lịch video" on the short video list). */
export default function MarketingVideoPlanDrawer({ open, onClose }: Props) {
    return (
        <DrawerCustom
            open={open}
            onClose={onClose}
            title="Lịch video"
            width={1280}
            // Just under the default modal layer (1300): the agent video drawer opened from the calendar, even one mounted
            // earlier after a refresh, always stays on top.
            sx={{ zIndex: 1250, '& .MuiDrawer-paper': { width: 'min(1280px, 100vw)' } }}
            headerAction={(
                <Button component={Link} to={VIDEO_PLAN_PAGE_PATH} color="inherit" size="small"
                    startIcon={<OpenInFullIcon fontSize="small" />} sx={{ textTransform: 'none' }}>
                    Mở trang riêng
                </Button>
            )}
        >
            {/* On the short video list the list itself opens the agent video of short_video_agent_id. */}
            {open ? <VideoPlanCalendar agentDrawer="host" /> : null}
        </DrawerCustom>
    );
}
