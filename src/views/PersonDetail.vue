<template>
    <AppShell :title="person?.name ?? 'Person'" :active="loading" :error="error" @load="onGetData">
        <div v-if="person" class="container-fluid p-3">
            <RouterLink :to="{ name: 'team' }" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>Team</RouterLink>
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div>
                    <SidebarPageHeader :heading="person.name" :description="person.email" />
                    <div class="small text-secondary mt-1 d-flex flex-wrap gap-3">
                        <span v-if="person.branch"><i class="bi bi-building me-1"></i>{{ person.branch }}</span>
                        <span v-if="person.manager"><i class="bi bi-person-up me-1"></i>Manager: {{ person.manager }}</span>
                        <span v-if="person.jobRoles"><i class="bi bi-person-badge me-1"></i>{{ person.jobRoles }}</span>
                    </div>
                </div>
                <div v-if="person.cleared !== null" class="alert mb-0 py-2 d-flex align-items-center gap-2" :class="person.cleared ? 'alert-success' : 'alert-info'">
                    <i class="bi fs-5" :class="person.cleared ? 'bi-patch-check-fill' : 'bi-shield-exclamation'"></i>
                    <span class="fw-semibold">{{ person.cleared ? 'Cleared to work unsupervised' : 'Not yet cleared to work unsupervised' }}</span>
                </div>
            </div>

            <div class="row g-3 mt-1">
                <div class="col-12">
                    <div class="bg-white border rounded p-3">
                        <div class="fw-semibold mb-2"><i class="bi bi-list-check me-2 text-primary"></i>Assigned training</div>
                        <DxDataGrid :data-source="assignments" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                            :column-auto-width="true" no-data-text="Nothing has been assigned to them yet.">
                            <DxHeaderFilter :visible="true" />
                            <DxColumn data-field="module_title" caption="Module" sort-order="asc" />
                            <DxColumn data-field="state" caption="Status" :width="170" cell-template="state" />
                            <DxColumn data-field="lessons" caption="Lessons" :width="100" alignment="center" />
                            <DxColumn data-field="due_date" caption="Due" data-type="date" format="dd/MM/yyyy" :width="110" />
                            <DxColumn data-field="achieved_at" caption="Competent since" data-type="date" format="dd/MM/yyyy" :width="140" />
                            <DxColumn data-field="expires_at" caption="Refresher due" data-type="date" format="dd/MM/yyyy" :width="130" />
                            <DxColumn data-field="required" caption="Required" data-type="boolean" :width="90" />
                            <template #state="{ data }">
                                <span class="badge text-secondary" :class="STATE_INFO[data.data.state as TrainingState].badge">{{ STATE_INFO[data.data.state as TrainingState].label }}</span>
                            </template>
                        </DxDataGrid>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-patch-question me-2 text-primary"></i>Quiz attempts</div>
                        <DxDataGrid :data-source="attempts" key-expr="id" :show-borders="true" :column-auto-width="true" no-data-text="No quiz attempts yet.">
                            <DxPaging :page-size="10" />
                            <DxColumn data-field="created_at" caption="When" data-type="date" format="dd/MM/yyyy" :width="110" sort-order="desc" />
                            <DxColumn data-field="module" caption="Module" />
                            <DxColumn data-field="score" caption="Score" :width="80" alignment="center" />
                            <DxColumn data-field="passed" caption="Result" :width="100" cell-template="passed" />
                            <template #passed="{ data }">
                                <span class="badge text-secondary" :class="data.data.passed ? 'bg-success-subtle' : 'bg-warning-subtle'">{{ data.data.passed ? 'Passed' : 'Not passed' }}</span>
                            </template>
                        </DxDataGrid>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-patch-check me-2 text-primary"></i>Sign-offs</div>
                        <DxDataGrid :data-source="signoffs" key-expr="id" :show-borders="true" :column-auto-width="true" no-data-text="No sign-offs yet.">
                            <DxPaging :page-size="10" />
                            <DxColumn data-field="signed_at" caption="When" data-type="date" format="dd/MM/yyyy" :width="110" sort-order="desc" />
                            <DxColumn data-field="module" caption="Module" />
                            <DxColumn data-field="by" caption="Signed off by" :width="170" />
                            <DxColumn data-field="notes" caption="Notes" />
                        </DxDataGrid>
                    </div>
                </div>
            </div>
        </div>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { DxColumn, DxDataGrid, DxHeaderFilter, DxPaging } from 'devextreme-vue/data-grid';
import AppShell from '@/components/common/AppShell.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { loadTeam, STATE_INFO, type PersonRow, type StatusRow, type TrainingState } from '@/lib/training';
import { supabase } from '@/lib/supabase';
import type { ErrorDetail } from '@/types';

const props = defineProps<{ id: string }>();

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const person = ref<PersonRow | null>(null);
const rows = ref<StatusRow[]>([]);
const attempts = ref<{ id: string; created_at: string; module: string; score: number; passed: boolean }[]>([]);
const signoffs = ref<{ id: string; signed_at: string; module: string; by: string; notes: string }[]>([]);

const assignments = computed(() =>
    rows.value.map((r) => ({ ...r, lessons: `${r.lessons_done} of ${r.lessons_total}` })),
);

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    try {
        const team = await loadTeam();
        person.value = team.people.find((p) => p.id === props.id) ?? null;
        if (!person.value) {
            error.value = { title: 'Person not found', detail: 'They may be inactive, or you may not be able to see them.', url: '/team' };
            return;
        }
        rows.value = team.rows.filter((r) => r.profile_id === props.id);
        const titles = new Map(team.modules.map((m) => [m.id, m.title]));
        const names = new Map(team.people.map((p) => [p.id, p.name]));

        const [quiz, signed] = await Promise.all([
            supabase.from('quiz_attempts').select('id, module_id, score, passed, created_at').eq('profile_id', props.id).order('created_at', { ascending: false }).limit(100),
            supabase.from('signoffs').select('id, module_id, signed_by, signed_at, notes').eq('profile_id', props.id).order('signed_at', { ascending: false }).limit(100),
        ]);
        const failed = quiz.error ?? signed.error;
        if (failed) throw new Error(failed.message);
        attempts.value = (quiz.data ?? []).map((a) => ({ id: a.id, created_at: a.created_at, module: titles.get(a.module_id) ?? '', score: a.score, passed: a.passed }));
        signoffs.value = (signed.data ?? []).map((s) => ({
            id: s.id,
            signed_at: s.signed_at,
            module: titles.get(s.module_id) ?? '',
            by: (s.signed_by && names.get(s.signed_by)) || '',
            notes: s.notes,
        }));
    } catch (e) {
        error.value = { title: 'This person could not be loaded', detail: (e as Error).message, transient: true };
    } finally {
        loading.value = false;
    }
};
</script>
