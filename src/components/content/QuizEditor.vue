<template>
    <div>
        <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
            <span class="small text-secondary">
                Learners answer {{ module.quiz_question_count ? `${module.quiz_question_count} of these at random` : 'all of these' }}
                and need {{ module.pass_mark }}% to pass. Answers are marked on the server; learners never see which option is right.
            </span>
            <div class="d-flex gap-2">
                <button class="btn btn-outline-secondary btn-sm text-nowrap" @click="onAi">
                    <i class="bi bi-stars me-1"></i>Write with AI
                </button>
                <button class="btn btn-primary btn-sm text-nowrap" @click="onNew">
                    <i class="bi bi-plus-lg me-1"></i>Add question
                </button>
            </div>
        </div>

        <DxDataGrid :data-source="rows" key-expr="id" :show-borders="true" :column-auto-width="true"
            no-data-text="No questions yet. Without a quiz, finishing the lessons is all a learner has to do.">
            <DxSorting mode="none" />
            <DxColumn caption="#" :width="50" alignment="center" :calculate-cell-value="(row: Row) => rows.indexOf(row) + 1" />
            <DxColumn data-field="prompt" caption="Question" cell-template="prompt" />
            <DxColumn caption="Type" :width="80" alignment="center" :calculate-cell-value="(row: Row) => (row.kind === 'order' ? 'Order' : 'Choice')" />
            <DxColumn data-field="options" caption="Options" :width="100" alignment="center" />
            <DxColumn data-field="correct" caption="Correct" :width="100" alignment="center" />
            <DxColumn data-field="active" caption="In quiz" data-type="boolean" :width="90" />
            <DxColumn caption="" :width="90" alignment="right" cell-template="actions" />
            <template #prompt="{ data }">
                <span class="hover-text" @click="onEdit(data.data)">{{ data.data.prompt }}</span>
                <i v-if="!data.data.valid" class="bi bi-exclamation-triangle-fill text-danger ms-2"
                    title="Needs at least two options and one correct answer (or two steps for an ordering question), or it is left out of the quiz"></i>
            </template>
            <template #actions="{ data }">
                <button class="btn btn-light btn-sm bi bi-pencil me-1" title="Edit" @click="onEdit(data.data)"></button>
                <button class="btn btn-light btn-sm bi bi-trash text-danger" title="Delete" @click="onDelete(data.data)"></button>
            </template>
        </DxDataGrid>

        <DxPopup v-model:visible="aiOpen" :width="480" height="auto" :show-title="true" :show-close-button="false" :hide-on-outside-click="false">
            <template #title>
                <DialogTitle icon="bi-stars" title="Write questions with AI" @close="onAiClose" />
            </template>
            <p class="small">
                The AI reads this module's videos (what is said, and stills of what is on screen), procedures and picture captions, and drafts questions from them.
                The first time for a video, Mux has to write out what is said; if that is still going you will be asked to try again in a few minutes.
                Videos that are only linked (such as YouTube) cannot be read.
            </p>
            <p class="small text-secondary">
                The questions are added switched off. Read each one, fix it if needed, then tick "In quiz".
            </p>
            <div class="mb-3">
                <label class="form-label small mb-1">How many questions</label>
                <DxNumberBox v-model:value="aiCount" :min="1" :max="10" :show-spin-buttons="true" styling-mode="outlined" :width="120" :disabled="aiBusy" />
            </div>
            <div v-show="aiBusy" class="small text-secondary mb-3">
                <span class="spinner-border spinner-border-sm me-2"></span>Watching the lessons and writing questions. This can take up to half a minute.
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" :disabled="aiBusy" @click="onAiClose">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="aiBusy" @click="onAiGenerate">Write questions</button>
            </div>
        </DxPopup>

        <DxPopup v-model:visible="open" :width="640" height="auto" :show-title="true" :show-close-button="false" :max-height="'90vh'">
            <template #title>
                <DialogTitle icon="bi-patch-question" :title="editingId ? 'Edit question' : 'New question'" @close="open = false" />
            </template>
            <div class="mb-3">
                <label class="form-label small mb-1">Question</label>
                <DxTextArea v-model:value="form.prompt" styling-mode="outlined" :height="70" value-change-event="input" />
            </div>
            <div class="mb-3">
                <DxRadioGroup :items="KINDS" value-expr="value" display-expr="label" layout="horizontal" v-model:value="form.kind" />
            </div>

            <div v-show="form.kind === 'choice'" class="mb-1">
                <label class="form-label small mb-1">Options</label>
                <div v-for="(option, index) in form.options" :key="index" class="d-flex align-items-center gap-2 mb-2">
                    <DxCheckBox v-model:value="option.is_correct" hint="Tick the correct answer or answers" />
                    <DxTextBox v-model:value="option.label" styling-mode="outlined" class="flex-grow-1" :placeholder="`Option ${index + 1}`"
                        value-change-event="input" />
                    <button class="btn btn-light btn-sm bi bi-x-lg text-danger" title="Remove" :disabled="form.options.length <= 2"
                        @click="form.options.splice(index, 1)"></button>
                </div>
                <button class="btn btn-outline-secondary btn-sm" :disabled="form.options.length >= 8" @click="form.options.push({ label: '', is_correct: false })">
                    <i class="bi bi-plus-lg me-1"></i>Add option
                </button>
                <div class="form-text">
                    Tick every correct option. With more than one ticked, the learner must choose all of them, and only them.
                </div>
            </div>

            <div v-show="form.kind === 'order'" class="mb-1">
                <label class="form-label small mb-1">Steps, in the correct order</label>
                <div v-for="(step, index) in form.steps" :key="index" class="d-flex align-items-center gap-2 mb-2">
                    <span class="fw-bold text-primary" style="min-width: 1.25rem;">{{ index + 1 }}</span>
                    <DxTextBox v-model:value="form.steps[index]" styling-mode="outlined" class="flex-grow-1" :placeholder="`Step ${index + 1}`"
                        value-change-event="input" />
                    <button class="btn btn-light btn-sm bi bi-arrow-up" title="Move up" :disabled="index === 0" @click="moveStep(index, -1)"></button>
                    <button class="btn btn-light btn-sm bi bi-arrow-down" title="Move down" :disabled="index === form.steps.length - 1" @click="moveStep(index, 1)"></button>
                    <button class="btn btn-light btn-sm bi bi-x-lg text-danger" title="Remove" :disabled="form.steps.length <= 2" @click="form.steps.splice(index, 1)"></button>
                </div>
                <button class="btn btn-outline-secondary btn-sm mb-3" :disabled="form.steps.length >= 12" @click="form.steps.push('')">
                    <i class="bi bi-plus-lg me-1"></i>Add step
                </button>

                <label class="form-label small mb-1 d-block">Steps that do not belong <span class="text-secondary">(optional)</span></label>
                <div v-for="(decoy, index) in form.decoys" :key="index" class="d-flex align-items-center gap-2 mb-2">
                    <DxTextBox v-model:value="form.decoys[index]" styling-mode="outlined" class="flex-grow-1" placeholder="A step that is not part of it"
                        value-change-event="input" />
                    <button class="btn btn-light btn-sm bi bi-x-lg text-danger" title="Remove" @click="form.decoys.splice(index, 1)"></button>
                </div>
                <button class="btn btn-outline-secondary btn-sm" :disabled="form.decoys.length >= 6" @click="form.decoys.push('')">
                    <i class="bi bi-plus-lg me-1"></i>Add a step that does not belong
                </button>
                <div class="form-text">
                    Learners see all of these mixed up. They pick the steps that belong and put them in order, and are right only with exactly
                    the right steps in exactly this order.
                </div>
            </div>

            <div class="my-3">
                <label class="form-label small mb-1">Explanation <span class="text-secondary">(shown when they get it wrong)</span></label>
                <DxTextArea v-model:value="form.explanation" styling-mode="outlined" :height="70" />
            </div>
            <div class="mb-3">
                <DxCheckBox v-model:value="form.active" text="Include this question in the quiz" />
            </div>

            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="open = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="saving" @click="onSave">Save</button>
            </div>
        </DxPopup>
    </div>
