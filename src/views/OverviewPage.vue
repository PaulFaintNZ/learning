<template>
    <AppShell title="Overview" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <SidebarPageHeader heading="Overview" description="Where the whole business stands on training." />

            <div class="row g-2 my-1">
                <div v-for="kpi in kpis" :key="kpi.label" class="col-6 col-md-4 col-xl">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="small text-secondary"><i class="bi me-1 text-primary" :class="kpi.icon"></i>{{ kpi.label }}</div>
                        <div class="fs-3 fw-semibold lh-sm">{{ kpi.value }}</div>
                        <div v-if="kpi.note" class="small text-secondary">{{ kpi.note }}</div>
                    </div>
                </div>
            </div>

            <div class="row g-3 mt-1">
                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-building me-2 text-primary"></i>By branch</div>
                        <DxDataGrid :data-source="byBranch" key-expr="name" :show-borders="true" :column-auto-width="true" no-data-text="No people yet.">
                            <DxColumn data-field="name" caption="Branch" sort-order="asc" />
                            <DxColumn data-field="people" caption="People" :width="80" alignment="center" />
                            <DxColumn data-field="cleared" caption="Cleared to work" :width="130" alignment="center" />
                            <DxColumn data-field="overdue" caption="Overdue" :width="90" alignment="center" cell-template="overdue" />
                            <DxColumn data-field="awaiting" caption="Awaiting sign-off" :width="130" alignment="center" />
                            <DxColumn data-field="percent" caption="Competent" :width="100" alignment="center" cell-template="percent" />
                            <template #overdue="{ data }"><span :class="data.data.overdue ? 'text-danger fw-semibold' : ''">{{ data.data.overdue }}</span></template>
                            <template #percent="{ data }">{{ data.data.percent === null ? '-' : `${data.data.percent}%` }}</template>
                        </DxDataGrid>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-collection-play me-2 text-primary"></i>By module</div>
                        <DxDataGrid :data-source="byModule" key-expr="id" :show-borders="true" :column-auto-width="true" no-data-text="No training has been assigned yet.">
                            <DxColumn data-field="title" caption="Module" sort-order="asc" />
                            <DxColumn data-field="assigned" caption="Assigned" :width="90" alignment="center" />
                            <DxColumn data-field="competent" caption="Competent" :width="100" alignment="center" />
                            <DxColumn data-field="awaiting" caption="Awaiting sign-off" :width="130" alignment="center" />
                            <DxColumn data-field="overdue" caption="Overdue" :width="90" alignment="center" cell-template="overdue" />
                            <DxColumn data-field="percent" caption="Competent" :width="100" alignment="center" cell-template="percent" />
                            <template #overdue="{ data }"><span :class="data.data.overdue ? 'text-danger fw-semibold' : ''">{{ data.data.overdue }}</span></template>
                            <template #percent="{ data }">{{ data.data.percent }}%</template>
                        </DxDataGrid>
                    </div>
                </div>

                <div class="col-12">
                    <div class="bg-white border rounded p-3">
                        <div class="fw-semibold mb-2"><i class="bi bi-exclamation-circle me-2 text-danger"></i>Needs attention</div>
                        <DxDataGrid :data-source="attention" key-expr="id" :show-borders="true" :row-alternation-enabled="true" :column-auto-width="true"
                            no-data-text="Nothing is overdue, and no refreshers are due.">
                            <DxSearchPanel :visible="true" :width="260" />
                            <DxHeaderFilter :visible="true" />
                            <DxPaging :page-size="10" />
                            <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[10, 25, 50]" :show-info="true" />
                            <DxColumn data-field="person" caption="Person" cell-template="person" />
                            <DxColumn data-field="branch" caption="Branch" :width="150" />
                            <DxColumn data-field="module" caption="Module" />
                            <DxColumn data-field="state" caption="Status" :width="150" cell-template="state" />
                            <DxColumn data-field="due" caption="Due" data-type="date" format="dd/MM/yyyy" :width="110" sort-order="asc" />
                            <template #person="{ data }">
                                <RouterLink class="hover-text" :to="{ name: 'person', params: { id: data.data.profile_id } }">{{ data.data.person }}</RouterLink>
                            </template>
                            <template #state="{ data }">
                                <span class="badge text-secondary" :class="STATE_INFO[data.data.state as TrainingState].badge">{{ STATE_INFO[data.data.state as TrainingState].label }}</span>
                            </template>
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
import { DxColumn, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import AppShell from '@/components/common/AppShell.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { loadTeam, STATE_INFO, type PersonRow, type StatusRow, type TrainingState } from '@/lib/training';
import type { ErrorDetail } from '@/types';

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const people = ref<PersonRow[]>([]);
const rows = ref<StatusRow[]>([]);

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
const count = (list: StatusRow[], state: TrainingState) => list.filter((r) => r.state === state).length;

const kpis = computed(() => {
    const required = people.value.filter((p) => p.cleared !== null);
    const cleared = required.filter((p) => p.cleared).length;
    const competentPct = pct(count(rows.value, 'competent'), rows.value.length);
    return [
        { label: 'People', icon: 'bi-people', value: people.value.length, note: '' },
        { label: 'Cleared to work', icon: 'bi-shield-check', value: required.length ? `${cleared} of ${required.length}` : '-', note: 'Required modules signed off' },
        { label: 'Competent', icon: 'bi-patch-check', value: competentPct === null ? '-' : `${competentPct}%`, note: 'of all assigned modules' },
        { label: 'Overdue', icon: 'bi-exclamation-circle', value: count(rows.value, 'overdue'), note: 'modules past their due date' },
        { label: 'Awaiting sign-off', icon: 'bi-hourglass-split', value: count(rows.value, 'awaiting_signoff'), note: 'modules' },
    ];
});

const byBranch = computed(() => {
    const groups = new Map<string, PersonRow[]>();
    for (const p of people.value) groups.set(p.branch || 'No branch', [...(groups.get(p.branch || 'No branch') ?? []), p]);
    return [...groups.entries()].map(([name, members]) => {
        const ids = new Set(members.map((m) => m.id));
        const theirs = rows.value.filter((r) => ids.has(r.profile_id));
        const required = members.filter((m) => m.cleared !== null);
        return {
            name,
            people: members.length,
            cleared: required.length ? `${required.filter((m) => m.cleared).length} of ${required.length}` : '-',
            overdue: count(theirs, 'overdue'),
            awaiting: count(theirs, 'awaiting_signoff'),
            percent: pct(count(theirs, 'competent'), theirs.length),
        };
    });
});

const byModule = computed(() => {
    const groups = new Map<string, StatusRow[]>();
    for (const r of rows.value) groups.set(r.module_id, [...(groups.get(r.module_id) ?? []), r]);
    return [...groups.entries()].map(([id, list]) => ({
        id,
        title: list[0]?.module_title ?? '',
        assigned: list.length,
        competent: count(list, 'competent'),
        awaiting: count(list, 'awaiting_signoff'),
        overdue: count(list, 'overdue'),
        percent: pct(count(list, 'competent'), list.length) ?? 0,
    }));
});

const attention = computed(() => {
    const byId = new Map(people.value.map((p) => [p.id, p]));
    return rows.value
        .filter((r) => (r.state === 'overdue' || r.state === 'expired') && byId.has(r.profile_id))
        .map((r) => ({
            id: r.id,
            profile_id: r.profile_id,
            person: byId.get(r.profile_id)?.name ?? '',
            branch: byId.get(r.profile_id)?.branch ?? '',
            module: r.module_title,
            state: r.state,
            due: r.state === 'expired' ? r.expires_at : r.due_date,
        }));
});

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    try {
        const data = await loadTeam();
        people.value = data.people;
        rows.value = data.rows;
    } catch (e) {
        error.value = { title: 'The overview could not be loaded', detail: (e as Error).message, transient: true };
    } finally {
        loading.value = false;
    }
};
</script>
