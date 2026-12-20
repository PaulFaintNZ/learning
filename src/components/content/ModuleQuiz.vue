<template>
    <div>
        <div class="small text-secondary">Last step</div>
        <h4 class="mb-3">Quiz</h4>

        <!-- Where the person stands -->
        <div v-if="status === 'competent'" class="alert alert-success d-flex gap-2 align-items-start">
            <i class="bi bi-patch-check-fill fs-5"></i>
            <div>You are signed off as competent in this module<span v-if="expires">, until {{ expires }}</span>.</div>
        </div>
        <div v-else-if="status === 'quiz_passed'" class="alert alert-info d-flex gap-2 align-items-start">
            <i class="bi bi-hourglass-split fs-5"></i>
            <div>You have passed the quiz. {{ who }} still needs to watch you do this and sign you off.</div>
        </div>

        <template v-if="preview">
            <p class="small text-secondary">
                Preview: the questions with the right answers marked. Learners get them in a random order and never see which is right.
                Nothing is recorded. Questions not ticked "In quiz" are left out.
            </p>
            <div v-if="!bank.length" class="text-secondary">No questions yet. Add them on the module's Quiz tab.</div>
            <div v-for="(question, index) in bank" :key="question.id" class="mb-4">
                <div class="fw-semibold mb-1">
                    {{ index + 1 }}. {{ question.prompt }}
                    <span v-if="question.kind === 'order'" class="badge text-secondary bg-info-subtle ms-1">Put in order</span>
                    <span v-if="!question.active" class="badge text-secondary bg-warning-subtle ms-1">Not in quiz</span>
                </div>
                <div v-for="option in question.options" :key="option.id" class="d-flex align-items-start gap-2">
                    <span v-if="question.kind === 'order' && option.step" class="fw-bold text-success" style="min-width: 1rem;">{{ option.step }}</span>
                    <i v-else class="bi mt-1" :class="option.is_correct ? 'bi-check-circle-fill text-success' : 'bi-circle text-secondary'"></i>
                    <span>{{ option.label }}</span>
                    <span v-if="question.kind === 'order' && !option.is_correct" class="small text-secondary">(not a step)</span>
                </div>
                <div v-if="question.explanation" class="small text-secondary mt-1">{{ question.explanation }}</div>
            </div>
        </template>
        <div v-else-if="!allDone" class="text-secondary">Finish all the lessons to unlock the quiz.</div>

        <!-- Before starting -->
        <template v-else-if="phase === 'intro'">
            <p v-if="status !== 'competent' && status !== 'quiz_passed'" class="text-secondary">
                A few questions to check you have understood. You can take it as many times as you need.
            </p>
            <button class="btn btn-primary" :disabled="busy" @click="onStart">
                <span v-if="busy" class="spinner-border spinner-border-sm me-2"></span>
                {{ status === 'competent' || status === 'quiz_passed' ? 'Take the quiz again' : 'Start the quiz' }}
            </button>
            <NextModules v-if="status === 'competent' || status === 'quiz_passed'" :module-id="moduleId" />
        </template>

        <!-- A module with nothing to ask -->
        <template v-else-if="phase === 'noquiz'">
            <p class="text-secondary">There is no quiz for this module. Finish it to record that you have been through it.</p>
            <button class="btn btn-success" :disabled="busy" @click="onSubmit">
                <i class="bi bi-check2-all me-1"></i>Finish this module
            </button>
        </template>

        <!-- Answering -->
        <template v-else-if="phase === 'taking'">
            <p class="small text-secondary">You need {{ passMark }}% to pass.</p>
            <div v-for="(question, index) in questions" :key="question.id" class="mb-4">
                <div class="fw-semibold mb-1">{{ index + 1 }}. {{ question.prompt }}</div>
                <template v-if="question.kind === 'order'">
                    <div class="small text-secondary mb-1">Tap the steps that belong, in the right order. Leave out any that do not belong.</div>
                    <ol v-if="chosenSteps(question).length" class="list-unstyled mb-2">
                        <li v-for="(step, stepIndex) in chosenSteps(question)" :key="step.id"
                            class="d-flex align-items-center gap-2 border rounded bg-primary-subtle px-2 py-1 mb-1">
                            <span class="fw-bold text-primary">{{ stepIndex + 1 }}</span>
                            <span class="flex-grow-1">{{ step.label }}</span>
                            <button class="btn btn-light btn-sm bi bi-arrow-up" title="Move up" :disabled="stepIndex === 0"
                                @click="moveStep(question, stepIndex, -1)"></button>
                            <button class="btn btn-light btn-sm bi bi-arrow-down" title="Move down" :disabled="stepIndex === chosenSteps(question).length - 1"
                                @click="moveStep(question, stepIndex, 1)"></button>
                            <button class="btn btn-light btn-sm bi bi-x-lg" title="Take out" @click="removeStep(question, step.id)"></button>
                        </li>
                    </ol>
                    <div class="d-flex flex-wrap gap-2">
                        <button v-for="option in remainingSteps(question)" :key="option.id" class="btn btn-outline-secondary btn-sm text-start"
                            @click="addStep(question, option.id)">
                            <i class="bi bi-plus-lg me-1"></i>{{ option.label }}
                        </button>
                    </div>
                </template>
                <template v-else>
                    <div v-if="question.multiple" class="small text-secondary mb-1">Choose all that apply.</div>
                    <div v-for="option in question.options" :key="option.id" class="form-check">
                        <input :id="`${question.id}-${option.id}`" class="form-check-input" :type="question.multiple ? 'checkbox' : 'radio'"
                            :name="question.id" :checked="isPicked(question.id, option.id)" @change="pick(question, option.id)" />
                        <label class="form-check-label" :for="`${question.id}-${option.id}`">{{ option.label }}</label>
                    </div>
                </template>
            </div>
            <div class="d-flex justify-content-end border-top pt-3">
                <button class="btn btn-primary" :disabled="busy || !everyAnswered" @click="onSubmit">
                    <span v-if="busy" class="spinner-border spinner-border-sm me-2"></span>Submit answers
                </button>
            </div>
        </template>

        <!-- Result -->
        <template v-else-if="phase === 'result' && result">
            <div class="alert d-flex gap-2 align-items-start" :class="result.passed ? 'alert-success' : 'alert-warning'">
                <i class="bi fs-5" :class="result.passed ? 'bi-check-circle-fill' : 'bi-exclamation-circle-fill'"></i>
                <div>
                    <div class="fw-semibold">{{ result.passed ? 'Passed' : 'Not quite' }}: you scored {{ result.score }}%</div>
                    <div v-if="result.passed && result.status === 'quiz_passed'">{{ who }} now needs to watch you do this and sign you off.</div>
                    <div v-else-if="result.passed">You are now competent in this module.</div>
                    <div v-else>You need {{ result.passMark }}% to pass. Have a look at what to check, then try again.</div>
                </div>
            </div>
            <template v-if="!result.passed">
                <div v-for="item in missed" :key="item.id" class="mb-3">
                    <div class="fw-semibold">{{ item.prompt }}</div>
                    <div class="small text-secondary">{{ item.explanation || 'That one was not right.' }}</div>
                </div>
            </template>
            <NextModules v-if="result.passed" :module-id="moduleId" />
            <div class="d-flex gap-2 border-top pt-3 mt-3">
                <button v-if="!result.passed" class="btn btn-primary" :disabled="busy" @click="onStart">Try again</button>
                <RouterLink class="btn" :class="result.passed ? 'btn-success' : 'btn-outline-secondary'" :to="{ name: 'home' }">Back to my training</RouterLink>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