</template>

<script setup lang="ts">
/** The author's question bank for one module. Questions and answers are only ever read by authors. */
import { onMounted, reactive, ref } from 'vue';
import { DxCheckBox } from 'devextreme-vue/check-box';
import { DxColumn, DxDataGrid, DxSorting } from 'devextreme-vue/data-grid';
import { DxNumberBox } from 'devextreme-vue/number-box';
import { DxPopup } from 'devextreme-vue/popup';
import { DxRadioGroup } from 'devextreme-vue/radio-group';
import { DxTextArea } from 'devextreme-vue/text-area';
import { DxTextBox } from 'devextreme-vue/text-box';
import DialogTitle from '@/components/common/DialogTitle.vue';
import { confirmDialog } from '@/composables/dialogs';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Module, Question } from '@/types';

type Row = Question & { options: number; correct: number; valid: boolean };
interface OptionForm {
    label: string;
    is_correct: boolean;
}

const KINDS = [
    { value: 'choice', label: 'Pick the right answer or answers' },
    { value: 'order', label: 'Put steps in order' },
];

const props = defineProps<{ module: Module }>();
const emit = defineEmits<{ (e: 'count', value: number): void }>();

const rows = ref<Row[]>([]);
const open = ref(false);
const saving = ref(false);
const editingId = ref<string | null>(null);
// An "order" question keeps its steps (correct, in order) and decoys separately; a "choice" question keeps ticked options.
const form = reactive({ prompt: '', explanation: '', active: true, kind: 'choice', options: [] as OptionForm[], steps: [] as string[], decoys: [] as string[] });

