<template>
    <AppShell :title="form.title || 'Module'" :active="loading" :error="error" @load="onGetData">
        <template #nav>
            <div v-if="module" class="bg-white border-bottom px-3 py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div class="d-flex align-items-center gap-2" style="min-width: 0;">
                    <RouterLink :to="{ name: 'modules' }" class="btn btn-light btn-sm bi bi-arrow-left" title="All modules"></RouterLink>
                    <span class="fs-5 fw-semibold text-truncate">{{ module.title }}</span>
                    <span class="badge text-secondary propercase" :class="STATUS_BADGE[module.status]">{{ module.status }}</span>
                    <span v-if="module.version" class="small text-secondary">Version {{ module.version }}</span>
                </div>
                <div class="d-flex gap-2">
                    <RouterLink class="btn btn-outline-secondary btn-sm" :to="{ name: 'learn', params: { id: module.id } }">
                        <i class="bi bi-eye me-1"></i>Preview
                    </RouterLink>
                    <button v-if="module.status === 'published'" class="btn btn-outline-secondary btn-sm" @click="onRetire">
                        <i class="bi bi-archive me-1"></i>Retire
                    </button>
                    <button class="btn btn-primary btn-sm" @click="onOpenPublish">
                        <i class="bi bi-send me-1"></i>{{ module.status === 'published' ? 'Publish a new version' : 'Publish' }}
                    </button>
                </div>
            </div>
        </template>

        <div v-if="module" class="d-flex flex-grow-1">
            <SideNav :active="tab" :menu-items="tabs" />

            <div class="flex-grow-1 p-3" style="min-width: 0;">
                <!-- Details ------------------------------------------------------------------>
                <div v-show="tab === '#Details'" class="bg-white border rounded p-3" style="max-width: 760px;">
                    <div class="row g-3">
                        <div class="col-12">
                            <label class="form-label small mb-1">Title</label>
                            <DxTextBox v-model:value="form.title" styling-mode="outlined" />
                        </div>
                        <div class="col-12">
                            <label class="form-label small mb-1">Summary</label>
                            <DxTextArea v-model:value="form.summary" styling-mode="outlined" :height="70"
                                placeholder="One or two lines a learner sees under the title." />
                        </div>
                        <div class="col-md-6">
                            <label class="form-label small mb-1">Owner</label>
                            <DxSelectBox :items="people" value-expr="id" display-expr="name" v-model:value="form.owner_id"
                                :search-enabled="true" :show-clear-button="true" styling-mode="outlined" />
                            <div class="form-text">Keeps the module up to date and is reminded when its review is due.</div>
                        </div>
                        <div class="col-md-6">
                            <label class="form-label small mb-1">Review due</label>
                            <DxDateBox v-model:value="form.review_date" type="date" display-format="dd/MM/yyyy"
                                date-serialization-format="yyyy-MM-dd" :show-clear-button="true" styling-mode="outlined" />
                        </div>
                        <div class="col-md-6">
                            <DxCheckBox :value="form.refresh_months !== null" text="Needs a refresher"
                                @update:value="form.refresh_months = $event ? (form.refresh_months ?? 6) : null" />
                            <div v-if="form.refresh_months !== null" class="mt-2">
                                <label class="form-label small mb-1">Refresh every (months)</label>
                                <DxNumberBox :value="form.refresh_months" @update:value="form.refresh_months = $event ?? null" :min="1" :max="120"
                                    styling-mode="outlined" />
                            </div>
                            <div class="form-text">Staff go through it again after this long. Most modules do not need this; it starts at 6 months.</div>
                        </div>
                        <div class="col-md-3">
                            <label class="form-label small mb-1">Quiz pass mark (%)</label>
                            <DxNumberBox v-model:value="form.pass_mark" :min="0" :max="100" styling-mode="outlined" />
                        </div>
                        <div class="col-md-3">
                            <label class="form-label small mb-1">Questions per attempt</label>
                            <DxNumberBox :value="form.quiz_question_count ?? undefined" @update:value="form.quiz_question_count = $event ?? null" :min="1" :max="200"
                                :show-clear-button="true" styling-mode="outlined" placeholder="All" />
                        </div>
                        <div class="col-12">
                            <DxCheckBox v-model:value="form.requires_signoff" text="Someone must watch the person do this and sign it off" />
                        </div>
                        <div v-if="form.requires_signoff" class="col-md-6">
                            <label class="form-label small mb-1">Signed off by</label>
                            <DxSelectBox :items="SIGNOFF_BY" value-expr="value" display-expr="label" v-model:value="form.signoff_by" styling-mode="outlined" />
                            <div class="form-text">Trainers can sign off anyone, in any branch, but not other trainers. Managers sign off their own people.</div>
                        </div>
                        <div class="col-12">
                            <label class="form-label small mb-1">Related modules</label>
                            <DxTagBox :items="otherModules" value-expr="id" display-expr="title" v-model:value="relatedIds" :search-enabled="true"
                                :show-selection-controls="true" styling-mode="outlined" placeholder="None" />
                            <div class="form-text">
                                Shown to a learner when they finish this module, in this order. They are suggestions: nothing is assigned or locked.
                                The next module on their job role's path is shown as well.
                            </div>
                        </div>
                        <div class="col-12">
                            <DxCheckBox v-model:value="form.required_before_unsupervised" text="Required before working unsupervised" />
                        </div>
                    </div>
                    <div class="d-flex justify-content-end gap-2 border-top mt-3 pt-3">
                        <button class="btn btn-primary btn-sm" :disabled="saving" @click="onSave">Save</button>
                    </div>
                </div>

                <!-- Quiz -------------------------------------------------------------------->
                <div v-show="tab === '#Quiz'">
                    <QuizEditor :module="module" @count="quizCount = $event" />
                </div>

                <!-- Lessons ------------------------------------------------------------------>
                <div v-show="tab === '#Lessons'">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <span class="small text-secondary">Drag a row to change the order learners see.</span>
                        <div class="dropdown">
                            <button class="btn btn-primary btn-sm dropdown-toggle" type="button" data-bs-toggle="dropdown" :disabled="adding">
                                <i class="bi bi-plus-lg me-1"></i>Add lesson
                            </button>
                            <ul class="dropdown-menu dropdown-menu-end">
                                <li v-for="kind in LESSON_KINDS" :key="kind.value">
                                    <button class="dropdown-item" type="button" @click="onAddLesson(kind.value)">
                                        <i class="bi me-2 text-primary" :class="kind.icon"></i>{{ kind.label }}
                                    </button>
                                </li>
                            </ul>
                        </div>
                    </div>
                    <DxDataGrid :data-source="lessons" key-expr="id" :show-borders="true" :column-auto-width="true"
                        no-data-text="No lessons yet. Add a video, a set of step-by-step pictures or an SOP.">
                        <DxSorting mode="none" />
                        <DxRowDragging :allow-reordering="true" :on-reorder="onReorder" :show-drag-icons="true" />
                        <DxColumn caption="#" :width="50" alignment="center" :calculate-cell-value="(row: Lesson) => lessons.indexOf(row) + 1" />
                        <DxColumn data-field="title" caption="Lesson" cell-template="title" />
                        <DxColumn data-field="kind" caption="Kind" :width="210" cell-template="kind" />
                        <DxColumn caption="State" :width="220" cell-template="state" />
                        <DxColumn caption="" :width="90" alignment="right" cell-template="actions" />
                        <template #title="{ data }">
                            <span class="hover-text" @click="editing = data.data">{{ data.data.title }}</span>
                        </template>
                        <template #kind="{ data }">
                            <i class="bi me-2 text-primary" :class="lessonKind(data.data.kind).icon"></i>{{ lessonKind(data.data.kind).label }}
                        </template>
                        <template #state="{ data }">
                            <span class="small" :class="lessonState(data.data).ok ? 'text-secondary' : 'text-danger'">{{ lessonState(data.data).text }}</span>
                        </template>
                        <template #actions="{ data }">
                            <button class="btn btn-light btn-sm bi bi-pencil me-1" title="Edit" @click="editing = data.data"></button>
                            <button class="btn btn-light btn-sm bi bi-trash text-danger" title="Delete" @click="onDeleteLesson(data.data)"></button>
                        </template>
                    </DxDataGrid>
                </div>
            </div>
        </div>

        <LessonEditor v-if="editing" :lesson="editing" @close="onEditorClosed" />

        <DxPopup v-model:visible="publishOpen" :width="480" height="auto" :show-title="true" :show-close-button="false"
            @shown="resetPublish">
            <template #title>
                <DialogTitle icon="bi-send" :title="publishPlan.title" @close="publishOpen = false" />
            </template>
            <p class="small text-secondary">
                Publishing makes version {{ publishPlan.nextVersion }} visible to staff. Changes to lessons of a published module show
                straight away; publishing a new version records what changed.
            </p>
            <div v-show="publishPlan.hasVersions" class="mb-3">
                <label class="form-label small mb-1">How big is the change?</label>
                <DxRadioGroup :items="changeKinds" value-expr="value" display-expr="label" v-model:value="publish.change_kind" />
            </div>
            <div class="mb-3">
                <label class="form-label small mb-1">What changed</label>
                <DxTextArea v-model:value="publish.notes" styling-mode="outlined" :height="70" />
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="publishOpen = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="saving" @click="onPublish">Publish</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
/** The author's view of one module: its details, its lessons in order, and publishing. */
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { DxCheckBox } from 'devextreme-vue/check-box';
import { DxColumn, DxDataGrid, DxRowDragging, DxSorting } from 'devextreme-vue/data-grid';
import { DxDateBox } from 'devextreme-vue/date-box';
import { DxNumberBox } from 'devextreme-vue/number-box';
import { DxPopup } from 'devextreme-vue/popup';
import { DxRadioGroup } from 'devextreme-vue/radio-group';
import { DxSelectBox } from 'devextreme-vue/select-box';
import { DxTagBox } from 'devextreme-vue/tag-box';
import { DxTextArea } from 'devextreme-vue/text-area';
import { DxTextBox } from 'devextreme-vue/text-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SideNav from '@/components/common/SideNav.vue';
import LessonEditor from '@/components/content/LessonEditor.vue';
import QuizEditor from '@/components/content/QuizEditor.vue';
import { confirmDialog } from '@/composables/dialogs';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { LESSON_KINDS, lessonKind, STATUS_BADGE } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { ChangeKind, ErrorDetail, Lesson, LessonKind, MenuItem, Module } from '@/types';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const loading = ref(false);
const saving = ref(false);
const error = ref<ErrorDetail | null>(null);
const module = ref<Module | null>(null);
const lessons = ref<Lesson[]>([]);
const pictureCounts = ref<Record<string, number>>({});
const people = ref<{ id: string; name: string }[]>([]);
const quizCount = ref(0);
const otherModules = ref<{ id: string; title: string }[]>([]);
const relatedIds = ref<string[]>([]);

