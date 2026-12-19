<template>
    <AppShell title="Settings" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <SidebarPageHeader heading="Settings" description="Branches, job roles and how the system is set up." />

            <div class="row g-3 mt-1">
                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-building me-2 text-primary"></i>Branches</div>
                        <DxDataGrid :data-source="branches" key-expr="id" :show-borders="true" :column-auto-width="true"
                            no-data-text="No branches yet. Add your three branches." @row-inserting="onInsert('branches', $event)"
                            @row-updating="onUpdate('branches', $event)">
                            <DxEditing mode="row" :allow-adding="true" :allow-updating="true" :use-icons="true" />
                            <DxColumn data-field="name" caption="Branch" sort-order="asc"><DxRequiredRule /></DxColumn>
                            <DxColumn data-field="active" caption="Active" data-type="boolean" :width="90" />
                        </DxDataGrid>
                    </div>
                </div>
                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-person-badge me-2 text-primary"></i>Job roles</div>
                        <DxDataGrid :data-source="jobRoles" key-expr="id" :show-borders="true" :column-auto-width="true"
                            no-data-text="No job roles yet." @row-inserting="onInsert('job_roles', $event)"
                            @row-updating="onUpdate('job_roles', $event)">
                            <DxEditing mode="row" :allow-adding="true" :allow-updating="true" :use-icons="true" />
                            <DxColumn data-field="name" caption="Job role" sort-order="asc"><DxRequiredRule /></DxColumn>
                            <DxColumn data-field="description" caption="Description" />
                            <DxColumn data-field="active" caption="Active" data-type="boolean" :width="90" />
                        </DxDataGrid>
                        <div class="form-text">A branch or job role that is no longer used is made inactive, not deleted, so history is kept.</div>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-sliders me-2 text-primary"></i>Defaults</div>
                        <div class="row g-3">
                            <div class="col-md-3">
                                <label class="form-label small mb-1">Idle sign-out (minutes)</label>
                                <DxNumberBox v-model:value="settings.idle_sign_out_minutes" :min="1" :max="240" styling-mode="outlined" />
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small mb-1">Default quiz pass mark (%)</label>
                                <DxNumberBox v-model:value="settings.default_pass_mark" :min="0" :max="100" styling-mode="outlined" />
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small mb-1">Fails before manager is told</label>
                                <DxNumberBox v-model:value="settings.fails_before_manager_told" :min="1" :max="10" styling-mode="outlined" />
                            </div>
                            <div class="col-md-3">
                                <label class="form-label small mb-1">Quiz attempts (0 = unlimited)</label>
                                <DxNumberBox v-model:value="settings.max_quiz_attempts" :min="0" :max="50" styling-mode="outlined" />
                            </div>
                        </div>
                        <div class="form-text">
                            The quiz settings apply to every module's quiz; a module's own pass mark is set on the module. Attempts count from when the module
                            was last assigned, so assigning it again gives a fresh set. Idle sign-out takes effect on day 4.
                        </div>
                        <div class="d-flex justify-content-end border-top mt-3 pt-3">
                            <button class="btn btn-primary btn-sm" :disabled="saving" @click="onSaveSettings">Save</button>
                        </div>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-stars me-2 text-primary"></i>AI quiz questions</div>
                        <label class="form-label small mb-1">Model</label>
                        <div class="d-flex align-items-center gap-2">
                            <DxSelectBox :items="modelItems" value-expr="id" display-expr="name" v-model:value="aiModel" styling-mode="outlined"
                                :accept-custom-value="true" :search-enabled="true" placeholder="Choose a model" class="flex-grow-1"
                                @custom-item-creating="onCustomModel" />
                            <button class="btn btn-primary btn-sm" :disabled="savingModel || !aiModel || aiModel === savedModel" @click="onSaveModel">
                                {{ savingModel ? 'Saving…' : 'Save' }}
                            </button>
                        </div>
                        <div v-if="modelsError" class="form-text text-danger">{{ modelsError }}</div>
                        <div v-else class="form-text">
                            The Claude model that drafts quiz questions from a module's lessons. A newer, larger model writes better questions but is slower and costs more.
                        </div>
                    </div>
                </div>

                <div class="col-12 col-xl-6">
                    <div class="bg-white border rounded p-3 h-100">
                        <div class="fw-semibold mb-2"><i class="bi bi-clipboard-check me-2 text-primary"></i>Configuration check</div>
                        <div v-if="healthError" class="small text-danger">{{ healthError }}</div>
                        <div v-for="item in healthItems" :key="item.label" class="d-flex align-items-start gap-2 small py-1">
                            <i class="bi" :class="item.ok ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'"></i>
                            <div>
                                <div>{{ item.label }}</div>
                                <div class="text-secondary">{{ item.ok ? item.good : item.bad }}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { DxColumn, DxDataGrid, DxEditing, DxRequiredRule } from 'devextreme-vue/data-grid';
import { DxNumberBox } from 'devextreme-vue/number-box';
import { DxSelectBox } from 'devextreme-vue/select-box';
import AppShell from '@/components/common/AppShell.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { notifyTop } from '@/composables/notifyTop';
import { ApiError, callApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Branch, ErrorDetail, JobRole } from '@/types';

interface Health {
    siteAddress: boolean;
    email: boolean;
    emailSender: string;
    video: boolean;
    videoPlayback: boolean;
    ai: boolean;
}

