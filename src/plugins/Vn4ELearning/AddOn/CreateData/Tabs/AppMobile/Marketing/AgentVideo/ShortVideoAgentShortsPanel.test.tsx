import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ShortVideoAgentShortsPanel from './ShortVideoAgentShortsPanel';
import * as api from './shortVariantsApi';

const mockShowMessage = jest.fn();
jest.mock('hook/useFloatingMessages', () => ({ useFloatingMessages: () => ({ showMessage: mockShowMessage }) }));

type PanelState = React.ComponentProps<typeof ShortVideoAgentShortsPanel>['state'];
const state = { shortVideoId: 12 } as unknown as PanelState;

const part = (over: Partial<api.ShortPart>): api.ShortPart => ({
    part: 1, of: 2, beats: ['beat_1', 'beat_2'], status: 'not_made', voice_sec: 120, total_sec: 123, soft_note: '',
    duration_sec: null, made_at: '', video_url: '', file: '', cut_list: '', can_render: true, blocked: {}, needs_beat_render: [],
    posted: {}, prompts: { render: 'RENDER-1', render_shell: 'SHELL-1', publish: 'PUBLISH-1' }, ...over,
});

const response = (parts: api.ShortPart[]): api.ShortVariantsResponse => ({
    success: true, video_id: 12, enabled: true, ineligible: '', plan_saved: false,
    limits: { platform: 'youtube_shorts', hard_max_sec: 180, soft_min_sec: 120, endcard_sec: 3 }, parts,
});

beforeEach(() => {
    mockShowMessage.mockReset();
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
});

test('shows made and not-made parts with posted platform and copy prompts', async () => {
    jest.spyOn(api, 'fetchShortVariants').mockResolvedValue(response([
        part({
            status: 'made', duration_sec: 151, video_url: 'http://x/p1.mp4',
            posted: { youtube_shorts: { url: 'https://youtube.com/shorts/abc', title: 't', account: 'a', posted_at: '2026-12-09T01:00:00+07:00', scheduled_at: '', scheduled: false } },
        }),
        part({ part: 2, blocked: { missing_audio: ['beat_4'] }, can_render: false }),
    ]));
    render(<ShortVideoAgentShortsPanel state={state} />);
    await waitFor(() => expect(screen.getByText('Short phần 1/2')).toBeTruthy());
    expect(screen.getByText('Đã làm')).toBeTruthy();
    expect(screen.getByText('Chưa làm')).toBeTruthy();
    expect(screen.getByText(/YouTube Shorts: đã đăng/)).toBeTruthy();
    expect(screen.getByText('Chưa đăng nền tảng nào')).toBeTruthy();
    expect(screen.getByText(/Chưa có giọng: beat_4/)).toBeTruthy();
    // phần chưa làm: không cho copy prompt đăng
    const publishButtons = screen.getAllByText('Copy prompt đăng').map((el) => el.closest('button'));
    expect(publishButtons[0]?.disabled).toBe(false);
    expect(publishButtons[1]?.disabled).toBe(true);
    fireEvent.click(screen.getByText('Copy prompt render'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('RENDER-1');
    fireEvent.click(publishButtons[0] as HTMLButtonElement);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('PUBLISH-1');
});

test('shows a scheduled post as scheduled', async () => {
    jest.spyOn(api, 'fetchShortVariants').mockResolvedValue(response([
        part({
            status: 'made', duration_sec: 120, video_url: 'http://x/p1.mp4',
            posted: { youtube_shorts: { url: 'https://youtube.com/shorts/abc', title: '', account: '', posted_at: '', scheduled_at: '2030-01-01T10:00:00+07:00', scheduled: true } },
        }),
    ]));
    render(<ShortVideoAgentShortsPanel state={state} />);
    await waitFor(() => expect(screen.getByText(/hẹn lịch/)).toBeTruthy());
});
