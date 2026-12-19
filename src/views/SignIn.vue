<template>
    <main class="learner bg-light min-vh-100 d-flex flex-column flex-lg-row">
        <section class="welcome text-white position-relative overflow-hidden d-flex align-items-center p-4 p-lg-5 flex-lg-grow-1">
            <i class="bi bi-mortarboard-fill welcome-watermark" aria-hidden="true"></i>
            <div class="position-relative mx-auto w-100" style="max-width: 460px;">
                <img src="@/assets/brand/logo-mark.png" alt="Vending Direct" width="64" height="64" class="bg-white rounded p-1 mb-3" />
                <h1 class="fs-2 fw-bold mb-2">Vending Direct Learning</h1>
                <p class="fs-5 mb-0 opacity-75">Everything you need to do your job well, and to be cleared to work on your own.</p>

                <ul class="list-unstyled mt-4 mb-0 d-none d-lg-block">
                    <li class="d-flex align-items-start mb-3">
                        <i class="bi bi-play-btn-fill fs-3 me-3"></i>
                        <div>
                            <div class="fw-semibold">Watch and follow along</div>
                            <div class="small opacity-75">Short videos, step-by-step pictures and procedures for every task.</div>
                        </div>
                    </li>
                    <li class="d-flex align-items-start mb-3">
                        <i class="bi bi-patch-check-fill fs-3 me-3"></i>
                        <div>
                            <div class="fw-semibold">Show you know it</div>
                            <div class="small opacity-75">Quick quizzes, then your manager signs you off.</div>
                        </div>
                    </li>
                    <li class="d-flex align-items-start">
                        <i class="bi bi-graph-up-arrow fs-3 me-3"></i>
                        <div>
                            <div class="fw-semibold">See where you stand</div>
                            <div class="small opacity-75">What is done, what is next and when it is due.</div>
                        </div>
                    </li>
                </ul>
            </div>
        </section>

        <section class="d-flex align-items-center justify-content-center p-3 p-lg-5 flex-lg-grow-1">
        <div class="card shadow-sm" style="width: 100%; max-width: 400px;">
            <div class="card-body p-4">
                <div class="mb-4">
                    <div class="fs-4 fw-semibold">{{ mode === 'sign-in' ? 'Welcome back' : 'Reset your password' }}</div>
                    <small class="text-secondary">{{ mode === 'sign-in' ? 'Sign in to see your training.' : 'We will email you a link to choose a new one.' }}</small>
                </div>

                <div v-if="!isSupabaseConfigured" class="alert alert-warning small">
                    Supabase is not configured. Copy <code>.env.example</code> to <code>.env</code> and set
                    <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.
                </div>

                <form @submit.prevent="onSubmit">
                    <div class="mb-3">
                        <label class="form-label small mb-1" for="email">Email</label>
                        <input id="email" v-model="email" type="email" class="form-control" autocomplete="username" required />
                    </div>
                    <div v-if="mode === 'sign-in'" class="mb-3">
                        <label class="form-label small mb-1" for="password">Password</label>
                        <input id="password" v-model="password" type="password" class="form-control"
                            autocomplete="current-password" required />
                    </div>

                    <div v-if="message" class="small mb-3" :class="failed ? 'text-danger' : 'text-success'">{{ message }}</div>

                    <button type="submit" class="btn btn-primary w-100" :disabled="busy">
                        {{ mode === 'sign-in' ? 'Sign in' : 'Email me a reset link' }}
                    </button>
                </form>

                <div class="text-center mt-3">
                    <button type="button" class="btn btn-link btn-sm" @click="toggleMode">
                        {{ mode === 'sign-in' ? 'Forgot password?' : 'Back to sign in' }}
                    </button>
                </div>
            </div>
        </div>
        </section>
    </main>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { callApi } from '@/lib/api';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const mode = ref<'sign-in' | 'reset'>('sign-in');
const email = ref('');
const password = ref('');
const busy = ref(false);
const message = ref('');
const failed = ref(false);

const toggleMode = () => {
    mode.value = mode.value === 'sign-in' ? 'reset' : 'sign-in';
    message.value = '';
};

const onSubmit = async () => {
    busy.value = true;
    message.value = '';
    failed.value = false;
    try {
        if (mode.value === 'sign-in') {
            const error = await auth.signIn(email.value, password.value);
            if (error) {
                failed.value = true;
                message.value = error;
                return;
            }
            const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/';
            await router.replace(next);
        } else {
            // The reset email is sent by our own function through Microsoft Graph, not by Supabase.
            await callApi('password-reset', { email: email.value.trim() });
            message.value = 'If that address has an account, a reset link is on its way.';
        }
    } catch (e) {
        failed.value = true;
        message.value = (e as Error).message;
    } finally {
        busy.value = false;
    }
};
</script>

<style scoped>
.welcome {
    background: linear-gradient(135deg, var(--bs-primary) 0%, var(--bs-primary-text-emphasis) 100%);
}

.welcome-watermark {
    position: absolute;
    right: -2rem;
    bottom: -3rem;
    font-size: 18rem;
    line-height: 1;
    opacity: 0.12;
}
</style>