const form = reactive({
    title: '',
    summary: '',
    owner_id: null as string | null,
    review_date: null as string | null,
    refresh_months: null as number | null,
    pass_mark: 100,
    quiz_question_count: null as number | null,
    requires_signoff: false,
    signoff_by: 'manager',
    required_before_unsupervised: false,
});

const SIGNOFF_BY = [
    { value: 'manager', label: 'The person\'s manager' },
    { value: 'trainer', label: 'A trainer' },
    { value: 'either', label: 'Either a manager or a trainer' },
];

const tab = computed(() => (route.hash === '#Lessons' ? '#Lessons' : route.hash === '#Quiz' ? '#Quiz' : '#Details'));
const tabs = computed<MenuItem[]>(() => [
    { label: 'Details', icon: 'bi-card-text', hash: '#Details' },
    { label: 'Lessons', icon: 'bi-list-ol', hash: '#Lessons', badge: lessons.value.length || null, badgeClass: 'bg-secondary' },
    { label: 'Quiz', icon: 'bi-patch-question', hash: '#Quiz', badge: quizCount.value || null, badgeClass: 'bg-secondary' },
]);

const loadLessons = async () => {
    const { data } = await supabase.from('lessons').select('*').eq('module_id', props.id).order('position');
    lessons.value = data ?? [];
    const ids = lessons.value.filter((l) => l.kind === 'pictures').map((l) => l.id);
    const counts: Record<string, number> = {};
    if (ids.length) {
        const { data: pics } = await supabase.from('lesson_pictures').select('lesson_id').in('lesson_id', ids);
        for (const p of pics ?? []) counts[p.lesson_id] = (counts[p.lesson_id] ?? 0) + 1;
    }
    pictureCounts.value = counts;
};

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [mod, staff, others, related] = await Promise.all([
        supabase.from('modules').select('*').eq('id', props.id).maybeSingle(),
        supabase.from('profiles').select('id, full_name, email').eq('active', true).order('full_name'),
        supabase.from('modules').select('id, title, status').neq('id', props.id).neq('status', 'retired').order('title'),
        supabase.from('module_related').select('related_id').eq('module_id', props.id).order('position'),
    ]);
    await loadLessons();
    loading.value = false;
    if (mod.error || !mod.data) {
        error.value = mod.error
            ? { title: 'This module could not be loaded', detail: mod.error.message, transient: true }
            : { title: 'Module not found', detail: 'It may have been deleted.', url: '/modules' };
        return;
    }
    module.value = mod.data;
    people.value = (staff.data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email }));
    otherModules.value = (others.data ?? []).map((m) => ({ id: m.id, title: m.status === 'published' ? m.title : `${m.title} (${m.status})` }));
    relatedIds.value = (related.data ?? []).map((r) => r.related_id);
    Object.assign(form, {
        title: mod.data.title,
        summary: mod.data.summary,
        owner_id: mod.data.owner_id,
        review_date: mod.data.review_date,
        refresh_months: mod.data.refresh_months,
        pass_mark: mod.data.pass_mark,
        quiz_question_count: mod.data.quiz_question_count,
        requires_signoff: mod.data.requires_signoff,
        signoff_by: mod.data.signoff_by,
        required_before_unsupervised: mod.data.required_before_unsupervised,
    });
};

