<template>
    <div class="d-flex justify-content-between">
        <div class="d-flex align-items-center gap-2">
            <i v-if="icon" class="bi text-primary me-2 fs-4" :class="icon"></i>
            <span class="fs-5 fw-semibold"><slot>{{ title }}</slot></span>
        </div>
        <div class="d-flex align-items-center gap-2">
            <slot name="actions" />
            <button type="button" class="btn btn-light bi bi-x-lg fw-bold" aria-label="Close"
                @click="emit('close')"></button>
        </div>
    </div>
</template>

<script setup lang="ts">
/** The title bar of a dialog: icon, title and the X that closes it. */
defineProps<{
    /** Bootstrap icon class, e.g. 'bi-truck'. */
    icon?: string;
    title?: string;
}>();

const emit = defineEmits<{ (e: 'close'): void }>();
</script>
