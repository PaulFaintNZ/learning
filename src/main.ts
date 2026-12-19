import '~bootstrap-icons/font/bootstrap-icons.css';
import '@/scss/styles.scss';

// DevExtreme: base theme, then the shared VMP_Vue theme file on top (the same file Reports uses).
import 'devextreme/dist/css/dx.light.css';
import '@/assets/dx.generic.vdl.css';
// Last: the few styles specific to Learning.
import '@/scss/brand.scss';

import 'bootstrap';
import config from 'devextreme/core/config';
import { createPinia } from 'pinia';
import { createApp } from 'vue';

import App from './App.vue';
import router from './router';

config({ licenseKey: `${import.meta.env.VITE_DX_LICENCE ?? ''}`, forceIsoDateParsing: true });

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
