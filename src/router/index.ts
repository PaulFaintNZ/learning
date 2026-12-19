import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const router = createRouter({
    history: createWebHistory(),
    routes: [
        // My training: what every member of staff sees first.
        { path: '/', name: 'home', component: () => import('@/views/MyTraining.vue') },
        { path: '/sign-in', name: 'sign-in', component: () => import('@/views/SignIn.vue'), meta: { public: true } },
        // Invite and password-reset emails land here with a one-time token in the address.
        { path: '/set-password', name: 'set-password', component: () => import('@/views/SetPassword.vue'), meta: { public: true } },
        // A module as a learner works through it.
        { path: '/learn/:id', name: 'learn', component: () => import('@/views/ModuleLearn.vue'), props: true },
        // Authoring.
        { path: '/modules', name: 'modules', component: () => import('@/views/ModulesList.vue'), meta: { author: true } },
        { path: '/modules/:id', name: 'module', component: () => import('@/views/ModuleEdit.vue'), props: true, meta: { author: true } },
        { path: '/paths', name: 'paths', component: () => import('@/views/PathsList.vue'), meta: { author: true } },
        { path: '/paths/:id', name: 'path', component: () => import('@/views/PathEdit.vue'), props: true, meta: { author: true } },
        // Managing people's training.
        { path: '/assignments', name: 'assignments', component: () => import('@/views/AssignmentsList.vue'), meta: { manager: true } },
        { path: '/signoffs', name: 'signoffs', component: () => import('@/views/SignoffsList.vue'), meta: { signoff: true } },
        // Where people stand: a manager's or trainer's team, and the whole business for executives.
        { path: '/team', name: 'team', component: () => import('@/views/TeamList.vue'), meta: { team: true } },
        { path: '/team/:id', name: 'person', component: () => import('@/views/PersonDetail.vue'), props: true, meta: { team: true } },
        { path: '/overview', name: 'overview', component: () => import('@/views/OverviewPage.vue'), meta: { executive: true } },
        // Administration.
        { path: '/people', name: 'people', component: () => import('@/views/PeopleList.vue'), meta: { admin: true } },
        { path: '/settings', name: 'settings', component: () => import('@/views/AppSettings.vue'), meta: { admin: true } },
        { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFound.vue'), meta: { public: true } },
    ],
    scrollBehavior: (to) => (to.hash ? undefined : { top: 0 }),
});

router.beforeEach(async (to) => {
    const auth = useAuthStore();
    await auth.init();
    if (to.meta.public) return true;
    if (!auth.isSignedIn) return { name: 'sign-in', query: to.fullPath === '/' ? {} : { next: to.fullPath } };
    if (to.meta.admin && !auth.isAdmin) return { name: 'home' };
    if (to.meta.author && !auth.isAuthor) return { name: 'home' };
    if (to.meta.manager && !auth.isManager) return { name: 'home' };
    if (to.meta.signoff && !auth.canSignOff) return { name: 'home' };
    if (to.meta.team && !auth.isTeam) return { name: 'home' };
    if (to.meta.executive && !auth.isExecutive) return { name: 'home' };
    return true;
});

// A screen is a separate file the browser fetches when it is first opened. A tab left open across a deploy still asks for
// the old file names, which no longer exist, and the navigation fails quietly (a click that seems to do nothing). Load the
// new version at the place being opened instead, once, so a real outage cannot loop.
const STALE_BUILD = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;
const reloadForNewVersion = (target: string) => {
    const last = Number(sessionStorage.getItem('Learning:reloaded') ?? 0);
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem('Learning:reloaded', String(Date.now()));
    window.location.assign(target);
};
router.onError((error, to) => {
    if (STALE_BUILD.test(String((error as Error)?.message ?? error))) reloadForNewVersion(to.fullPath);
});
window.addEventListener('vite:preloadError', () => reloadForNewVersion(window.location.href));

export default router;
