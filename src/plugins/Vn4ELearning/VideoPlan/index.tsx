import { Box, Button, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Page from 'components/templates/Page';
import { Link } from 'react-router-dom';
import VideoPlanCalendar from '../AddOn/CreateData/Tabs/AppMobile/Marketing/VideoPlan/VideoPlanCalendar';

/** Full page of the publish calendar: /admin/plugin/vn4-e-learning/video-plan (menu Tools → "Lịch video" of the short video list). */
export default function VideoPlanPage() {
    return (
        <Page title="Lịch video" width="xl">
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                <Box>
                    <Typography component="h2" variant="overline">Short video</Typography>
                    <Typography component="h1" variant="h3">Lịch video</Typography>
                </Box>
                <Button component={Link} to="/post-type/spacedev_app_short_video/list" startIcon={<ArrowBackIcon />} sx={{ textTransform: 'none' }}>
                    Danh sách short video
                </Button>
            </Box>
            <VideoPlanCalendar />
        </Page>
    );
}
