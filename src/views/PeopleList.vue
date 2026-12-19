<template>
    <AppShell title="People" :active="loading" :error="error" @load="onGetData">
        <div class="container-fluid p-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <SidebarPageHeader heading="People" description="Everyone who can sign in to Learning, where they work, who manages them and what they can do." />
                <button class="btn btn-primary btn-sm text-nowrap" @click="openInvite">
                    <i class="bi bi-person-plus me-1"></i>Invite person
                </button>
            </div>

            <DxDataGrid :data-source="rows" key-expr="id" :show-borders="true" :row-alternation-enabled="true"
                :column-auto-width="true" :state-storing="gridState" no-data-text="No people yet. Use Invite person to add the first.">
                <DxSearchPanel :visible="true" :width="260" />
                <DxHeaderFilter :visible="true" />
                <DxColumnChooser :enabled="true" mode="select" />
                <DxPaging :page-size="50" />
                <DxPager :visible="true" :show-page-size-selector="true" :allowed-page-sizes="[50, 100, 200]" :show-info="true" />
                <DxColumn data-field="full_name" caption="Name" cell-template="name" sort-order="asc" />
                <DxColumn data-field="email" caption="Email" />
                <DxColumn data-field="branch" caption="Branch" :width="160" />
                <DxColumn data-field="jobs" caption="Job roles" />
                <DxColumn data-field="manager" caption="Manager" :width="180" />
                <DxColumn data-field="access" caption="Can also" />
                <DxColumn data-field="start_date" caption="Started" data-type="date" format="dd/MM/yyyy" :width="110" />
                <DxColumn data-field="active" caption="Active" data-type="boolean" :width="90" />
                <template #name="{ data }">
                    <span class="hover-text" @click="openEdit(data.data)">{{ data.data.full_name || '(no name)' }}</span>
                </template>
            </DxDataGrid>
        </div>

        <DxPopup v-model:visible="editorOpen" :width="560" height="auto" :show-title="true" :show-close-button="false">
            <template #title>
                <DialogTitle :icon="form.id ? 'bi-person' : 'bi-person-plus'" :title="form.id ? 'Edit person' : 'Invite person'" @close="editorOpen = false" />
            </template>
            <div class="row g-3">
                <div class="col-md-6">
                    <label class="form-label small mb-1">Name</label>
                    <DxTextBox v-model:value="form.full_name" styling-mode="outlined" />
                </div>
                <div class="col-md-6">
                    <label class="form-label small mb-1">Email</label>
                    <DxTextBox v-model:value="form.email" mode="email" styling-mode="outlined" :read-only="!!form.id" />
                    <div v-if="!form.id" class="form-text">Company or personal, whichever they use.</div>
                </div>
                <div class="col-md-6">
                    <label class="form-label small mb-1">Branch</label>
                    <DxSelectBox :items="branches" value-expr="id" display-expr="name" v-model:value="form.branch_id"
                        :show-clear-button="true" styling-mode="outlined" />
                </div>
                <div class="col-md-6">
                    <label class="form-label small mb-1">Start date</label>
                    <DxDateBox v-model:value="form.start_date" type="date" display-format="dd/MM/yyyy"
                        date-serialization-format="yyyy-MM-dd" :show-clear-button="true" styling-mode="outlined" />
                </div>
                <div class="col-12">
                    <label class="form-label small mb-1">Job roles</label>
                    <DxTagBox :items="jobRoles" value-expr="id" display-expr="name" v-model:value="form.job_role_ids"
                        :search-enabled="true" styling-mode="outlined" placeholder="What they are employed to do" />
                </div>
                <div class="col-12">
                    <label class="form-label small mb-1">Manager</label>
                    <DxSelectBox :items="managerChoices" value-expr="id" display-expr="name" v-model:value="form.manager_id"
                        :search-enabled="true" :show-clear-button="true" styling-mode="outlined" />
                </div>
                <div class="col-12">
                    <label class="form-label small mb-1">Can also</label>
                    <DxTagBox :items="ROLE_OPTIONS" value-expr="value" display-expr="label" v-model:value="form.roles"
                        styling-mode="outlined" placeholder="Nothing extra: a learner" item-template="role">
                        <template #role="{ data }">
                            <div>{{ data.label }}<div class="small text-secondary">{{ data.hint }}</div></div>
                        </template>
                    </DxTagBox>
                </div>
                <div v-if="form.id" class="col-12">
                    <DxCheckBox v-model:value="form.active" text="Active (can sign in)" />
                </div>
            </div>
            <div class="d-flex justify-content-between align-items-center border-top mt-3 pt-3">
                <button v-if="form.id" class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="onResend">
                    <i class="bi bi-envelope me-1"></i>Send a new set-password link
                </button>
                <span v-else></span>
                <div class="d-flex gap-2">
                    <button class="btn btn-outline-secondary btn-sm" @click="editorOpen = false">Cancel</button>
                    <button class="btn btn-primary btn-sm" :disabled="busy" @click="onSubmit">{{ form.id ? 'Save' : 'Send invite' }}</button>
                </div>
            </div>
        </DxPopup>
    </AppShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { DxCheckBox } from 'devextreme-vue/check-box';
