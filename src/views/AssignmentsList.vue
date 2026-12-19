<template>
    <AppShell title="Assignments" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <SidebarPageHeader heading="Assignments" description="The training given to the people you manage: by their job role's path, or by hand." />
                <button class="btn btn-primary btn-sm text-nowrap" @click="assignOpen = true">
                    <i class="bi bi-plus-lg me-1"></i>Assign training
                </button>
            </div>

            <DxDataGrid :data-source="rows" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                :column-auto-width="true" :hover-state-enabled="true" :state-storing="gridState"
                no-data-text="Nothing is assigned yet. Modules appear here when someone is given a job role that has a path, or when you use Assign training.">
                <DxSearchPanel :visible="true" :width="260" />
                <DxHeaderFilter :visible="true" />
                <DxColumnChooser :enabled="true" mode="select" />
                <DxPaging :page-size="25" />
                <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                <DxColumn data-field="person" caption="Person" sort-order="asc" :sort-index="0" />
                <DxColumn data-field="module" caption="Module" :sort-index="1" sort-order="asc" />
                <DxColumn data-field="source" caption="Given by" :width="200" />
                <DxColumn data-field="assigned_at" caption="Assigned" data-type="date" format="dd/MM/yyyy" :width="110" />
                <DxColumn data-field="due_date" caption="Due" data-type="date" format="dd/MM/yyyy" :width="110" />
                <DxColumn data-field="percent" caption="Lessons done" :width="120" alignment="center" data-type="number" cell-template="percent" />
                <DxColumn data-field="state" caption="Status" :width="120" cell-template="state" />
                <DxColumn caption="" :width="60" alignment="right" cell-template="actions" :allow-exporting="false" />
                <template #percent="{ data }">{{ data.data.percent }}%</template>
                <template #state="{ data }">
                    <span class="badge text-secondary" :class="STATE_BADGE[data.data.state as State]">{{ data.data.state }}</span>
                </template>
                <template #actions="{ data }">
                    <button v-if="auth.isManager" class="btn btn-light btn-sm bi bi-x-lg text-danger" title="Remove this assignment" @click="onRemove(data.data)"></button>
                </template>
            </DxDataGrid>
        </div>

        <DxPopup v-model:visible="assignOpen" :width="520" height="auto" :show-title="true" :show-close-button="false"
            @shown="resetAssign">
            <template #title>
                <DialogTitle icon="bi-person-check" title="Assign training" @close="assignOpen = false" />
            </template>
            <div class="mb-3">
                <label class="form-label small mb-1">Module</label>
                <DxSelectBox :items="published" value-expr="id" display-expr="title" v-model:value="assign.module_id"
                    styling-mode="outlined" placeholder="Choose a module" :search-enabled="true" />
            </div>
            <div class="mb-3">
                <label class="form-label small mb-1">People</label>
                <DxTagBox :items="peopleChoices" value-expr="id" display-expr="name" v-model:value="assign.people" styling-mode="outlined"
                    placeholder="Choose people" :search-enabled="true" :show-selection-controls="true" :multiline="true" />
                <div class="form-text">People who already have this module, or have completed it, are greyed out and can't be chosen.</div>
            </div>
            <div class="mb-3">
                <label class="form-label small mb-1">Due date <span class="text-secondary">(optional)</span></label>
                <DxDateBox v-model:value="assign.due_date" type="date" display-format="dd/MM/yyyy"
                    date-serialization-format="yyyy-MM-dd" :show-clear-button="true" styling-mode="outlined" />
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="assignOpen = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="assigning || !assign.people.length || !assign.module_id" @click="onAssign">Assign</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { DateTime } from 'luxon';
import { DxColumn, DxColumnChooser, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import { DxDateBox } from 'devextreme-vue/date-box';
import { DxPopup } from 'devextreme-vue/popup';
import { DxSelectBox } from 'devextreme-vue/select-box';
import { DxTagBox } from 'devextreme-vue/tag-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { confirmDialog } from '@/composables/dialogs';
import { useDxGridState } from '@/composables/gridState';
import { notifyTop } from '@/composables/notifyTop';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { ErrorDetail } from '@/types';

type State = 'Not started' | 'In progress' | 'Lessons done' | 'Overdue';
interface Row {
    id: string;
    person: string;
    module: string;
    source: string;
    assigned_at: string;
    due_date: string | null;
    percent: number;
    state: State;
}

const STATE_BADGE: Record<State, string> = {
    'Not started': 'bg-warning-subtle',
    'In progress': 'bg-warning-subtle',
    'Lessons done': 'bg-success-subtle',
    Overdue: 'bg-danger-subtle',
};

const auth = useAuthStore();
const gridState = useDxGridState('Assignments:1');

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const rows = ref<Row[]>([]);
const people = ref<{ id: string; name: string }[]>([]);
const published = ref<{ id: string; title: string }[]>([]);
/** Who can't be given which module, keyed "person:module": they already have it, or have already completed it. */
const unavailable = ref(new Map<string, 'assigned' | 'completed'>());

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [assignments, profiles, modules, paths, lessons, progress, competencies] = await Promise.all([
        supabase.from('assignments').select('*'),
        supabase.from('profiles').select('id, full_name, email, active'),
        supabase.from('modules').select('id, title, status'),
        supabase.from('paths').select('id, name'),
        supabase.from('lessons').select('id, module_id'),
        supabase.from('lesson_progress').select('profile_id, lesson_id, completed_at'),
        supabase.from('competencies').select('profile_id, module_id, status'),
    ]);
    loading.value = false;
    const failed = assignments.error ?? profiles.error ?? modules.error ?? paths.error ?? lessons.error ?? progress.error ?? competencies.error;
    if (failed) {
        error.value = { title: 'Assignments could not be loaded', detail: failed.message, transient: true };
        return;
    }

    const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name || p.email]));
    const titles = new Map((modules.data ?? []).map((m) => [m.id, m.title]));
    const pathNames = new Map((paths.data ?? []).map((p) => [p.id, p.name]));
    const lessonsOf = new Map<string, string[]>();
    for (const l of lessons.data ?? []) lessonsOf.set(l.module_id, [...(lessonsOf.get(l.module_id) ?? []), l.id]);
    const done = new Set((progress.data ?? []).filter((p) => p.completed_at).map((p) => `${p.profile_id}:${p.lesson_id}`));
    const today = DateTime.now().toISODate();

    rows.value = (assignments.data ?? []).map((a) => {
        const ids = lessonsOf.get(a.module_id) ?? [];
        const finished = ids.filter((id) => done.has(`${a.profile_id}:${id}`)).length;
        const percent = ids.length ? Math.round((finished / ids.length) * 100) : 0;
        const state: State = percent === 100 ? 'Lessons done' : a.due_date && today && a.due_date < today ? 'Overdue' : finished ? 'In progress' : 'Not started';
        return {
            id: a.id,
            person: names.get(a.profile_id) ?? '',
            module: titles.get(a.module_id) ?? '',
            source: a.path_id ? `Path: ${pathNames.get(a.path_id) ?? ''}` : a.assigned_by ? `By ${names.get(a.assigned_by) ?? 'a manager'}` : 'By hand',
            assigned_at: a.assigned_at,
            due_date: a.due_date,
            percent,
            state,
        };
    });
    const blocked = new Map<string, 'assigned' | 'completed'>();
    for (const a of assignments.data ?? []) {
        const ids = lessonsOf.get(a.module_id) ?? [];
        const finished = ids.length > 0 && ids.every((id) => done.has(`${a.profile_id}:${id}`));
        blocked.set(`${a.profile_id}:${a.module_id}`, finished ? 'completed' : 'assigned');
    }
    // Passing the quiz or being signed off counts as completed even when the module was never assigned.
    for (const c of competencies.data ?? []) {
        if (c.status === 'competent' || c.status === 'quiz_passed') blocked.set(`${c.profile_id}:${c.module_id}`, 'completed');
    }
    unavailable.value = blocked;

    people.value = (profiles.data ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name || p.email })).sort((a, b) => a.name.localeCompare(b.name));
    published.value = (modules.data ?? []).filter((m) => m.status === 'published').map((m) => ({ id: m.id, title: m.title })).sort((a, b) => a.title.localeCompare(b.title));
};