/**
 * The quiz at the end of a module. The questions come from the server without their answers, and the
 * server marks the attempt; this component only shows them and sends back what was chosen.
 */
import { computed, onMounted, ref } from 'vue';
import { DateTime } from 'luxon';
import { RouterLink } from 'vue-router';
import NextModules from '@/components/content/NextModules.vue';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { CompetencyStatus } from '@/types';

interface QuizQuestion {
    id: string;
    prompt: string;
    kind: 'choice' | 'order';
    multiple: boolean;
    options: { id: string; label: string }[];
}
interface StartReply {
    noQuiz?: boolean;
    token?: string;
    passMark?: number;
    questions?: QuizQuestion[];
}
interface Result {
    passed: boolean;
    score: number;
    passMark: number;
    status: CompetencyStatus;
    results: { id: string; correct: boolean; explanation: string }[];
}

const props = defineProps<{
    moduleId: string;
    allDone: boolean;
    preview: boolean;
    status: CompetencyStatus | null;
    expiresAt: string | null;
    signoffBy: string;
}>();
const emit = defineEmits<{ (e: 'finished'): void }>();

const phase = ref<'intro' | 'noquiz' | 'taking' | 'result'>('intro');
const busy = ref(false);
const token = ref('');
const passMark = ref(100);
const questions = ref<QuizQuestion[]>([]);
const answers = ref<Record<string, string[]>>({});
const result = ref<Result | null>(null);

