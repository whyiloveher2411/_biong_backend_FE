import WorkflowChatSessionBox from './WorkflowChatSessionBox';
import AtlasStylePicker from './AtlasStylePicker';
import VisualLibraryDrawer from './VisualLibraryDrawer';
import CastDesignPreviewDialog from './CastDesignPreviewDialog';
import SceneAssetsPanel from './AgentVideo/SceneAssetsPanel';
import ShortVideoAgentSaydiCastSettings from './AgentVideo/ShortVideoAgentSaydiCastSettings';
import React from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    Stack,
    Tab,
    Tabs,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import TipsAndUpdatesOutlinedIcon from '@mui/icons-material/TipsAndUpdatesOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import LandscapeOutlinedIcon from '@mui/icons-material/LandscapeOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import DrawerCustom from 'components/molecules/DrawerCustom';
import useAjax from 'hook/useApi';
import { writePromptTextToClipboard } from 'helpers/marketingShortVideoAgentPrompt';
import {
    importManualBeatPromptFile,
    storyV2Request,
} from './AgentVideo/agentVideoApi';
import {
    buildWorkflowBreakdownPlan,
    copyWorkflowPromptToClipboard,
    fetchWorkflowOutputs,
    fetchWorkflowPromptContent,
    fetchWorkflowPromptText,
    fetchSfxPromptContext,
    formatWorkflowBeatScript,
    getWorkflowContrastTextColor,
    MANUAL_BEAT_PROMPTS_SAVED_EVENT,
    parseWorkflowPromptChoiceValues,
    resolveWorkflowPromptChoiceFile,
    saveWorkflowOutput,
    splitWorkflowBeatBlocks,
    splitWorkflowBeats,
    splitWorkflowStepTitle,
    workflowChatSessionKey,
    WORKFLOW_AUDIO_SCRIPT_BEATS_KEY,
    WORKFLOW_AUDIO_SCRIPT_KEY,
    WORKFLOW_INPUT_PROMPT_KEY,
    WORKFLOW_PROMPT_CHOICE_KEY,
    type WorkflowBreakdownChunk,
    type WorkflowDefinition,
    type WorkflowOutputsMap,
    type WorkflowPromptContext,
} from 'helpers/marketingWorkflowPrompts';
import {
    fetchDeepseekVideoImageSessionStatus,
    openDeepseekVideoImageSession,
} from 'helpers/marketingDeepseekVideoImage';
import { AGENT_AUDIO_SCRIPT_SAVED_EVENT } from 'helpers/marketingAgentAudioScriptGeminiWorkflow';
import MarketingWorkflowBreakdown from './MarketingWorkflowBreakdown';
import {
    parseWorkflowAssetRegister,
    resolveWorkflowResourceKind,
} from 'helpers/marketingWorkflowResourceImport';
import {
    importShortVideoResources,
    parseShortVideoResourceApiMessage,
} from 'helpers/marketingShortVideoResourceApi';
import VideoSeriesLink from './VideoSeries/VideoSeriesLink';
import PreProductionReviewDrawer from './PreProduction/PreProductionReviewDrawer';

/** Mặc định tần suất style atlas theo nhóm chủ đề (khớp marketing_sv_atlas_density_group_defaults). */
const ATLAS_DENSITY_GROUP_DEFAULTS: Record<string, 'none' | 'medium' | 'high' | 'all'> = {
    business: 'high',
    history: 'none',
    whatif: 'medium',
    psychology: 'medium',
    personalfinance: 'high',
    socialskills: 'medium',
    everydayscience: 'high',
};

const ATLAS_DENSITY_HINTS: Record<'none' | 'medium' | 'high' | 'all', string> = {
    none: 'Không có: mọi beat dùng look mặc định của video (nhân vật diễn trong bối cảnh).',
    medium: 'Vừa: chỉ vài khoảnh khắc giải thích (tối đa 3 mỗi 60 giây) dùng style atlas.',
    high: 'Nhiều: xen kẽ cảnh kể chuyện và cảnh style atlas (khoảng một nửa số beat).',
    all: 'Toàn bộ: mọi beat là style atlas; beat nhân vật dùng style kể chuyện (paper pop-up, spotlight stage, LED wall, painted).',
};

/** Style khoá cho cả video khi backend chưa trả danh sách (khớp marketing_sv_atlas_lock_style_ids). */
const ATLAS_LOCK_STYLE_FALLBACK: Record<string, string> = {
    painted: 'Painted',
    'ink-toon': 'Ink and Toon',
    'spotlight-stage': 'Spotlight Stage',
    'paper-pop-up': 'Paper Pop-Up',
    'led-wall': 'LED Wall',
    'soft-clay': 'Soft Clay',
    inflated: 'Inflated',
    'tiny-diorama': 'Tiny Diorama',
    'low-poly': 'Low-Poly',
    voxel: 'Voxel',
};

/** Style nhân vật khi backend chưa trả danh sách (khớp marketing_sv_cast_style_ids). */
const CAST_STYLE_FALLBACK: Record<string, string> = {
    'stick-head': 'Đầu tròn',
    'ink-toon': 'Ink and Toon',
    'soft-clay': 'Soft Clay',
    inflated: 'Inflated',
    'tiny-diorama': 'Tiny Diorama',
    'low-poly': 'Low-Poly',
    voxel: 'Voxel',
    'paper-pop-up': 'Paper Pop-Up',
    'spotlight-stage': 'Spotlight Stage',
    'block-avatar': 'Người khối',
    'brick-toy': 'Người gạch',
};

function assertWorkflowSfxPromptContext(file: string, context: WorkflowPromptContext): void {
    if (file.split('/').pop() !== 'generate-sfx.md') return;
    const missing = ['PROJECT_INFO', 'FULL_BEATS'].filter((key) => !String(context[key] || '').trim() || String(context[key]).trim() === `[${key}]`);
    if (missing.length) throw new Error(`Chưa tải được dữ liệu SFX (${missing.join(', ')}). Kiểm tra kịch bản đã lưu và thử lại; chưa mở DeepSeek để tránh gửi prompt thiếu dữ liệu.`);
}

/** 1 mục cấu hình (Kênh / Phong cách script / Phong cách hình ảnh) — luôn hiện kèm nút "Cấu hình". */
export type WorkflowConfigItem = {
    /** 'channel' | 'script-style' | 'image-style' — dùng để mở đúng drawer cấu hình. */
    key: string;
    /** Nhãn hiển thị (VD "Kênh", "Phong cách script", "Phong cách hình ảnh"). */
    label: string;
    /** Màu alert khi CHƯA cấu hình — khớp màu button cấu hình ở video timeline. */
    severity: 'info' | 'warning' | 'error' | 'success';
    /** Đã cấu hình: alert chuyển success + nút cấu hình thêm icon check. */
    configured: boolean;
};

type Props = {
    open: boolean;
    onClose: () => void;
    workflow: WorkflowDefinition | null;
    /** Toàn bộ workflow — render thành tab trong drawer (1 workflow = 1 tab). */
    workflows?: WorkflowDefinition[];
    /** Đổi tab workflow. */
    onSelectWorkflow?: (key: string) => void;
    /** Giá trị thay các key [key] trong prompt khi copy. VD: { topic: title } */
    promptContext?: WorkflowPromptContext;
    /** ID short video hiện tại — load/lưu workflow outputs (key/value theo updateField). */
    shortVideoId?: number;
    /** Audio script hiện tại — thay key [AUDIO-SCRIPT] khi copy prompt. */
    audioScript?: string;
    /**
     * Danh sách cấu hình Kênh / Phong cách script / Phong cách hình ảnh — LUÔN hiển thị đủ,
     * mỗi mục 1 alert kèm nút "Cấu hình". Khi còn mục chưa cấu hình: chặn mở phiên DeepSeek/ChatGPT.
     */
    configItems?: WorkflowConfigItem[];
    /** Mở drawer cấu hình tương ứng khi user bấm "Cấu hình" trên alert. */
    onConfigureConfig?: (key: string) => void;
};

type UpdateDialogState = {
    itemKey: string;
    label: string;
    fieldKey: string;
    /** Loại nút update asset nhanh (buttonUpdate trong index.md): characterUpdate | spaceUpdate. */
    buttonUpdate: string;
};

/** Trạng thái phiên DeepSeek của 1 bước (sessionKey = workflow#step). */
type DeepseekStepState = {
    sessionAlive: boolean;
    chatUrl: string;
    hasOriginalAudio: boolean;
    beatCount: number;
    translationCount: number;
    message: string;
};

const EMPTY_DEEPSEEK_STATE: DeepseekStepState = {
    sessionAlive: false,
    chatUrl: '',
    hasOriginalAudio: false,
    beatCount: 0,
    translationCount: 0,
    message: '',
};

/**
 * Nhịp poll trạng thái phiên DeepSeek khi đang mở drawer. User thao tác trên browser
 * DeepSeek (lưu beat/dịch/audio/URL chat) → CMS tự cập nhật gần realtime.
 * Khi tab bị ẩn thì giãn nhịp để đỡ tốn request.
 */
const DEEPSEEK_POLL_INTERVAL_MS = 4000;
const DEEPSEEK_POLL_HIDDEN_INTERVAL_MS = 8000;

/**
 * TẠM THỜI ẨN nút "Mở ChatGPT" (đặt false để bật lại). Khi false: không render box phiên
 * ChatGPT và không poll trạng thái phiên ChatGPT; DeepSeek giữ nguyên.
 */
const ENABLE_CHATGPT_SESSION = false;

/**
 * Keyword cần thay trong prompt:
 * - ready   → có định nghĩa + có data (xanh)
 * - empty   → có định nghĩa nhưng chưa có data (đỏ)
 * - unknown → không có định nghĩa, không xuất hiện trong data (xám)
 */
export type PromptKeywordState = 'ready' | 'empty' | 'unknown';

/**
 * Các key đặc biệt do FE tự inject khi copy prompt (không khai báo trong index.md) — CHỈ gồm
 * các key thực sự là placeholder thay được trong prompt. Dùng để nhận biết keyword "có định nghĩa".
 */
const SPECIAL_PROMPT_KEYS = [
    'topic',
    'script-style',
    'IMAGE-STYLE',
    'STYLE_REFERENCE',
    'THUMBNAIL_FORMAT',
    WORKFLOW_AUDIO_SCRIPT_KEY,
    'PASTE ORIGINAL AUDIO HERE',
    'PASTE CHARACTER SHEET DESCRIPTION HERE',
    'PROJECT_INFO',
    'FULL_BEATS',
    'TARGET_RANGE',
    'PREVIOUS_CUES',
];

/** Tách các keyword dạng [key] trong nội dung prompt (giữ thứ tự, bỏ trùng). */
function extractPromptKeywords(content: string): string[] {
    const text = String(content || '');
    const regex = /\[([^[\]\n]{1,60})\]/g;
    const seen = new Set<string>();
    const out: string[] = [];
    let match: RegExpExecArray | null = regex.exec(text);
    while (match) {
        const token = match[1].trim();
        const norm = token.toLowerCase();
        if (token && !seen.has(norm)) {
            seen.add(norm);
            out.push(token);
        }
        match = regex.exec(text);
    }
    return out;
}

/**
 * Danh sách keyword của prompt: xanh = có data (sẽ được thay), đỏ = có định nghĩa nhưng chưa
 * có data, vàng = không có định nghĩa (chỉ là text trong prompt).
 */
function PromptKeywordChips({
    keywords,
    getState,
}: {
    keywords: string[];
    getState: (keyword: string) => PromptKeywordState;
}) {
    if (keywords.length === 0) {
        return null;
    }
    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5, mb: 0.25 }}>
            {keywords.map((keyword) => {
                const state = getState(keyword);
                const color = state === 'ready' ? 'success' : state === 'empty' ? 'error' : 'default';
                const title = state === 'ready'
                    ? 'Có định nghĩa + có data — sẽ được thay khi copy'
                    : state === 'empty'
                        ? 'Có định nghĩa nhưng chưa có data'
                        : 'Không có định nghĩa — không xuất hiện trong data, giữ nguyên trong prompt';
                return (
                    <Tooltip key={keyword} title={title} placement="top">
                        <Chip
                            size="small"
                            variant="filled"
                            color={color}
                            label={`[${keyword}]`}
                            sx={{ height: 20, fontSize: 10.5, '& .MuiChip-label': { px: 0.75 } }}
                        />
                    </Tooltip>
                );
            })}
        </Box>
    );
}

