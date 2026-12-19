<template>
    <AppShell title="Modules" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <SidebarPageHeader heading="Modules" description="Each module is one job skill: its lessons, and later its quiz and sign-off." />
                <button class="btn btn-primary btn-sm text-nowrap" @click="newOpen = true">
                    <i class="bi bi-plus-lg me-1"></i>New module
                </button>
            </div>

            <DxDataGrid :data-source="rows" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                :column-auto-width="true" :hover-state-enabled="true" :state-storing="gridState"
                no-data-text="No modules yet. Use New module to write the first one.">
                <DxSearchPanel :visible="true" :width="260" />
                <DxHeaderFilter :visible="true" />
                <DxColumnChooser :enabled="true" mode="select" />
                <DxPaging :page-size="25" />
                <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                <DxColumn data-field="title" caption="Module" cell-template="title" sort-order="asc" />
                <DxColumn data-field="status" caption="Status" :width="120" cell-template="status" />
                <DxColumn data-field="version" caption="Version" :width="90" alignment="center" />
                <DxColumn data-field="lessons" caption="Lessons" :width="90" alignment="center" data-type="number" />
                <DxColumn data-field="owner" caption="Owner" :width="200" />
                <DxColumn data-field="requires_signoff" caption="Sign-off" data-type="boolean" :width="100" />
                <DxColumn data-field="refresh_months" caption="Refresh (months)" :width="140" alignment="center" />
                <DxColumn data-field="review_date" caption="Review due" data-type="date" format="dd/MM/yyyy" :width="120" />
                <DxColumn data-field="updated_at" caption="Changed" data-type="date" format="dd/MM/yyyy" :width="110" />
                <template #title="{ data }">
                    <RouterLink class="hover-text" :to="{ name: 'module', params: { id: data.data.id } }">{{ data.data.title }}</RouterLink>
                </template>
                <template #status="{ data }">
                    <span class="badge text-secondary propercase" :class="STATUS_BADGE[data.data.status as ModuleStatus]">{{ data.data.status }}</span>
                </template>
            </DxDataGrid>
        </div>

        <DxPopup v-model:visible="newOpen" :width="460" height="auto" :show-title="true" :show-close-button="false"
            @shown="newTitle = ''">
            <template #title>
                <DialogTitle icon="bi-collection-play" title="New module" @close="newOpen = false" />
            </template>
            <div class="mb-3">
                <label class="form-label small mb-1">What is the skill?</label>
                <DxTextBox v-model:value="newTitle" styling-mode="outlined" placeholder="For example: Pre-day vehicle check"
                    value-change-event="input" @enter-key="onCreate" />
                <div class="form-text">It starts as a draft that only authors can see.</div>
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="newOpen = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="creating || !newTitle.trim()" @click="onCreate">Create</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { DxColumn, DxColumnChooser, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import { DxPopup } from 'devextreme-vue/popup';
import { DxTextBox } from 'devextreme-vue/text-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { useDxGridState } from '@/composables/gridState';
import { notifyTop } from '@/composables/notifyTop';
import { STATUS_BADGE } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { ErrorDetail, Module, ModuleStatus } from '@/types';

type Row = Module & { lessons: number; owner: string };

const auth = useAuthStore();
const router = useRouter();
const gridState = useDxGridState('Modules:1');

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const rows = ref<Row[]>([]);

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [modules, lessons, people] = await Promise.all([
        supabase.from('modules').select('*'),
        supabase.from('lessons').select('id, module_id'),
        supabase.from('profiles').select('id, full_name, email'),
    ]);
    loading.value = false;
    const failed = modules.error ?? lessons.error;
    if (failed) {
        error.value = { title: 'Modules could not be loaded', detail: failed.message, transient: true };
        return;
    }
    const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name || p.email]));
    rows.value = (modules.data ?? []).map((m) => ({
        ...m,
        lessons: (lessons.data ?? []).filter((l) => l.module_id === m.id).length,
        owner: (m.owner_id && names.get(m.owner_id)) || '',
    }));
};

// --- New module -------------------------------------------------------------
const newOpen = ref(false);
const newTitle = ref('');
const creating = ref(false);

const onCreate = async () => {
    const title = newTitle.value.trim();
    if (!title || creating.value) return;
    creating.value = true;
    const me = auth.profile?.id ?? null;
    const { data, error: failed } = await supabase.from('modules').insert({ title, owner_id: me, created_by: me }).select('id').single();
    creating.value = false;
    if (failed || !data) {
        notifyTop(failed?.message ?? 'The module could not be created.', 'error');
        return;
    }
    newOpen.value = false;
    await router.push({ name: 'module', params: { id: data.id }, hash: '#Lessons' });
};
</script>
