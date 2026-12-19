import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { AppRole, Profile } from '@/types';

/**
 * Who is signed in. Everyone active is a learner; `roles` on their profile adds
 * what else they can do. The UI uses the roles to hide what a user can't do,
 * but row-level security is what enforces it.
 */
export const useAuthStore = defineStore('auth', () => {
    const session = ref<Session | null>(null);
    const profile = ref<Profile | null>(null);
    let started: Promise<void> | null = null;

    const loadProfile = async () => {
        const id = session.value?.user.id;
        if (!id) {
            profile.value = null;
            return;
        }
        const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
        profile.value = data ?? null;
    };

    /** Restore the session once, then keep it in step with Supabase. */
    const init = (): Promise<void> => {
        if (!started) {
            started = (async () => {
                const { data } = await supabase.auth.getSession();
                session.value = data.session;
                await loadProfile();
                supabase.auth.onAuthStateChange((_event, next) => {
                    const changed = next?.user.id !== session.value?.user.id;
                    session.value = next;
                    if (changed) void loadProfile();
                });
            })();
        }
        return started;
    };

    /** Drops a session whose account has been deactivated. Returns the message to show, or null when all is well. */
    const rejectInactive = async (): Promise<string | null> => {
        if (profile.value?.active) return null;
        await supabase.auth.signOut();
        session.value = null;
        profile.value = null;
        return 'This account is not active. Ask your manager or an administrator.';
    };

    const signIn = async (email: string, password: string): Promise<string | null> => {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) return error.message;
        session.value = data.session;
        await loadProfile();
        return rejectInactive();
    };

    /** Signs in with the one-time token from an invite or password-reset email. */
    const signInWithToken = async (tokenHash: string, type: 'invite' | 'recovery'): Promise<string | null> => {
        const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error || !data.session) return error?.message ?? 'This link has expired or was already used.';
        session.value = data.session;
        await loadProfile();
        return rejectInactive();
    };

    /** Resolves with `promise`, or rejects if it takes longer than `ms` (a sign-out must never leave the user stuck). */
    const within = <T>(promise: Promise<T>, ms: number): Promise<T> =>
        Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), ms))]);

    const signOut = async () => {
        // End the session on this device only: someone signing out of a shared branch computer must not be
        // signed out of their phone. If Supabase is slow or unreachable, clear it by hand regardless.
        try {
            await within(supabase.auth.signOut({ scope: 'local' }), 4000);
        } catch { /* cleared by hand below */ }
        for (const key of Object.keys(localStorage)) {
            if (/^sb-.+-auth-token/.test(key)) localStorage.removeItem(key);
        }
        session.value = null;
        profile.value = null;
    };

    const roles = computed<AppRole[]>(() => (profile.value?.active ? profile.value.roles : []));
    const has = (role: AppRole) => roles.value.includes(role);

    return {
        session,
        profile,
        roles,
        isSignedIn: computed(() => !!session.value && !!profile.value?.active),
        isAdmin: computed(() => has('admin')),
        isAuthor: computed(() => has('author') || has('admin')),
        isManager: computed(() => has('manager') || has('admin')),
        isTrainer: computed(() => has('trainer')),
        /** Managers, trainers and admins can sign people off (which people is decided per module, in the database). */
        canSignOff: computed(() => has('manager') || has('trainer') || has('admin')),
        /** Can see other people's progress (which people is decided by the database). */
        isTeam: computed(() => has('manager') || has('trainer') || has('executive') || has('admin')),
        isExecutive: computed(() => has('executive') || has('admin')),
        init,
        signIn,
        signInWithToken,
        signOut,
        loadProfile,
    };
});
