<template>
    <AppShell :title="path?.name ?? 'Path'" :active="loading" :error="error" @load="onGetData">
        <div v-if="path" class="container-fluid p-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <div>
                    <RouterLink :to="{ name: 'paths' }" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>Paths</RouterLink>
                    <SidebarPageHeader :heading="path.name" :description="`Given automatically to everyone with the job role ${jobRole}.`" />
                </div>
                <button class="btn btn-outline-secondary btn-sm text-nowrap text-danger" @click="onDelete">
                    <i class="bi bi-trash me-1"></i>Delete path
                </button>
            </div>

            <div class="row g-3 mt-1">
                <div class="col-12 col-xl-4">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-signpost-split me-2 text-primary"></i>Details</div>
                        <div class="mb-3">
                            <label class="form-label small mb-1">Name</label>
                            <DxTextBox v-model:value="form.name" styling-mode="outlined" value-change-event="input" />
                        </div>
                        <div class="mb-3">
                            <label class="form-label small mb-1">Job role</label>
                            <div>{{ jobRole }}</div>
                        </div>
                        <div class="mb-3">
                            <DxCheckBox v-model:value="form.active" text="Active" />
                            <div class="form-text">An inactive path stops giving anyone new modules. What people were already given stays.</div>
                        </div>
                        <div class="d-flex justify-content-end border-top pt-3">
                            <button class="btn btn-primary btn-sm" :disabled="saving || !form.name.trim() || !changed" @click="onSave">Save</button>
                        </div>
                    </div>
                </div>

                <div class="col-12 col-xl-8">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <div class="fw-semibold"><i class="bi bi-list-ol me-2 text-primary"></i>Modules</div>
                            <button class="btn btn-primary btn-sm" :disabled="!choices.length" @click="addOpen = true">
                                <i class="bi bi-plus-lg me-1"></i>Add module
                            </button>
                        </div>
                        <div class="small text-secondary mb-2">
                            Drag a row to change the order. Click a due figure to change it: it counts from the person's start date, and only applies to people given the module from now on.
                        </div>
                        <DxDataGrid :data-source="rows" key-expr="module_id" :show-borders="true" :column-auto-width="true"
                            no-data-text="No modules yet. Add the modules this job role has to complete." @row-updating="onUpdating">
                            <DxSorting mode="none" />
                            <DxRowDragging :allow-reordering="true" :on-reorder="onReorder" :show-drag-icons="true" />
                            <DxEditing mode="cell" :allow-updating="true" />
                            <DxColumn caption="#" :width="50" alignment="center" :allow-editing="false" :calculate-cell-value="(row: Row) => rows.indexOf(row) + 1" />
                            <DxColumn data-field="title" caption="Module" :allow-editing="false" cell-template="moduleTitle" />
                            <DxColumn data-field="status" caption="Status" :width="120" :allow-editing="false" cell-template="status" />
                            <DxColumn data-field="due_days" caption="Due (days after start)" :width="170" alignment="center" data-type="number">
                                <DxRangeRule :min="0" :max="3650" message="Enter a number of days, or leave empty for no due date." />
                            </DxColumn>
                            <DxColumn caption="" :width="60" alignment="right" :allow-editing="false" cell-template="actions" />
                            <template #moduleTitle="{ data }">
                                <RouterLink class="hover-text" :to="{ name: 'module', params: { id: data.data.module_id } }">{{ data.data.title }}</RouterLink>
                            </template>
                            <template #status="{ data }">
                                <span class="badge text-secondary propercase" :class="STATUS_BADGE[data.data.status as ModuleStatus]">{{ data.data.status }}</span>
                                <i v-if="data.data.status !== 'published'" class="bi bi-info-circle ms-1 text-secondary" title="Only published modules are given to people"></i>
                            </template>
                            <template #actions="{ data }">
                                <button class="btn btn-light btn-sm bi bi-x-lg text-danger" title="Remove from this path" @click="onRemove(data.data)"></button>
                            </template>
                        </DxDataGrid>
                    </div>
                </div>
            </div>
        </div>

        <DxPopup v-model:visible="addOpen" :width="460" height="auto" :show-title="true" :show-close-button="false"
            @shown="addModuleId = null">
            <template #title>
                <DialogTitle icon="bi-collection-play" title="Add module" @close="addOpen = false" />
            </template>
            <div class="mb-3">
                <label class="form-label small mb-1">Module</label>
                <DxSelectBox :items="choices" value-expr="id" display-expr="title" v-model:value="addModuleId"
                    styling-mode="outlined" placeholder="Choose a module" :search-enabled="true" />
                <div class="form-text">
                    Adding a module gives it to everyone with this job role straight away. A draft is given out when it is published.
                </div>
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="addOpen = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="adding || !addModuleId" @click="onAdd">Add</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { DxCheckBox } from 'devextreme-vue/check-box';
import { DxColumn, DxDataGrid, DxEditing, DxRangeRule, DxRowDragging, DxSorting } from 'devextreme-vue/data-grid';
import { DxPopup } from 'devextreme-vue/popup';
import { DxSelectBox } from 'devextreme-vue/select-box';
import { DxTextBox } from 'devextreme-vue/text-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { confirmDialog } from '@/composables/dialogs';
import { notifyTop } from '@/composables/notifyTop';
import { STATUS_BADGE } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import type { ErrorDetail, Module, ModuleStatus, Path, PathModule } from '@/types';