interface BankQuestion {
    id: string;
    prompt: string;
    explanation: string;
    active: boolean;
    kind: string;
    options: { id: string; label: string; is_correct: boolean; step: number | null }[];
}
const bank = ref<BankQuestion[]>([]);

/** A draft's preview shows the question bank to the author (who may read it); learners never reach this. */
onMounted(async () => {
    if (!props.preview) return;
    const { data: questions, error } = await supabase.from('questions').select('id, prompt, explanation, active, kind').eq('module_id', props.moduleId).order('position').order('created_at');
    if (error) {
        notifyTop(error.message, 'error');
        return;
    }
    const ids = (questions ?? []).map((q) => q.id);
    const { data: options } = ids.length
        ? await supabase.from('question_options').select('id, question_id, label, is_correct, position').in('question_id', ids).order('position')
        : { data: [] };
    bank.value = (questions ?? []).map((q) => {
        let step = 0;
        // Options come in position order, so the correct ones are the steps in their right order.
        const mine = (options ?? []).filter((o) => o.question_id === q.id).map((o) => ({ id: o.id, label: o.label, is_correct: o.is_correct, step: o.is_correct ? ++step : null }));
        return { ...q, options: mine };
    });
});

const expires = computed(() => (props.expiresAt ? DateTime.fromISO(props.expiresAt).toFormat('dd/MM/yyyy') : ''));
const who = computed(() => (props.signoffBy === 'trainer' ? 'A trainer' : props.signoffBy === 'either' ? 'Your manager or a trainer' : 'Your manager'));
const everyAnswered = computed(() => questions.value.every((q) => (answers.value[q.id] ?? []).length > 0));
const missed = computed(() =>
    (result.value?.results ?? [])
        .filter((r) => !r.correct)
        .map((r) => ({ ...r, prompt: questions.value.find((q) => q.id === r.id)?.prompt ?? '' })),
);

const isPicked = (questionId: string, optionId: string) => (answers.value[questionId] ?? []).includes(optionId);

/** For an "order" question the answer is the steps picked, in the order they are listed. */
const chosenSteps = (question: QuizQuestion) =>
    (answers.value[question.id] ?? []).flatMap((id) => question.options.find((o) => o.id === id) ?? []);
const remainingSteps = (question: QuizQuestion) => question.options.filter((o) => !isPicked(question.id, o.id));
const setSteps = (question: QuizQuestion, ids: string[]) => (answers.value = { ...answers.value, [question.id]: ids });
const addStep = (question: QuizQuestion, optionId: string) => setSteps(question, [...(answers.value[question.id] ?? []), optionId]);
const removeStep = (question: QuizQuestion, optionId: string) => setSteps(question, (answers.value[question.id] ?? []).filter((id) => id !== optionId));
const moveStep = (question: QuizQuestion, index: number, by: number) => {
    const ids = [...(answers.value[question.id] ?? [])];
    const [moved] = ids.splice(index, 1);
    if (moved) ids.splice(index + by, 0, moved);
    setSteps(question, ids);
};

const pick = (question: QuizQuestion, optionId: string) => {
    const current = answers.value[question.id] ?? [];
    answers.value = {
        ...answers.value,
        [question.id]: question.multiple ? (current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]) : [optionId],
    };
};

const onStart = async () => {
    busy.value = true;
    try {
        const reply = await callApi<StartReply>('quiz-start', { moduleId: props.moduleId });
        if (reply.noQuiz) {
            phase.value = 'noquiz';
            return;
        }
        token.value = reply.token ?? '';
        passMark.value = reply.passMark ?? 100;
        questions.value = reply.questions ?? [];
        answers.value = {};
        result.value = null;
        phase.value = 'taking';
    } catch (e) {
        notifyTop((e as Error).message, 'error');
    } finally {
        busy.value = false;
    }
};

const onSubmit = async () => {
    busy.value = true;
    try {
        result.value = await callApi<Result>('quiz-submit', {
            moduleId: props.moduleId,
            ...(phase.value === 'noquiz' ? {} : { token: token.value, answers: answers.value }),
        });
        phase.value = 'result';
        window.scrollTo({ top: 0 });
        emit('finished');
    } catch (e) {
        notifyTop((e as Error).message, 'error');
    } finally {
        busy.value = false;
    }
};
</script>