const onSave = async () => {
    if (!form.title.trim()) {
        notifyTop('Give the module a title.', 'warning');
        return;
    }
    saving.value = true;
    const { data, error: failed } = await supabase
        .from('modules')
        .update({ ...form, title: form.title.trim(), pass_mark: form.pass_mark ?? 100 })
        .eq('id', props.id)
        .select('*')
        .single();
    saving.value = false;
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The module could not be saved.', 'error');
        return;
    }
    module.value = data;
    const relatedFailed = await saveRelated();
    if (relatedFailed) {
        notifyTop(`The module was saved, but its related modules were not: ${relatedFailed}`, 'error');
        return;
    }
    notifyTop('Module saved', 'success');
};

/** Replaces the module's related modules with the ones chosen, in order. */
const saveRelated = async (): Promise<string | null> => {
    const removed = await supabase.from('module_related').delete().eq('module_id', props.id);
    if (removed.error) return removed.error.message;
    if (!relatedIds.value.length) return null;
    const { error: failed } = await supabase
        .from('module_related')
        .insert(relatedIds.value.map((related_id, index) => ({ module_id: props.id, related_id, position: index + 1 })));
    return failed?.message ?? null;
};

// --- Lessons ----------------------------------------------------------------
const adding = ref(false);
const editing = ref<Lesson | null>(null);