export default function MarketingWorkflowDrawer({
    open,
    onClose,
    workflow,
    workflows = [],
    onSelectWorkflow,
    promptContext,
    shortVideoId,
    audioScript,
    configItems = [],
    onConfigureConfig,
}: Props) {
    const api = useAjax();
    const effectiveConfigItems = React.useMemo(() => configItems.map((item) => (
        item.key === 'image-style' && workflow?.workflowImageStylePrompt !== undefined
            ? { ...item, configured: Boolean(workflow.workflowImageStylePrompt.trim()) }
            : item
    )), [configItems, workflow?.workflowImageStylePrompt]);
    /** Các mục còn thiếu — dùng để chặn mở phiên DeepSeek/ChatGPT. */
    const unconfiguredConfigs = React.useMemo(
        () => effectiveConfigItems.filter((item) => !item.configured),
        [effectiveConfigItems],
    );
    const configBlocked = unconfiguredConfigs.length > 0;
    const [copyingStep, setCopyingStep] = React.useState('');
    const [visualLibraryOpen, setVisualLibraryOpen] = React.useState(false);
    const [copiedStep, setCopiedStep] = React.useState('');
    const [outputs, setOutputs] = React.useState<WorkflowOutputsMap>({});
    const [preProdOpen, setPreProdOpen] = React.useState(false);
    /** Keyword [key] tách từ từng file prompt — key cache: `${workflow}::${file}`. */
    const [promptKeywordMap, setPromptKeywordMap] = React.useState<Record<string, string[]>>({});
    const promptKeywordCacheRef = React.useRef<Record<string, string[]>>({});
    /** Context SFX (PROJECT_INFO / FULL_BEATS / TARGET_RANGE / PREVIOUS_CUES) — thay placeholder generate-sfx.md. */
    const [sfxContext, setSfxContext] = React.useState<Record<string, string>>({});
    const [updatingItem, setUpdatingItem] = React.useState<UpdateDialogState | null>(null);
    const [updateValue, setUpdateValue] = React.useState('');
    const [savingUpdate, setSavingUpdate] = React.useState(false);
    const [importingAsset, setImportingAsset] = React.useState(false);
    const [importingBeatPrompts, setImportingBeatPrompts] = React.useState(false);
    const [beatPromptErrors, setBeatPromptErrors] = React.useState<string[]>([]);
    // Trạng thái phiên DeepSeek theo TỪNG BƯỚC (sessionKey = workflow#step) — tránh lẫn giữa các bước.
    const [deepseekAction, setDeepseekAction] = React.useState('');
    const [deepseekStates, setDeepseekStates] = React.useState<Record<string, DeepseekStepState>>({});
    const patchDeepseekState = React.useCallback((key: string, patch: Partial<DeepseekStepState>) => {
        setDeepseekStates((prev) => {
            const current = prev[key] || EMPTY_DEEPSEEK_STATE;
            const next = { ...current, ...patch };
            // Không đổi gì (poll về cùng dữ liệu) → giữ nguyên reference, tránh re-render thừa.
            const unchanged = (Object.keys(next) as (keyof DeepseekStepState)[])
                .every((field) => current[field] === next[field]);
            if (unchanged) {
                return prev;
            }
            return { ...prev, [key]: next };
        });
    }, []);
    const [masterPromptUrl, setMasterPromptUrl] = React.useState('');
    const [loadingMasterPrompt, setLoadingMasterPrompt] = React.useState(false);
    const masterPromptObjectUrlRef = React.useRef('');

    /** buttonUpdate = imagePromptBeatUpdate → update image prompt cho các beat. */
    const isBeatPromptUpdate = Boolean(
        updatingItem
        && String(updatingItem.buttonUpdate || '').trim().toLowerCase() === 'imagepromptbeatupdate',
    );
    const copiedTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const outputsLoadedRef = React.useRef<number>(-1);
    /** Chữ ký trạng thái phiên DeepSeek lần poll trước — để chỉ reload khi có dữ liệu mới. */
    const lastDeepseekSyncRef = React.useRef('');

    React.useEffect(() => {
        if (!open) {
            setCopyingStep('');
            setCopiedStep('');
            setUpdatingItem(null);
            setUpdateValue('');
            setSavingUpdate(false);
            setImportingAsset(false);
            setMasterPromptUrl('');
            setLoadingMasterPrompt(false);
            setDeepseekAction('');
            setDeepseekStates({});
            setOutputs({});
            outputsLoadedRef.current = -1;
            lastDeepseekSyncRef.current = '';
            setSfxContext({});
            return;
        }

        const sid = Number(shortVideoId || 0);
        if (!sid || outputsLoadedRef.current === sid) {
            return;
        }
        outputsLoadedRef.current = sid;
        // Đổi short video → xoá trạng thái phiên DeepSeek cũ trước khi nạp lại.
        setDeepseekStates({});
        lastDeepseekSyncRef.current = '';
        fetchWorkflowOutputs(sid).then((map) => setOutputs(map || {}));
        // Audio script có thể vừa được cập nhật ở bước trước (chia beat) → báo video nạp lại
        // để breakdown hiện đủ phần ngay khi mở drawer, không cần refresh trang.
        document.dispatchEvent(new CustomEvent(AGENT_AUDIO_SCRIPT_SAVED_EVENT, {
            detail: { shortVideoId: sid },
        }));
    }, [open, shortVideoId]);

    // Đổi tab workflow → reset trạng thái tạm của workflow trước (outputs giữ nguyên, đã load theo short video).
    React.useEffect(() => {
        setCopyingStep('');
        setCopiedStep('');
        setUpdatingItem(null);
        setUpdateValue('');
    }, [workflow?.key]);

    // Nạp context SFX (PROJECT_INFO / FULL_BEATS / TARGET_RANGE / PREVIOUS_CUES) để thay
    // placeholder [PROJECT_INFO]... trong generate-sfx.md khi copy/gửi prompt.
    // Beat có thể được tạo SAU khi mở drawer (bước chia beat) → phải nạp lại mỗi lần copy/mở
    // phiên, không chỉ 1 lần lúc mở drawer (nếu không FULL_BEATS sẽ cũ).
    const loadSfxContext = React.useCallback(async (): Promise<Record<string, string>> => {
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            setSfxContext({});
            return {};
        }
        const context = await fetchSfxPromptContext(sid);
        setSfxContext(context);
        return context;
    }, [shortVideoId]);

    React.useEffect(() => {
        if (!open) {
            return undefined;
        }
        void loadSfxContext();
        return undefined;
    }, [open, loadSfxContext]);



    /**
     * Prefetch file master prompt (documentFile) → blob URL để nút "Xem master prompt" là 1 anchor
     * target=_blank mở ngay, không bị chặn popup. Blob URL được thu hồi khi đổi tab / đóng drawer.
     */
    React.useEffect(() => {
        if (!open || !workflow?.documentFile || !workflow.documentFileExists) {
            setMasterPromptUrl('');
            setLoadingMasterPrompt(false);
            return;
        }

        let cancelled = false;
        setLoadingMasterPrompt(true);
        setMasterPromptUrl('');

        fetchWorkflowPromptContent(workflow.key, workflow.documentFile, Number(shortVideoId || 0))
            .then((result) => {
                if (cancelled) {
                    return;
                }
                setLoadingMasterPrompt(false);
                if (!result.ok) {
                    setMasterPromptUrl('');
                    return;
                }
                const blob = new Blob([result.content], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                masterPromptObjectUrlRef.current = url;
                setMasterPromptUrl(url);
            })
            .catch(() => {
                if (!cancelled) {
                    setLoadingMasterPrompt(false);
                    setMasterPromptUrl('');
                }
            });

        return () => {
            cancelled = true;
            if (masterPromptObjectUrlRef.current) {
                URL.revokeObjectURL(masterPromptObjectUrlRef.current);
                masterPromptObjectUrlRef.current = '';
            }
        };
    }, [open, shortVideoId, workflow?.key, workflow?.documentFile, workflow?.documentFileExists]);

    React.useEffect(() => {
        return () => {
            if (copiedTimerRef.current) {
                clearTimeout(copiedTimerRef.current);
            }
        };
    }, []);

    const latestStoryScriptRef = React.useRef<{id: number; script: string} | null>(null);
    const workflowOutputs = (workflow && outputs[workflow.key]) || {};

    /** Giá trị biến inputPrompt đã lưu: {name: value}. */
    const inputValues = React.useMemo<Record<string, string>>(() => {
        const stored = workflowOutputs[WORKFLOW_INPUT_PROMPT_KEY];
        if (!stored) {
            return {};
        }
        try {
            const parsed = JSON.parse(stored);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                ? (parsed as Record<string, string>)
                : {};
        } catch {
            return {};
        }
    }, [workflowOutputs]);

    const [draftInputs, setDraftInputs] = React.useState<Record<string, string>>({});
    const [savingInputs, setSavingInputs] = React.useState(false);
    const inputSavePromiseRef = React.useRef<Promise<boolean> | null>(null);
    React.useEffect(() => { inputSavePromiseRef.current = null; }, [workflow?.key, shortVideoId]);
    const storedInputsJson = workflowOutputs[WORKFLOW_INPUT_PROMPT_KEY] || '';

    // Nạp giá trị input vào draft khi đổi tab workflow hoặc khi giá trị đã lưu thay đổi.
    React.useEffect(() => {
        setDraftInputs(inputValues);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workflow?.key, storedInputsJson]);

    const handleSaveInputs = React.useCallback(async () => {
        if (!workflow || savingInputs) {
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short_video_id — không lưu được biến', 'warning');
            return;
        }
        setSavingInputs(true);
        const result = await saveWorkflowOutput(
            sid,
            workflow.key,
            WORKFLOW_INPUT_PROMPT_KEY,
            JSON.stringify(draftInputs),
        );
        setSavingInputs(false);
        if (!result.ok) {
            api.showMessage(result.message || 'Không lưu được biến', 'error');
            return;
        }
        if (result.outputs) {
            setOutputs(result.outputs);
        } else {
            setOutputs((prev) => ({
                ...prev,
                [workflow.key]: {
                    ...(prev[workflow.key] || {}),
                    [WORKFLOW_INPUT_PROMPT_KEY]: JSON.stringify(draftInputs),
                },
            }));
        }
        api.showMessage('Đã lưu biến — copy prompt sẽ thay đúng giá trị', 'success');
    }, [workflow, savingInputs, shortVideoId, draftInputs, api]);

    const handleDurationChange = (name: string, value: string) => {
        if (!workflow || savingInputs || deepseekAction) return;
        const next = {...draftInputs, [name]: value};
        setDraftInputs(next);
        const sid = Number(shortVideoId || 0);
        if (!sid) { api.showMessage('Thiếu video — chưa lưu được thời lượng', 'error'); return; }
        const key = workflow.key;
        setSavingInputs(true);
        inputSavePromiseRef.current = (async () => {
            try {
                const result = await saveWorkflowOutput(sid, key, WORKFLOW_INPUT_PROMPT_KEY, JSON.stringify(next));
                if (!result.ok) throw new Error(result.message || 'Không lưu được thời lượng');
                setOutputs((prev) => ({...prev, [key]: {...(prev[key] || {}), [WORKFLOW_INPUT_PROMPT_KEY]: JSON.stringify(next)}}));
                api.showMessage('Đã lưu thời lượng video', 'success');
                return true;
            } catch (error) {
                api.showMessage(error instanceof Error ? error.message : 'Không lưu được thời lượng', 'error');
                setDraftInputs(inputValues);
                return false;
            } finally { setSavingInputs(false); }
        })();
    };

    /** Lựa chọn nhóm prompt đã lưu: {choiceName: label} — từ workflow outputs. */
    const storedChoicesJson = workflowOutputs[WORKFLOW_PROMPT_CHOICE_KEY] || '';
    const savedChoiceValues = React.useMemo<Record<string, string>>(
        () => parseWorkflowPromptChoiceValues(storedChoicesJson),
        [storedChoicesJson],
    );
    const [draftChoiceValues, setDraftChoiceValues] = React.useState<Record<string, string>>({});
    const [savingChoice, setSavingChoice] = React.useState('');

    // Nạp lựa chọn đã lưu vào draft khi đổi workflow hoặc giá trị đã lưu thay đổi.
    React.useEffect(() => {
        setDraftChoiceValues(savedChoiceValues);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workflow?.key, storedChoicesJson]);

    /** Giá trị lựa chọn hiệu lực: đã lưu, ghi đè bởi draft đang chọn (chưa lưu xong). */
    const effectiveChoiceValues = React.useMemo<Record<string, string>>(
        () => ({ ...savedChoiceValues, ...draftChoiceValues }),
        [savedChoiceValues, draftChoiceValues],
    );

    /** Engine render của video-html: lựa chọn đã lưu, nếu chưa có thì engine CMS đã resolve (mặc định Three.js). */
    const renderEngine: 'blender' | 'threejs' = (effectiveChoiceValues['render-engine']
        || workflowOutputs['__render-engine-resolved'] || 'threejs') === 'blender' ? 'blender' : 'threejs';

    /** Dạng video của video-html: story (kể chuyện, mặc định) | showcase (bảng xếp hạng/so sánh một beat, camera tour) | explainer (giải thích đồ vật/cơ chế)
     *  | watch_talk (xem & bàn luận, 29/11/2026: nhân vật xem media thật trên tivi/biển quảng cáo/máy chiếu rồi tranh luận). */
    const videoFormat: 'story' | 'showcase' | 'explainer' | 'watch_talk' | 'pov' = (['showcase', 'explainer', 'watch_talk', 'pov'] as const).find(
        (format) => format === effectiveChoiceValues['video-format'],
    ) || 'story';

    /** Khung kịch bản explainer (27/11/2026): build_up (dựng dần, mặc định) | anatomy (giải phẫu đồ vật có sẵn) | compare (so sánh các loại, 30/11/2026); look toon | real. */
    const explainerArc: 'build_up' | 'anatomy' | 'compare' = (['build_up', 'anatomy', 'compare'] as const).find((arc) => arc === effectiveChoiceValues['explainer-arc'])
        || (['anatomy', 'compare'] as const).find((arc) => arc === workflowOutputs['__explainer-arc-resolved'])
        || 'build_up';
    const explainerLook: 'toon' | 'real' | 'craft' | 'toy' = (['toon', 'real', 'craft', 'toy'] as const).find((look) => look === effectiveChoiceValues['explainer-look'])
        || (['toon', 'craft', 'toy'] as const).find((look) => look === workflowOutputs['__explainer-look-resolved'])
        || 'real';
    /** Bối cảnh explainer (12/12/2026): real (mặc định) | clean (chỉ sàn sáng + trời ảnh thật, chỉ khi user chọn). */
    const explainerScene: 'real' | 'clean' = (['real', 'clean'] as const).find((scene) => scene === effectiveChoiceValues['explainer-scene'])
        || (workflowOutputs['__explainer-scene-resolved'] === 'clean' ? 'clean' : 'real');
    /** Nguồn dựng dần (27/11/2026, sau video 156): object (chỉ dựng dần đồ vật, mặc định) | history (từ nguyên thuỷ qua lịch sử). */
    const explainerOrigin: 'object' | 'history' = (['object', 'history'] as const).find((origin) => origin === effectiveChoiceValues['explainer-origin'])
        || (workflowOutputs['__explainer-origin-resolved'] === 'history' ? 'history' : 'object');

    /** Chế độ voice của video-html: full (mặc định) | mixed | none. */
    const voiceMode: 'full' | 'mixed' | 'none' = (['mixed', 'none'] as const).find(
        (mode) => mode === effectiveChoiceValues['voice-mode'],
    ) || 'full';

    /**
     * Kiểu lời của kịch bản kể chuyện (`narrative-style`): narration (toàn lời kể) | mixed (kể nhiều + thoại, mặc định)
     * | dialogue-heavy (kể ít + thoại nhiều) | dialogue (toàn thoại).
     * Showcase không có kiểu lời. Toàn thoại không đi cùng Voice vừa (backend: marketing_short_video_narrative_style_allowed).
     */
    const narrativeStyle: 'narration' | 'mixed' | 'dialogue-heavy' | 'dialogue' = videoFormat === 'story'
        ? ((['narration', 'dialogue-heavy', 'dialogue'] as const).find((style) => style === effectiveChoiceValues['narrative-style']) || 'mixed')
        : videoFormat === 'watch_talk' || videoFormat === 'pov'   // xem & bàn luận, nhập vai: nhân vật gánh video (kể ít + thoại nhiều mặc định, hoặc toàn thoại)
            ? (effectiveChoiceValues['narrative-style'] === 'dialogue' ? 'dialogue' : 'dialogue-heavy')
            : 'mixed';

    /**
     * Mức biểu cảm của lời thoại nhân vật (`dialogue-emotion`): low | medium | high. Chỉ khi kịch bản có thoại (khác narration).
     * Chưa chọn: backend trả `__dialogue-emotion-resolved` (high cho video tạo từ 17/11/2026 16:00) và `__dialogue-emotion-source`
     * (`legacy` = video cũ, giữ cách cũ cho tới khi chọn).
     */
    const dialogueEmotion: 'low' | 'medium' | 'high' = (['low', 'medium', 'high'] as const).find((level) => level === effectiveChoiceValues['dialogue-emotion'])
        || (['low', 'medium', 'high'] as const).find((level) => level === workflowOutputs['__dialogue-emotion-resolved'])
        || 'high';
    const dialogueEmotionLegacy = !effectiveChoiceValues['dialogue-emotion'] && workflowOutputs['__dialogue-emotion-source'] === 'legacy';

    /**
     * Option kịch bản (29/11/2026, sổ prompts/workflow/video-html/script-options.json): độ dễ hiểu (`script-clarity`, chọn một)
     * + đặc tính (`script-traits`, chọn nhiều, phân cách dấu phẩy; "" = không đặc tính). Chưa chọn: mặc định theo dạng video
     * do backend trả về (`__script-*-resolved`). Agent nhận mọi luật kịch bản đã ghép qua MCP action script_prompt.
     */
    type ScriptOptionItem = {id: string; label: string; description?: string};
    const readOptionList = (raw: unknown): ScriptOptionItem[] => (Array.isArray(raw) ? raw as ScriptOptionItem[] : []);
    const scriptClarityOptions = readOptionList(workflowOutputs['__script-clarity-options'] as unknown);
    const scriptTraitOptions = readOptionList(workflowOutputs['__script-traits-options'] as unknown);
    const scriptClarityPicked = scriptClarityOptions.some((o) => o.id === effectiveChoiceValues['script-clarity']);
    const scriptClarity = scriptClarityPicked ? effectiveChoiceValues['script-clarity'] : (workflowOutputs['__script-clarity-resolved'] || 'plain');
    const parseTraits = (raw: unknown) => String(raw || '').split(',').map((t) => t.trim())
        .filter((t) => t !== '' && scriptTraitOptions.some((o) => o.id === t));
    // Không chọn gì (chưa lưu, lưu rỗng, hoặc không còn đặc tính dùng được cho dạng hiện tại) = mặc định của dạng video.
    const scriptTraitsPicked = parseTraits(effectiveChoiceValues['script-traits']);
    const scriptTraits: string[] = scriptTraitsPicked.length > 0 ? scriptTraitsPicked : parseTraits(workflowOutputs['__script-traits-resolved']);
    const scriptTraitsDefault = scriptTraitsPicked.length === 0;
    const scriptOptionsCustom = scriptClarityPicked || !scriptTraitsDefault;

    /**
     * Tần suất hiệu ứng hình ảnh (`vfx-density`, bộ kit THREE.SVFx, chỉ Three.js): none | medium | high.
     * Chưa chọn: backend trả `__vfx-density-resolved` (high cho video tạo từ 16/11/2026) và `__vfx-density-source`
     * (`legacy` = video cũ, giữ quy tắc cũ cho tới khi chọn).
     */
    const vfxDensityChoice = (['none', 'medium', 'high'] as const).find((density) => density === effectiveChoiceValues['vfx-density']);
    const vfxDensity: 'none' | 'medium' | 'high' = vfxDensityChoice
        || (['none', 'medium', 'high'] as const).find((density) => density === workflowOutputs['__vfx-density-resolved'])
        || 'high';
    const vfxDensityLegacy = !vfxDensityChoice && workflowOutputs['__vfx-density-source'] === 'legacy';

    /**
     * Tần suất beat 3D Style Atlas: none | medium | high | all. Chưa chọn thì lấy mặc định theo nhóm chủ đề
     * (giống marketing_sv_atlas_density_group_defaults ở backend).
     */
    const atlasDensityChoice = (['none', 'medium', 'high', 'all'] as const).find(
        (density) => density === effectiveChoiceValues['atlas-density'],
    );
    const atlasDensityGroupDefault = ATLAS_DENSITY_GROUP_DEFAULTS[
        String(effectiveChoiceValues['nhom-chu-de'] || '').toLowerCase().replace(/[\s_-]+/g, '')
    ];
    const atlasDensity: 'none' | 'medium' | 'high' | 'all' = atlasDensityChoice || atlasDensityGroupDefault
        || (['none', 'medium', 'high', 'all'] as const).find((density) => density === workflowOutputs['__atlas-density-resolved'])
        || 'medium';

    /**
     * Khoá một style atlas cho cả video (`atlas-style`). Giá trị `per-beat` (hoặc trống) = style chọn theo từng beat.
     * Khi khoá, backend coi tần suất là `all` và mọi beat phải ghi đúng style này.
     */
    const atlasLockStyles: Record<string, string> = (workflowOutputs['__atlas-style-options'] && typeof workflowOutputs['__atlas-style-options'] === 'object'
        ? workflowOutputs['__atlas-style-options'] as Record<string, string>
        : ATLAS_LOCK_STYLE_FALLBACK);
    const atlasStyleChoice = String(effectiveChoiceValues['atlas-style'] || '');
    const atlasStyle = atlasLockStyles[atlasStyleChoice] ? atlasStyleChoice : '';

    /**
     * Style nhân vật (`character-style`): chỉ nhân vật dựng theo một style atlas (THREE.SVCast), bối cảnh vẫn theo từng beat.
     * Giá trị `default` = nhân vật bình thường. Trống = mặc định backend (`__character-style-resolved`: Đầu tròn cho
     * video tạo từ 17/11/2026 22:00, Ink and Toon cho 16/11 18:00–17/11 22:00, video cũ hơn là nhân vật bình thường). Bị bỏ qua khi đã khoá style cả video.
     */
    const castStyles: Record<string, string> = (workflowOutputs['__character-style-options'] && typeof workflowOutputs['__character-style-options'] === 'object'
        ? workflowOutputs['__character-style-options'] as Record<string, string>
        : CAST_STYLE_FALLBACK);
    const [castPreviewOpen, setCastPreviewOpen] = React.useState(false);
    const castStyleChoice = String(effectiveChoiceValues['character-style'] || workflowOutputs['__character-style-resolved'] || '');
    /** Kiểu viền của video (`ink-line`, mọi style nhân vật từ 27/11/2026): detail (mảnh + chi tiết, mặc định) | thick (viền dày) | none (không viền, chỉ khi chọn). */
    const INK_LINES = ['detail', 'thick', 'none'] as const;
    const inkLine: 'detail' | 'thick' | 'none' = INK_LINES.find((v) => v === effectiveChoiceValues['ink-line'])
        || INK_LINES.find((v) => v === workflowOutputs['__ink-line-resolved']) || 'detail';
    const inkLineLegacy = !effectiveChoiceValues['ink-line'] && workflowOutputs['__ink-line-source'] === 'legacy';
    /** Look cả video (`video-look`, retro 151 R9; 29/11/2026): cinematic-light (chỉ ánh sáng điện ảnh, mặc định video story/watch_talk mới)
     *  | default (sáng high-key, video cũ) | cinematic (điện ảnh đầy đủ, chỉ khi chọn). */
    const VIDEO_LOOKS = ['cinematic-light', 'default', 'cinematic'] as const;
    const videoLook: 'cinematic-light' | 'default' | 'cinematic' = VIDEO_LOOKS.find((v) => v === effectiveChoiceValues['video-look'])
        || VIDEO_LOOKS.find((v) => v === workflowOutputs['__video-look-resolved']) || 'default';
    const castStyle = !atlasStyle && castStyles[castStyleChoice] ? castStyleChoice : '';

    /** Chọn nhóm prompt (Business/History…) → lưu vào workflow outputs, refresh vẫn giữ. */
    const handleSelectChoice = React.useCallback(async (choiceName: string, label: string) => {
        if (!workflow || !choiceName || savingChoice) {
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short_video_id — không lưu được lựa chọn', 'warning');
            return;
        }
        const previous = draftChoiceValues;
        const next: Record<string, string> = { ...savedChoiceValues, [choiceName]: label };
        // Đổi dạng video / nhóm chủ đề: bỏ lựa chọn kịch bản cũ để video nhận option mặc định của dạng mới (user 29/11/2026).
        if ((choiceName === 'video-format' || choiceName === 'nhom-chu-de') && savedChoiceValues[choiceName] !== label) {
            delete next['script-clarity'];
            delete next['script-traits'];
            // Nhập vai có mặc định hình ảnh riêng (tả thực): bỏ lựa chọn hình của dạng trước.
            if (choiceName === 'video-format' && label === 'pov') {
                ['character-style', 'ink-line', 'video-look', 'vfx-density'].forEach((key) => { delete next[key]; });
            }
        }
        // Lựa chọn rỗng = chưa chọn → không lưu key, backend dùng mặc định của dạng video.
        if ((choiceName === 'script-traits' || choiceName === 'script-clarity') && label === '') delete next[choiceName];
        setDraftChoiceValues(next);
        setSavingChoice(choiceName);
        const result = await saveWorkflowOutput(
            sid,
            workflow.key,
            WORKFLOW_PROMPT_CHOICE_KEY,
            JSON.stringify(next),
        );
        setSavingChoice('');
        if (!result.ok) {
            setDraftChoiceValues(previous);
            api.showMessage(result.message || 'Không lưu được lựa chọn', 'error');
            return;
        }
        if (result.outputs) {
            setOutputs(result.outputs);
        } else {
            setOutputs((prev) => ({
                ...prev,
                [workflow.key]: {
                    ...(prev[workflow.key] || {}),
                    [WORKFLOW_PROMPT_CHOICE_KEY]: JSON.stringify(next),
                },
            }));
        }
    }, [workflow, savingChoice, shortVideoId, draftChoiceValues, savedChoiceValues, api]);
    /** Bật/tắt một đặc tính kịch bản (chọn nhiều); lưu cả danh sách vào `script-traits` (bỏ hết = về mặc định). */
    const toggleScriptTrait = (traitId: string, current: string[]) => {
        const next = current.includes(traitId) ? current.filter((t) => t !== traitId) : [...current, traitId];
        void handleSelectChoice('script-traits', next.join(','));
    };
    /** Bỏ lựa chọn kịch bản riêng của video (độ dễ hiểu + đặc tính) để dùng mặc định của dạng video. */
    const resetScriptOptions = React.useCallback(async () => {
        const sid = Number(shortVideoId || 0);
        if (!workflow || !sid || savingChoice) return;
        const next: Record<string, string> = { ...savedChoiceValues };
        delete next['script-clarity'];
        delete next['script-traits'];
        setDraftChoiceValues(next);
        setSavingChoice('script-traits');
        const result = await saveWorkflowOutput(sid, workflow.key, WORKFLOW_PROMPT_CHOICE_KEY, JSON.stringify(next));
        setSavingChoice('');
        if (!result.ok) {
            api.showMessage(result.message || 'Không lưu được lựa chọn', 'error');
            return;
        }
        if (result.outputs) setOutputs(result.outputs);
    }, [workflow, shortVideoId, savingChoice, savedChoiceValues, api]);

    /**
     * Context thay key khi copy prompt = outputs đã lưu + biến inputPrompt + promptContext (topic...)
     * + audio script hiện tại. Nhận outputs map qua tham số để caller có thể dùng bản fresh
     * vừa fetch (overlay DeepSeek lưu character sheet / audio gốc trực tiếp vào DB, không qua
     * state của drawer nên bản state có thể cũ).
     */
    const buildBaseContext = React.useCallback((
        allOutputs: WorkflowOutputsMap,
        sfxContextOverride?: Record<string, string>,
    ): WorkflowPromptContext => {
        const currentBucket = (workflow && allOutputs[workflow.key]) || {};
        const audioScriptText = workflow?.key === 'video-html-2d' && latestStoryScriptRef.current?.id === Number(shortVideoId)
            ? latestStoryScriptRef.current.script : String(audioScript || '');
        // Bản có cấu trúc "BEAT 01: ..." để prompt biết chính xác ranh giới beat
        // (beat nhiều dòng không bị chatbot chia lại theo newline).
        const audioBeats = splitWorkflowBeats(audioScriptText);
        const audioBeatsText = audioBeats.length > 0
            ? formatWorkflowBeatScript(audioBeats, 1)
            : '';
        // Biến input: default của định nghĩa, ghi đè bởi giá trị đã lưu (hoặc draft đang sửa).
        const variableValues: Record<string, string> = {};
        (workflow?.steps || []).forEach((step) => {
            (step.inputPrompt || []).forEach((def) => {
                variableValues[def.name] = String(draftInputs[def.name] ?? inputValues[def.name] ?? def.default);
            });
        });
        // Audio gốc đã lưu (chưa chia beat) → thay [PASTE ORIGINAL AUDIO HERE] trong prompt.
        // Video 3D chỉ dùng audio gốc của chính workflow. Các workflow cũ vẫn
        // fallback mọi bucket cho audio lưu trước khi có workflow_key.
        let originalAudio = String(currentBucket['deepseek_original_audio'] || '').trim();
        if (!originalAudio && workflow?.key !== 'video-html') {
            Object.values(allOutputs).forEach((bucket) => {
                if (originalAudio) {
                    return;
                }
                const candidate = String((bucket || {})['deepseek_original_audio'] || '').trim();
                if (candidate) {
                    originalAudio = candidate;
                }
            });
        }
        // CHARACTER SHEET DESCRIPTION (workflow stickman, overlay DeepSeek lưu):
        // thay [PASTE CHARACTER SHEET DESCRIPTION HERE] trong buoc-3-merged.md.
        // Ưu tiên bucket workflow hiện tại, fallback mọi workflow (kể cả step key #index).
        let characterSheet = String(currentBucket['character_sheet_description'] || '').trim();
        if (!characterSheet) {
            const stickmanBucket = (allOutputs as Record<string, Record<string, string>>)['stickman'];
            const stickmanCandidate = String((stickmanBucket || {})['character_sheet_description'] || '').trim();
            if (stickmanCandidate) {
                characterSheet = stickmanCandidate;
            }
        }
        if (!characterSheet) {
            Object.values(allOutputs).forEach((bucket) => {
                if (characterSheet) {
                    return;
                }
                const candidate = String((bucket || {})['character_sheet_description'] || '').trim();
                if (candidate) {
                    characterSheet = candidate;
                }
            });
        }
        return {
            'SHORT-VIDEO-ID': String(shortVideoId || ''),
            ...(sfxContextOverride ?? sfxContext),
            ...currentBucket,
            ...variableValues,
            ...(promptContext || {}),
            ...(workflow?.workflowImageStylePrompt !== undefined ? {
                'IMAGE-STYLE': workflow.workflowImageStylePrompt,
                STYLE_REFERENCE: workflow.workflowImageStylePrompt,
            } : {}),
            ...(audioScriptText.trim()
                ? { [WORKFLOW_AUDIO_SCRIPT_KEY]: audioScriptText }
                : {}),
            ...(audioBeatsText
                ? { [WORKFLOW_AUDIO_SCRIPT_BEATS_KEY]: audioBeatsText }
                : {}),
            ...(originalAudio
                ? { 'PASTE ORIGINAL AUDIO HERE': originalAudio }
                : {}),
            ...(characterSheet
                ? { 'PASTE CHARACTER SHEET DESCRIPTION HERE': characterSheet }
                : {}),
        };
    }, [workflow, workflow?.steps, shortVideoId, draftInputs, inputValues, promptContext, audioScript, sfxContext]);

    const mergedPromptContext = React.useMemo<WorkflowPromptContext>(
        () => buildBaseContext(outputs),
        [buildBaseContext, outputs],
    );

    /**
     * Nạp nội dung các file prompt của workflow đang mở để tách danh sách keyword [key].
     * Cache theo `${workflow}::${file}` — không fetch lại khi mở lại drawer / đổi lựa chọn.
     */
    React.useEffect(() => {
        if (!open || !workflow) {
            return;
        }
        let cancelled = false;
        const files = new Set<string>();
        (workflow.steps || []).forEach((step) => {
            if (step.prompt) {
                files.add(step.prompt);
            }
            (step.prompts || []).forEach((item) => {
                const info = resolveWorkflowPromptChoiceFile(item, effectiveChoiceValues);
                if (info.file) {
                    files.add(info.file);
                }
                (item.choiceOptions || []).forEach((option) => {
                    if (option.file) {
                        files.add(option.file);
                    }
                });
            });
        });

        const pending = Array.from(files).filter((file) => !(promptKeywordCacheRef.current[`${workflow.key}::${file}`]));
        if (pending.length === 0) {
            setPromptKeywordMap({ ...promptKeywordCacheRef.current });
            return undefined;
        }

        Promise.all(pending.map(async (file) => {
            try {
                const res = await fetchWorkflowPromptContent(workflow.key, file, Number(shortVideoId || 0));
                if (res.ok) {
                    promptKeywordCacheRef.current[`${workflow.key}::${file}`] = extractPromptKeywords(res.content);
                }
            } catch {
                // Bỏ qua — file lỗi thì không hiện keyword.
            }
        })).then(() => {
            if (!cancelled) {
                setPromptKeywordMap({ ...promptKeywordCacheRef.current });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [open, workflow, effectiveChoiceValues]);

    /**
     * Tập key "có định nghĩa": biến inputPrompt + updateField của workflow + các key đặc biệt
     * (FE tự inject). Dùng để phân loại keyword trong prompt (xanh/đỏ thay vì xám).
     * KHÔNG gồm các key context tự sinh (output nội bộ, *_saved_at, chunk…) để tránh nhiễu.
     */
    const promptDefinedKeys = React.useMemo(() => {
        const set = new Set<string>();
        const add = (raw?: string) => {
            const key = String(raw || '').trim().toLowerCase();
            if (key) {
                set.add(key);
            }
        };
        (workflow?.steps || []).forEach((step) => {
            (step.inputPrompt || []).forEach((def) => add(def.name));
            (step.prompts || []).forEach((item) => add(item.updateField));
        });
        SPECIAL_PROMPT_KEYS.forEach(add);
        return set;
    }, [workflow]);

    /**
     * Tập "định nghĩa keyword" thực sự được phép thay trong prompt (biến inputPrompt + key đặc
     * biệt). KHÔNG gồm updateField vì đó là output nội bộ, không phải placeholder prompt.
     */
    const promptKeywordDefinitions = React.useMemo(() => {
        const set = new Set<string>();
        const add = (raw?: string) => {
            const key = String(raw || '').trim().toLowerCase();
            if (key) {
                set.add(key);
            }
        };
        (workflow?.steps || []).forEach((step) => {
            (step.inputPrompt || []).forEach((def) => add(def.name));
        });
        SPECIAL_PROMPT_KEYS.forEach(add);
        return set;
    }, [workflow]);

    /** Tập keyword (lowercase) thực sự xuất hiện trong BẤT KỲ prompt nào của workflow. */
    const usedPromptKeywords = React.useMemo(() => {
        const set = new Set<string>();
        if (!workflow) {
            return set;
        }
        const prefix = `${workflow.key}::`;
        Object.entries(promptKeywordMap).forEach(([mapKey, keywords]) => {
            if (mapKey.startsWith(prefix)) {
                keywords.forEach((keyword) => {
                    const key = keyword.trim().toLowerCase();
                    if (key) {
                        set.add(key);
                    }
                });
            }
        });
        return set;
    }, [promptKeywordMap, workflow]);

    /**
     * Key có định nghĩa keyword (biến inputPrompt + key đặc biệt) nhưng KHÔNG xuất hiện trong
     * prompt nào của workflow → keyword dư, không được dùng.
     */
    /** Free mode hides the asset-profile step; "Quy tắc…" sections are guidance, not numbered steps. */
    const isHiddenStep = React.useCallback((index: number) => (
        workflow?.key === 'video-html' && effectiveChoiceValues['asset-mode'] === 'free' && index === 2
    ), [workflow, effectiveChoiceValues]);
    const isGuideStep = (title: string) => !/^(?:bước|step)\s*\d+/i.test(String(title || '').trim());
    const visibleStepNumbers = React.useMemo(() => {
        const out: Record<number, number> = {};
        let next = 0;
        (workflow?.steps || []).forEach((step, index) => {
            if (!isHiddenStep(index) && !isGuideStep(step.title)) out[index] = ++next;
        });
        return out;
    }, [workflow, isHiddenStep]);
    const numberedStepCount = Object.keys(visibleStepNumbers).length;
    const guideStepCount = (workflow?.steps || []).filter((step, index) => !isHiddenStep(index) && isGuideStep(step.title)).length;

    const unusedDefinedKeys = React.useMemo(() => (
        Array.from(promptKeywordDefinitions)
            .filter((key) => !usedPromptKeywords.has(key))
            .sort()
    ), [promptKeywordDefinitions, usedPromptKeywords]);

    /** Trạng thái keyword: ready (có data) / empty (có định nghĩa, chưa data) / unknown. */
    const promptKeywordGetState = React.useCallback((keyword: string): PromptKeywordState => {
        const key = String(keyword || '').trim().toLowerCase();
        if (!key) {
            return 'unknown';
        }
        const entry = Object.entries(mergedPromptContext).find(
            ([contextKey]) => contextKey.trim().toLowerCase() === key,
        );
        if (entry && String(entry[1] ?? '').trim().length > 0) {
            return 'ready';
        }
        return (promptDefinedKeys.has(key) || Boolean(entry)) ? 'empty' : 'unknown';
    }, [mergedPromptContext, promptDefinedKeys]);

    /** Danh sách keyword của 1 file prompt (rỗng nếu chưa nạp xong / không có file). */
    const keywordsForFile = React.useCallback((file: string): string[] => {
        if (!file || !workflow) {
            return [];
        }
        return promptKeywordMap[`${workflow.key}::${file}`] || [];
    }, [workflow, promptKeywordMap]);

    /**
     * Tải lại workflow outputs + context SFX từ server (overlay DeepSeek có thể đã lưu
     * character sheet / audio gốc / beat sau lần tải trước). Trả về bản mới nhất của CẢ HAI,
     * đồng thời cập nhật state — nhờ vậy FULL_BEATS của generate-sfx.md luôn khớp beat mới nhất
     * mà không cần refresh trang.
     */
    const refreshWorkflowOutputs = React.useCallback(async (): Promise<{
        outputs: WorkflowOutputsMap;
        sfxContext: Record<string, string>;
    }> => {
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            return { outputs, sfxContext };
        }
        let nextOutputs = outputs;
        try {
            const fresh = await fetchWorkflowOutputs(sid);
            if (fresh && typeof fresh === 'object' && Object.keys(fresh).length > 0) {
                nextOutputs = fresh;
                setOutputs(fresh);
            }
        } catch {
            // Lỗi mạng → dùng bản state hiện tại.
        }
        if (workflow?.key === 'video-html-2d') {
            const current = await storyV2Request(sid, 'get');
            if (!current.success) throw new Error('Không tải được kịch bản mới nhất từ CMS');
            latestStoryScriptRef.current = {id: sid, script: current.story_v2 ? JSON.stringify(current.story_v2, null, 2) : ''};
        }
        let nextSfxContext = sfxContext;
        try {
            const freshSfx = await fetchSfxPromptContext(sid);
            if (freshSfx && Object.keys(freshSfx).length > 0) {
                nextSfxContext = freshSfx;
                setSfxContext(freshSfx);
            } else { nextSfxContext = {}; setSfxContext({}); }
        } catch {
            nextSfxContext = {}; setSfxContext({});
        }
        return { outputs: nextOutputs, sfxContext: nextSfxContext };
    }, [shortVideoId, workflow?.key, outputs, sfxContext]);

    /**
     * Context tươi cho 1 phần breakdown (mirror buildWorkflowBreakdownPlan): base mới nhất +
     * audio script của phần + output block BEAT cắt theo dải beat của phần.
     */
    const getFreshChunkContext = React.useCallback(async (
        chunk: Pick<WorkflowBreakdownChunk, 'beatStart' | 'beatEnd' | 'beats' | 'audioScript'>,
        totalBeats: number,
    ): Promise<WorkflowPromptContext> => {
        const fresh = await refreshWorkflowOutputs();
        const base = buildBaseContext(fresh.outputs, fresh.sfxContext);
        const chunkBeats = Array.isArray(chunk.beats) && chunk.beats.length > 0
            ? chunk.beats
            : splitWorkflowBeats(chunk.audioScript);
        const context: WorkflowPromptContext = {
            ...base,
            [WORKFLOW_AUDIO_SCRIPT_KEY]: chunk.audioScript,
            [WORKFLOW_AUDIO_SCRIPT_BEATS_KEY]: formatWorkflowBeatScript(chunkBeats, 1),
        };
        Object.entries(base).forEach(([key, value]) => {
            if (key === WORKFLOW_AUDIO_SCRIPT_KEY || key === WORKFLOW_AUDIO_SCRIPT_BEATS_KEY) {
                return;
            }
            const blocks = splitWorkflowBeatBlocks(value);
            if (totalBeats > 0 && blocks.length === totalBeats) {
                context[key] = blocks.slice(chunk.beatStart - 1, chunk.beatEnd).join('\n\n');
            }
        });
        return context;
    }, [refreshWorkflowOutputs, buildBaseContext]);

    const handleCopy = React.useCallback(async (stepKey: string, file: string) => {
        if (!workflow || !file || copyingStep) {
            return;
        }
        setCopyingStep(stepKey);
        let result: { ok: boolean; message: string };
        try {
            // Tải lại outputs trước khi copy — character sheet / audio gốc có thể vừa
            // được lưu từ overlay DeepSeek sau lần tải trước của drawer.
            const fresh = await refreshWorkflowOutputs();
            const context = buildBaseContext(fresh.outputs, fresh.sfxContext);
            assertWorkflowSfxPromptContext(file, context);
            result = await copyWorkflowPromptToClipboard(workflow.key, file, context);
        } catch (error) {
            result = { ok: false, message: error instanceof Error ? error.message : 'Không copy được prompt' };
        }
        setCopyingStep('');
        if (result.ok) {
            setCopiedStep(stepKey);
            if (copiedTimerRef.current) {
                clearTimeout(copiedTimerRef.current);
            }
            copiedTimerRef.current = setTimeout(() => setCopiedStep(''), 2000);
        }
        api.showMessage(result.message, result.ok ? 'success' : 'error');
    }, [workflow, copyingStep, refreshWorkflowOutputs, buildBaseContext, api]);

    /** Đọc trạng thái phiên DeepSeek của 1 bước (sessionKey = workflow#step). */
    const refreshDeepseekSession = React.useCallback(async (sessionKey: string) => {
        const sid = Number(shortVideoId || 0);
        if (!sid || !sessionKey) {
            return;
        }
        const st = await fetchDeepseekVideoImageSessionStatus(sid, sessionKey).catch(() => null);
        if (!st?.success) {
            return;
        }
        patchDeepseekState(sessionKey, {
            sessionAlive: Boolean(st.session_alive),
            chatUrl: String(st.chat_url || ''),
            hasOriginalAudio: Boolean(st.has_original_audio),
            beatCount: Number(st.beat_count || 0),
            translationCount: Number(st.translation_count || 0),
            message: parseShortVideoResourceApiMessage(st, ''),
        });
    }, [shortVideoId, patchDeepseekState]);

    // POLL trạng thái phiên cho MỌI bước có deepseekSession khi drawer mở → CMS tự cập nhật
    // gần realtime khi user thao tác trên browser DeepSeek (lưu beat / dịch / audio / URL chat).
    // Không overlap request; tab ẩn thì giãn nhịp; quay lại tab thì refresh ngay.
    React.useEffect(() => {
        if (!open || !workflow || !shortVideoId) {
            return;
        }
        const sessionKeys = workflow.steps
            .flatMap((step, index) => {
                const keys: string[] = [];
                if (step.prompts.some((p) => Boolean(p.deepseekSession))) {
                    keys.push(workflowChatSessionKey(workflow.key, index, effectiveChoiceValues['asset-mode']));

                }
                if (keys.length === 0 && ENABLE_CHATGPT_SESSION && step.prompts.some((p) => Boolean(p.chatgptSession))) {
                    keys.push(workflowChatSessionKey(workflow.key, index, effectiveChoiceValues['asset-mode']));
                }
                return keys;
            });
        if (sessionKeys.length === 0) {
            return;
        }

        let cancelled = false;
        let inFlight = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const schedule = () => {
            const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
            timer = setTimeout(
                () => { void tick(); },
                hidden ? DEEPSEEK_POLL_HIDDEN_INTERVAL_MS : DEEPSEEK_POLL_INTERVAL_MS,
            );
        };

        const tick = async () => {
            if (cancelled || inFlight) {
                return;
            }
            inFlight = true;
            try {
                await Promise.all(sessionKeys.map((key) => refreshDeepseekSession(key)));
            } finally {
                inFlight = false;
            }
            if (cancelled) {
                return;
            }
            schedule();
        };

        // Quay lại tab → refresh ngay (không chờ hết nhịp giãn khi tab ẩn).
        const onVisibilityChange = () => {
            if (cancelled || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) {
                return;
            }
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
            void tick();
        };
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        void tick();

        return () => {
            cancelled = true;
            if (timer) {
                clearTimeout(timer);
            }
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', onVisibilityChange);
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, workflow?.key, shortVideoId, refreshDeepseekSession, effectiveChoiceValues['asset-mode']]);

    /**
     * Đồng bộ REALTIME: khi user thao tác trên browser DeepSeek (lưu beat / dịch / audio gốc / URL chat),
     * poll trạng thái phiên phát hiện dữ liệu mới → tự tải lại workflow outputs + báo video nạp lại
     * audio script. Nhờ vậy "danh sách các phần" (breakdown) và nút Mở DeepSeek của từng phần hiện ra
     * ngay, không cần refresh/tải lại video.
     */
    React.useEffect(() => {
        if (!open || !workflow || !shortVideoId) {
            return;
        }
        const signature = Object.entries(deepseekStates)
            .map(([key, s]) => (
                `${key}:${s.sessionAlive ? 1 : 0}:${s.hasOriginalAudio ? 1 : 0}:`
                + `${s.beatCount}:${s.translationCount}:${s.chatUrl}`
            ))
            .join('|');
        if (!signature || lastDeepseekSyncRef.current === signature) {
            return;
        }
        const previous = lastDeepseekSyncRef.current;
        lastDeepseekSyncRef.current = signature;
        // Lần poll đầu tiên chỉ ghi nhận trạng thái hiện có (tránh reload thừa khi vừa mở drawer).
        if (!previous) {
            return;
        }
        void refreshWorkflowOutputs().catch(() => { /* Do nothing */ });
        
        // Báo useAgentVideoContent nạp lại audio_script (breakdown cần audio script theo beat).
        document.dispatchEvent(new CustomEvent(AGENT_AUDIO_SCRIPT_SAVED_EVENT, {
            detail: { shortVideoId: Number(shortVideoId) },
        }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, workflow?.key, shortVideoId, deepseekStates]);

    /**
     * Bước có cấu hình deepseekSession trong index.md — mở browser DeepSeek (GUI) và tự dán
     * prompt generate + Enter. Các nút chia beat / dịch / lưu clipboard / kết thúc nằm NGAY
     * TRÊN OVERLAY của browser DeepSeek, user điều khiển tại đó.
     *
     * @param prompts { generate?, beat?, translate? } — file prompt theo vai trò.
     * @param sessionKey workflow#step — mỗi bước 1 phiên/luồng chat riêng.
     */
    const runOpenDeepseekSession = React.useCallback(async (
        prompts: {
            generate?: string;
            beat?: string;
            translate?: string;
        },
        sessionKey: string,
        resume = false,
        provider: 'deepseek' | 'chatgpt' | 'claude' = 'deepseek',
        updateBox: string[] = [],
    ) => {
        const providerLabel = provider === 'claude' ? 'Claude' : provider === 'chatgpt' ? 'ChatGPT' : 'DeepSeek';
        if (!workflow || deepseekAction) {
            return;
        }
        if (!resume && workflow.key === 'video-html-2d') {
            if (inputSavePromiseRef.current && !(await inputSavePromiseRef.current)) return;
            if (!(draftInputs['VIDEO-DURATION-SEC'] || inputValues['VIDEO-DURATION-SEC'])) {
                api.showMessage('Hãy chọn thời lượng video trước khi mở ' + providerLabel, 'warning');
                return;
            }
        }
        if (configBlocked) {
            api.showMessage(
                `Cần cấu hình ${unconfiguredConfigs.map((item) => item.label).join(', ')} trước khi mở ${providerLabel}`,
                'warning',
            );
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short video — không mở được ' + providerLabel, 'warning');
            return;
        }
        if (!resume && !prompts.generate && !prompts.beat) {
            api.showMessage('Thiếu prompt mở phiên (generate hoặc chia beat)', 'error');
            return;
        }

        setDeepseekAction(sessionKey);
        patchDeepseekState(sessionKey, {
            message: resume ? 'Đang mở lại luồng chat cũ…' : 'Đang mở browser ' + providerLabel + '…',
        });
        try {
            const fresh = await refreshWorkflowOutputs();
            const freshContext = buildBaseContext(fresh.outputs, fresh.sfxContext);
            if (!resume && workflow.key === 'video-html-2d' && ['create-whatif-story.md', 'update-whatif-story.md'].includes(prompts.generate || '')) {
                if (!String(freshContext['WHATIF-TOPIC'] || '').trim()) {
                    throw new Error('Chưa lưu chủ đề. Ở browser Bước 1, dán bản chủ đề đã chốt vào ô Chủ đề What-if đã chọn rồi bấm Lưu chủ đề đã chọn.');
                }
                if (prompts.generate === 'update-whatif-story.md' && !String(freshContext[WORKFLOW_AUDIO_SCRIPT_KEY] || '').trim()) {
                    throw new Error('Chưa lưu kịch bản. Hoàn thành và lưu JSON ở Bước 2 trước.');
                }
            }
            if (!resume && workflow.key === 'video-html' && prompts.beat && !prompts.generate
                && !String(freshContext['PASTE ORIGINAL AUDIO HERE'] || '').trim()) {
                throw new Error('Chưa lưu audio gốc. Lưu kịch bản đã duyệt ở Bước 1 trước khi chia beat; không cần sinh lại kịch bản.');
            }
            [prompts.generate, prompts.beat, prompts.translate].forEach((file) => { if (file) assertWorkflowSfxPromptContext(file, freshContext); });
            const load = (file?: string) => (
                file
                    ? fetchWorkflowPromptText(workflow.key, file, freshContext)
                    : Promise.resolve({ ok: true, text: '', message: '' })
            );
            const [g, b, t] = await Promise.all([
                load(prompts.generate),
                load(prompts.beat),
                load(prompts.translate),
            ]);
            if (!g.ok || !b.ok || !t.ok) {
                api.showMessage(g.message || b.message || t.message || 'Không tải được prompt', 'error');
                patchDeepseekState(sessionKey, { message: '' });
                return;
            }
            const res = await openDeepseekVideoImageSession({
                shortVideoId: sid,
                // A beat-only step starts with its own division prompt, retaining the retry/save beat controls.
                promptGenerate: prompts.generate ? g.text : b.text,
                promptBeat: b.text,
                promptTranslate: t.text,
                resume,
                workflowKey: sessionKey,
                provider,
                updateBox,
            });
            if (!res?.success) {
                api.showMessage(parseShortVideoResourceApiMessage(res, 'Không mở được phiên ' + providerLabel), 'error');
                patchDeepseekState(sessionKey, { message: '' });
                return;
            }
            const responseMessage = parseShortVideoResourceApiMessage(
                res,
                resume ? 'Đã mở lại luồng chat cũ' : 'Đã mở browser — điều khiển bằng các nút trên browser',
            );
            const hasWarning = Array.isArray(res.warnings) && res.warnings.length > 0;
            patchDeepseekState(sessionKey, {
                sessionAlive: true,
                ...(res.chat_url ? { chatUrl: String(res.chat_url) } : {}),
                message: responseMessage,
            });
            api.showMessage(responseMessage, hasWarning ? 'warning' : 'success');
        } catch (err) {
            api.showMessage(err instanceof Error ? err.message : 'Không mở được phiên ' + providerLabel, 'error');
            patchDeepseekState(sessionKey, { message: '' });
        } finally {
            setDeepseekAction('');
        }
    }, [workflow, deepseekAction, shortVideoId, draftInputs, inputValues, configBlocked, unconfiguredConfigs, refreshWorkflowOutputs, buildBaseContext, api, patchDeepseekState]);

    const openUpdateDialog = React.useCallback((
        itemKey: string,
        label: string,
        fieldKey: string,
        buttonUpdate = '',
        initialValue = '',
    ) => {
        setUpdateValue(initialValue);
        setBeatPromptErrors([]);
        setUpdatingItem({ itemKey, label, fieldKey, buttonUpdate });
    }, []);

    const handleCopyOldValue = React.useCallback(async () => {
        if (!updatingItem) {
            return;
        }
        const text = workflowOutputs[updatingItem.fieldKey] || '';
        if (!text.trim()) {
            return;
        }
        const copied = await writePromptTextToClipboard(text);
        api.showMessage(
            copied ? 'Đã copy giá trị cũ' : 'Không copy được — hãy copy thủ công',
            copied ? 'success' : 'error',
        );
    }, [updatingItem, workflowOutputs, api]);

    const handleSaveUpdate = React.useCallback(async () => {
        if (!workflow || !updatingItem || savingUpdate) {
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short_video_id — không lưu được output', 'warning');
            return;
        }
        setSavingUpdate(true);
        const result = await saveWorkflowOutput(sid, workflow.key, updatingItem.fieldKey, updateValue);
        setSavingUpdate(false);
        if (!result.ok) {
            api.showMessage(result.message || 'Không lưu được output', 'error');
            return;
        }
        if (result.outputs) {
            setOutputs(result.outputs);
        } else {
            setOutputs((prev) => ({
                ...prev,
                [workflow.key]: {
                    ...(prev[workflow.key] || {}),
                    [updatingItem.fieldKey]: updateValue,
                },
            }));
        }
        setUpdatingItem(null);
        api.showMessage(`Đã lưu output [${updatingItem.fieldKey}] — copy prompt sẽ tự thay key`, 'success');
    }, [workflow, updatingItem, savingUpdate, shortVideoId, updateValue, api]);

    /**
     * Import nhanh asset từ dữ liệu output register (CHARACTER/SPACE ASSET REGISTER)
     * vào resource của short video — upsert theo mã định danh, không xóa resource cũ.
     * Ưu tiên parse "Giá trị mới" (textarea), trống thì fallback giá trị đã lưu.
     */
    const handleImportAsset = React.useCallback(async () => {
        if (!updatingItem || importingAsset) {
            return;
        }
        const kind = resolveWorkflowResourceKind(updatingItem.buttonUpdate);
        if (!kind) {
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short_video_id — không import được resource', 'warning');
            return;
        }

        const savedValue = workflowOutputs[updatingItem.fieldKey] || '';
        const source = updateValue.trim() ? updateValue : savedValue;
        if (!source.trim()) {
            api.showMessage('Chưa có dữ liệu register để import resource', 'warning');
            return;
        }

        const parsed = parseWorkflowAssetRegister(kind, source);
        if (parsed.length === 0) {
            api.showMessage(
                'Không tìm thấy asset nào — dữ liệu cần đúng cấu trúc CHARACTER/SPACE ASSET REGISTER',
                'warning',
            );
            return;
        }

        setImportingAsset(true);
        let result: { success?: boolean; created?: number; updated?: number } | null = null;
        try {
            result = await importShortVideoResources(sid, parsed);
        } catch {
            result = null;
        }
        setImportingAsset(false);

        if (!result?.success) {
            api.showMessage('Import resource thất bại', 'error');
            return;
        }

        const createdCount = Number(result.created || 0);
        const updatedCount = Number(result.updated || 0);
        api.showMessage(
            `Đã import ${createdCount + updatedCount} resource (${createdCount} mới, ${updatedCount} cập nhật) — không xóa resource cũ`,
            'success',
        );
    }, [updatingItem, importingAsset, shortVideoId, updateValue, workflowOutputs, api]);

    /**
     * buttonUpdate: imagePromptBeatUpdate — parse output "BEAT IMAGE PROMPTS"
     * (BEAT BN + SCRIPT SENTENCE / IMAGE PROMPT / NEGATIVE PROMPT…) và import
     * vào đúng vị trí beat của clip (all-or-nothing, validate phía BE).
     * Ưu tiên "Giá trị mới" (textarea), trống thì fallback giá trị đã lưu.
     */
    const handleImportBeatPrompts = React.useCallback(async () => {
        if (!updatingItem || !isBeatPromptUpdate || importingBeatPrompts) {
            return;
        }
        const sid = Number(shortVideoId || 0);
        if (!sid) {
            api.showMessage('Thiếu short_video_id — không update được image prompt', 'warning');
            return;
        }
        const savedValue = workflowOutputs[updatingItem.fieldKey] || '';
        const source = updateValue.trim() ? updateValue : savedValue;
        if (!source.trim()) {
            api.showMessage('Chưa có dữ liệu prompt để update', 'warning');
            return;
        }

        setImportingBeatPrompts(true);
        setBeatPromptErrors([]);
        try {
            const result = await importManualBeatPromptFile(sid, source);
            if (result?.success === false) {
                const errors = Array.isArray(result?.errors) ? result.errors : [];
                if (errors.length) {
                    setBeatPromptErrors(errors);
                    api.showMessage(
                        `Dữ liệu có ${errors.length} lỗi — CHƯA update beat nào (xem chi tiết bên dưới)`,
                        'error',
                    );
                } else {
                    api.showMessage(
                        parseShortVideoResourceApiMessage(result, 'Không update được image prompt'),
                        'error',
                    );
                }
                return;
            }
            const updatedCount = Array.isArray(result?.updated_orders) ? result.updated_orders.length : 0;
            api.showMessage(`Đã update image prompt cho ${updatedCount} beat đúng vị trí`, 'success');
            // Workspace Agent Video reload manual beat marks — "Mở Meta.ai" đọc prompt mới nhất.
            document.dispatchEvent(new CustomEvent(MANUAL_BEAT_PROMPTS_SAVED_EVENT, {
                detail: { shortVideoId: sid },
            }));
            setUpdatingItem(null);
        } catch (err) {
            api.showMessage(err instanceof Error ? err.message : 'Không update được image prompt', 'error');
        } finally {
            setImportingBeatPrompts(false);
        }
    }, [updatingItem, isBeatPromptUpdate, importingBeatPrompts, shortVideoId, updateValue, workflowOutputs, api]);

    const accent = workflow?.background || '';
    const accentText = accent ? getWorkflowContrastTextColor(accent) : '#ffffff';
    const activeWorkflowKey = workflow?.key || '';
    const oldValue = updatingItem ? (workflowOutputs[updatingItem.fieldKey] || '') : '';

    return (
        <DrawerCustom
            activeOnClose
            open={open}
            onClose={onClose}
            width={900}
            title="Prompt"
        >
            {!workflow ? null : (
                <Box sx={{ pb: 2 }}>
                    {workflows.length > 1 && (
                        <Tabs
                            value={workflow.key}
                            onChange={(_event, key) => onSelectWorkflow?.(String(key))}
                            variant="scrollable"
                            scrollButtons="auto"
                            allowScrollButtonsMobile
                            sx={{
                                mt: 1.5,
                                mb: 1.5,
                                minHeight: 36,
                                borderBottom: '1px solid',
                                borderColor: 'divider',
                                '& .MuiTab-root': {
                                    textTransform: 'none',
                                    minHeight: 36,
                                    minWidth: 'auto',
                                    px: 1.5,
                                    fontSize: 13,
                                    fontWeight: 600,
                                },
                            }}
                        >
                            {workflows.map((item) => (
                                <Tab
                                    key={item.key}
                                    value={item.key}
                                    label={item.title}
                                />
                            ))}
                        </Tabs>
                    )}

                    {accent && (
                        <Box
                            sx={{
                                px: 1.5,
                                py: 1.25,
                                mt: 1.5,
                                borderRadius: 2,
                                bgcolor: accent,
                                color: accentText,
                                mb: 1.5,
                            }}
                        >
                            <Typography sx={{ fontWeight: 700, color: accentText, fontSize: 15 }}>
                                {workflow.title}
                            </Typography>
                            <Typography variant="caption" sx={{ color: accentText, opacity: 0.85, display: 'block', mt: 0.25 }}>
                                {numberedStepCount} bước{guideStepCount > 0 ? ` + ${guideStepCount} quy tắc` : ''} · Nút Copy tự điền chủ đề, kịch bản và dữ liệu đã lưu vào prompt
                            </Typography>
                        </Box>
                    )}

                    {workflow.key === 'video-html' && Number(shortVideoId) > 0 && <VideoSeriesLink videoId={Number(shortVideoId)} />}

                    {workflow.key === 'video-html' && (
                        <Box sx={{mb: 1.5, p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 2}}>
                            <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1}>
                                <Typography variant="subtitle2" sx={{minWidth: 96}}>Chế độ asset</Typography>
                                <ToggleButtonGroup exclusive size="small" color="primary"
                                    value={effectiveChoiceValues['asset-mode'] || 'shared'}
                                    onChange={(_, value) => { if (value) void handleSelectChoice('asset-mode', value); }}
                                    disabled={Boolean(savingChoice)} aria-label="Chế độ asset"
                                    sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                    <ToggleButton value="shared">Asset chung</ToggleButton>
                                    <ToggleButton value="free">Asset tự do</ToggleButton>
                                </ToggleButtonGroup>
                            </Stack>
                            <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                <Typography variant="subtitle2" sx={{minWidth: 96}}>Engine render</Typography>
                                <ToggleButtonGroup exclusive size="small" color="primary"
                                    value={renderEngine}
                                    onChange={(_, value) => { if (value) void handleSelectChoice('render-engine', value); }}
                                    disabled={Boolean(savingChoice)} aria-label="Engine render"
                                    sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                    <ToggleButton value="threejs">Three.js HTML (mặc định)</ToggleButton>
                                    <ToggleButton value="blender">Blender</ToggleButton>
                                </ToggleButtonGroup>
                            </Stack>
                            {renderEngine === 'threejs' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Dạng video</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={videoFormat}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('video-format', value); }}
                                        disabled={Boolean(savingChoice)} aria-label="Dạng video"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="story">Kể chuyện (mặc định)</ToggleButton>
                                        <ToggleButton value="showcase">Bảng xếp hạng / so sánh</ToggleButton>
                                        <ToggleButton value="explainer">Giải thích đồ vật / cơ chế</ToggleButton>
                                        <ToggleButton value="watch_talk">Xem & bàn luận</ToggleButton>
                                        <ToggleButton value="pov">Nhập vai (POV)</ToggleButton>
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'showcase' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    Showcase: một beat dài chứa cả thế giới (nền toà nhà, bục, vật thể, cờ/logo, nhãn), camera tour lia qua từng vùng để đọc bảng. Thường chọn Không voice; style atlas bị tắt; thời lượng beat = thời lượng brief.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'watch_talk' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    Xem & bàn luận: 2–3 nhân vật xem một nội dung có thật (trend, review, tin công nghệ…) trên tivi, biển quảng cáo, máy chiếu hoặc điện thoại, bấm dừng rồi tranh luận; lời thoại là chính, đổi chỗ và có hành động phụ đời thực (bấm remote, uống nước, đứng dậy chỉ màn hình).
                                    {' '}Ảnh/clip chiếu trên màn hình nạp vào thư viện media kèm nguồn + giấy phép (media-library.mjs), có dòng ghi nguồn trên màn hình; không dùng tiếng gốc của clip. Vẫn chọn bối cảnh, nhân vật, style nhân vật như video kể chuyện.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'pov' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    Nhập vai: cả video nhìn bằng mắt một nhân vật (người hoặc con vật), camera đi liền một mạch trong mỗi beat, không thẻ lựa chọn. Hình mặc định tả thực: người thường, không viền, điện ảnh đầy đủ, không hiệu ứng vẽ.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'explainer' && (
                                <>
                                    <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>Kiểu vẽ đồ vật</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={explainerLook}
                                            onChange={(_, value) => { if (value) void handleSelectChoice('explainer-look', value); }}
                                            disabled={Boolean(savingChoice)} aria-label="Kiểu vẽ đồ vật (explainer)"
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="toon">Hoạt hình phẳng có viền</ToggleButton>
                                            <ToggleButton value="real">Chân thực (PBR)</ToggleButton>
                                            <ToggleButton value="craft">Bàn thủ công</ToggleButton>
                                            <ToggleButton value="toy">Đồ chơi pastel</ToggleButton>
                                        </ToggleButtonGroup>
                                    </Stack>
                                    <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>Bối cảnh</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={explainerScene}
                                            onChange={(_, value) => { if (value) void handleSelectChoice('explainer-scene', value); }}
                                            disabled={Boolean(savingChoice)} aria-label="Bối cảnh (explainer)"
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="real">Bối cảnh thật (mặc định)</ToggleButton>
                                            <ToggleButton value="clean">Sạch: sàn sáng, trời thật</ToggleButton>
                                        </ToggleButtonGroup>
                                    </Stack>
                                    <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                        Chỉ quyết định đồ vật được vẽ thế nào (vật liệu, màu, độ đơn giản hoá). Ánh sáng, bóng, hậu kỳ chọn ở "Ánh sáng &amp; máy quay".
                                    </Typography>
                                </>
                            )}
                            {/* Kiểm tra cấu hình trước khi viết (30/11/2026): agent tạo video rồi dừng chờ user kiểm tra ở đây. */}
                            {renderEngine === 'threejs' && ['pending', 'changed', 'confirmed'].includes(String(workflowOutputs['__settings-confirm-state'] || '')) && (
                                <Alert severity={workflowOutputs['__settings-confirm-state'] === 'confirmed' ? 'success' : 'info'} sx={{mt: 1.5}}>
                                    {workflowOutputs['__settings-confirm-state'] === 'pending'
                                        ? 'Agent đã tạo video và đang chờ bạn kiểm tra cấu hình bên dưới (kịch bản, kiểu vẽ, ánh sáng & máy quay, style nhân vật, khung hình, thời lượng…). Sửa ngay tại đây nếu chưa đúng, rồi quay lại chat bấm xác nhận: agent sẽ nạp lại cấu hình từ đây.'
                                        : workflowOutputs['__settings-confirm-state'] === 'changed'
                                            ? 'Cấu hình đã đổi sau khi bạn xác nhận. Báo agent để nạp lại (settings confirm); phần đã làm theo cấu hình cũ có thể phải làm lại.'
                                            : 'Bạn đã xác nhận cấu hình; agent đang dùng cấu hình này.'}
                                </Alert>
                            )}
                            {/* Duyệt tiền kỳ bằng tiếng Việt (08/12/2026): kịch bản tổng + beat, storyboard, ảnh concept asset mới — một trang duyệt. */}
                            {renderEngine === 'threejs' && Number(shortVideoId) > 0 && ['pending', 'partial', 'approved', 'view'].includes(String(workflowOutputs['__preproduction-state'] || '')) && (
                                <Alert
                                    severity={workflowOutputs['__preproduction-state'] === 'approved' ? 'success' : 'info'} sx={{mt: 1.5}}
                                    action={<Button color="inherit" size="small" onClick={() => setPreProdOpen(true)} sx={{textTransform: 'none', fontWeight: 700}}>Mở trang duyệt</Button>}>
                                    {workflowOutputs['__preproduction-state'] === 'view'
                                        ? 'Bản xem thử kịch bản + storyboard (video này không bắt buộc duyệt, không chặn bước nào). Mở để xem.'
                                        : workflowOutputs['__preproduction-state'] === 'approved'
                                        ? 'Bạn đã duyệt kịch bản, storyboard và asset mới. Agent đang làm các bước dựng.'
                                        : workflowOutputs['__preproduction-state'] === 'partial'
                                            ? 'Bạn đã duyệt một phần. Mở trang duyệt để xem và duyệt phần còn lại (tất cả bằng tiếng Việt).'
                                            : 'Kịch bản và storyboard của video này cần bạn duyệt trước khi agent dựng asset. Mở trang duyệt để xem (tiếng Việt, có ảnh) và bấm duyệt từng phần.'}
                                </Alert>
                            )}
                            {Number(shortVideoId) > 0 && (
                                <PreProductionReviewDrawer
                                    open={preProdOpen} shortVideoId={Number(shortVideoId)} onClose={() => setPreProdOpen(false)}
                                    onChanged={() => { void fetchWorkflowOutputs(Number(shortVideoId)).then((map) => setOutputs(map || {})); }} />
                            )}
                            {/* Kịch bản (29/11/2026): MỌI lựa chọn ảnh hưởng tới kịch bản ở một chỗ; agent đọc chúng qua MCP script_prompt. */}
                            <Box sx={{mt: 1.5, p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1}}>
                                <Typography variant="subtitle2" sx={{fontWeight: 700}}>Kịch bản</Typography>
                                <Typography variant="caption" sx={{display: 'block', color: 'text.secondary'}}>
                                    Mọi lựa chọn ảnh hưởng tới kịch bản nằm ở đây. Mặc định theo dạng video; agent nhận đủ luật đã ghép qua MCP script_prompt, 2 reviewer chấm theo đúng các lựa chọn này.
                                </Typography>
                                {renderEngine === 'threejs' && videoFormat === 'explainer' && (
                                    <>
                                        <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                            <Typography variant="subtitle2" sx={{minWidth: 96}}>Khung kịch bản</Typography>
                                            <ToggleButtonGroup exclusive size="small" color="primary"
                                                value={explainerArc}
                                                onChange={(_, value) => { if (value) void handleSelectChoice('explainer-arc', value); }}
                                                disabled={Boolean(savingChoice)} aria-label="Khung kịch bản explainer"
                                                sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                                <ToggleButton value="build_up">Dựng dần (mặc định)</ToggleButton>
                                                <ToggleButton value="anatomy">Giải phẫu đồ vật có sẵn</ToggleButton>
                                                <ToggleButton value="compare">So sánh các loại</ToggleButton>
                                            </ToggleButtonGroup>
                                        </Stack>
                                        {explainerArc === 'build_up' && (
                                            <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                                <Typography variant="subtitle2" sx={{minWidth: 96}}>Dựng từ</Typography>
                                                <ToggleButtonGroup exclusive size="small" color="primary"
                                                    value={explainerOrigin}
                                                    onChange={(_, value) => { if (value) void handleSelectChoice('explainer-origin', value); }}
                                                    disabled={Boolean(savingChoice)} aria-label="Nguồn dựng dần"
                                                    sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                                    <ToggleButton value="object">Chỉ dựng dần đồ vật (mặc định)</ToggleButton>
                                                    <ToggleButton value="history">Từ nguyên thuỷ qua lịch sử</ToggleButton>
                                                </ToggleButtonGroup>
                                            </Stack>
                                        )}
                                        <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                            {explainerArc === 'build_up'
                                                ? 'Dựng dần: mở bằng bản thô nhất ("nếu bạn… là bạn đã có…"), mỗi vòng "nhưng [sự cố] → vì vậy bạn [thêm một bộ phận] → đó chính là [tên]"; một mô hình lớn dần qua các beat ở một công trường chung; chữ lời kể hiện 1–3 từ to ở phía trên khung, tên bộ phận đổi màu. Toàn lời kể, style atlas tắt; review kịch bản bằng người nghe lạnh + kiểm chứng kiến thức.'
                                                : explainerArc === 'compare'
                                                ? 'So sánh các loại: 2–4 loại của một đồ vật đứng một hàng trong một sân so sánh; mở bằng nỗi đau khi chọn sai + lời hứa, các loại nối thành chuỗi "đổi lại [nhược điểm] → vì vậy người ta làm ra [loại sau]", cú bẻ đập tan một hiểu lầm, chốt bằng cây quyết định theo hoàn cảnh trên bảng 3D. COMPARE MAP tiêu chí × loại có nguồn. Thời lượng chỉ là mặc định (~40–60 s mỗi loại): kịch bản dài hơn không bị chặn, không nén nội dung. Chữ pop ở phía trên, look hoạt hình; review bằng người nghe lạnh + kiểm chứng kiến thức.'
                                                : 'Giải phẫu: hook câu hỏi → cơ chế từng lớp của đồ vật hoàn chỉnh (studio sạch, vỏ trong suốt, hạt khí, mức lỏng, nhãn chỉ bộ phận) → hiểu lầm → việc cần làm; karaoke ở đáy. Style atlas tắt; review kịch bản bằng người nghe lạnh + kiểm chứng kiến thức.'}
                                        </Typography>
                                    </>
                                )}
                                {videoFormat === 'pov' && (
                                    <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>Câu hỏi cuối video</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={effectiveChoiceValues['pov-end-question'] === 'yes' ? 'yes' : 'no'}
                                            onChange={(_, value) => { if (value) void handleSelectChoice('pov-end-question', value); }}
                                            disabled={Boolean(savingChoice)} aria-label="Câu hỏi cuối video"
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="no">Không (mặc định)</ToggleButton>
                                            <ToggleButton value="yes">Có câu hỏi</ToggleButton>
                                        </ToggleButtonGroup>
                                    </Stack>
                                )}
                                {videoFormat === 'pov' && ([
                                    {key: 'pov-place-tag', title: 'Nhãn nơi - giờ (trái trên)'},
                                    {key: 'pov-notice', title: 'Nhãn "Fictional POV Perspective" (phải trên)'},
                                ].map((tag) => (
                                    <Stack key={tag.key} direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>{tag.title}</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={effectiveChoiceValues[tag.key] === 'off' ? 'off' : 'on'}
                                            onChange={(_, value) => { if (value) void handleSelectChoice(tag.key, value); }}
                                            disabled={Boolean(savingChoice)} aria-label={tag.title}
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="on">Hiện (mặc định)</ToggleButton>
                                            <ToggleButton value="off">Ẩn</ToggleButton>
                                        </ToggleButtonGroup>
                                        {tag.key === 'pov-place-tag' && effectiveChoiceValues[tag.key] !== 'off' && (
                                            <TextField size="small" key={effectiveChoiceValues['pov-place-text'] || ''}
                                                defaultValue={effectiveChoiceValues['pov-place-text'] || ''}
                                                placeholder="RMS Titanic, North Atlantic | April 14–15, 1912"
                                                helperText="Dấu | để xuống dòng"
                                                inputProps={{maxLength: 90, 'aria-label': 'Chữ nơi - giờ'}}
                                                onBlur={(event) => {
                                                    const text = event.target.value.trim();
                                                    if (text !== (effectiveChoiceValues['pov-place-text'] || '')) void handleSelectChoice('pov-place-text', text);
                                                }}
                                                sx={{minWidth: 320}}/>
                                        )}
                                    </Stack>
                                )))}
                                {(videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && (
                                    <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>Lời thoại</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={narrativeStyle}
                                            onChange={(_, value) => { if (value) void handleSelectChoice('narrative-style', value); }}
                                            disabled={Boolean(savingChoice)} aria-label="Lời thoại"
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="narration" disabled={videoFormat === 'watch_talk' || videoFormat === 'pov'}>Toàn lời kể</ToggleButton>
                                            <ToggleButton value="mixed" disabled={videoFormat === 'watch_talk' || videoFormat === 'pov'}>{videoFormat === 'watch_talk' ? 'Kể nhiều + thoại' : 'Kể nhiều + thoại (mặc định)'}</ToggleButton>
                                            <ToggleButton value="dialogue-heavy">{videoFormat === 'watch_talk' ? 'Kể ít + thoại nhiều (mặc định)' : 'Kể ít + thoại nhiều'}</ToggleButton>
                                            <ToggleButton value="dialogue" disabled={voiceMode === 'mixed'}>Toàn thoại</ToggleButton>
                                        </ToggleButtonGroup>
                                    </Stack>
                                )}
                                {(videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && narrativeStyle !== 'mixed' && (
                                    <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                        {narrativeStyle === 'narration'
                                            ? 'Toàn lời kể: một giọng dẫn truyện kể cả video, nhân vật chỉ diễn (không mở miệng nói, không bong bóng thoại).'
                                            : narrativeStyle === 'dialogue-heavy'
                                                ? 'Kể ít + thoại nhiều: thoại nhân vật gánh câu chuyện (ít nhất 55% lời, ít nhất 2 vai nói), lời dẫn chỉ nối cảnh, nói tiền đề và đúc kết.'
                                                : 'Toàn thoại: mọi lời là thoại nhân vật, không có người dẫn truyện; hook, giải thích, đúc kết và CTA đều do nhân vật nói. Không dùng cùng Voice vừa.'}
                                        {' '}Chọn trước khi viết kịch bản; kịch bản sai kiểu lời sẽ bị từ chối khi lưu.
                                    </Typography>
                                )}
                                {(videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && narrativeStyle !== 'narration' && (
                                    <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                        <Typography variant="subtitle2" sx={{minWidth: 96}}>Biểu cảm thoại</Typography>
                                        <ToggleButtonGroup exclusive size="small" color="primary"
                                            value={dialogueEmotionLegacy ? null : dialogueEmotion}
                                            onChange={(_, value) => { if (value) void handleSelectChoice('dialogue-emotion', value); }}
                                            disabled={Boolean(savingChoice)} aria-label="Biểu cảm thoại"
                                            sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                            <ToggleButton value="low">Ít biểu cảm</ToggleButton>
                                            <ToggleButton value="medium">Biểu cảm vừa</ToggleButton>
                                            <ToggleButton value="high">Nhiều biểu cảm (mặc định)</ToggleButton>
                                        </ToggleButtonGroup>
                                    </Stack>
                                )}
                                {(videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && narrativeStyle !== 'narration' && (
                                    <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                        {dialogueEmotionLegacy
                                            ? 'Video cũ chưa chọn mức biểu cảm: giữ cách viết thoại cũ cho tới khi chọn.'
                                            : dialogueEmotion === 'high'
                                                ? 'Nhiều biểu cảm: mọi câu thoại có cảm xúc rõ (câu cảm thán, hỏi gắt, thán từ, câu bỏ lửng), tình huống gây phản ứng mạnh, cảm xúc lên đỉnh ở lúc tưởng thua; ít nhất một nửa lượt thoại có chỉ dẫn giọng (feeling hoặc <gasp>, <laugh>…).'
                                                : dialogueEmotion === 'medium'
                                                    ? 'Biểu cảm vừa: lời tự nhiên, cảm xúc rõ ở hook, bước ngoặt, cao trào và kết.'
                                                    : 'Ít biểu cảm: lời tự nhiên, tiết chế; cảm xúc đến từ tình huống.'}
                                        {' '}Ảnh hưởng nội dung kịch bản, giọng đọc và diễn xuất nhân vật.
                                    </Typography>
                                )}
                                {scriptClarityOptions.length > 0 ? (
                                    <>
                                        <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                            <Typography variant="subtitle2" sx={{minWidth: 96}}>Độ dễ hiểu</Typography>
                                            <ToggleButtonGroup exclusive size="small" color="primary"
                                                value={scriptClarity}
                                                onChange={(_, value) => { if (value) void handleSelectChoice('script-clarity', value); }}
                                                disabled={Boolean(savingChoice)} aria-label="Độ dễ hiểu"
                                                sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                                {scriptClarityOptions.map((o) => (
                                                    <Tooltip key={o.id} title={o.description || ''}>
                                                        <ToggleButton value={o.id}>{o.label}</ToggleButton>
                                                    </Tooltip>
                                                ))}
                                            </ToggleButtonGroup>
                                        </Stack>
                                        <Stack direction={{xs: 'column', sm: 'row'}} alignItems="flex-start" gap={1} sx={{mt: 1}}>
                                            <Typography variant="subtitle2" sx={{minWidth: 96, pt: 0.5}}>Đặc tính</Typography>
                                            <Stack direction="row" flexWrap="wrap" gap={0.75} aria-label="Đặc tính kịch bản">
                                                {scriptTraitOptions.map((o) => {
                                                    const on = scriptTraits.includes(o.id);
                                                    return (
                                                        <Tooltip key={o.id} title={o.description || ''}>
                                                            <Chip size="small" label={o.label} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
                                                                icon={on ? <CheckIcon /> : undefined} disabled={Boolean(savingChoice)}
                                                                onClick={() => toggleScriptTrait(o.id, scriptTraits)} />
                                                        </Tooltip>
                                                    );
                                                })}
                                            </Stack>
                                        </Stack>
                                        <Stack direction="row" alignItems="center" gap={1} sx={{mt: 0.75}} flexWrap="wrap">
                                            <Typography variant="caption" sx={{color: 'text.secondary', flex: 1, minWidth: 240}}>
                                                {scriptOptionsCustom ? 'Video này đang dùng lựa chọn riêng. ' : 'Đang dùng mặc định của dạng video. '}Chọn nhiều được; bỏ hết hoặc đổi dạng video thì quay về mặc định của dạng video. Đặc tính là yêu cầu bắt buộc với người viết và là tiêu chí chặn của reviewer; đổi khi đã có kịch bản thì phải viết lại và review lại.
                                            </Typography>
                                            {scriptOptionsCustom && (
                                                <Button size="small" variant="text" disabled={Boolean(savingChoice)} onClick={() => { void resetScriptOptions(); }}>Dùng mặc định</Button>
                                            )}
                                        </Stack>
                                    </>
                                ) : null}
                            </Box>
                            <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                <Typography variant="subtitle2" sx={{minWidth: 96}}>Chế độ voice</Typography>
                                <ToggleButtonGroup exclusive size="small" color="primary"
                                    value={voiceMode}
                                    onChange={(_, value) => { if (value) void handleSelectChoice('voice-mode', value); }}
                                    disabled={Boolean(savingChoice)} aria-label="Chế độ voice"
                                    sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                    <ToggleButton value="full">Nhiều voice</ToggleButton>
                                    <ToggleButton value="mixed" disabled={narrativeStyle === 'dialogue'}>Voice vừa</ToggleButton>
                                    <ToggleButton value="none">Không voice</ToggleButton>
                                </ToggleButtonGroup>
                            </Stack>
                            {renderEngine === 'threejs' && videoFormat === 'story' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Style atlas</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={atlasStyle ? 'all' : atlasDensity}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('atlas-density', value); }}
                                        disabled={Boolean(savingChoice) || Boolean(atlasStyle)} aria-label="Tần suất style atlas"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="none">Không có</ToggleButton>
                                        <ToggleButton value="medium">Vừa</ToggleButton>
                                        <ToggleButton value="high">Nhiều</ToggleButton>
                                        <ToggleButton value="all">Toàn bộ</ToggleButton>
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Hiệu ứng</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={vfxDensityLegacy ? null : vfxDensity}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('vfx-density', value); }}
                                        disabled={Boolean(savingChoice)} aria-label="Tần suất hiệu ứng hình ảnh"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="none">Không có</ToggleButton>
                                        <ToggleButton value="medium">Vừa</ToggleButton>
                                        <ToggleButton value="high">Nhiều (mặc định)</ToggleButton>
                                    </ToggleButtonGroup>
                                    <Button size="small" variant="outlined" startIcon={<ImageOutlinedIcon />} onClick={() => setVisualLibraryOpen(true)} sx={{textTransform: 'none', fontWeight: 600}}>Thư viện hình ảnh</Button>
                                    <VisualLibraryDrawer open={visualLibraryOpen} onClose={() => setVisualLibraryOpen(false)} />
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    {vfxDensityLegacy
                                        ? 'Video tạo trước 16/11/2026 chưa chọn: giữ quy tắc cũ (hiệu ứng tuỳ ý, thường rất ít). Chọn một mức để áp dụng cho các beat chưa dựng.'
                                        : vfxDensity === 'none'
                                            ? 'Không có: beat không dùng hiệu ứng hình ảnh (lưu ảnh, vạch tốc độ, tia nổ, khói bụi, lấp lánh, vòng lan, quầng sáng).'
                                            : vfxDensity === 'medium'
                                                ? 'Vừa: chỉ khoảnh khắc mạnh nhất (khoảng 3–4/10 beat), luôn gắn với một sự kiện vật lý trên hình.'
                                                : 'Nhiều: thường xuyên nhưng có lý do — hiệu ứng chỉ khi có sự kiện vật lý trên hình (di chuyển nhanh, nhảy, rơi, ném, va chạm, vật bật ra), khoảng 6/10 beat; không cho lời nói, cử chỉ tay, vật chỉ quan trọng; không đè lên vật chính.'}
                                    {!vfxDensityLegacy && ' Chọn trước bước visual; đổi giữa chừng cần viết lại visual và HTML các beat. Lưu beat sai tần suất bị từ chối.'}
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'story' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems="flex-start" gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96, pt: {sm: 0.5}}}>Style cả video</Typography>
                                    <AtlasStylePicker value={atlasStyle} options={atlasLockStyles}
                                        disabled={Boolean(savingChoice)}
                                        onChange={(id) => { void handleSelectChoice('atlas-style', id); }} />
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && (videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && !atlasStyle && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems="flex-start" gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96, pt: {sm: 0.5}}}>Style nhân vật</Typography>
                                    <AtlasStylePicker variant="cast" value={castStyle} options={castStyles}
                                        disabled={Boolean(savingChoice)}
                                        onChange={(id) => { void handleSelectChoice('character-style', id); }} />
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && (videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && !atlasStyle && Number(shortVideoId || 0) > 0 && (
                                <Box sx={{mt: 1, pl: {sm: 'calc(96px + 8px)'}}}>
                                    <Button size="small" variant="outlined" sx={{textTransform: 'none'}} onClick={() => setCastPreviewOpen(true)}>
                                        Xem trước dàn nhân vật
                                    </Button>
                                </Box>
                            )}
                            {renderEngine === 'threejs' && (videoFormat === 'story' || videoFormat === 'watch_talk' || videoFormat === 'pov') && !atlasStyle && castStyle && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    {castStyle === 'stick-head'
                                        ? 'Đầu tròn: giữ nguyên nhân vật thiết kế bằng Character Designer (dáng, quần áo, giày, tay, màu); chỉ đầu thành quả cầu màu da với mắt, mũi, miệng vẽ (da tối dùng nét sáng, da sáng dùng nét đen). Tóc, mũ, kính, râu không hiện. Cảm xúc phóng đại qua mắt và miệng. CMS tự đổi đầu khi ghép beat, kể cả beat đã dựng.'
                                        : <>Nhân vật dựng theo style {castStyles[castStyle]} (hình đơn giản, dùng chung mã dựng giữa các beat); bối cảnh vẫn theo từng beat như bình thường.
                                    {' '}Nhân vật vẫn được thiết kế bằng Character Designer ở bước tài sản; beat dựng lại thiết kế đó theo style (giữ màu, kiểu áo, quần/váy, giày, tóc, phụ kiện). Cảm xúc vẽ phóng đại (cười lớn, khóc, giận, ngạc nhiên…). Đổi style giữa chừng cần dựng lại HTML các beat.</>}
                                </Typography>
                            )}
                            <CastDesignPreviewDialog open={castPreviewOpen} onClose={() => setCastPreviewOpen(false)} shortVideoId={Number(shortVideoId || 0)} />
                            {renderEngine === 'threejs' && !atlasStyle && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Kiểu viền</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={inkLineLegacy ? null : inkLine}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('ink-line', value); }}
                                        disabled={Boolean(savingChoice)} aria-label="Kiểu viền"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="detail">Viền mảnh + chi tiết (mặc định)</ToggleButton>
                                        <ToggleButton value="thick">Viền dày</ToggleButton>
                                        <ToggleButton value="none">Không viền</ToggleButton>
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && !atlasStyle && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    {inkLineLegacy
                                        ? (castStyle === 'ink-toon' ? 'Video cũ chưa chọn: giữ viền dày 6,5 px. ' : 'Video tạo trước 27/11/2026 chưa chọn: không viền (như lúc dựng). ')
                                        : inkLine === 'detail' ? 'Áp dụng cho mọi style nhân vật: viền bao 2 px quanh mọi vật và nhân vật + nét chi tiết 1,1 px ở cạnh, mép, chỗ tiếp xúc; tán lá dùng màu lá sẫm. '
                                            : inkLine === 'thick' ? 'Viền dày 6,5 px, chỉ đường bao từng vật và nhân vật. ' : 'Không vẽ viền (chỉ khi chọn; mặc định luôn có viền). '}
                                    Đổi giữa chừng cần dựng lại HTML các beat.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Tông hình</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={effectiveChoiceValues['image-tone'] === 'clear' ? 'clear' : 'default'}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('image-tone', value); }}
                                        disabled={Boolean(savingChoice)} aria-label="Tông hình"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="default">Như dựng (mặc định)</ToggleButton>
                                        <ToggleButton value="clear">Trong rõ</ToggleButton>
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    Trong rõ: đen thật, ít quầng sáng, bóng tiếp xúc đậm hơn. Áp dụng cho beat có hậu kỳ SVQuality; đổi giữa chừng cần lưu lại HTML các beat.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && !atlasStyle && videoFormat !== 'showcase' && (
                                <Stack direction={{xs: 'column', sm: 'row'}} alignItems={{xs: 'flex-start', sm: 'center'}} gap={1} sx={{mt: 1}}>
                                    <Typography variant="subtitle2" sx={{minWidth: 96}}>Ánh sáng &amp; máy quay</Typography>
                                    <ToggleButtonGroup exclusive size="small" color="primary"
                                        value={videoLook}
                                        onChange={(_, value) => { if (value) void handleSelectChoice('video-look', value); }}
                                        disabled={Boolean(savingChoice)} aria-label="Ánh sáng và máy quay"
                                        sx={{'& .MuiToggleButton-root': {textTransform: 'none', fontWeight: 600, px: 1.5, py: 0.5}}}>
                                        <ToggleButton value="cinematic-light">Ánh sáng điện ảnh (mặc định)</ToggleButton>
                                        <ToggleButton value="default">Sáng (high-key)</ToggleButton>
                                        <ToggleButton value="cinematic">Điện ảnh đầy đủ</ToggleButton>
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            {renderEngine === 'threejs' && !atlasStyle && videoFormat !== 'showcase' && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    {videoLook === 'cinematic'
                                        ? 'Điện ảnh đầy đủ: ánh sáng low-key có nguồn sáng thật, 1–3 hero shot dài có cú máy tiết lộ, nét nông, grain/LUT/haze, look-dev ánh sáng mỗi bối cảnh, hero prop chi tiết cho shot cận. Nên chọn nhân vật Designer + Không viền. '
                                        : videoLook === 'cinematic-light'
                                            ? 'Ánh sáng điện ảnh: chỉ đổi ánh sáng — đèn thật trong cảnh, có bóng và chiều sâu, look-dev mỗi bối cảnh, grain/LUT/bloom; nhịp shot 0,8–2 s, nét sâu, style nhân vật và viền giữ nguyên. '
                                            : 'Sáng (high-key): ánh sáng sáng đều như các video trước 29/11/2026, shot ngắn 0,8–2 s. '}
                                    Chọn trước khi viết visual; đổi giữa chừng cần viết lại visual và HTML các beat.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'story' && atlasStyle && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    Cả video dùng một style: {atlasLockStyles[atlasStyle]}. Mọi beat là atlas beat theo style này, nhân vật được dựng lại theo style và dùng chung mã dựng giữa các beat.
                                    {' '}Chọn trước khi viết kịch bản; đổi giữa chừng cần viết lại visual các beat.
                                </Typography>
                            )}
                            {renderEngine === 'threejs' && videoFormat === 'story' && !atlasStyle && (
                                <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                    {ATLAS_DENSITY_HINTS[atlasDensity]}
                                    {' '}{atlasDensityChoice
                                        ? 'Đã chọn riêng cho video này.'
                                        : `Đang dùng mặc định${effectiveChoiceValues['nhom-chu-de'] ? ` của nhóm ${effectiveChoiceValues['nhom-chu-de']}` : ''}.`}
                                    {' '}Chọn trước khi viết kịch bản; đổi giữa chừng cần viết lại visual các beat.
                                </Typography>
                            )}
                            <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                {voiceMode === 'none'
                                    ? 'Không voice: kể chuyện bằng câu chữ ở đáy khung, thoại thành bong bóng, nhạc + SFX gánh cảm xúc. Thời lượng tính theo tốc độ đọc; audio beat là đoạn câm dài bằng thời gian đọc.'
                                    : voiceMode === 'mixed'
                                        ? 'Voice vừa: lời dẫn chính vẫn đọc; câu phụ, dữ kiện, chuyển cảnh viết trong <caption>…</caption> chỉ hiện chữ.'
                                        : 'Nhiều voice: mọi lời đều đọc bằng TTS (như trước).'}
                                {' '}Chọn trước khi viết kịch bản; đổi giữa chừng cần tạo lại audio các beat.
                            </Typography>
                            <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                {renderEngine === 'blender'
                                    ? 'Blender: diễn viên người thật (MakeHuman), bối cảnh dựng từ asset CC0 + HDRI, render Cycles. Agent dựng cast/bối cảnh và render từng beat thành video; CMS trộn thoại, SFX, BGM khi render. Bỏ qua Thiết kế nhân vật/HTML beat. Đổi engine giữa chừng cần dựng lại beat.'
                                    : 'Three.js: HTML beat real-time với nhân vật Thiết kế và factory bối cảnh như trước.'}
                            </Typography>
                            <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>
                                {effectiveChoiceValues['asset-mode'] === 'free'
                                    ? 'HTML beat tự thiết kế nhân vật, bối cảnh và đạo cụ; dùng prompt tự do với vật liệu chi tiết, màu đậm và bão hòa như trước. Hãy tạo lại visual/HTML để áp dụng chế độ mới.'
                                    : 'Dùng hồ sơ nhân vật, bối cảnh và asset chung xuyên suốt clip.'}
                            </Typography>
                        </Box>
                    )}

                    {workflow.documentFile ? (
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.5 }}>
                            <Tooltip
                                title={
                                    !workflow.documentFileExists
                                        ? `File master prompt chưa tồn tại: ${workflow.documentFile}`
                                        : (masterPromptUrl
                                            ? (workflow.documentFilePath || workflow.documentFile)
                                            : 'Đang tải master prompt…')
                                }
                                placement="top"
                            >
                                <span>
                                    <Button
                                        component="a"
                                        href={masterPromptUrl || undefined}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="small"
                                        variant="outlined"
                                        disabled={!masterPromptUrl}
                                        startIcon={
                                            loadingMasterPrompt
                                                ? <CircularProgress size={12} color="inherit" />
                                                : <OpenInNewOutlinedIcon fontSize="small" />
                                        }
                                        sx={{
                                            textTransform: 'none',
                                            '&.Mui-disabled': { pointerEvents: 'none' },
                                        }}
                                    >
                                        Xem master prompt
                                    </Button>
                                </span>
                            </Tooltip>
                        </Box>
                    ) : null}

                    {effectiveConfigItems.some((item) => item.configured) && (
                        <Stack direction="row" alignItems="center" gap={0.75} flexWrap="wrap" sx={{ mb: 1.5 }}>
                            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.25 }}>Đã cấu hình:</Typography>
                            {effectiveConfigItems.filter((item) => item.configured).map((item) => (
                                <Tooltip key={item.key} title={onConfigureConfig ? `Mở cấu hình ${item.label}` : ''} placement="top">
                                    <Chip size="small" color="success" variant="outlined" icon={<CheckIcon />}
                                        label={item.label.charAt(0).toUpperCase() + item.label.slice(1)}
                                        onClick={onConfigureConfig ? () => onConfigureConfig(item.key) : undefined}
                                        sx={{ fontWeight: 600 }} />
                                </Tooltip>
                            ))}
                        </Stack>
                    )}
                    {effectiveConfigItems.filter((item) => !item.configured).map((item) => (
                        <Alert
                            key={item.key}
                            severity={item.configured ? 'success' : item.severity}
                            sx={{ mb: 1.5 }}
                            action={onConfigureConfig ? (
                                <Button
                                    color="inherit"
                                    size="small"
                                    variant="outlined"
                                    startIcon={item.configured ? <CheckIcon fontSize="small" /> : undefined}
                                    onClick={() => onConfigureConfig(item.key)}
                                    sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
                                >
                                    Cấu hình
                                </Button>
                            ) : undefined}
                        >
                            {item.configured ? 'Đã cấu hình' : 'Chưa cấu hình'} {item.label}
                        </Alert>
                    ))}

                    {unusedDefinedKeys.length > 0 && (
                        <Box component="details" sx={{ mb: 1.5, color: 'text.secondary', '& summary': { cursor: 'pointer', fontSize: 12 } }}>
                            <summary>Chẩn đoán prompt (dành cho dev) · {unusedDefinedKeys.length} placeholder không thấy trong prompt</summary>
                            <Typography variant="caption" sx={{ display: 'block', my: 0.5 }}>
                                Placeholder FE hỗ trợ nhưng không xuất hiện trong prompt đã tải của workflow này. Không ảnh hưởng việc copy prompt; một số key được server thay sẵn nên có thể không hiện ở đây.
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                {unusedDefinedKeys.map((key) => (
                                    <Chip key={key} size="small" variant="outlined" label={`[${key}]`}
                                        sx={{ height: 20, fontSize: 10.5, '& .MuiChip-label': { px: 0.75 } }} />
                                ))}
                            </Box>
                        </Box>
                    )}

                    {workflow.steps.length === 0 && (
                        <Alert severity="info">Workflow chưa có bước nào — thêm bước vào index.md của thư mục workflow.</Alert>
                    )}

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        {workflow.steps.map((step, index) => {
                            if (isHiddenStep(index)) return null;
                            const isGuide = isGuideStep(step.title);
                            const { label } = splitWorkflowStepTitle(step.title, index + 1);
                            const number = visibleStepNumbers[index];
                            const stepKey = String(index);
                            const isCopying = copyingStep === stepKey;
                            const isCopied = copiedStep === stepKey;
                            // Bước có deepseekSession/chatgptSession trong index.md → hiện nút mở
                            // browser tương ứng; cả hai provider dùng chung trạng thái và URL cuối cùng.
                            const chatSessionProviders = ([
                                {
                                    provider: 'deepseek' as const,
                                    label: 'DeepSeek',
                                    prompts: step.prompts.filter((p) => Boolean(p.deepseekSession)),
                                },
                                {
                                    provider: 'claude' as const,
                                    label: 'Claude',
                                    // Claude uses the same prompt roles and choices as DeepSeek.
                                    prompts: step.prompts.filter((p) => Boolean(p.deepseekSession)),
                                },
                                ...(ENABLE_CHATGPT_SESSION ? [{
                                    provider: 'chatgpt' as const,
                                    label: 'ChatGPT',
                                    prompts: step.prompts.filter((p) => Boolean(p.chatgptSession)),
                                }] : []),
                            ]).filter((entry) => entry.prompts.length > 0);

                            return (
                                <Box
                                    key={stepKey}
                                    sx={{
                                        display: 'flex',
                                        gap: 1.25,
                                        p: 1.5,
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderStyle: isGuide ? 'dashed' : 'solid',
                                        borderRadius: 2,
                                        bgcolor: isGuide ? 'action.hover' : 'background.paper',
                                    }}
                                >
                                    <Box
                                        sx={{
                                            width: 28,
                                            height: 28,
                                            flexShrink: 0,
                                            borderRadius: '50%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            bgcolor: accent || 'primary.main',
                                            color: accentText,
                                            fontWeight: 700,
                                            fontSize: 13,
                                        }}
                                    >
                                        {isGuide ? <TipsAndUpdatesOutlinedIcon sx={{ fontSize: 16 }} /> : number}
                                    </Box>

                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
                                            {workflow.key === 'video-html' && effectiveChoiceValues['asset-mode'] === 'free' && step.prompts.some((p) => p.file === 'create-beat-visual.md') ? 'Thiết kế hình ảnh và hành động từng beat tự do' : (label || step.title)}
                                        </Typography>
                                        {workflow.key === 'video-html' && index === 0 && Number(shortVideoId) > 0 && <ShortVideoAgentSaydiCastSettings shortVideoId={Number(shortVideoId)} revision={String(audioScript || '')} />}
                                        {workflow.key === 'video-html' && index === 2 && Number(shortVideoId) > 0 && (renderEngine === 'blender'
                                            ? <Typography variant="caption" sx={{display: 'block', mt: 0.75, color: 'text.secondary'}}>Blender: lập danh sách vai/bối cảnh như trên; Agent dựng diễn viên MakeHuman và bối cảnh trong Blender (blender_asset) rồi gửi ảnh review để duyệt.</Typography>
                                            : <SceneAssetsPanel shortVideoId={Number(shortVideoId)}/>)}

                                        {step.description.length > 0 && (
                                            <Box component="ul" sx={{ m: 0, mt: 0.75, p: 0, listStyle: 'none' }}>
                                                {(workflow.key === 'video-html' && effectiveChoiceValues['asset-mode'] === 'free' && step.prompts.some((p) => p.file === 'create-beat-visual.md')
                                                    ? ['Tự do thiết kế bối cảnh, nhân vật, đạo cụ, camera và hành động theo lời kể; không cần gán hồ sơ asset. Giữ vật liệu có chi tiết, sắc tố đậm, màu bão hòa và tương phản rõ.']
                                                    : step.description).map((item, itemIndex) => (
                                                    <Box
                                                        component="li"
                                                        key={itemIndex}
                                                        sx={{ display: 'flex', gap: 0.75, mb: 0.5, alignItems: 'flex-start' }}
                                                    >
                                                        <Box
                                                            sx={{
                                                                width: 5,
                                                                height: 5,
                                                                flexShrink: 0,
                                                                borderRadius: '50%',
                                                                bgcolor: 'text.disabled',
                                                                mt: '7px',
                                                            }}
                                                        />
                                                        <Typography
                                                            variant="body2"
                                                            component="div"
                                                            color="text.secondary"
                                                            sx={{
                                                                lineHeight: 1.5,
                                                                '& a': { color: 'link' },
                                                                '& b, & strong': { fontWeight: 600 },
                                                                '& code': {
                                                                    px: 0.5,
                                                                    borderRadius: 0.5,
                                                                    bgcolor: 'action.hover',
                                                                    fontFamily: 'monospace',
                                                                    fontSize: '0.9em',
                                                                },
                                                                '& img': { maxWidth: '100%' },
                                                            }}
                                                            dangerouslySetInnerHTML={{ __html: item }}
                                                        />
                                                    </Box>
                                                ))}
                                            </Box>
                                        )}

                                        {step.result && (
                                            <Stack
                                                direction="row"
                                                spacing={0.5}
                                                alignItems="center"
                                                sx={{ mt: 0.75 }}
                                            >
                                                <CheckCircleOutlineIcon sx={{ fontSize: 16, color: 'success.main' }} />
                                                <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 500 }}>
                                                    Kết quả: {step.result}
                                                </Typography>
                                            </Stack>
                                        )}

                                        

                                        {step.inputPrompt.length > 0 && (
                                            <Box
                                                sx={{
                                                    mt: 1.25,
                                                    p: 1.25,
                                                    border: '1px dashed',
                                                    borderColor: 'divider',
                                                    borderRadius: 1.5,
                                                    bgcolor: 'action.hover',
                                                }}
                                            >
                                                <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                                                    Biến prompt (copy sẽ tự thay)
                                                </Typography>
                                                <Box
                                                    sx={{
                                                        mt: 0.75,
                                                        display: 'grid',
                                                        gridTemplateColumns: '1fr 1fr',
                                                        gap: 1,
                                                    }}
                                                >
                                                    {step.inputPrompt.map((def) => (
                                                        <TextField
                                                            key={def.name}
                                                            select={def.type === 'duration'}
                                                            disabled={def.type === 'duration' && (savingInputs || Boolean(deepseekAction))}
                                                            label={def.description || def.name}
                                                            placeholder={def.default}
                                                            size="small"
                                                            fullWidth
                                                            value={draftInputs[def.name] ?? inputValues[def.name] ?? def.default}
                                                            onChange={(event) => def.type === 'duration'
                                                                ? handleDurationChange(def.name, event.target.value)
                                                                : setDraftInputs((prev) => ({...prev, [def.name]: event.target.value}))}
                                                            helperText={def.type === 'duration' ? (savingInputs ? 'Đang tự lưu…' : 'Tự lưu khi chọn. Sau đó mở DeepSeek để tìm chủ đề.') : undefined}
                                                            InputProps={{
                                                                sx: { fontSize: 13 },
                                                            }}
                                                            sx={{ '& .MuiInputLabel-root': { fontSize: 12 } }}
                                                        >
                                                            {def.type === 'duration' ? [
                                                                <MenuItem key="empty" value="" disabled>Chọn thời lượng</MenuItem>,
                                                                ...[10, 15, 30, 60, 90, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600].map((seconds) => <MenuItem key={seconds} value={String(seconds)}>{seconds < 60 ? `${seconds} giây` : `${seconds / 60} phút`}</MenuItem>),
                                                            ] : undefined}
                                                        </TextField>
                                                    ))}
                                                </Box>
                                                {step.inputPrompt.some((def) => def.type !== 'duration') ? <Box sx={{ mt: 1, display: 'flex', justifyContent: 'flex-end' }}>
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        disabled={savingInputs}
                                                        startIcon={
                                                            savingInputs
                                                                ? <CircularProgress size={12} color="inherit" />
                                                                : <SaveOutlinedIcon fontSize="small" />
                                                        }
                                                        onClick={() => { void handleSaveInputs(); }}
                                                        sx={{ textTransform: 'none' }}
                                                    >
                                                        Lưu biến
                                                    </Button>
                                                </Box> : null}
                                            </Box>
                                        )}

                                        {(step.prompts.length > 0 || step.prompt) && (
                                            <Box
                                                sx={{
                                                    mt: 1.25,
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'flex-start',
                                                    gap: 0.75,
                                                }}
                                            >
                                                {step.prompts.map((promptItem, promptIndex) => {
                                                    const itemKey = `${stepKey}:p${promptIndex}`;
                                                    const itemCopying = copyingStep === itemKey;
                                                    const itemCopied = copiedStep === itemKey;
                                                    // Item có nhóm lựa chọn (choice) → dùng file của option đang chọn.
                                                    // Nhóm chủ đề chỉ thuộc dạng kể chuyện (30/11/2026): dạng khác dùng prompt tìm chủ đề của chính dạng đó.
                                                    const formatTopicFile = workflow.key === 'video-html' && promptItem.choice === 'nhom-chu-de' && videoFormat !== 'story'
                                                        ? ({explainer: 'tim-chu-de-explainer.md', watch_talk: 'tim-chu-de-watch-talk.md', pov: 'tim-chu-de-pov.md', showcase: ''} as Record<string, string>)[videoFormat]
                                                        : null;
                                                    const choiceInfo = formatTopicFile !== null
                                                        ? {file: formatTopicFile, exists: formatTopicFile !== '', optionLabel: ''}
                                                        : resolveWorkflowPromptChoiceFile(promptItem, effectiveChoiceValues);
                                                    const hasChoice = formatTopicFile === null && Boolean(promptItem.choice) && promptItem.choiceOptions.length > 0;
                                                    const selectedChoiceLabel = hasChoice
                                                        ? String(effectiveChoiceValues[promptItem.choice] || '').trim()
                                                        : '';
                                                    // Chưa chọn chủ đề → ẩn prompt, buộc user chọn trước khi mở DeepSeek.
                                                    const choicePending = hasChoice && !selectedChoiceLabel;

                                                    const choiceNode = hasChoice ? (
                                                        <Box sx={{ mb: 0.5, width: '100%' }}>
                                                            <Typography
                                                                variant="caption"
                                                                sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 0.5 }}
                                                            >
                                                                {promptItem.choiceLabel || 'Chọn loại'}
                                                            </Typography>
                                                            <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75, minWidth: 0 }} role="radiogroup" aria-label={promptItem.choiceLabel || 'Chọn loại'}>
                                                                {promptItem.choiceOptions.map((option) => {
                                                                    const selected = option.label === selectedChoiceLabel;
                                                                    return (
                                                                        <Chip
                                                                            key={option.label}
                                                                            role="radio"
                                                                            aria-checked={selected}
                                                                            label={option.label}
                                                                            color={selected ? 'primary' : 'default'}
                                                                            variant={selected ? 'filled' : 'outlined'}
                                                                            icon={selected ? <CheckIcon /> : undefined}
                                                                            disabled={!option.exists || Boolean(savingChoice)}
                                                                            onClick={() => { void handleSelectChoice(promptItem.choice, option.label); }}
                                                                            sx={{ fontWeight: selected ? 700 : 500, maxWidth: '100%' }}
                                                                        />
                                                                    );
                                                                })}
                                                                {savingChoice === promptItem.choice ? (
                                                                    <CircularProgress size={12} />
                                                                ) : null}
                                                            </Box>
                                                        </Box>
                                                    ) : null;

                                                    const formatTopicNote = formatTopicFile !== null ? (
                                                        <Typography variant="caption" sx={{display: 'block', mb: 0.5, color: 'text.secondary'}}>
                                                            Nhóm chủ đề không áp dụng cho dạng video này (chỉ dạng Kể chuyện mới chọn nhóm).{' '}
                                                            {formatTopicFile ? 'Prompt tìm chủ đề theo dạng video: ' + formatTopicFile + '.' : 'Dạng Bảng xếp hạng không có prompt tìm chủ đề riêng.'}
                                                        </Typography>
                                                    ) : null;

                                                    if (choicePending) {
                                                        return (
                                                            <Box key={itemKey} sx={{ minWidth: 0 }}>
                                                                {choiceNode}
                                                                <Typography
                                                                    variant="caption"
                                                                    sx={{ display: 'block', mt: 0.25, color: 'warning.main' }}
                                                                >
                                                                    Chọn {promptItem.choiceLabel || 'chủ đề'} để hiện prompt.
                                                                </Typography>
                                                            </Box>
                                                        );
                                                    }

                                                    const button = (
                                                        <Button
                                                            size="small"
                                                            variant="outlined"
                                                            disabled={Boolean(copyingStep) || !choiceInfo.exists}
                                                            startIcon={
                                                                itemCopying
                                                                    ? <CircularProgress size={12} color="inherit" />
                                                                    : itemCopied
                                                                        ? <CheckIcon fontSize="small" />
                                                                        : <ContentCopyIcon fontSize="small" />
                                                            }
                                                            onClick={() => handleCopy(itemKey, choiceInfo.file)}
                                                            sx={{ textTransform: 'none' }}
                                                        >
                                                            {itemCopied ? 'Đã copy' : (workflow.key === 'video-html' && effectiveChoiceValues['asset-mode'] === 'free' && promptItem.file === 'create-beat-visual.md' ? 'Thiết kế visual tự do từng beat' : promptItem.label)}
                                                        </Button>
                                                    );

                                                    const hasSavedOutput = Boolean(
                                                        (workflowOutputs[promptItem.updateField] || '').trim(),
                                                    );
                                                    const updateButton = promptItem.updateField ? (
                                                        <Tooltip
                                                            title={
                                                                hasSavedOutput
                                                                    ? `Đã có output [${promptItem.updateField}] — bấm để xem/cập nhật`
                                                                    : `Cập nhật output [${promptItem.updateField}] — lưu vào short video, tự thay key khi copy prompt`
                                                            }
                                                            placement="top"
                                                        >
                                                            <IconButton
                                                                size="small"
                                                                color={hasSavedOutput ? 'success' : 'default'}
                                                                onClick={() => openUpdateDialog(itemKey, promptItem.label, promptItem.updateField, promptItem.buttonUpdate)}
                                                            >
                                                                <CloudUploadOutlinedIcon fontSize="small" />
                                                            </IconButton>
                                                        </Tooltip>
                                                    ) : null;

                                                    const noteNode = promptItem.note ? (
                                                        <Typography
                                                            variant="caption"
                                                            component="div"
                                                            color="text.secondary"
                                                            sx={{
                                                                mt: 0.25,
                                                                ml: 0.25,
                                                                lineHeight: 1.4,
                                                                '& a': { color: 'link' },
                                                                '& b, & strong': { fontWeight: 600 },
                                                                '& code': {
                                                                    px: 0.5,
                                                                    borderRadius: 0.5,
                                                                    bgcolor: 'action.hover',
                                                                    fontFamily: 'monospace',
                                                                    fontSize: '0.9em',
                                                                },
                                                            }}
                                                            dangerouslySetInnerHTML={{ __html: promptItem.note }}
                                                        />
                                                    ) : null;

                                                    const breakdownPlan = promptItem.scriptBreakdown > 0 && audioScript
                                                        ? buildWorkflowBreakdownPlan(
                                                            audioScript,
                                                            promptItem.scriptBreakdown,
                                                            mergedPromptContext,
                                                        )
                                                        : null;

                                                    if (breakdownPlan) {
                                                        return (
                                                            <Box key={itemKey} sx={{ minWidth: 0, width: '100%', mb: 0.5 }}>
                                                                {choiceNode}{formatTopicNote}
                                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                                                                    {updateButton}
                                                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                                        {promptItem.label}
                                                                    </Typography>
                                                                </Box>
                                                                <PromptKeywordChips
                                                                    keywords={keywordsForFile(choiceInfo.file)}
                                                                    getState={promptKeywordGetState}
                                                                />
                                                                <MarketingWorkflowBreakdown
                                                                    workflowKey={activeWorkflowKey}
                                                                    item={promptItem}
                                                                    plan={breakdownPlan}
                                                                    savedValue={workflowOutputs[promptItem.updateField] || ''}
                                                                    shortVideoId={shortVideoId}
                                                                    showMessage={api.showMessage}
                                                                    getFreshContext={getFreshChunkContext}
                                                                />
                                                                {noteNode}
                                                            </Box>
                                                        );
                                                    }

                                                    const row = choiceInfo.exists
                                                        ? button
                                                        : (
                                                            <Tooltip
                                                                title={choiceInfo.file ? `File prompt chưa tồn tại: ${choiceInfo.file}` : 'Prompt này không có file'}
                                                                placement="top"
                                                            >
                                                                <span>{button}</span>
                                                            </Tooltip>
                                                        );

                                                    return (
                                                        <Box key={itemKey} sx={{ minWidth: 0 }}>
                                                            {choiceNode}{formatTopicNote}
                                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                                                                {row}
                                                                {updateButton}
                                                            </Box>
                                                            <PromptKeywordChips
                                                                keywords={keywordsForFile(choiceInfo.file)}
                                                                getState={promptKeywordGetState}
                                                            />
                                                            {noteNode}
                                                        </Box>
                                                    );
                                                })}

                                                {step.prompt && (
                                                    (() => {
                                                        const button = (
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                disabled={Boolean(copyingStep) || !step.promptExists}
                                                                startIcon={
                                                                    isCopying
                                                                        ? <CircularProgress size={12} color="inherit" />
                                                                        : isCopied
                                                                            ? <CheckIcon fontSize="small" />
                                                                            : <ContentCopyIcon fontSize="small" />
                                                                }
                                                                onClick={() => handleCopy(stepKey, step.prompt)}
                                                                sx={{ textTransform: 'none' }}
                                                            >
                                                                {isCopied ? 'Đã copy' : 'Copy prompt'}
                                                            </Button>
                                                        );

                                                        if (step.promptExists) {
                                                            return (
                                                                <Box sx={{ minWidth: 0 }}>
                                                                    {button}
                                                                    <PromptKeywordChips
                                                                        keywords={keywordsForFile(step.prompt)}
                                                                        getState={promptKeywordGetState}
                                                                    />
                                                                </Box>
                                                            );
                                                        }

                                                        return (
                                                            <Box sx={{ minWidth: 0 }}>
                                                                <Tooltip title={`File prompt chưa tồn tại: ${step.prompt}`} placement="top">
                                                                    <span>{button}</span>
                                                                </Tooltip>
                                                                <PromptKeywordChips
                                                                    keywords={keywordsForFile(step.prompt)}
                                                                    getState={promptKeywordGetState}
                                                                />
                                                            </Box>
                                                        );
                                                    })()
                                                )}
                                            </Box>
                                        )}


                                        {chatSessionProviders.length > 0 && (() => {
                                            const sessionKey = workflowChatSessionKey(workflow.key, index, effectiveChoiceValues['asset-mode']);
                                            const dsState = deepseekStates[sessionKey] || EMPTY_DEEPSEEK_STATE;
                                            const options = chatSessionProviders.map(({provider, label, prompts: providerPrompts}) => {
                                                const findPrompt = (role: '' | 'generate' | 'beat' | 'translate') => (
                                                    providerPrompts.find((p) => (
                                                        (provider === 'chatgpt' ? p.chatgptSession : p.deepseekSession) === role
                                                    ))
                                                );
                                                const generatePrompt = findPrompt('generate');
                                                const beatPrompt = findPrompt('beat');
                                                const translatePrompt = findPrompt('translate');
                                                const busy = Boolean(deepseekAction);
                                                // Item generate có thể có nhóm lựa chọn (choice) → dùng file của option đang chọn.
                                                const generateInfo = generatePrompt
                                                    ? resolveWorkflowPromptChoiceFile(generatePrompt, effectiveChoiceValues)
                                                    : null;
                                                const beatInfo = beatPrompt
                                                    ? resolveWorkflowPromptChoiceFile(beatPrompt, effectiveChoiceValues)
                                                    : null;
                                                const translateInfo = translatePrompt
                                                    ? resolveWorkflowPromptChoiceFile(translatePrompt, effectiveChoiceValues)
                                                    : null;
                                                const generateExists = Boolean(generateInfo?.exists || (!generatePrompt && beatInfo?.exists));
                                                const cb = {
                                                    generate: generateInfo?.file,
                                                    beat: beatInfo?.file,
                                                    translate: translateInfo?.file,
                                                };

                                                return {provider, label, disabled: busy || !generateExists || configBlocked, open: (resume = false) => runOpenDeepseekSession(cb, sessionKey, resume, provider, step.updateBox)};
                                            });
                                            const lastProvider = dsState.chatUrl.includes('claude.ai') ? 'claude' : dsState.chatUrl.includes('chatgpt.com') || dsState.chatUrl.includes('chat.openai.com') ? 'chatgpt' : 'deepseek';
                                            const resumeOption = options.find(option => option.provider === lastProvider);
                                            return <WorkflowChatSessionBox options={options} state={dsState} busy={Boolean(deepseekAction)} onResume={resumeOption && !configBlocked ? () => resumeOption.open(true) : undefined} />;
                                        })()}

