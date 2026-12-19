<template>
    <main class="bg-light">
        <article class="min-vh-100 d-flex flex-column">
            <NavBar class="sticky-top"></NavBar>

            <aside v-if="error" class="px-2 mx-2 flex-grow-1 d-flex flex-column align-items-center justify-content-center text-center">
                <div class="mb-4">
                    <div class="fs-5 fw-semibold text-danger">{{ error.title }}!</div>
                    <p class="fs-6">{{ error.detail }}</p>
                </div>
                <div>
                    <button v-if="error.transient" class="btn btn-outline-secondary me-2" :disabled="active"
                        @click="emit('load')">Retry</button>
                    <RouterLink :to="error.url || '/'" class="btn btn-primary">Go Home</RouterLink>
                </div>
            </aside>
            <template v-else>
                <slot name="nav"></slot>
                <slot></slot>
            </template>
        </article>
    </main>
</template>

<script setup lang="ts">
/**
 * Page chrome: nav bar, page title, and the page-level error state.
 * Same contract as VendPortal's AppShell (`title`, `active`, `error`, `@load`).
 */
import { onMounted, watchEffect } from 'vue';
import { RouterLink } from 'vue-router';
import NavBar from '@/components/common/NavBar.vue';
import type { ErrorDetail } from '@/types';

const props = defineProps<{
    title?: string;
    active?: boolean;
    error?: ErrorDetail | null;
}>();
const emit = defineEmits(['load']);

watchEffect(() => {
    document.title = props.title ? `${props.title} · Vending Direct Learning` : 'Vending Direct Learning';
});
onMounted(() => emit('load'));
</script>
