<template>
    <div>
        <div v-if="!pictures.length" class="alert alert-light border small mb-0">This lesson has no pictures yet.</div>
        <div v-for="(picture, index) in pictures" :key="picture.id" class="d-flex gap-3 mb-4">
            <div class="flex-shrink-0 rounded-circle bg-primary text-white fw-bold d-flex align-items-center justify-content-center"
                style="width: 2.25rem; height: 2.25rem;">{{ index + 1 }}</div>
            <div class="flex-grow-1" style="min-width: 0;">
                <img v-if="urls[picture.storage_path]" :src="urls[picture.storage_path]" :alt="picture.caption || `Step ${index + 1}`"
                    class="rounded-4 border" style="max-height: 70vh;" loading="lazy" />
                <p v-if="picture.caption" class="mt-2 mb-0">{{ picture.caption }}</p>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
/** A step-by-step picture lesson: numbered photos, each with its caption. */
import { ref, watch } from 'vue';
import { signedUrls } from '@/lib/content';
import type { LessonPicture } from '@/types';

const props = defineProps<{ pictures: LessonPicture[] }>();
const urls = ref<Record<string, string>>({});

watch(
    () => props.pictures.map((p) => p.storage_path).join('|'),
    async () => {
        urls.value = await signedUrls(props.pictures.map((p) => p.storage_path));
    },
    { immediate: true },
);
</script>