{step.note && (
                                            <Box
                                                sx={{
                                                    display: 'flex',
                                                    gap: 0.75,
                                                    alignItems: 'flex-start',
                                                    mt: 1,
                                                    px: 1,
                                                    py: 0.75,
                                                    borderRadius: 1,
                                                    bgcolor: 'rgba(255, 152, 0, 0.1)',
                                                }}
                                            >
                                                <TipsAndUpdatesOutlinedIcon sx={{ fontSize: 15, color: 'warning.dark', mt: '2px' }} />
                                                <Typography
                                                    variant="body2"
                                                    component="div"
                                                    sx={{
                                                        color: 'text.secondary',
                                                        lineHeight: 1.5,
                                                        '& a': { color: 'link' },
                                                        '& b, & strong': { fontWeight: 600 },
                                                        '& code': {
                                                            px: 0.5,
                                                            borderRadius: 0.5,
                                                            bgcolor: 'action.hover',
                                                            fontFamily: 'monospace',
                                                            fontSize: '0.9em',
                                                        },
                                                        '& img': { maxWidth: '100%' },
                                                    }}
                                                    dangerouslySetInnerHTML={{ __html: step.note }}
                                                />
                                            </Box>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                </Box>
            )}

            <Dialog
                open={Boolean(updatingItem)}
                onClose={() => {
                    if (!savingUpdate) {
                        setUpdatingItem(null);
                    }
                }}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle sx={{ fontSize: 16 }}>
                    {updatingItem ? `Cập nhật output: ${updatingItem.label}` : 'Cập nhật output'}
                </DialogTitle>
                <DialogContent>
                    {updatingItem && (
                        <Stack spacing={1.5} sx={{ mt: 0.5 }}>
                            <Typography variant="caption" color="text.secondary">
                                Giá trị lưu theo key <code>[{updatingItem.fieldKey}]</code> vào short video — copy prompt sau đó tự thay key này bằng giá trị đã lưu.
                            </Typography>

                            {Boolean(oldValue.trim()) && (
                                <Box
                                    sx={{
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        p: 1,
                                        bgcolor: 'action.hover',
                                        position: 'relative',
                                    }}
                                >
                                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                                        Giá trị đã lưu
                                    </Typography>
                                    <IconButton size="small" onClick={handleCopyOldValue} sx={{ position: 'absolute', top: 4, right: 4 }}>
                                        <ContentCopyIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                    <Box
                                        component="pre"
                                        sx={{
                                            m: 0,
                                            mt: 0.5,
                                            whiteSpace: 'pre-wrap',
                                            wordBreak: 'break-word',
                                            fontSize: 12,
                                            lineHeight: 1.5,
                                            maxHeight: 180,
                                            overflowY: 'auto',
                                        }}
                                    >
                                        {oldValue}
                                    </Box>
                                </Box>
                            )}

                            <TextField
                                label="Giá trị mới (paste từ chat AI)"
                                size="small"
                                multiline
                                minRows={5}
                                fullWidth
                                value={updateValue}
                                onChange={(event) => setUpdateValue(event.target.value)}
                            />

                            {updatingItem && resolveWorkflowResourceKind(updatingItem.buttonUpdate)
                                && Boolean((updateValue.trim() || oldValue).trim()) ? (
                                <Box
                                    sx={{
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        p: 1,
                                        display: 'flex',
                                        gap: 1,
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                    }}
                                >
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        color="warning"
                                        startIcon={
                                            importingAsset ? (
                                                <CircularProgress size={12} color="inherit" />
                                            ) : resolveWorkflowResourceKind(updatingItem.buttonUpdate) === 'character' ? (
                                                <PersonAddAltOutlinedIcon fontSize="small" />
                                            ) : (
                                                <LandscapeOutlinedIcon fontSize="small" />
                                            )
                                        }
                                        onClick={handleImportAsset}
                                        disabled={importingAsset || savingUpdate}
                                        sx={{ textTransform: 'none' }}
                                    >
                                        {resolveWorkflowResourceKind(updatingItem.buttonUpdate) === 'character'
                                            ? 'Update resource nhân vật'
                                            : 'Update resource không gian'}
                                    </Button>
                                     <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 180 }}>
                                        Import nhanh asset từ dữ liệu trên vào resource của short video
                                        (trùng mã định danh → cập nhật, không xóa resource cũ).
                                    </Typography>
                                </Box>
                            ) : null}

                            {isBeatPromptUpdate && Boolean((updateValue.trim() || oldValue).trim()) ? (
                                <Box
                                    sx={{
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        p: 1,
                                        display: 'flex',
                                        gap: 1,
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                    }}
                                >
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        color="warning"
                                        startIcon={
                                            importingBeatPrompts
                                                ? <CircularProgress size={12} color="inherit" />
                                                : <ImageOutlinedIcon fontSize="small" />
                                        }
                                        onClick={handleImportBeatPrompts}
                                        disabled={importingBeatPrompts || savingUpdate}
                                        sx={{ textTransform: 'none' }}
                                    >
                                        Update image prompt cho beat
                                    </Button>
                                    <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 180 }}>
                                        Import prompt vào đúng vị trí beat của clip (beat N trong file → beat N của clip,
                                        all-or-nothing — có lỗi thì không beat nào được update).
                                    </Typography>
                                    {beatPromptErrors.length > 0 && (
                                        <Box
                                            sx={{
                                                width: '100%',
                                                maxHeight: 180,
                                                overflowY: 'auto',
                                                borderRadius: 1,
                                                border: '1px solid',
                                                borderColor: 'error.light',
                                                bgcolor: 'error.lighter',
                                                p: 1,
                                            }}
                                        >
                                            {beatPromptErrors.map((errorItem, errorIndex) => (
                                                <Typography
                                                    key={errorIndex}
                                                    variant="caption"
                                                    color="error.dark"
                                                    sx={{ display: 'block', lineHeight: 1.5 }}
                                                >
                                                    • {errorItem}
                                                </Typography>
                                            ))}
                                        </Box>
                                    )}
                                </Box>
                            ) : null}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button size="small" onClick={() => setUpdatingItem(null)} disabled={savingUpdate} sx={{ textTransform: 'none' }}>
                        Hủy
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        onClick={handleSaveUpdate}
                        disabled={savingUpdate}
                        startIcon={savingUpdate ? <CircularProgress size={12} color="inherit" /> : undefined}
                        sx={{ textTransform: 'none' }}
                    >
                        Lưu output
                    </Button>
                </DialogActions>
            </Dialog>
        </DrawerCustom>
    );
}
