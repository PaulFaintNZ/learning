<script setup lang="ts">
import { ref, watch } from "vue";

import type { MenuItem } from '@/types';

const props = defineProps<{ active: string; menuItems: MenuItem[] }>();
const activeItem = ref(props.active);

watch(() => props.active, (newActive) => {
  activeItem.value = newActive;
});
</script>

<template>
  <div class="bg-white border-end" style="width: 180px; min-width: 180px;">
    <div class="side-nav">
      <ul class="nav flex-column custom-nav mt-1 ps-1">
        <!-- Dynamic Menu Items -->
        <li v-for="(item, index) in menuItems" :key="index" class="nav-item mw-100">
          <a
            :href="item.hash"
            class="nav-link d-flex align-items-center text-truncate"
            :class="{ active: activeItem === item.hash }"
                      >
            <i :class="['bi', item.icon, 'text-primary', 'me-2']"></i>
            {{ item.label }}
            <span v-if="item.badge" class="badge rounded-pill ms-auto fw-normal"
              :class="item.badgeClass ?? 'bg-danger'">{{ item.badge }}</span>
          </a>
        </li>
      </ul>
      <slot name="footer" />
    </div>
  </div>
</template>


<style scoped>
.side-nav {
    position: sticky;
    top: 64px;
    left: 0;
    width: 100%;
}
</style>