type Row = PathModule & { title: string; status: ModuleStatus };

const props = defineProps<{ id: string }>();
const router = useRouter();

const loading = ref(false);
const saving = ref(false);
const error = ref<ErrorDetail | null>(null);
const path = ref<Path | null>(null);
const jobRole = ref('');
const rows = ref<Row[]>([]);
const modules = ref<Pick<Module, 'id' | 'title' | 'status'>[]>([]);
const form = reactive({ name: '', active: true });

const changed = computed(() => !!path.value && (form.name.trim() !== path.value.name || form.active !== path.value.active));
// Retired modules are never offered; a module already on the path can't be added twice.
const choices = computed(() => modules.value.filter((m) => m.status !== 'retired' && !rows.value.some((r) => r.module_id === m.id)));

const loadModules = async () => {
    const [pathModules, allModules] = await Promise.all([
        supabase.from('path_modules').select('*').eq('path_id', props.id).order('position'),
        supabase.from('modules').select('id, title, status'),
    ]);
    const failed = pathModules.error ?? allModules.error;
    if (failed) throw new Error(failed.message);
    modules.value = allModules.data ?? [];
    const byId = new Map(modules.value.map((m) => [m.id, m]));
    rows.value = (pathModules.data ?? []).map((pm) => ({
        ...pm,
        title: byId.get(pm.module_id)?.title ?? '(removed module)',
        status: byId.get(pm.module_id)?.status ?? 'retired',
    }));
};

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    try {
        const { data, error: failed } = await supabase.from('paths').select('*').eq('id', props.id).maybeSingle();
        if (failed) throw new Error(failed.message);
        if (!data) {
            error.value = { title: 'Path not found', detail: 'It may have been deleted.', url: '/paths' };
            return;
        }
        path.value = data;
        Object.assign(form, { name: data.name, active: data.active });
        const role = await supabase.from('job_roles').select('name').eq('id', data.job_role_id).maybeSingle();
        jobRole.value = role.data?.name ?? '';
        await loadModules();
    } catch (e) {
        error.value = { title: 'The path could not be loaded', detail: (e as Error).message, transient: true };
    } finally {
        loading.value = false;
    }
};

const onSave = async () => {
    if (!path.value) return;
    saving.value = true;
    const { data, error: failed } = await supabase.from('paths').update({ name: form.name.trim(), active: form.active }).eq('id', path.value.id).select('*').single();
    saving.value = false;
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The path could not be saved.', 'error');
        return;
    }
    path.value = data;
    notifyTop('Saved', 'success');
};

const onDelete = async () => {
    if (!path.value) return;
    const yes = await confirmDialog(
        `Delete "${path.value.name}"?\n\nPeople keep the modules they were already given. ${jobRole.value} will have no path until you make a new one.`,
        'Delete path',
    );
    if (!yes) return;
    const { error: failed } = await supabase.from('paths').delete().eq('id', path.value.id);
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    notifyTop('Path deleted', 'success');
    await router.push({ name: 'paths' });
};

// --- Modules on the path ----------------------------------------------------
const addOpen = ref(false);
const addModuleId = ref<string | null>(null);
const adding = ref(false);

const onAdd = async () => {
    if (!addModuleId.value || adding.value) return;
    adding.value = true;
    const position = rows.value.reduce((max, r) => Math.max(max, r.position), 0) + 1;
    const { error: failed } = await supabase.from('path_modules').insert({ path_id: props.id, module_id: addModuleId.value, position });
    adding.value = false;
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    addOpen.value = false;
    notifyTop('Module added', 'success');
    await loadModules();
};

const onRemove = async (row: Row) => {
    const yes = await confirmDialog(`Remove "${row.title}" from this path?\n\nPeople who were already given it keep it.`, 'Remove module');
    if (!yes) return;
    const { error: failed } = await supabase.from('path_modules').delete().eq('path_id', props.id).eq('module_id', row.module_id);
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    await loadModules();
};

const onReorder = async (e: any) => {
    const moved = [...rows.value];
    const [item] = moved.splice(e.fromIndex, 1);
    if (!item) return;
    moved.splice(e.toIndex, 0, item);
    rows.value = moved.map((r, i) => ({ ...r, position: i + 1 }));
    const results = await Promise.all(
        rows.value.map((r) => supabase.from('path_modules').update({ position: r.position }).eq('path_id', props.id).eq('module_id', r.module_id)),
    );
    const failed = results.find((r) => r.error)?.error;
    if (failed) {
        notifyTop(failed.message, 'error');
        await loadModules();
    }
};

// Setting e.cancel to a promise makes the grid wait for the answer.
const onUpdating = (e: any) => {
    e.cancel = (async () => {
        const { error: failed } = await supabase.from('path_modules').update(e.newData).eq('path_id', props.id).eq('module_id', e.key);
        if (failed) {
            notifyTop(failed.message, 'error');
            return true;
        }
        notifyTop('Saved', 'success');
        return false;
    })();
};
</script>
