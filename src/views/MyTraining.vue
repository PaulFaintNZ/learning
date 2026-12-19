<template>
    <AppShell title="My training" :active="loading" :error="error" @load="onGetData">
        <div class="learner container py-4">
            <div class="mb-4">
                <h3 class="mb-1">Hi {{ firstName }}</h3>
                <p class="text-secondary mb-0">{{ summaryLine }}</p>
            </div>

            <div v-if="clearance" class="alert d-flex align-items-start gap-2" :class="clearance.cleared ? 'alert-success' : 'alert-info'">
                <i class="bi fs-5" :class="clearance.cleared ? 'bi-patch-check-fill' : 'bi-shield-exclamation'"></i>
                <div>
                    <div class="fw-semibold">{{ clearance.cleared ? 'You are cleared to work unsupervised' : 'Not yet cleared to work unsupervised' }}</div>
                    <div v-if="!clearance.cleared" class="small">
                        {{ clearance.remaining }} required {{ clearance.remaining === 1 ? 'module' : 'modules' }} to go: {{ clearance.names }}.
                    </div>
                </div>
            </div>

            <div v-if="!loading && !cards.length" class="card">
                <div class="card-body text-center py-5">
                    <i class="bi bi-mortarboard fs-1 text-primary"></i>
                    <div class="fs-5 fw-semibold mt-2">No training has been published yet</div>
                    <p class="text-secondary mb-0">It will appear here as soon as it is.</p>
                </div>
            </div>

            <template v-for="section in sections" :key="section.title">
                <h5 v-if="section.cards.length" class="mt-4 mb-3">{{ section.title }}</h5>
                <div class="row g-3">
                    <div v-for="card in section.cards" :key="card.id" class="col-12 col-md-6 col-xl-4">
                        <RouterLink :to="{ name: 'learn', params: { id: card.id } }" class="text-decoration-none text-body">
                            <div class="card module-card h-100">
                                <div class="card-body d-flex gap-3">
                                    <div class="progress-ring flex-shrink-0" :class="{ done: card.percent === 100 }" :style="{ '--value': card.percent }">
                                        <span><i v-if="card.percent === 100" class="bi bi-check-lg text-success fs-5"></i><template v-else>{{ card.percent }}%</template></span>
                                    </div>
                                    <div style="min-width: 0;">
                                        <div class="fw-semibold fs-6">{{ card.title }}</div>
                                        <div v-if="card.summary" class="small text-secondary">{{ card.summary }}</div>
                                        <div class="small text-secondary mt-2">
                                            <i class="bi bi-list-check me-1"></i>{{ card.done }} of {{ card.total }} {{ card.total === 1 ? 'lesson' : 'lessons' }}
                                            <span v-if="card.minutes" class="ms-2"><i class="bi bi-clock me-1"></i>{{ card.minutes }}</span>
                                        </div>
                                        <span v-if="card.status === 'competent'" class="badge text-secondary bg-success-subtle mt-2 me-1">Signed off</span>
                                        <span v-else-if="card.status === 'quiz_passed'" class="badge text-secondary bg-warning-subtle mt-2 me-1">Waiting for sign-off</span>
                                        <span v-else-if="card.percent === 100" class="badge text-secondary bg-success-subtle mt-2 me-1">Lessons done</span>
                                        <span v-else-if="card.done" class="badge text-secondary bg-warning-subtle mt-2 me-1">In progress</span>
                                        <span v-if="card.due && !card.status && card.percent < 100" class="badge text-secondary mt-2"
                                            :class="card.overdue ? 'bg-danger-subtle' : 'bg-secondary-subtle'">
                                            {{ card.overdue ? 'Overdue, was due' : 'Due' }} {{ card.due }}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </RouterLink>
                    </div>
                </div>
            </template>
        </div>
    </AppShell>
</template>

<script setup lang="ts">
/**
 * What a member of staff sees first: the training assigned to them (by their job role's path or by a manager),
 * then the other published modules, and how far through each they are.
 */
import { computed, ref } from 'vue';
import { DateTime } from 'luxon';
import { RouterLink } from 'vue-router';
import AppShell from '@/components/common/AppShell.vue';
import { durationLabel } from '@/lib/content';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { ErrorDetail } from '@/types';

