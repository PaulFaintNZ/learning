<template>
    <div>
        <div v-if="lesson.video_source === 'mux'">
            <div v-if="error" class="alert alert-warning small mb-0">{{ error }}</div>
            <div v-else-if="!playback" class="ratio ratio-16x9 bg-light rounded-4 d-flex align-items-center justify-content-center">
                <div class="d-flex align-items-center justify-content-center text-secondary">
                    <span class="spinner-border spinner-border-sm me-2"></span>Loading the video
                </div>
            </div>
            <mux-player v-else class="w-100 rounded-4 overflow-hidden" style="aspect-ratio: 16 / 9;" stream-type="on-demand"
                accent-color="#04a2c5" :playback-id="playback.playbackId" :playback-token="playback.token"
                :metadata-video-title="lesson.title" @ended="emit('watched')"></mux-player>
        </div>
        <div v-else-if="embedUrl" class="ratio ratio-16x9">
            <iframe :src="embedUrl" :title="lesson.title" class="rounded-4" allow="encrypted-media; picture-in-picture; fullscreen"
                allowfullscreen></iframe>
        </div>
        <video v-else-if="lesson.video_url" :src="lesson.video_url" class="w-100 rounded-4" controls playsinline
            @ended="emit('watched')"></video>
        <div v-else class="alert alert-light border small mb-0">This lesson's video has not been added yet.</div>
    </div>
</template>

<script setup lang="ts">
/**
 * Plays a video lesson: one hosted by Mux (private, so it needs a token from
 * the server), a YouTube link, or a direct link to a video file.
 * Emits `watched` when a video it can follow has played to the end; a YouTube
 * video plays in a frame the app cannot see into, so it never emits.
 */
import '@mux/mux-player';
import { computed, ref, watch } from 'vue';
import { callApi } from '@/lib/api';
import { youtubeEmbedUrl } from '@/lib/content';
import type { Lesson } from '@/types';

const props = defineProps<{ lesson: Lesson }>();
const emit = defineEmits<{ (e: 'watched'): void }>();

const playback = ref<{ playbackId: string; token: string } | null>(null);
const error = ref('');
const embedUrl = computed(() => youtubeEmbedUrl(props.lesson.video_url));

watch(
    () => [props.lesson.id, props.lesson.mux_playback_id] as const,
    async () => {
        playback.value = null;
        error.value = '';
        if (props.lesson.video_source !== 'mux') return;
        if (!props.lesson.mux_playback_id) {
            error.value = props.lesson.video_status === 'errored'
                ? 'This video could not be converted. Upload it again.'
                : 'This video is still being prepared. Try again in a minute.';
            return;
        }
        try {
            playback.value = await callApi('video-token', { lessonId: props.lesson.id });
        } catch (e) {
            error.value = (e as Error).message;
        }
    },
    { immediate: true },
);
</script>