/** What a lesson still needs before a learner can use it. */
const lessonState = (lesson: Lesson): { text: string; ok: boolean } => {
    if (lesson.kind === 'sop') return lesson.body_html.trim() ? { text: 'Written', ok: true } : { text: 'Nothing written yet', ok: false };
    if (lesson.kind === 'pictures') {
        const n = pictureCounts.value[lesson.id] ?? 0;
        return n ? { text: `${n} ${n === 1 ? 'picture' : 'pictures'}`, ok: true } : { text: 'No pictures yet', ok: false };
    }
    if (lesson.video_source === 'link') return lesson.video_url ? { text: 'Linked video', ok: true } : { text: 'No link yet', ok: false };
    if (lesson.mux_playback_id) return { text: 'Video ready', ok: true };
    if (lesson.video_status === 'errored') return { text: 'Video failed: upload it again', ok: false };
    if (lesson.video_status) return { text: 'Video being prepared', ok: true };
    return { text: 'No video yet', ok: false };
};

const onAddLesson = async (kind: LessonKind) => {
    adding.value = true;
    const position = lessons.value.reduce((max, l) => Math.max(max, l.position), 0) + 1;
    const { data, error: failed } = await supabase
        .from('lessons')
        .insert({ module_id: props.id, kind, position, title: `New ${lessonKind(kind).label.toLowerCase()}` })
        .select('*')
        .single();
    adding.value = false;
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The lesson could not be added.', 'error');
        return;
    }
    if (route.hash !== '#Lessons') await router.replace({ hash: '#Lessons' });
    await loadLessons();
    editing.value = data;
};