const load = async () => {
    const { data: questions, error } = await supabase.from('questions').select('*').eq('module_id', props.module.id).order('position').order('created_at');
    if (error) {
        notifyTop(error.message, 'error');
        return;
    }
    const ids = (questions ?? []).map((q) => q.id);
    const { data: options } = ids.length ? await supabase.from('question_options').select('question_id, is_correct').in('question_id', ids) : { data: [] };
    rows.value = (questions ?? []).map((q) => {
        const mine = (options ?? []).filter((o) => o.question_id === q.id);
        const correct = mine.filter((o) => o.is_correct).length;
        const valid = q.kind === 'order' ? correct >= 2 : mine.length >= 2 && correct >= 1;
        return { ...q, options: mine.length, correct, valid };
    });
    emit('count', rows.value.length);
};

onMounted(load);

const blank = () =>
    Object.assign(form, {
        prompt: '',
        explanation: '',
        active: true,
        kind: 'choice',
        options: [{ label: '', is_correct: true }, { label: '', is_correct: false }],
        steps: ['', ''],
        decoys: [],
    });

const onNew = () => {
    editingId.value = null;
    blank();
    open.value = true;
};

const moveStep = (index: number, by: number) => {
    const [moved] = form.steps.splice(index, 1);
    if (moved !== undefined) form.steps.splice(index + by, 0, moved);
};

