<template>
    <AppShell title="Paths" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <SidebarPageHeader heading="Paths" description="The modules each job role is given, in order. People are assigned them automatically." />
                <div class="d-flex gap-2 text-nowrap">
                    <button class="btn btn-outline-secondary btn-sm" :disabled="syncing" @click="onSync">
                        <i class="bi bi-arrow-repeat me-1"></i>Check assignments
                    </button>
                    <button class="btn btn-primary btn-sm" :disabled="!freeRoles.length" :title="freeRoles.length ? '' : 'Every job role already has a path'" @click="newOpen = true">
                        <i class="bi bi-plus-lg me-1"></i>New path
                    </button>
                </div>
            </div>

            <DxDataGrid :data-source="rows" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                :column-auto-width="true" :hover-state-enabled="true" :state-storing="gridState"
                no-data-text="No paths yet. Use New path to set up the training for a job role.">
                <DxSearchPanel :visible="true" :width="260" />
                <DxHeaderFilter :visible="true" />
                <DxColumnChooser :enabled="true" mode="select" />
                <DxPaging :page-size="25" />
                <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                <DxColumn data-field="name" caption="Path" cell-template="name" sort-order="asc" />
                <DxColumn data-field="job_role" caption="Job role" :width="220" />
                <DxColumn data-field="modules" caption="Modules" :width="100" alignment="center" data-type="number" />
                <DxColumn data-field="active" caption="Status" :width="110" cell-template="status" />
                <DxColumn data-field="created_at" caption="Created" data-type="date" format="dd/MM/yyyy" :width="110" />
                <template #name="{ data }">
                    <RouterLink class="hover-text" :to="{ name: 'path', params: { id: data.data.id } }">{{ data.data.name }}</RouterLink>
                </template>
                <template #status="{ data }">
                    <span class="badge text-secondary" :class="data.data.active ? 'bg-success-subtle' : 'bg-warning-subtle'">{{ data.data.active ? 'Active' : 'Off' }}</span>
                </template>
            </DxDataGrid>
        </div>

        <DxPopup v-model:visible="newOpen" :width="460" height="auto" :show-title="true" :show-close-button="false"
            @shown="resetNew">
            <template #title>
                <DialogTitle icon="bi-signpost-split" title="New path" @close="newOpen = false" />
            </template>
            <div class="mb-3">
                <label class="form-label small mb-1">Job role</label>
                <DxSelectBox :items="freeRoles" value-expr="id" display-expr="name" v-model:value="newRoleId"
                    styling-mode="outlined" placeholder="Choose a job role" :search-enabled="true" />
                <div class="form-text">A job role has one path. Job roles that already have one are not listed.</div>
            </div>
            <div class="mb-3">
                <label class="form-label small mb-1">Name</label>
                <DxTextBox v-model:value="newName" styling-mode="outlined" value-change-event="input" @enter-key="onCreate" />
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="newOpen = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="creating || !newRoleId || !newName.trim()" @click="onCreate">Create</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { DxColumn, DxColumnChooser, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import { DxPopup } from 'devextreme-vue/popup';
import { DxSelectBox } from 'devextreme-vue/select-box';
import { DxTextBox } from 'devextreme-vue/text-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { useDxGridState } from '@/composables/gridState';
import { notifyTop } from '@/composables/notifyTop';
import { supabase } from '@/lib/supabase';
import type { ErrorDetail, JobRole, Path } from '@/types';

type Row = Path & { job_role: string; modules: number };

const router = useRouter();
const gridState = useDxGridState('Paths:1');

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const rows = ref<Row[]>([]);
const jobRoles = ref<JobRole[]>([]);

const freeRoles = computed(() => jobRoles.value.filter((r) => r.active && !rows.value.some((p) => p.job_role_id === r.id)));

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [paths, roles, pathModules] = await Promise.all([
        supabase.from('paths').select('*'),
        supabase.from('job_roles').select('*'),
        supabase.from('path_modules').select('path_id, module_id'),
    ]);
    loading.value = false;
    const failed = paths.error ?? roles.error ?? pathModules.error;
    if (failed) {
        error.value = { title: 'Paths could not be loaded', detail: failed.message, transient: true };
        return;
    }
    jobRoles.value = roles.data ?? [];
    const names = new Map(jobRoles.value.map((r) => [r.id, r.name]));
    rows.value = (paths.data ?? []).map((p) => ({
        ...p,
        job_role: names.get(p.job_role_id) ?? '',
        modules: (pathModules.data ?? []).filter((m) => m.path_id === p.id).length,
    }));
};

// --- New path ---------------------------------------------------------------
const newOpen = ref(false);
const newRoleId = ref<string | null>(null);
const newName = ref('');
const creating = ref(false);

const resetNew = () => {
    newRoleId.value = null;
    newName.value = '';
    autoName = '';
};

// The name starts as "<job role> path" and follows the job role until the author types their own.
let autoName = '';
watch(newRoleId, (id) => {
    const role = jobRoles.value.find((r) => r.id === id);
    if (role && (!newName.value || newName.value === autoName)) newName.value = autoName = `${role.name} path`;
});

const onCreate = async () => {
    const name = newName.value.trim();
    if (!newRoleId.value || !name || creating.value) return;
    creating.value = true;
    const { data, error: failed } = await supabase.from('paths').insert({ job_role_id: newRoleId.value, name }).select('id').single();
    creating.value = false;
    if (failed || !data) {
        notifyTop(/duplicate/i.test(failed?.message ?? '') ? 'That job role already has a path.' : (failed?.message ?? 'The path could not be created.'), 'error');
        return;
    }
    newOpen.value = false;
    await router.push({ name: 'path', params: { id: data.id } });
};

// --- Check assignments ------------------------------------------------------
const syncing = ref(false);

/** Gives everyone the modules their job roles call for. Safe to repeat: nothing is changed or removed. */
const onSync = async () => {
    syncing.value = true;
    const { data, error: failed } = await supabase.rpc('sync_assignments');
    syncing.value = false;
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    notifyTop(data ? `${data} ${data === 1 ? 'module was' : 'modules were'} assigned.` : 'Everyone already has what their job role calls for.', 'success');
};
</script>
