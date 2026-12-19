<template>
    <AppShell title="Team" :active="loading" :error="error" @load="onGetData">
        <div class="d-flex flex-grow-1">
            <SideNav :active="tab" :menu-items="tabs" />

            <div class="flex-grow-1 p-3" style="min-width: 0;">
                <SidebarPageHeader heading="Team" description="Where everyone you can see stands on their training." />

                <div class="row g-2 my-1">
                    <div v-for="kpi in kpis" :key="kpi.label" class="col-6 col-md-4 col-xl">
                        <div class="bg-white border rounded p-3 h-100">
                            <div class="small text-secondary"><i class="bi me-1 text-primary" :class="kpi.icon"></i>{{ kpi.label }}</div>
                            <div class="fs-3 fw-semibold lh-sm">{{ kpi.value }}</div>
                            <div v-if="kpi.note" class="small text-secondary">{{ kpi.note }}</div>
                        </div>
                    </div>
                </div>

                <!-- People ------------------------------------------------------------------>
                <div v-show="tab === '#People'" class="mt-3">
                    <DxDataGrid :data-source="people" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                        :column-auto-width="true" :hover-state-enabled="true" :state-storing="gridState"
                        no-data-text="Nobody to show yet. People appear here once they have been invited.">
                        <DxSearchPanel :visible="true" :width="260" />
                        <DxHeaderFilter :visible="true" />
                        <DxColumnChooser :enabled="true" mode="select" />
                        <DxPaging :page-size="25" />
                        <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                        <DxColumn data-field="name" caption="Person" cell-template="name" sort-order="asc" />
                        <DxColumn data-field="branch" caption="Branch" :width="150" />
                        <DxColumn data-field="manager" caption="Manager" :width="170" />
                        <DxColumn data-field="jobRoles" caption="Job roles" :width="180" />
                        <DxColumn data-field="cleared" caption="Cleared to work" :width="150" alignment="center" cell-template="cleared" />
                        <DxColumn data-field="assigned" caption="Assigned" :width="90" alignment="center" data-type="number" />
                        <DxColumn data-field="competent" caption="Competent" :width="100" alignment="center" data-type="number" />
                        <DxColumn data-field="awaiting" caption="Awaiting sign-off" :width="130" alignment="center" data-type="number" />
                        <DxColumn data-field="overdue" caption="Overdue" :width="90" alignment="center" data-type="number" cell-template="overdue" />
                        <DxColumn data-field="expired" caption="Refresher due" :width="120" alignment="center" data-type="number" />
                        <template #name="{ data }">
                            <RouterLink class="hover-text" :to="{ name: 'person', params: { id: data.data.id } }">{{ data.data.name }}</RouterLink>
                        </template>
                        <template #cleared="{ data }">
                            <span v-if="data.data.cleared === null" class="text-secondary">-</span>
                            <span v-else class="badge text-secondary" :class="data.data.cleared ? 'bg-success-subtle' : 'bg-warning-subtle'">
                                {{ data.data.cleared ? 'Cleared' : 'Not yet' }}
                            </span>
                        </template>
                        <template #overdue="{ data }">
                            <span :class="data.data.overdue ? 'text-danger fw-semibold' : ''">{{ data.data.overdue }}</span>
                        </template>
                    </DxDataGrid>
                </div>

                <!-- Skills matrix ----------------------------------------------------------->
                <div v-show="tab === '#Matrix'" class="mt-3">
                    <div class="d-flex flex-wrap gap-3 small text-secondary mb-2">
                        <span v-for="(info, state) in STATE_INFO" :key="state"><i class="bi me-1" :class="info.icon"></i>{{ info.label }}</span>
                    </div>
                    <DxDataGrid :data-source="matrix" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                        :column-auto-width="false" :word-wrap-enabled="true" :hover-state-enabled="true"
                        no-data-text="No training has been assigned yet.">
                        <DxSearchPanel :visible="true" :width="260" />
                        <DxPaging :page-size="25" />
                        <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                        <DxColumn data-field="name" caption="Person" :width="190" :fixed="true" cell-template="name" sort-order="asc" />
                        <DxColumn data-field="branch" caption="Branch" :width="120" :allow-header-filtering="true" />
                        <DxColumn v-for="m in modules" :key="m.key" :data-field="m.key" :caption="m.title" :width="130" alignment="center"
                            cell-template="state" :allow-header-filtering="false" />
                        <template #name="{ data }">
                            <RouterLink class="hover-text" :to="{ name: 'person', params: { id: data.data.id } }">{{ data.data.name }}</RouterLink>
                        </template>
                        <template #state="{ data }">
                            <i v-if="data.value" class="bi fs-5" :class="STATE_INFO[data.value as TrainingState].icon" :title="STATE_INFO[data.value as TrainingState].label"></i>
                            <span v-else class="text-secondary">-</span>
                        </template>
                    </DxDataGrid>
                </div>
            </div>
        </div>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { DxColumn, DxColumnChooser, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import AppShell from '@/components/common/AppShell.vue';
import SideNav from '@/components/common/SideNav.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { useDxGridState } from '@/composables/gridState';
import { loadTeam, STATE_INFO, type PersonRow, type StatusRow, type TrainingState } from '@/lib/training';
import type { ErrorDetail, MenuItem } from '@/types';

const route = useRoute();
const gridState = useDxGridState('Team:1');

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const people = ref<PersonRow[]>([]);
const rows = ref<StatusRow[]>([]);
const modules = ref<{ id: string; key: string; title: string }[]>([]);

const tab = computed(() => (route.hash === '#Matrix' ? '#Matrix' : '#People'));
const tabs: MenuItem[] = [
    { label: 'People', icon: 'bi-people', hash: '#People' },
    { label: 'Skills matrix', icon: 'bi-grid-3x3-gap', hash: '#Matrix' },
];

const kpis = computed(() => {
    const required = people.value.filter((p) => p.cleared !== null);
    const cleared = required.filter((p) => p.cleared).length;
    const count = (state: TrainingState) => rows.value.filter((r) => r.state === state).length;
    return [
        { label: 'People', icon: 'bi-people', value: people.value.length, note: '' },
        { label: 'Cleared to work', icon: 'bi-shield-check', value: required.length ? `${cleared} of ${required.length}` : '-', note: 'Required modules signed off' },
        { label: 'Overdue', icon: 'bi-exclamation-circle', value: count('overdue'), note: 'modules past their due date' },
        { label: 'Awaiting sign-off', icon: 'bi-hourglass-split', value: count('awaiting_signoff'), note: 'modules' },
        { label: 'Refresher due', icon: 'bi-arrow-repeat', value: count('expired'), note: 'modules' },
    ];
});

// One row per person; each module is a column holding that person's state ('' when not assigned).
const keyOf = (moduleId: string) => `m_${moduleId.replace(/-/g, '_')}`;
const matrix = computed(() =>
    people.value.map((p) => {
        const row: Record<string, string> = { id: p.id, name: p.name, branch: p.branch };
        for (const r of rows.value) if (r.profile_id === p.id) row[keyOf(r.module_id)] = r.state;
        return row;
    }),
);

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    try {
        const data = await loadTeam();
        people.value = data.people;
        rows.value = data.rows;
        modules.value = data.modules.map((m) => ({ ...m, key: keyOf(m.id) }));
    } catch (e) {
        error.value = { title: 'The team could not be loaded', detail: (e as Error).message, transient: true };
    } finally {
        loading.value = false;
    }
};
</script>
