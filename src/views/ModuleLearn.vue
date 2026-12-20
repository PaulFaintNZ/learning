<template>
    <AppShell :title="module?.title ?? 'Module'" :active="loading" :error="error" @load="onGetData">
        <div v-if="module" class="learner container py-3">
            <RouterLink :to="{ name: 'home' }" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>My training</RouterLink>
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mt-1 mb-3">
                <div>
                    <h3 class="mb-1">{{ module.title }}</h3>
                    <p v-if="module.summary" class="text-secondary mb-0">{{ module.summary }}</p>
                </div>
                <span v-if="module.status !== 'published'" class="badge text-secondary bg-warning-subtle">
                    Preview: {{ module.status }}, not visible to staff
                </span>
            </div>

            <div v-if="!lessons.length" class="card">
                <div class="card-body text-center py-5 text-secondary">This module has no lessons yet.</div>
            </div>

            <div v-else class="row g-3">
                <div class="col-12 col-lg-4 col-xl-3">
                    <div class="card">
                        <div class="card-body p-2">
                            <div class="small text-secondary px-2 pt-1 pb-2">{{ doneCount }} of {{ lessons.length }} done</div>
                            <div v-for="(lesson, index) in lessons" :key="lesson.id" class="lesson-step d-flex align-items-center gap-2 px-2 py-2"
                                :class="{ active: lesson.id === current?.id }" @click="open(index)">
                                <i class="bi fs-5" :class="isDone(lesson.id) ? 'bi-check-circle-fill text-success' : 'bi-circle text-secondary'"></i>
                                <div style="min-width: 0;">
                                    <div class="text-truncate">{{ lesson.title }}</div>
                                    <div class="small text-secondary fw-normal">
                                        <i class="bi me-1" :class="lessonKind(lesson.kind).icon"></i>{{ lessonKind(lesson.kind).label }}
                                        <span v-if="lesson.duration_seconds"> · {{ durationLabel(lesson.duration_seconds) }}</span>
                                    </div>
                                </div>
                            </div>
                            <div class="lesson-step d-flex align-items-center gap-2 px-2 py-2" :class="{ active: showQuiz, 'opacity-50': !allDone && !isPreview }"
                                @click="openQuiz">
                                <i class="bi fs-5" :class="quizIcon"></i>
                                <div style="min-width: 0;">
                                    <div class="text-truncate">Quiz</div>
                                    <div class="small text-secondary fw-normal">{{ quizHint }}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div v-if="showQuiz" class="col-12 col-lg-8 col-xl-9">
                    <div class="card">
                        <div class="card-body p-3 p-md-4">
                            <ModuleQuiz :module-id="module.id" :all-done="allDone" :preview="module.status !== 'published'"
                                :status="competency?.status ?? null" :expires-at="competency?.expires_at ?? null" :signoff-by="module.signoff_by" @finished="loadCompetency" />
                        </div>
                    </div>
                </div>

                <div v-else-if="current" class="col-12 col-lg-8 col-xl-9">
                    <div class="card">
                        <div class="card-body p-3 p-md-4">
                            <div class="small text-secondary">Lesson {{ currentIndex + 1 }} of {{ lessons.length }}</div>
                            <h4 class="mb-3">{{ current.title }}</h4>

                            <LessonVideo v-if="current.kind === 'video'" :lesson="current" @watched="watched = true" />
                            <LessonPictures v-else-if="current.kind === 'pictures'" :pictures="picturesFor(current.id)" />
                            <div v-else class="sop-body" v-html="cleanHtml(current.body_html)"></div>

                            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 border-top mt-4 pt-3">
                                <button class="btn btn-outline-secondary" :disabled="currentIndex === 0" @click="open(currentIndex - 1)">
                                    <i class="bi bi-arrow-left me-1"></i>Back
                                </button>
                                <div class="d-flex align-items-center gap-2">
                                    <span v-if="mustWatch" class="small text-secondary">Watch the video to the end to continue.</span>
                                    <button v-if="!isDone(current.id)" class="btn btn-primary" :disabled="saving || mustWatch" @click="onDone">
                                        <i class="bi bi-check-lg me-1"></i>{{ doneLabel }}
                                    </button>
                                    <button v-else-if="currentIndex < lessons.length - 1" class="btn btn-primary" @click="open(currentIndex + 1)">
                                        Next<i class="bi bi-arrow-right ms-1"></i>
                                    </button>
                                    <button v-else class="btn btn-success" @click="openQuiz">
                                        <i class="bi bi-patch-question me-1"></i>On to the quiz
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </AppShell>
</template>

<script setup lang="ts">
/**
 * A module as a learner works through it: the lessons down the side, one lesson at a time on the right.
 * A lesson is marked done by the learner; a video the app can follow (Mux or a video file) must play to the end first.
 */
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import AppShell from '@/components/common/AppShell.vue';
import LessonPictures from '@/components/content/LessonPictures.vue';
import LessonVideo from '@/components/content/LessonVideo.vue';
import ModuleQuiz from '@/components/content/ModuleQuiz.vue';
import { notifyTop } from '@/composables/notifyTop';
import { cleanHtml, durationLabel, youtubeId } from '@/lib/content';
import { lessonKind } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { Competency, ErrorDetail, Lesson, LessonPicture, Module } from '@/types';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();

