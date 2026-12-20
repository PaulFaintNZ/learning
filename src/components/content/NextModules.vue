<template>
    <div v-if="items.length" class="mt-4">
        <h5 class="mb-2">What to learn next</h5>
        <div class="row g-2">
            <div v-for="item in items" :key="item.id" class="col-12 col-md-6">
                <RouterLink :to="{ name: 'learn', params: { id: item.id } }" class="text-decoration-none text-body">
                    <div class="card module-card h-100">
                        <div class="card-body py-2">
                            <div class="d-flex justify-content-between align-items-start gap-2">
                                <div class="small text-secondary">{{ item.reason === 'path' ? 'Next on your path' : 'Related' }}</div>
                                <span v-if="item.done" class="badge text-secondary bg-success-subtle">Done</span>
                            </div>
                            <div class="fw-semibold">{{ item.title }}</div>
                            <div v-if="item.summary" class="small text-secondary">{{ item.summary }}</div>
                        </div>
                    </div>
                </RouterLink>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
/**
 * Shown when someone finishes a module: the next unfinished module on their job role's path, then the modules the author
 * marked as related. Suggestions only; nothing is assigned. What a learner may read is decided by row-level security,
 * so draft and retired modules never appear.
 */
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';

interface Suggestion {
    id: string;
    title: string;
    summary: string;
    reason: 'path' | 'related';
    done: boolean;
}

const props = defineProps<{ moduleId: string }>();
const auth = useAuthStore();
const items = ref<Suggestion[]>([]);

onMounted(async () => {
    const me = auth.profile?.id;
    if (!me) return;
    const [related, roles] = await Promise.all([
        supabase.from('module_related').select('related_id').eq('module_id', props.moduleId).order('position'),
        supabase.from('profile_job_roles').select('job_role_id').eq('profile_id', me),
    ]);

    // For each path this module is on, the modules after it.
    const laterOnPath: string[][] = [];
    const roleIds = (roles.data ?? []).map((r) => r.job_role_id);
    if (roleIds.length) {
        const { data: paths } = await supabase.from('paths').select('id').in('job_role_id', roleIds).eq('active', true);
        const pathIds = (paths ?? []).map((p) => p.id);
        const { data: steps } = pathIds.length
            ? await supabase.from('path_modules').select('path_id, module_id, position').in('path_id', pathIds).order('position')
            : { data: [] };
        for (const pathId of pathIds) {
            const order = (steps ?? []).filter((s) => s.path_id === pathId).map((s) => s.module_id);
            const at = order.indexOf(props.moduleId);
            if (at >= 0) laterOnPath.push(order.slice(at + 1));
        }
    }

    const relatedIds = (related.data ?? []).map((r) => r.related_id);
    const ids = [...new Set([...laterOnPath.flat(), ...relatedIds])];
    if (!ids.length) return;

    const [modules, competencies] = await Promise.all([
        supabase.from('modules').select('id, title, summary').in('id', ids).eq('status', 'published'),
        supabase.from('competencies').select('module_id, status').eq('profile_id', me).in('module_id', ids),
    ]);
    const byId = new Map((modules.data ?? []).map((m) => [m.id, m]));
    const done = new Set((competencies.data ?? []).filter((c) => c.status === 'competent' || c.status === 'quiz_passed').map((c) => c.module_id));

    const out: Suggestion[] = [];
    const add = (id: string, reason: Suggestion['reason']) => {
        const m = byId.get(id);
        if (m && !out.some((o) => o.id === id)) out.push({ id, title: m.title, summary: m.summary, reason, done: done.has(id) });
    };
    // The first unfinished module on each path comes first.
    for (const later of laterOnPath) {
        const next = later.find((id) => byId.has(id) && !done.has(id));
        if (next) add(next, 'path');
    }
    for (const id of relatedIds) add(id, 'related');
    // Ones already done go last.
    items.value = [...out.filter((o) => !o.done), ...out.filter((o) => o.done)];
});
</script>
