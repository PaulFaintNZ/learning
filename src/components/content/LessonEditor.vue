<template>
    <DxPopup :visible="true" :width="920" height="auto" max-height="92vh" :show-title="true" :show-close-button="false"
        :hide-on-outside-click="false" @hidden="emit('close')">
        <template #title>
            <DialogTitle :icon="lessonKind(lesson.kind).icon" :title="lessonKind(lesson.kind).label" @close="onClose" />
        </template>
        <DxScrollView height="100%">
            <div class="pe-2">
                <div class="mb-3">
                    <label class="form-label small mb-1">Lesson title</label>
                    <DxTextBox v-model:value="form.title" styling-mode="outlined" />
                </div>

                <!-- SOP -->
                <div v-if="lesson.kind === 'sop'">
                    <label class="form-label small mb-1">Procedure</label>
                    <DxHtmlEditor v-model:value="form.body_html" :height="440" :toolbar="sopToolbar" :image-upload="sopImages"
                        placeholder="Write the procedure. Numbered steps work best; add a picture where it helps." />
                </div>

                <!-- Pictures -->
                <div v-else-if="lesson.kind === 'pictures'">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <span class="small text-secondary">One photo per step, in order, each with a short caption.</span>
                        <label class="btn btn-outline-secondary btn-sm mb-0" :class="{ disabled: uploading }">
                            <i class="bi bi-upload me-1"></i>{{ uploading ? `Uploading ${uploadCount}` : 'Add photos' }}
                            <input type="file" accept="image/*" multiple hidden :disabled="uploading" @change="onPickPictures" />
                        </label>
                    </div>
                    <div v-if="!pictures.length" class="border rounded p-4 text-center text-secondary small">No photos yet.</div>
                    <div v-for="(picture, index) in pictures" :key="picture.id" class="d-flex align-items-start gap-2 border rounded p-2 mb-2">
                        <div class="fw-bold text-primary pt-1" style="width: 1.5rem;">{{ index + 1 }}</div>
                        <div class="sm-image flex-shrink-0 m-0">
                            <img v-if="urls[picture.storage_path]" :src="urls[picture.storage_path]" alt="" />
                        </div>
                        <DxTextArea class="flex-grow-1" v-model:value="picture.caption" styling-mode="outlined" :height="100"
                            placeholder="What to do at this step" />
                        <div class="d-flex flex-column gap-1">
                            <button class="btn btn-light btn-sm bi bi-arrow-up" title="Move up" :disabled="index === 0" @click="movePicture(index, -1)"></button>
                            <button class="btn btn-light btn-sm bi bi-arrow-down" title="Move down" :disabled="index === pictures.length - 1" @click="movePicture(index, 1)"></button>
                            <button class="btn btn-light btn-sm bi bi-trash text-danger" title="Remove" @click="removePicture(picture)"></button>
                        </div>
                    </div>
                </div>

                <!-- Video -->
                <div v-else>
                    <DxRadioGroup class="mb-3" :items="videoSources" value-expr="value" display-expr="label" layout="horizontal"
                        v-model:value="form.video_source" :disabled="uploading" />

                    <div v-if="form.video_source === 'mux'">
                        <div class="border rounded p-3">
                            <div class="d-flex justify-content-between align-items-center gap-3">
                                <div>
                                    <div class="fw-semibold">{{ videoHeadline }}</div>
                                    <div class="small text-secondary">{{ videoDetail }}</div>
                                </div>
                                <label class="btn btn-outline-secondary btn-sm mb-0 text-nowrap" :class="{ disabled: uploading }">
                                    <i class="bi bi-upload me-1"></i>{{ video.playbackId || video.status ? 'Replace video' : 'Choose video' }}
                                    <input type="file" accept="video/*" hidden :disabled="uploading" @change="onPickVideo" />
                                </label>
                            </div>
                            <div v-if="uploading" class="progress mt-3" style="height: 8px;">
                                <div class="progress-bar" :style="{ width: `${video.percent}%` }"></div>
                            </div>
                        </div>
                        <div class="form-text">Film it on a phone, landscape, and upload it here from the phone or a computer. Any common video format works.</div>
                    </div>
                    <div v-else>
                        <label class="form-label small mb-1">Link to the video</label>
                        <DxTextBox v-model:value="form.video_url" styling-mode="outlined" placeholder="https://youtu.be/…" />
                        <div class="form-text">An unlisted YouTube link, such as the system walkthrough videos made with the video harness, or a direct link to a video file.</div>
                    </div>
                </div>

                <div class="d-flex justify-content-end gap-2 border-top mt-3 pt-3">
                    <button class="btn btn-outline-secondary btn-sm" :disabled="uploading" @click="onClose">Cancel</button>
                    <button class="btn btn-primary btn-sm" :disabled="saving || uploading" @click="onSave">Save</button>
                </div>
            </div>
        </DxScrollView>
    </DxPopup>
