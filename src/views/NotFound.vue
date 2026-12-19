<template>
    <main class="bg-light min-vh-100 d-flex flex-column align-items-center justify-content-center text-center p-3">
        <div class="fs-4 fw-semibold text-primary mb-2">Page not found</div>
        <p class="text-secondary">That address doesn't match anything in Vending Direct Learning.</p>
        <RouterLink class="btn btn-primary btn-sm" to="/">Go to My training</RouterLink>
    </main>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router';
</script>
