<template>
    <div class="container m-0 p-0 pb-1">
        <div class="row align-items-start">
            <div class="col align-items-center mt-1">
                <h4 class="m-0 fw-normal">{{ heading }}</h4>
                <small v-if="description" class="text-secondary mt-0">{{ description }}</small>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">

const props = defineProps<{
    heading: string;
    description?: string; // optional, and the layout will adjust accordingly
    icon?: string;
}>();
</script>

<style scoped>
.container {
    margin-top: 10px;
}

p {
    margin-bottom: 0;
}

small {
    display: block;
    margin-top: 0;
    padding: 0;
}
</style>