</template>

<script setup lang="ts">
/**
 * The editor for one lesson, in a dialog. The lesson row already exists when this opens, so photos and a
 * video can be attached to it straight away; the title and text are saved with the Save button.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import * as UpChunk from '@mux/upchunk';
import { DxHtmlEditor } from 'devextreme-vue/html-editor';
import { DxPopup } from 'devextreme-vue/popup';
import { DxRadioGroup } from 'devextreme-vue/radio-group';
import { DxScrollView } from 'devextreme-vue/scroll-view';
import { DxTextArea } from 'devextreme-vue/text-area';
import { DxTextBox } from 'devextreme-vue/text-box';
import DialogTitle from '@/components/common/DialogTitle.vue';
import { confirmDialog } from '@/composables/dialogs';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { durationLabel, shrinkImage, signedUrls } from '@/lib/content';
import { lessonKind } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import type { Lesson, LessonPicture } from '@/types';

const props = defineProps<{ lesson: Lesson }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const saving = ref(false);
const uploading = ref(false);
const form = reactive({
    title: props.lesson.title,
    body_html: props.lesson.body_html,
    video_source: (props.lesson.video_source ?? 'mux') as 'mux' | 'link',
    video_url: props.lesson.video_url ?? '',
});

// --- SOP --------------------------------------------------------------------
const sopToolbar = {
    items: [
        'undo', 'redo', 'separator',
        { name: 'header', acceptedValues: [false, 2, 3] },
        'bold', 'italic', 'underline', 'color', 'background', 'separator',
        'orderedList', 'bulletList', 'separator',
        'link', 'image', 'insertTable', 'separator', 'clear',
    ],
};
/** Pictures inside an SOP are kept in its text, so the SOP is one self-contained piece. */
const sopImages = { tabs: ['file', 'url'], fileUploadMode: 'base64' };

// --- Pictures ---------------------------------------------------------------
const pictures = ref<LessonPicture[]>([]);
const urls = ref<Record<string, string>>({});
const uploadCount = ref('');

const loadPictures = async () => {
    const { data } = await supabase.from('lesson_pictures').select('*').eq('lesson_id', props.lesson.id).order('position');
    pictures.value = data ?? [];
    urls.value = await signedUrls(pictures.value.map((p) => p.storage_path));
};

const onPickPictures = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    uploading.value = true;
    let position = pictures.value.reduce((max, p) => Math.max(max, p.position), 0);
    try {
        for (const [index, file] of files.entries()) {
            uploadCount.value = `${index + 1} of ${files.length}`;
            const blob = await shrinkImage(file);
            const extension = blob === file ? (file.name.split('.').pop() || 'jpg').toLowerCase() : 'jpg';
            const path = `lessons/${props.lesson.id}/${crypto.randomUUID()}.${extension}`;
            const stored = await supabase.storage.from('content').upload(path, blob, { contentType: blob.type || file.type });
            if (stored.error) throw new Error(stored.error.message);
            position += 1;
            const row = await supabase.from('lesson_pictures').insert({ lesson_id: props.lesson.id, storage_path: path, position });
            if (row.error) throw new Error(row.error.message);
        }
    } catch (e) {
        notifyTop(`A photo could not be uploaded: ${(e as Error).message}`, 'error', 5000);
    } finally {
        uploading.value = false;
        await saveCaptions();
        await loadPictures();
    }
};

const movePicture = (index: number, by: number) => {
    const moved = [...pictures.value];
    const [item] = moved.splice(index, 1);
    if (!item) return;
    moved.splice(index + by, 0, item);
    pictures.value = moved;
};

const removePicture = async (picture: LessonPicture) => {
    if (!(await confirmDialog('Remove this photo?', 'Remove photo'))) return;
    const { error } = await supabase.from('lesson_pictures').delete().eq('id', picture.id);
    if (error) {
        notifyTop(error.message, 'error');
        return;
    }
    await supabase.storage.from('content').remove([picture.storage_path]);
    pictures.value = pictures.value.filter((p) => p.id !== picture.id);
};

/** Captions and order are edited in place and written together. */
const saveCaptions = async (): Promise<string | null> => {
    const results = await Promise.all(
        pictures.value.map((p, i) => supabase.from('lesson_pictures').update({ caption: p.caption.trim(), position: i + 1 }).eq('id', p.id)),
    );
    return results.find((r) => r.error)?.error?.message ?? null;
};