const onEdit = async (row: Row) => {
    const { data, error } = await supabase.from('question_options').select('label, is_correct, position').eq('question_id', row.id).order('position');
    if (error) {
        notifyTop(error.message, 'error');
        return;
    }
    editingId.value = row.id;
    const saved = data ?? [];
    Object.assign(form, {
        prompt: row.prompt,
        explanation: row.explanation,
        active: row.active,
        kind: row.kind === 'order' ? 'order' : 'choice',
        options: row.kind === 'order' ? [{ label: '', is_correct: true }, { label: '', is_correct: false }] : saved.map((o) => ({ label: o.label, is_correct: o.is_correct })),
        steps: row.kind === 'order' ? saved.filter((o) => o.is_correct).map((o) => o.label) : ['', ''],
        decoys: row.kind === 'order' ? saved.filter((o) => !o.is_correct).map((o) => o.label) : [],
    });
    open.value = true;
};

/** What is wrong with the question as typed, or '' when it can be saved. */
const problem = (): string => {
    if (!form.prompt.trim()) return 'Write the question.';
    if (form.kind === 'order') return form.steps.filter((s) => s.trim()).length < 2 ? 'Give at least two steps, in the correct order.' : '';
    const filled = form.options.filter((o) => o.label.trim());
    if (filled.length < 2) return 'Give at least two options.';
    if (!filled.some((o) => o.is_correct)) return 'Tick the correct option.';
    return '';
};

const onSave = async () => {
    const message = problem();
    if (message) {
        notifyTop(message, 'warning');
        return;
    }
    saving.value = true;
    try {
        const fields = { prompt: form.prompt.trim(), explanation: form.explanation.trim(), active: form.active, kind: form.kind };
        let questionId = editingId.value;
        if (questionId) {
            const { error } = await supabase.from('questions').update(fields).eq('id', questionId);
            if (error) throw error;
            const removed = await supabase.from('question_options').delete().eq('question_id', questionId);
            if (removed.error) throw removed.error;
        } else {
            const position = rows.value.reduce((max, r) => Math.max(max, r.position), 0) + 1;
            const { data, error } = await supabase.from('questions').insert({ ...fields, module_id: props.module.id, position }).select('id').single();
            if (error || !data) throw error ?? new Error('The question could not be saved.');
            questionId = data.id;
        }
        // For an order question the steps come first, so each step's position is its place in the right order.
        const filled: OptionForm[] =
            form.kind === 'order'
                ? [
                      ...form.steps.filter((s) => s.trim()).map((label) => ({ label, is_correct: true })),
                      ...form.decoys.filter((s) => s.trim()).map((label) => ({ label, is_correct: false })),
                  ]
                : form.options.filter((o) => o.label.trim());
        const { error } = await supabase
            .from('question_options')
            .insert(filled.map((o, i) => ({ question_id: questionId!, label: o.label.trim(), is_correct: o.is_correct, position: i + 1 })));
        if (error) throw error;
        open.value = false;
        notifyTop('Question saved', 'success');
        await load();
    } catch (e) {
        notifyTop((e as Error).message, 'error');
    } finally {
        saving.value = false;
    }
};

// --- Write with AI ----------------------------------------------------------
const aiOpen = ref(false);
const aiBusy = ref(false);
const aiCount = ref(5);

const onAi = () => {
    aiOpen.value = true;
};

const onAiClose = () => {
    if (!aiBusy.value) aiOpen.value = false;
};

const onAiGenerate = async () => {
    aiBusy.value = true;
    try {
        const { added } = await callApi<{ added: number }>('quiz-generate', { moduleId: props.module.id, count: aiCount.value || 5 });
        aiOpen.value = false;
        notifyTop(`${added} draft question${added === 1 ? '' : 's'} added. Read them, then tick "In quiz".`, 'success', 5000);
        await load();
    } catch (e) {
        notifyTop((e as Error).message, 'error', 6000);
    } finally {
        aiBusy.value = false;
    }
};

const onDelete = async (row: Row) => {
    const yes = await confirmDialog(`Delete this question?\n\n${row.prompt}`, 'Delete question');
    if (!yes) return;
    const { error } = await supabase.from('questions').delete().eq('id', row.id);
    if (error) {
        notifyTop(error.message, 'error');
        return;
    }
    await load();
};
</script>