const loading = ref(false);
const saving = ref(false);
const error = ref<ErrorDetail | null>(null);
const module = ref<Module | null>(null);
const lessons = ref<Lesson[]>([]);
const pictures = ref<LessonPicture[]>([]);
const done = ref(new Set<string>());
const currentIndex = ref(0);
const watched = ref(false);
const showQuiz = ref(false);
const competency = ref<Competency | null>(null);

const current = computed(() => lessons.value[currentIndex.value] ?? null);
const doneCount = computed(() => lessons.value.filter((l) => done.value.has(l.id)).length);
const allDone = computed(() => lessons.value.length > 0 && doneCount.value === lessons.value.length);
const isDone = (lessonId: string) => done.value.has(lessonId);
const picturesFor = (lessonId: string) => pictures.value.filter((p) => p.lesson_id === lessonId);

const isPreview = computed(() => !!module.value && module.value.status !== 'published');

const quizIcon = computed(() => {
    if (competency.value?.status === 'competent') return 'bi-patch-check-fill text-success';
    if (competency.value?.status === 'quiz_passed') return 'bi-hourglass-split text-primary';
    return allDone.value || isPreview.value ? 'bi-patch-question text-primary' : 'bi-lock text-secondary';
});
const quizHint = computed(() => {
    if (competency.value?.status === 'competent') return 'Signed off';
    if (competency.value?.status === 'quiz_passed') return 'Waiting for your manager';
    if (isPreview.value) return 'See the questions';
    return allDone.value ? 'Ready when you are' : 'After the lessons';
});

/** True while the current lesson is a video the app can follow and it has not yet played to the end. */
const mustWatch = computed(() => {
    const lesson = current.value;
    if (!lesson || lesson.kind !== 'video' || isDone(lesson.id) || watched.value) return false;
    if (lesson.video_source === 'mux') return !!lesson.mux_playback_id;
    return !!lesson.video_url && !youtubeId(lesson.video_url);
});
const doneLabel = computed(() =>
    current.value?.kind === 'video' ? "I've watched this" : current.value?.kind === 'sop' ? "I've read and understood this" : "I've been through this");

const me = () => auth.profile?.id ?? '';

const open = (index: number) => {
    currentIndex.value = index;
    showQuiz.value = false;
    watched.value = false;
    window.scrollTo({ top: 0 });
    const lesson = lessons.value[index];
    // Note when they first opened it; an existing row (and its completion) is left alone.
    if (lesson && module.value?.status === 'published') {
        void supabase.from('lesson_progress').upsert(
            { profile_id: me(), lesson_id: lesson.id, module_version: module.value.version },
            { onConflict: 'profile_id,lesson_id', ignoreDuplicates: true },
        );
    }
};

const loadCompetency = async () => {
    const { data } = await supabase.from('competencies').select('*').eq('profile_id', me()).eq('module_id', props.id).maybeSingle();
    competency.value = data ?? null;
};

const openQuiz = () => {
    if (!allDone.value && !isPreview.value) {
        notifyTop('Finish all the lessons to unlock the quiz.', 'info');
        return;
    }
    showQuiz.value = true;
    window.scrollTo({ top: 0 });
};

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [mod, les, prog] = await Promise.all([
        supabase.from('modules').select('*').eq('id', props.id).maybeSingle(),
        supabase.from('lessons').select('*').eq('module_id', props.id).order('position'),
        supabase.from('lesson_progress').select('lesson_id, completed_at').eq('profile_id', me()),
        loadCompetency(),
    ]);
    const failed = mod.error ?? les.error ?? prog.error;
    if (failed || !mod.data) {
        loading.value = false;
        error.value = failed
            ? { title: 'This module could not be loaded', detail: failed.message, transient: true }
            : { title: 'Module not found', detail: 'It may have been retired, or the link is wrong.' };
        return;
    }
    const pictureLessons = (les.data ?? []).filter((l) => l.kind === 'pictures').map((l) => l.id);
    const pics = pictureLessons.length
        ? await supabase.from('lesson_pictures').select('*').in('lesson_id', pictureLessons).order('position')
        : { data: [] as LessonPicture[] };
    loading.value = false;
    module.value = mod.data;
    lessons.value = les.data ?? [];
    pictures.value = pics.data ?? [];
    done.value = new Set((prog.data ?? []).filter((p) => p.completed_at).map((p) => p.lesson_id));
    // Start at the first lesson not yet done.
    const next = lessons.value.findIndex((l) => !done.value.has(l.id));
    open(next === -1 ? 0 : next);
};

const onDone = async () => {
    const lesson = current.value;
    if (!lesson || !module.value) return;
    if (module.value.status !== 'published') {
        notifyTop('This is a preview, so nothing is recorded.', 'info');
        if (currentIndex.value < lessons.value.length - 1) open(currentIndex.value + 1);
        else openQuiz();
        return;
    }
    saving.value = true;
    const { error: failed } = await supabase.from('lesson_progress').upsert(
        { profile_id: me(), lesson_id: lesson.id, completed_at: new Date().toISOString(), module_version: module.value.version },
        { onConflict: 'profile_id,lesson_id' },
    );
    saving.value = false;
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    done.value = new Set([...done.value, lesson.id]);
    if (currentIndex.value < lessons.value.length - 1) open(currentIndex.value + 1);
    else openQuiz();
};
</script>
