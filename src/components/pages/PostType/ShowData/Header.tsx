import { Button, Theme } from '@mui/material'
import Box from 'components/atoms/Box'
import Icon from 'components/atoms/Icon'
import IconButton from 'components/atoms/IconButton'
import makeCSS from 'components/atoms/makeCSS'
import Tooltip from 'components/atoms/Tooltip'
import Typography from 'components/atoms/Typography'
import { addClasses } from 'helpers/dom'
import { __ } from 'helpers/i18n'
import React from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { isVideoPlanDrawerOpen, setVideoPlanDrawerOpen } from 'plugins/Vn4ELearning/AddOn/CreateData/Tabs/AppMobile/Marketing/VideoPlan/videoPlanUrl'
import { isVideoSeriesDrawerOpen, setVideoSeriesDrawer } from 'plugins/Vn4ELearning/AddOn/CreateData/Tabs/AppMobile/Marketing/VideoSeries/videoSeriesUrl'
import { ShowPostTypeData } from '.'

export { globalActionsRequestSourceMain } from './globalActionsRequestSource'

// Publish calendar of planned short videos (docs/short-video/video-plan-schedule.md); loaded only on the short video list.
const MarketingVideoPlanDrawer = React.lazy(() => import('plugins/Vn4ELearning/AddOn/CreateData/Tabs/AppMobile/Marketing/VideoPlan/MarketingVideoPlanDrawer'))

// Series screen (docs/short-video/series.md).
const MarketingVideoSeriesDrawer = React.lazy(() => import('plugins/Vn4ELearning/AddOn/CreateData/Tabs/AppMobile/Marketing/VideoSeries/MarketingVideoSeriesDrawer'))

const useStyles = makeCSS((theme: Theme) => ({
    root: {
        marginBottom: theme.spacing(3)
    },
}))

const Header = ({ data, className, ...rest }: { [key: string]: ANY, data: false | ShowPostTypeData }) => {

    const classes = useStyles();

    const navigate = useNavigate();

    // Calendar drawer open state lives in the URL (?video_plan=1) so a refresh keeps it open.
    const [searchParams, setSearchParams] = useSearchParams();
    const openVideoPlan = data !== false && data.type === 'spacedev_app_short_video' && isVideoPlanDrawerOpen(searchParams);
    const setOpenVideoPlan = (open: boolean) => setSearchParams(setVideoPlanDrawerOpen(searchParams, open), open ? undefined : { replace: true });

    const openVideoSeries = data !== false && data.type === 'spacedev_app_short_video' && isVideoSeriesDrawerOpen(searchParams);

    if (data !== false) {
        return (
            <div
                {...rest}
                className={addClasses({
                    [classes.root]: true,
                    [className]: true
                })}>

                {
                    data.config.admin?.back_link ?
                        <Typography variant="h2" style={{ fontWeight: 'normal' }} color="initial">
                            <Box display="flex" alignItems="center">
                                <Tooltip title={__('Back')} aria-label="back">
                                    <IconButton onClick={() => navigate(data.config.admin?.back_link)} >
                                        <Icon icon="ArrowBackOutlined" />
                                    </IconButton>
                                </Tooltip>
                                &nbsp;  {data.config.label.name}
                            </Box>
                        </Typography>
                        :
                        <>
                            <Typography component="h2" gutterBottom variant="overline">
                                {__('Content')}
                            </Typography>
                            <Box
                                className={'show-data-header'}
                                sx={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    gap: 1,
                                }}
                            >
                                <Typography component="h1" variant="h3">
                                    {data.config.label.name ?? '...'}
                                </Typography>
                                <Box
                                    sx={{
                                        display: 'flex',
                                        gap: 1,
                                    }}
                                >
                                    {
                                        data.type === 'spacedev_app_short_video' ?
                                            <Button variant="contained" color="primary" startIcon={<Icon icon="DateRangeOutlined" />} onClick={() => setOpenVideoPlan(true)} sx={{ textTransform: 'none' }}>
                                                Lịch video
                                            </Button>
                                            : null
                                    }
                                    {
                                        data.type === 'spacedev_app_short_video' ?
                                            <Button variant="contained" color="primary" startIcon={<Icon icon="VideoLibraryOutlined" />} onClick={() => setSearchParams(setVideoSeriesDrawer(searchParams, '1'))} sx={{ textTransform: 'none' }}>
                                                Series
                                            </Button>
                                            : null
                                    }
                                    {
                                        data.config.links?.map((link, i) => (
                                            <Button variant="contained" color={window.location.pathname.includes(link.url) ? "primary" : "inherit"} component={Link} to={link.url} key={i}>
                                                {link.title}
                                            </Button>
                                        ))
                                    }
                                </Box>
                            </Box>
                        </>
                }
                {
                    openVideoPlan ?
                        <React.Suspense fallback={null}>
                            <MarketingVideoPlanDrawer open={openVideoPlan} onClose={() => setOpenVideoPlan(false)} />
                        </React.Suspense>
                        : null
                }
                {
                    openVideoSeries ?
                        <React.Suspense fallback={null}>
                            <MarketingVideoSeriesDrawer open={openVideoSeries} onClose={() => setSearchParams(setVideoSeriesDrawer(searchParams, null), { replace: true })} />
                        </React.Suspense>
                        : null
                }
            </div >
        )
    }

    return null;
}

export default Header