interface Card {
    id: string;
    title: string;
    summary: string;
    total: number;
    done: number;
    percent: number;
    minutes: string;
    assigned: boolean;
    due: string | null;
    overdue: boolean;
    required: boolean;
    status: 'competent' | 'quiz_passed' | null;
}

const auth = useAuthStore();
const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const cards = ref<Card[]>([]);

const sections = computed(() => {
    const assigned = cards.value.filter((c) => c.assigned);
    const others = cards.value.filter((c) => !c.assigned);
    return [
        { title: 'Assigned to you', cards: assigned },
        { title: assigned.length ? 'Also available' : 'Available training', cards: others },
    ];
});

const firstName = computed(() => auth.profile?.full_name.split(/\s+/)[0] || 'there');

/** Cleared to work unsupervised: every required module they have been given is signed off (and in date). */
const clearance = computed(() => {
    const required = cards.value.filter((c) => c.assigned && c.required);
    if (!required.length) return null;
    const outstanding = required.filter((c) => c.status !== 'competent');
    return { cleared: !outstanding.length, remaining: outstanding.length, names: outstanding.map((c) => c.title).join(', ') };
});
const summaryLine = computed(() => {
    const assigned = cards.value.filter((c) => c.assigned);
    if (!assigned.length) return cards.value.length ? 'Nothing has been assigned to you yet. You can look through what is available below.' : 'Your training will be listed here.';
    const open = assigned.filter((c) => !c.status).length;
    return open ? `You have ${open} ${open === 1 ? 'module' : 'modules'} to work through.` : 'You have worked through everything assigned to you. Nice work.';
});

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const me = auth.profile?.id ?? '';
    const [modules, lessons, progress, assignments, competencies] = await Promise.all([
        supabase.from('modules').select('id, title, summary, required_before_unsupervised').eq('status', 'published').order('title'),
        supabase.from('lessons').select('id, module_id, duration_seconds'),
        supabase.from('lesson_progress').select('lesson_id, completed_at').eq('profile_id', me),
        supabase.from('assignments').select('module_id, due_date').eq('profile_id', me),
        supabase.from('competencies').select('module_id, status, expires_at').eq('profile_id', me),
    ]);
    loading.value = false;
    const failed = modules.error ?? lessons.error ?? progress.error ?? assignments.error ?? competencies.error;
    if (failed) {
        error.value = { title: 'Your training could not be loaded', detail: failed.message, transient: true };
        return;
    }
    const completed = new Set((progress.data ?? []).filter((p) => p.completed_at).map((p) => p.lesson_id));
    const assigned = new Map((assignments.data ?? []).map((a) => [a.module_id, a.due_date]));
    const today = DateTime.now().toISODate();
    // Competent counts only while in date; a module with a refresher stops counting when it expires.
    const standing = new Map<string, 'competent' | 'quiz_passed'>();
    for (const c of competencies.data ?? []) {
        if (c.status === 'quiz_passed') standing.set(c.module_id, 'quiz_passed');
        else if (c.status === 'competent' && (!c.expires_at || !today || c.expires_at >= today)) standing.set(c.module_id, 'competent');
    }
    cards.value = (modules.data ?? []).map((m) => {
        const mine = (lessons.data ?? []).filter((l) => l.module_id === m.id);
        const done = mine.filter((l) => completed.has(l.id)).length;
        const due = assigned.get(m.id) ?? null;
        return {
            id: m.id,
            title: m.title,
            summary: m.summary,
            total: mine.length,
            done,
            percent: mine.length ? Math.round((done / mine.length) * 100) : 0,
            minutes: durationLabel(mine.reduce((sum, l) => sum + (l.duration_seconds ?? 0), 0)),
            assigned: assigned.has(m.id),
            due: due ? (DateTime.fromISO(due).toFormat('dd/MM/yyyy')) : null,
            overdue: !!due && !!today && due < today,
            required: m.required_before_unsupervised,
            status: standing.get(m.id) ?? null,
        };
    });
};
</script>