// --- Assign training --------------------------------------------------------
const assignOpen = ref(false);
const assigning = ref(false);
const assign = reactive({ people: [] as string[], module_id: null as string | null, due_date: null as string | null });
const resetAssign = () => Object.assign(assign, { people: [], module_id: null, due_date: null });

// Once a module is chosen, anyone who already has it or has completed it is greyed out in the list.
const peopleChoices = computed(() =>
    people.value.map((p) => {
        const why = assign.module_id ? unavailable.value.get(`${p.id}:${assign.module_id}`) : undefined;
        return { id: p.id, name: why ? `${p.name} (${why === 'completed' ? 'already completed' : 'already assigned'})` : p.name, disabled: !!why };
    }),
);
// Choosing a different module drops anyone already picked who can't be given it.
watch(
    () => assign.module_id,
    (moduleId) => {
        assign.people = assign.people.filter((id) => !unavailable.value.has(`${id}:${moduleId}`));
    },
);

const onAssign = async () => {
    // The list already greys these out; this is the same check at the moment of saving.
    const eligible = assign.people.filter((id) => !unavailable.value.has(`${id}:${assign.module_id}`));
    if (!assign.module_id || !eligible.length || assigning.value) return;
    assigning.value = true;
    const me = auth.profile?.id ?? null;
    const { data, error: failed } = await supabase
        .from('assignments')
        .upsert(
            eligible.map((profile_id) => ({ profile_id, module_id: assign.module_id!, assigned_by: me, due_date: assign.due_date })),
            { onConflict: 'profile_id,module_id', ignoreDuplicates: true },
        )
        .select('id');
    assigning.value = false;
    if (failed) {
        notifyTop(/row-level security/i.test(failed.message) ? 'You can only assign training to the people you manage.' : failed.message, 'error');
        return;
    }
    const added = data?.length ?? 0;
    assignOpen.value = false;
    notifyTop(`Assigned to ${added} ${added === 1 ? 'person' : 'people'}.`, 'success');
    await onGetData();
};

const onRemove = async (row: Row) => {
    const yes = await confirmDialog(`Remove "${row.module}" from ${row.person}?\n\nTheir lesson progress is kept.`, 'Remove assignment');
    if (!yes) return;
    const { error: failed } = await supabase.from('assignments').delete().eq('id', row.id);
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    rows.value = rows.value.filter((r) => r.id !== row.id);
};
</script>