const onEditorClosed = async () => {
    editing.value = null;
    await loadLessons();
};

const onDeleteLesson = async (lesson: Lesson) => {
    if (!(await confirmDialog(`Delete the lesson "${lesson.title}"?\nIts video or pictures are deleted too. This cannot be undone.`, 'Delete lesson'))) return;
    try {
        await callApi('lesson-delete', { lessonId: lesson.id });
        notifyTop('Lesson deleted', 'success');
        await loadLessons();
    } catch (e) {
        notifyTop((e as Error).message, 'error');
    }
};

const onReorder = async (e: any) => {
    const moved = [...lessons.value];
    const [item] = moved.splice(e.fromIndex, 1);
    if (!item) return;
    moved.splice(e.toIndex, 0, item);
    lessons.value = moved.map((l, i) => ({ ...l, position: i + 1 }));
    const results = await Promise.all(lessons.value.map((l) => supabase.from('lessons').update({ position: l.position }).eq('id', l.id)));
    const failed = results.find((r) => r.error)?.error;
    if (failed) {
        notifyTop(failed.message, 'error');
        await loadLessons();
    }
};

// --- Publishing -------------------------------------------------------------
const publishOpen = ref(false);
const changeKinds: { value: ChangeKind; label: string }[] = [
    { value: 'minor', label: 'Minor: wording or tidy-up. Nobody needs to redo it.' },
    { value: 'major', label: 'Major: the procedure changed. Staff will be asked to go through it again.' },
];
const publish = reactive({ change_kind: 'minor' as ChangeKind, notes: '' });
const resetPublish = () => Object.assign(publish, { change_kind: 'minor', notes: '' });

// What the dialog says is fixed when it opens, and its parts are shown or hidden rather than added or removed. DevExtreme moves a
// popup's content out of the page, so if Vue adds or removes elements in there (a v-if that flips, text that follows the module)
// it fails with "insertBefore" and the whole page stops responding.
const publishPlan = reactive({ title: 'Publish module', nextVersion: 1, hasVersions: false });
const onOpenPublish = () => {
    Object.assign(publishPlan, {
        title: module.value?.status === 'published' ? 'Publish a new version' : 'Publish module',
        nextVersion: (module.value?.version ?? 0) + 1,
        hasVersions: !!module.value?.version,
    });
    publishOpen.value = true;
};

const onPublish = async () => {
    if (!module.value) return;
    const unready = lessons.value.filter((l) => !lessonState(l).ok);
    if (!lessons.value.length) {
        notifyTop('Add at least one lesson before publishing.', 'warning');
        return;
    }
    if (unready.length && !(await confirmDialog(`${unready.length === 1 ? 'One lesson is' : `${unready.length} lessons are`} not finished:\n${unready.map((l) => `• ${l.title}`).join('\n')}\n\nPublish anyway?`, 'Unfinished lessons'))) return;

    saving.value = true;
    const version = module.value.version + 1;
    const { data, error: failed } = await supabase
        .from('modules')
        .update({ status: 'published', version, published_at: new Date().toISOString() })
        .eq('id', props.id)
        .select('*')
        .single();
    if (!failed) {
        await supabase.from('module_versions').insert({
            module_id: props.id,
            version,
            change_kind: version === 1 ? 'major' : publish.change_kind,
            notes: publish.notes.trim(),
            published_by: auth.profile?.id ?? null,
        });
    }
    saving.value = false;
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The module could not be published.', 'error');
        return;
    }
    publishOpen.value = false;
    module.value = data;
    notifyTop(`Version ${version} published`, 'success');
};

const onRetire = async () => {
    if (!(await confirmDialog('Retire this module?\nStaff will no longer see it. Their training records are kept, and it can be published again later.', 'Retire module'))) return;
    const { data, error: failed } = await supabase.from('modules').update({ status: 'retired' }).eq('id', props.id).select('*').single();
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The module could not be retired.', 'error');
        return;
    }
    module.value = data;
    notifyTop('Module retired', 'success');
};
</script>