import { DxColumn, DxColumnChooser, DxDataGrid, DxHeaderFilter, DxPager, DxPaging, DxSearchPanel } from 'devextreme-vue/data-grid';
import { DxDateBox } from 'devextreme-vue/date-box';
import { DxPopup } from 'devextreme-vue/popup';
import { DxSelectBox } from 'devextreme-vue/select-box';
import { DxTagBox } from 'devextreme-vue/tag-box';
import { DxTextBox } from 'devextreme-vue/text-box';
import AppShell from '@/components/common/AppShell.vue';
import DialogTitle from '@/components/common/DialogTitle.vue';
import SidebarPageHeader from '@/components/common/SidebarPageHeader.vue';
import { useDxGridState } from '@/composables/gridState';
import { notifyTop } from '@/composables/notifyTop';
import { callApi } from '@/lib/api';
import { ROLE_OPTIONS, roleLabel } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import type { AppRole, Branch, ErrorDetail, JobRole, Profile } from '@/types';

type Row = Profile & { branch: string; manager: string; jobs: string; access: string; job_role_ids: string[] };

const auth = useAuthStore();
const gridState = useDxGridState('People:1');

const loading = ref(false);
const busy = ref(false);
const error = ref<ErrorDetail | null>(null);
const rows = ref<Row[]>([]);
const branches = ref<Branch[]>([]);
const jobRoles = ref<JobRole[]>([]);

const onGetData = async () => {
    loading.value = true;
    error.value = null;
    const [people, branchRows, jobRows, held] = await Promise.all([
        supabase.from('profiles').select('*'),
        supabase.from('branches').select('*').order('name'),
        supabase.from('job_roles').select('*').order('name'),
        supabase.from('profile_job_roles').select('*'),
    ]);
    loading.value = false;
    const failed = people.error ?? branchRows.error ?? jobRows.error ?? held.error;
    if (failed) {
        error.value = { title: 'People could not be loaded', detail: failed.message, transient: true };
        return;
    }
    branches.value = (branchRows.data ?? []).filter((b) => b.active);
    jobRoles.value = (jobRows.data ?? []).filter((j) => j.active);
    const branchName = new Map((branchRows.data ?? []).map((b) => [b.id, b.name]));
    const jobName = new Map((jobRows.data ?? []).map((j) => [j.id, j.name]));
    const personName = new Map((people.data ?? []).map((p) => [p.id, p.full_name || p.email]));
    rows.value = (people.data ?? []).map((p) => {
        const jobIds = (held.data ?? []).filter((h) => h.profile_id === p.id).map((h) => h.job_role_id);
        return {
            ...p,
            branch: (p.branch_id && branchName.get(p.branch_id)) || '',
            manager: (p.manager_id && personName.get(p.manager_id)) || '',
            jobs: jobIds.map((id) => jobName.get(id) ?? '').filter(Boolean).sort().join(', '),
            access: p.roles.map(roleLabel).join(', '),
            job_role_ids: jobIds,
        };
    });
};

