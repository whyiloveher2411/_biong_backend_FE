import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import PreProductionReviewPanel from './PreProductionReviewPanel';
import { approvePreProduction, fetchPreProduction, sendPreProductionReview, type PreView } from './preProductionApi';

jest.mock('./preProductionApi', () => ({
    ...jest.requireActual('./preProductionApi'),
    fetchPreProduction: jest.fn(),
    approvePreProduction: jest.fn(),
    sendPreProductionReview: jest.fn(),
}));
const fetchMock = fetchPreProduction as jest.Mock;
const approveMock = approvePreProduction as jest.Mock;
const sendMock = sendPreProductionReview as jest.Mock;

const part = (status: string, extra: Record<string, unknown> = {}) => ({ label: 'x', status, stored: status !== 'empty', images_missing: 0, approved_at: null, approved_via: null, fix_count: 0, ...extra });
const treatment = {
    overall_vi: 'Cô Lan mở tiệm bánh nhỏ và học cách tin vào chính mình.',
    beats: [{ beat_id: 'beat_1', summary_vi: 'Cô Lan ngồi một mình trong bếp.', purpose_vi: 'Mở đầu', speech_src: 'Hello there.', speech_vi: 'Xin chào bạn.',
        shots: [{ shot_id: 'beat_1_s1', framing_vi: 'Cận mặt', action_vi: 'Cô mỉm cười', emotion_vi: 'Ấm áp' }, { shot_id: 'beat_1_s2', framing_vi: 'Toàn cảnh', action_vi: 'Cô nhìn ra cửa', emotion_vi: 'Mơ màng' }] }],
};
const storyboard = { frames: [
    { shot_id: 'beat_1_s1', image_url: 'https://img.test/s1.png', caption_vi: 'Cô Lan mỉm cười', needs: [{ kind: 'character', code: 'nv_lan', status: 'existing', name_vi: 'Cô Lan' }] },
    { shot_id: 'beat_1_s2', caption_vi: 'Cô nhìn ra cửa', needs: [{ kind: 'environment', code: 'bep', status: 'new', name_vi: 'Căn bếp nhỏ' }] },
] };
const view = (parts: Record<string, unknown>, data: Record<string, unknown> = {}, over: Partial<PreView> = {}): PreView => ({
    short_video_id: 7, title: 'Tiệm bánh', next_action: '', review: {},
    preproduction: { required: true, state: 'pending', needs_concepts: true, where: 'CMS', parts } as unknown as PreView['preproduction'],
    data: { treatment: null, storyboard: null, concepts: null, ...data } as PreView['data'], ...over,
});

beforeEach(() => { fetchMock.mockReset(); approveMock.mockReset(); sendMock.mockReset(); });

test('shows the three parts in Vietnamese; only the first can be approved until it is done', async () => {
    fetchMock.mockResolvedValue(view({ treatment: part('draft'), storyboard: part('draft', { images_missing: 1 }), concepts: part('empty') }, { treatment, storyboard }));
    render(<PreProductionReviewPanel shortVideoId={7} />);
    expect(await screen.findByText('Cô Lan mở tiệm bánh nhỏ và học cách tin vào chính mình.')).toBeTruthy();
    expect(screen.queryByText('Xin chào bạn.')).toBeNull();
    expect(screen.getByText(/Việc của bạn: xem và duyệt phần "Kịch bản tổng/)).toBeTruthy();
    const s1 = within(screen.getByTestId('section-treatment')).getByRole('button', { name: 'Duyệt phần này' }) as HTMLButtonElement;
    const s2 = within(screen.getByTestId('section-storyboard')).getByRole('button', { name: 'Duyệt phần này' }) as HTMLButtonElement;
    expect(s1.disabled).toBe(false);
    expect(s2.disabled).toBe(true);
    expect(screen.getByText('Đang chờ ảnh')).toBeTruthy();
    expect(screen.getByText(/Mới · Bối cảnh: Căn bếp nhỏ/)).toBeTruthy();
    expect(screen.getByText(/Có sẵn · Nhân vật: Cô Lan/)).toBeTruthy();
});

test('approve button approves the part and reloads', async () => {
    fetchMock.mockResolvedValueOnce(view({ treatment: part('draft'), storyboard: part('empty'), concepts: part('empty') }, { treatment }))
        .mockResolvedValue(view({ treatment: part('approved', { approved_at: '2026-12-09 10:00:00' }), storyboard: part('empty'), concepts: part('empty') }, { treatment }));
    approveMock.mockResolvedValue({ preproduction: {} });
    const changed = jest.fn();
    render(<PreProductionReviewPanel shortVideoId={7} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt phần này' }));
    await waitFor(() => expect(approveMock).toHaveBeenCalledWith(7, 'treatment'));
    await waitFor(() => expect(screen.getByText('Đã duyệt')).toBeTruthy());
    expect(changed).toHaveBeenCalled();
});

test('marking an item "Cần sửa" turns the main button into sending notes (no approve while notes exist)', async () => {
    fetchMock.mockResolvedValue(view({ treatment: part('draft'), storyboard: part('empty'), concepts: part('empty') }, { treatment }));
    sendMock.mockResolvedValue({ fix_count: 1, preproduction: {} });
    render(<PreProductionReviewPanel shortVideoId={7} />);
    const beat = await screen.findByTestId('beat-beat_1');
    fireEvent.click(within(beat).getByRole('button', { name: 'Cần sửa' }));
    fireEvent.change(within(beat).getByLabelText(/Cần sửa gì/), { target: { value: 'Chưa rõ cảm xúc' } });
    expect(screen.queryByRole('button', { name: 'Duyệt phần này' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Gửi ghi chú cho agent \(1 mục\)/ }));
    await waitFor(() => expect(sendMock).toHaveBeenCalledWith(7, 'treatment', [{ ref: 'beat_1', status: 'fix', comment_vi: 'Chưa rõ cảm xúc' }]));
    expect(await screen.findByText(/Nhắn agent trong chat/)).toBeTruthy();
});

test('part 3 is skipped when the storyboard has no new asset; videos without the feature show an explanation', async () => {
    fetchMock.mockResolvedValue(view({ treatment: part('approved'), storyboard: part('approved'), concepts: part('not_needed') }, { treatment, storyboard }));
    const { unmount } = render(<PreProductionReviewPanel shortVideoId={7} />);
    expect(await screen.findByText(/Không có asset mới|Storyboard không có asset mới/)).toBeTruthy();
    expect(screen.getByText('Bạn đã duyệt hết. Agent sẽ làm tiếp các bước dựng.')).toBeTruthy();
    unmount();
    fetchMock.mockResolvedValue(view({}, {}, { preproduction: { required: false, state: 'none', parts: {}, needs_concepts: false, where: '' } as unknown as PreView['preproduction'] }));
    render(<PreProductionReviewPanel shortVideoId={7} />);
    expect(await screen.findByText(/không dùng bước duyệt/)).toBeTruthy();
});
