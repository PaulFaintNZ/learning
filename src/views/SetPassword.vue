<template>
    <main class="learner bg-light min-vh-100 d-flex align-items-center justify-content-center p-3">
        <div class="card shadow-sm" style="width: 100%; max-width: 400px;">
            <div class="card-body p-4">
                <div class="d-flex align-items-center mb-3">
                    <img src="@/assets/brand/logo-mark.png" alt="Vending Direct" width="44" height="44" class="border rounded p-1 me-2" />
                    <div class="fs-5 fw-semibold">Learning</div>
                </div>
                <div class="fs-5 fw-semibold mb-1">{{ isInvite ? 'Welcome. Choose a password' : 'Set your password' }}</div>
                <p class="small text-secondary">You will use it with your email address to sign in to Learning.</p>

                <div v-if="!tokenHash && !auth.session" class="alert alert-warning small">
                    This link has expired or was already used. Ask for a new one from the sign-in screen.
                </div>

                <form v-else @submit.prevent="onSubmit">
                    <div class="mb-3">
                        <label class="form-label small mb-1" for="pw">New password</label>
                        <input id="pw" v-model="password" type="password" class="form-control" minlength="10"
                            autocomplete="new-password" required />
                        <div class="form-text">At least 10 characters.</div>
                    </div>
                    <div class="mb-3">
                        <label class="form-label small mb-1" for="pw2">Repeat it</label>
                        <input id="pw2" v-model="repeat" type="password" class="form-control" autocomplete="new-password" required />
                    </div>
                    <div v-if="error" class="small text-danger mb-3">{{ error }}</div>
                    <button type="submit" class="btn btn-primary w-100" :disabled="busy">Save password</button>
                </form>

                <div class="text-center mt-3">
                    <RouterLink class="btn btn-link btn-sm" :to="{ name: 'sign-in' }">Back to sign in</RouterLink>
                </div>
            </div>
        </div>
    </main>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';

// The email's link carries a one-time token. It is only spent when the form is
// submitted, not when the page opens, so a mail scanner that follows the link
// (Outlook Safe Links does) cannot use it up before the person gets here.
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const tokenHash = typeof route.query.token_hash === 'string' ? route.query.token_hash : '';
const isInvite = route.query.type === 'invite';

const password = ref('');
const repeat = ref('');
const busy = ref(false);
const error = ref('');
let verified = false;

const onSubmit = async () => {
    error.value = '';
    if (password.value !== repeat.value) {
        error.value = 'The two passwords do not match.';
        return;
    }
    busy.value = true;
    try {
        if (tokenHash && !verified) {
            const failed = await auth.signInWithToken(tokenHash, isInvite ? 'invite' : 'recovery');
            if (failed) {
                error.value = `${failed} Ask for a new link from the sign-in screen.`;
                return;
            }
            verified = true;
        }
        const { error: failed } = await supabase.auth.updateUser({ password: password.value });
        if (failed) {
            error.value = failed.message;
            return;
        }
        await auth.loadProfile();
        await router.replace({ name: 'home' });
    } finally {
        busy.value = false;
    }
};
</script>
