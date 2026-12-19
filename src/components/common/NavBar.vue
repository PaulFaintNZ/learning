<template>
    <nav class="navbar navbar-expand-lg navbar-dark bg-primary">
        <div class="container-fluid">
            <RouterLink class="navbar-brand d-flex align-items-center me-2 me-lg-4" :to="{ name: 'home' }"
                title="Vending Direct Learning">
                <img src="@/assets/brand/logo-mark.png" alt="Vending Direct" width="36" height="36" class="bg-white rounded p-1 me-2" />
                <span class="fs-5 fw-bold"><i class="bi bi-mortarboard-fill me-2"></i>Learning</span>
            </RouterLink>

            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"
                aria-controls="navbarNav" aria-label="Toggle navigation">
                <span class="navbar-toggler-icon"></span>
            </button>

            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav me-auto">
                    <li v-for="item in items" :key="item.name" class="nav-item mx-2">
                        <RouterLink class="nav-link text-light" active-class="fw-semibold" :to="{ name: item.name }">
                            <i class="bi me-1" :class="item.icon"></i>{{ item.label }}
                        </RouterLink>
                    </li>
                </ul>

                <div class="dropdown">
                    <button class="btn btn-primary dropdown-toggle text-light" type="button" data-bs-toggle="dropdown"
                        aria-expanded="false">
                        <i class="bi bi-person-circle me-1"></i>{{ auth.profile?.full_name || auth.profile?.email }}
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end" style="min-width: 18rem;">
                        <li class="px-3 py-2">
                            <div class="small"><i class="bi bi-envelope me-2 text-primary"></i>{{ auth.profile?.email }}</div>
                            <div v-if="auth.roles.length" class="small text-secondary mt-1">
                                <i class="bi bi-shield-check me-2 text-primary"></i>{{ auth.roles.map(roleLabel).join(', ') }}
                            </div>
                        </li>
                        <li><hr class="dropdown-divider" /></li>
                        <li>
                            <button class="dropdown-item" type="button" @click="onSignOut">
                                <i class="bi bi-box-arrow-right me-2 text-primary"></i>Sign out
                            </button>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { roleLabel } from '@/lib/roles';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();

const items = computed(() => [
    { name: 'home', label: 'My training', icon: 'bi-mortarboard' },
    ...(auth.isTeam ? [{ name: 'team', label: 'Team', icon: 'bi-people' }] : []),
    ...(auth.isExecutive ? [{ name: 'overview', label: 'Overview', icon: 'bi-speedometer2' }] : []),
    ...(auth.isAuthor
        ? [
              { name: 'modules', label: 'Modules', icon: 'bi-collection-play' },
              { name: 'paths', label: 'Paths', icon: 'bi-signpost-split' },
          ]
        : []),
    ...(auth.isManager ? [{ name: 'assignments', label: 'Assignments', icon: 'bi-person-check' }] : []),
    ...(auth.canSignOff ? [{ name: 'signoffs', label: 'Sign-offs', icon: 'bi-patch-check' }] : []),
    ...(auth.isAdmin
        ? [
              { name: 'people', label: 'People', icon: 'bi-people' },
              { name: 'settings', label: 'Settings', icon: 'bi-gear' },
          ]
        : []),
]);

const onSignOut = async () => {
    await auth.signOut();
    // A full page load, so nothing of the signed-in session is left in memory.
    window.location.assign(router.resolve({ name: 'sign-in' }).href);
};
</script>