const loading = ref(false);
const saving = ref(false);
const error = ref<ErrorDetail | null>(null);
const branches = ref<Branch[]>([]);
const jobRoles = ref<JobRole[]>([]);
const settings = reactive({ idle_sign_out_minutes: 10, default_pass_mark: 100, fails_before_manager_told: 2, max_quiz_attempts: 0 });
const health = ref<Health | null>(null);
const healthError = ref('');

const healthItems = computed(() => {
    const h = health.value;
    if (!h) return [];
    return [
        { label: 'Site address', ok: h.siteAddress, good: 'Links in emails point at this site.', bad: 'Set APP_URL (Netlify sets URL itself when deployed).' },
        { label: 'Email (Microsoft Graph)', ok: h.email, good: `Invites and reminders are sent from ${h.emailSender}.`, bad: 'Set the four GRAPH_ variables. Until then invites cannot be sent.' },
        { label: 'Video upload (Mux)', ok: h.video, good: 'Authors can upload videos.', bad: 'Set MUX_TOKEN_ID and MUX_TOKEN_SECRET. Linked videos still work.' },
        { label: 'Video playback (Mux signing key)', ok: h.videoPlayback, good: 'Uploaded videos play for signed-in staff only.', bad: 'Set MUX_SIGNING_KEY_ID and MUX_SIGNING_PRIVATE_KEY. Until then uploaded videos cannot be played.' },
        { label: 'AI quiz questions (Anthropic)', ok: h.ai, good: 'Authors can draft quiz questions from a module\'s lessons.', bad: 'Set ANTHROPIC_KEY. Until then questions are written by hand.' },
    ];
});

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [branchRows, jobRows, settingRows] = await Promise.all([
        supabase.from('branches').select('*'),
        supabase.from('job_roles').select('*'),
        supabase.from('app_settings').select('*'),
    ]);
    loading.value = false;
    const failed = branchRows.error ?? jobRows.error ?? settingRows.error;
    if (failed) {
        error.value = { title: 'Settings could not be loaded', detail: failed.message, transient: true };
        return;
    }
    branches.value = branchRows.data ?? [];
    jobRoles.value = jobRows.data ?? [];
    for (const row of settingRows.data ?? []) {
        if (row.key in settings && typeof row.value === 'number') settings[row.key as keyof typeof settings] = row.value;
    }
    try {
        health.value = await callApi<Health>('health');
        healthError.value = '';
    } catch (e) {
        healthError.value = (e as Error).message;
    }
    await loadModels();
};

// The two small lists save a row at a time. Setting e.cancel to a promise makes the grid wait for the answer.
const onInsert = (table: 'branches' | 'job_roles', e: any) => {
    // The id is made here so the grid's new row already has its key when the save succeeds.
    e.data.id = crypto.randomUUID();
    e.data.name = String(e.data.name ?? '').trim();
    e.data.active = e.data.active ?? true;
    e.cancel = (async () => {
        const { error: failed } = await supabase.from(table).insert(e.data);
        if (failed) {
            notifyTop(/duplicate/i.test(failed.message) ? 'That name is already used.' : failed.message, 'error');
            return true;
        }
        notifyTop('Added', 'success');
        return false;
    })();
};

const onUpdate = (table: 'branches' | 'job_roles', e: any) => {
    e.cancel = (async () => {
        const { error: failed } = await supabase.from(table).update(e.newData).eq('id', e.key);
        if (failed) {
            notifyTop(/duplicate/i.test(failed.message) ? 'That name is already used.' : failed.message, 'error');
            return true;
        }
        notifyTop('Saved', 'success');
        return false;
    })();
};

const onSaveSettings = async () => {
    saving.value = true;
    const { error: failed } = await supabase.from('app_settings').upsert(Object.entries(settings).map(([key, value]) => ({ key, value })));
    saving.value = false;
    notifyTop(failed ? failed.message : 'Settings saved', failed ? 'error' : 'success');
};

// --- AI quiz questions: which model writes them -------------------------------
const modelItems = ref<{ id: string; name: string }[]>([]);
const aiModel = ref('');
/** The model in use now; Save is only offered for a different one. */
const savedModel = ref('');
const savingModel = ref(false);
const modelsError = ref('');

// A secondary card: its failure must not blank the screen.
const loadModels = async () => {
    modelsError.value = '';
    try {
        const result = await callApi<{ models: { id: string; name: string }[]; current: string }>('ai-models');
        modelItems.value = result.models;
        savedModel.value = result.current;
        aiModel.value = result.current;
        // The model in use may no longer be offered (a retired one); keep it visible so it can be replaced.
        if (!modelItems.value.some((m) => m.id === result.current)) {
            modelItems.value = [{ id: result.current, name: `${result.current} (not offered by your key)` }, ...modelItems.value];
        }
    } catch (e) {
        const err = e as ApiError;
        modelsError.value = err.detail ? `${err.message} ${err.detail}` : err.message;
    }
};

const onCustomModel = (e: { text?: string; customItem?: unknown }) => {
    const id = (e.text ?? '').trim();
    e.customItem = id ? { id, name: id } : null;
};

const onSaveModel = async () => {
    savingModel.value = true;
    const { error: failed } = await supabase.from('app_settings').upsert({ key: 'ai_model', value: aiModel.value.trim() });
    savingModel.value = false;
    if (failed) {
        notifyTop(failed.message, 'error');
        return;
    }
    savedModel.value = aiModel.value.trim();
    notifyTop(`Quiz questions are now written by ${savedModel.value}`, 'success');
};
</script>
