<template>
    <AppShell title="Sign-offs" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <SidebarPageHeader heading="Sign-offs" description="People who have passed the quiz and are waiting for you to confirm you have watched them do the job." />

            <div class="row g-3 mt-1">
                <div class="col-12">
                    <div class="bg-white border rounded p-3">
                        <div class="fw-semibold mb-2"><i class="bi bi-hourglass-split me-2 text-primary"></i>Waiting for sign-off</div>
                        <DxDataGrid :data-source="pending" key-expr="key" :show-borders="true" :row-alternation-enabled="true"
                            :column-auto-width="true" :hover-state-enabled="true" :state-storing="pendingState"
                            no-data-text="Nobody is waiting for a sign-off.">
                            <DxSearchPanel :visible="true" :width="260" />
                            <DxHeaderFilter :visible="true" />
                            <DxPaging :page-size="25" />
                            <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[25, 50, 100]" :show-info="true" />
                            <DxColumn data-field="person" caption="Person" sort-order="asc" />
                            <DxColumn data-field="module" caption="Module" />
                            <DxColumn data-field="since" caption="Passed the quiz" data-type="date" format="dd/MM/yyyy" :width="140" />
                            <DxColumn caption="" :width="130" alignment="right" cell-template="actions" />
                            <template #actions="{ data }">
                                <button class="btn btn-primary btn-sm" @click="onOpen(data.data)">
                                    <i class="bi bi-patch-check me-1"></i>Sign off
                                </button>
                            </template>
                        </DxDataGrid>
                    </div>
                </div>

                <div class="col-12">
                    <div class="bg-white border rounded p-3">
                        <div class="fw-semibold mb-2"><i class="bi bi-clock-history me-2 text-primary"></i>Recent sign-offs</div>
                        <DxDataGrid :data-source="recent" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                            :column-auto-width="true" :state-storing="recentState" no-data-text="No sign-offs yet.">
                            <DxPaging :page-size="10" />
                            <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[10, 25, 50]" :show-info="true" />
                            <DxColumn data-field="signed_at" caption="Signed off" data-type="date" format="dd/MM/yyyy" :width="120" sort-order="desc" />
                            <DxColumn data-field="person" caption="Person" />
                            <DxColumn data-field="module" caption="Module" />
                            <DxColumn data-field="by" caption="Signed off by" :width="200" />
                            <DxColumn data-field="notes" caption="Notes" />
                        </DxDataGrid>
                    </div>
                </div>
            </div>
        </div>

        <DxPopup v-model:visible="open" :width="500" height="auto" :show-title="true" :show-close-button="false" @shown="resetForm">
            <template #title>
                <DialogTitle icon="bi-patch-check" title="Sign off" @close="open = false" />
            </template>
            <p class="mb-3">
                <strong>{{ selected?.person }}</strong> has passed the quiz for <strong>{{ selected?.module }}</strong>.
            </p>
            <div class="mb-3">
                <DxCheckBox v-model:value="form.confirmed" text="I have watched them do this task correctly" />
            </div>
            <div class="mb-3">
                <label class="form-label small mb-1">Notes <span class="text-secondary">(optional)</span></label>
                <DxTextArea v-model:value="form.notes" styling-mode="outlined" :height="80" value-change-event="input" />
            </div>
            <div class="d-flex justify-content-end gap-2">
                <button class="btn btn-outline-secondary btn-sm" @click="open = false">Cancel</button>
                <button class="btn btn-primary btn-sm" :disabled="saving || !form.confirmed" @click="onSign">Sign off</button>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { DxCheckBox } from 'devextreme-vue/check-box';
import { DxColumn, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import { DxPopup } from 'devextreme-vue/popup';
import { DxTextArea } from 'devextreme-vue/text-area';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { useDxGridState } from '@/composables/gridState';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { ErrorDetail } from '@/types';

interface Pending {
    key: string;
    profile_id: string;
    module_id: string;
    person: string;
    module: string;
    since: string;
}
interface Recent {
    id: string;
    signed_at: string;
    person: string;
    module: string;
    by: string;
    notes: string;
}

const pendingState = useDxGridState('SignoffsPending:1');
const recentState = useDxGridState('SignoffsRecent:1');

const loading = ref(false);
const error = ref<ErrorDetail | null>(null);
const pending = ref<Pending[]>([]);
const recent = ref<Recent[]>([]);

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    // Both come from database functions: a trainer can sign off people outside their own branch, so these
    // can't be plain queries under the "who may see whom" rule. Each returns only what the caller may act on or see.
    const [waiting, done] = await Promise.all([supabase.rpc('signoffs_waiting'), supabase.rpc('signoffs_recent', { max_rows: 200 })]);
    loading.value = false;
    const failed = waiting.error ?? done.error;
    if (failed) {
        error.value = { title: 'Sign-offs could not be loaded', detail: failed.message, transient: true };
        return;
    }
    pending.value = (waiting.data ?? []).map((w) => ({
        key: `${w.profile_id}:${w.module_id}`,
        profile_id: w.profile_id,
        module_id: w.module_id,
        person: w.person_name,
        module: w.module_title,
        since: w.passed_at,
    }));
    recent.value = (done.data ?? []).map((s) => ({
        id: s.id,
        signed_at: s.signed_at,
        person: s.person_name,
        module: s.module_title,
        by: s.signed_by_name ?? '',
        notes: s.notes,
    }));
};

// --- Sign off ---------------------------------------------------------------
const open = ref(false);
const saving = ref(false);
const selected = ref<Pending | null>(null);
const form = reactive({ confirmed: false, notes: '' });
const resetForm = () => Object.assign(form, { confirmed: false, notes: '' });

const onOpen = (row: Pending) => {
    selected.value = row;
    open.value = true;
};

const onSign = async () => {
    if (!selected.value || saving.value) return;
    saving.value = true;
    try {
        await callApi('signoff', { profileId: selected.value.profile_id, moduleId: selected.value.module_id, notes: form.notes });
        open.value = false;
        notifyTop('Signed off', 'success');
        await onGetData();
    } catch (e) {
        notifyTop((e as Error).message, 'error');
    } finally {
        saving.value = false;
    }
};
</script>