// --- Video ------------------------------------------------------------------
const videoSources = [
    { value: 'mux', label: 'Upload a video' },
    { value: 'link', label: 'Link to a video' },
];
const video = reactive({
    status: props.lesson.video_source === 'mux' ? props.lesson.video_status ?? '' : '',
    playbackId: props.lesson.mux_playback_id,
    duration: props.lesson.duration_seconds,
    percent: 0,
});
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let upload: ReturnType<typeof UpChunk.createUpload> | null = null;

const videoHeadline = computed(() => {
    if (uploading.value) return `Uploading: ${Math.round(video.percent)}%`;
    if (video.playbackId) return 'Video ready';
    if (video.status === 'errored') return 'The video could not be converted';
    if (video.status === 'uploading' || video.status === 'preparing') return 'Preparing the video';
    return 'No video yet';
});
const videoDetail = computed(() => {
    if (uploading.value) return 'Keep this window open until the upload finishes.';
    if (video.playbackId) return `${durationLabel(video.duration) || 'Length unknown'}. Use Preview on the module to watch it.`;
    if (video.status === 'errored') return 'Try uploading it again, or a different file.';
    if (video.status === 'uploading' || video.status === 'preparing') return 'It is being converted so it plays on any phone. This usually takes a minute or two; you can close this and carry on.';
    return 'Choose a file to upload.';
});

const poll = async (attempt = 0) => {
    pollTimer = null;
    try {
        const { status } = await callApi<{ status: string }>('mux-asset', { lessonId: props.lesson.id });
        video.status = status;
        if (status === 'ready') {
            const { data } = await supabase.from('lessons').select('mux_playback_id, duration_seconds').eq('id', props.lesson.id).maybeSingle();
            video.playbackId = data?.mux_playback_id ?? null;
            video.duration = data?.duration_seconds ?? null;
            notifyTop('Video ready', 'success');
            return;
        }
        if (status === 'errored') return;
    } catch {
        /* a dropped check is retried below */
    }
    // Every 4 seconds for about 10 minutes; after that the lesson list shows where it got to.
    if (attempt < 150) pollTimer = setTimeout(() => void poll(attempt + 1), 4000);
};

const onPickVideo = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (video.playbackId && !(await confirmDialog('Replace the current video?\nThe old one is deleted.', 'Replace video'))) return;
    if (pollTimer) clearTimeout(pollTimer);
    uploading.value = true;
    video.percent = 0;
    video.playbackId = null;
    try {
        const { url } = await callApi<{ url: string }>('mux-upload', { lessonId: props.lesson.id });
        upload = UpChunk.createUpload({ endpoint: url, file, chunkSize: 5120 });
        upload.on('progress', (e: { detail: number }) => (video.percent = e.detail));
        upload.on('error', (e: { detail: { message?: string } }) => {
            uploading.value = false;
            video.status = 'errored';
            notifyTop(`The upload failed: ${e.detail?.message ?? 'unknown error'}`, 'error', 6000);
        });
        upload.on('success', () => {
            uploading.value = false;
            video.status = 'preparing';
            void poll();
        });
    } catch (e) {
        uploading.value = false;
        notifyTop((e as Error).message, 'error', 6000);
    }
};

// --- Save and close ---------------------------------------------------------
const onSave = async () => {
    if (!form.title.trim()) {
        notifyTop('Give the lesson a title.', 'warning');
        return;
    }
    saving.value = true;
    const patch: Partial<Lesson> = { title: form.title.trim() };
    if (props.lesson.kind === 'sop') patch.body_html = form.body_html ?? '';
    if (props.lesson.kind === 'video' && form.video_source === 'link') {
        const link = form.video_url.trim();
        if (link && !/^https:\/\//i.test(link)) {
            saving.value = false;
            notifyTop('The link must start with https://', 'warning');
            return;
        }
        Object.assign(patch, { video_source: 'link', video_url: link || null });
    }
    const { error } = await supabase.from('lessons').update(patch).eq('id', props.lesson.id);
    const captionError = props.lesson.kind === 'pictures' ? await saveCaptions() : null;
    saving.value = false;
    if (error || captionError) {
        notifyTop(error?.message ?? captionError ?? 'The lesson could not be saved.', 'error');
        return;
    }
    notifyTop('Lesson saved', 'success');
    emit('close');
};

const onClose = () => {
    if (!uploading.value) emit('close');
};

onMounted(() => {
    if (props.lesson.kind === 'pictures') void loadPictures();
    // An upload from an earlier visit may still be converting.
    if (props.lesson.kind === 'video' && props.lesson.video_source === 'mux' && !props.lesson.mux_playback_id
        && (props.lesson.video_status === 'uploading' || props.lesson.video_status === 'preparing')) void poll();
});
onBeforeUnmount(() => {
    if (pollTimer) clearTimeout(pollTimer);
    upload?.abort();
});
</script>