// --- Invite and edit ----------------------------------------------------------
const editorOpen = ref(false);
const blank = {
    id: '',
    email: '',
    full_name: '',
    branch_id: null as string | null,
    manager_id: null as string | null,
    start_date: null as string | null,
    roles: [] as AppRole[],
    job_role_ids: [] as string[],
    active: true,
};
const form = reactive({ ...blank });

/** Anyone active can be a manager, except the person themselves. */
const managerChoices = computed(() =>
    rows.value.filter((p) => p.active && p.id !== form.id).map((p) => ({ id: p.id, name: p.full_name || p.email })).sort((a, b) => a.name.localeCompare(b.name)));

const openInvite = () => {
    Object.assign(form, { ...blank, roles: [], job_role_ids: [] });
    editorOpen.value = true;
};
const openEdit = (row: Row) => {
    Object.assign(form, {
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        branch_id: row.branch_id,
        manager_id: row.manager_id,
        start_date: row.start_date,
        roles: [...row.roles],
        job_role_ids: [...row.job_role_ids],
        active: row.active,
    });
    editorOpen.value = true;
};

const onInvite = async () => {
    if (!form.email.trim()) {
        notifyTop('Enter an email address.', 'warning');
        return;
    }
    const { resent } = await callApi<{ resent: boolean }>('invite-user', {
        email: form.email,
        full_name: form.full_name,
        roles: form.roles,
        branch_id: form.branch_id,
        manager_id: form.manager_id,
        start_date: form.start_date,
        job_role_ids: form.job_role_ids,
    });
    notifyTop(resent ? `${form.email} already has an account, so a new set-password link was sent.` : `Invite sent to ${form.email}`, 'success', 4000);
};

const onSave = async () => {
    // An admin can't remove their own admin access or deactivate themselves and lock everyone out of this screen.
    if (form.id === auth.profile?.id && (!form.roles.includes('admin') || !form.active)) {
        throw new Error('You cannot remove your own administrator access.');
    }
    const { error: failed } = await supabase
        .from('profiles')
        .update({
            full_name: form.full_name.trim(),
            branch_id: form.branch_id,
            manager_id: form.manager_id,
            start_date: form.start_date,
            roles: form.roles,
            active: form.active,
        })
        .eq('id', form.id);
    if (failed) throw new Error(failed.message);
    // Job roles: replace the set.
    const cleared = await supabase.from('profile_job_roles').delete().eq('profile_id', form.id);
    if (cleared.error) throw new Error(cleared.error.message);
    if (form.job_role_ids.length) {
        const added = await supabase.from('profile_job_roles').insert(form.job_role_ids.map((job_role_id) => ({ profile_id: form.id, job_role_id })));
        if (added.error) throw new Error(added.error.message);
    }
    notifyTop('Person saved', 'success');
    if (form.id === auth.profile?.id) await auth.loadProfile();
};

const onSubmit = async () => {
    busy.value = true;
    try {
        if (form.id) await onSave();
        else await onInvite();
        editorOpen.value = false;
        await onGetData();
    } catch (e) {
        notifyTop((e as Error).message, 'error', 5000);
    } finally {
        busy.value = false;
    }
};

const onResend = async () => {
    busy.value = true;
    try {
        await callApi('invite-user', { email: form.email, full_name: form.full_name });
        notifyTop(`A new set-password link was sent to ${form.email}`, 'success', 4000);
    } catch (e) {
        notifyTop((e as Error).message, 'error', 5000);
    } finally {
        busy.value = false;
    }
};
</script>
