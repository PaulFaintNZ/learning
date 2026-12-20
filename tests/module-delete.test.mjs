import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { extname } from 'node:path';
import { mock, test } from 'node:test';

registerHooks({
    resolve(specifier, context, nextResolve) {
        return nextResolve(specifier.startsWith('./') && !extname(specifier) ? `${specifier}.ts` : specifier, context);
    },
});

let state;
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const module = (n, status = 'draft', extra = {}) => ({ id: id(n), title: `Module ${n}`, status, version: 0, published_at: null, ...extra });
const lesson = (n, moduleId, extra = {}) => ({ id: id(n), module_id: moduleId, mux_asset_id: null, mux_upload_id: null, ...extra });
const picture = (n, lessonId) => ({ id: id(n), lesson_id: lessonId, storage_path: `lessons/${lessonId}/${n}.jpg` });

function from(table) {
    let operation = 'select';
    let fields = '';
    const filters = [];
    const query = {
        select(value) { fields = value; return query; },
        delete() { operation = 'delete'; return query; },
        insert(value) { state.audit.push(value); return query; },
        eq(key, value) { filters.push((row) => row[key] === value); return query; },
        is(key, value) { filters.push((row) => row[key] === value); return query; },
        in(key, values) { filters.push((row) => values.includes(row[key])); return query; },
        order() { return query; },
        range(from, to) { query.from = from; query.to = to; return query; },
        maybeSingle() { query.single = true; return query; },
        then(resolve, reject) {
            try {
                let data = [...(state[table] ?? [])].filter((row) => filters.every((filter) => filter(row)));
                if (operation === 'delete') {
                    state[table] = state[table].filter((row) => !data.includes(row));
                }
                if (query.from !== undefined) data = data.slice(query.from, query.to + 1);
                if (fields) data = data.map((row) => Object.fromEntries(fields.split(', ').map((key) => [key, row[key]])));
                if (state.dbError === table) return resolve({ data: null, error: { message: 'Database failed' } });
                return resolve({ data: query.single ? data[0] ?? null : data, error: null });
            } catch (error) {
                return reject(error);
            }
        },
    };
    return query;
}

mock.module(new URL('../netlify/functions/_auth.ts', import.meta.url), { namedExports: {
    AUTHORS: ['author', 'admin'],
    asUuid: (value) => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null,
    readBody: (event) => JSON.parse(event.body ?? '{}'),
    requireUser: async () => state.authError ?? { id: 'author' },
    serviceClient: () => ({
        from,
        storage: { from: (bucket) => ({ remove: async (paths) => {
            state.storage.push({ bucket, paths });
            return { error: state.storageError ? { message: state.storageError } : null };
        } }) },
    }),
} });
mock.module(new URL('../netlify/functions/_mux.ts', import.meta.url), { namedExports: {
    muxConfigured: () => state.muxConfigured ?? true,
    deleteAsset: async (asset) => {
        state.mux.push(asset);
        if (state.muxError) throw new Error(state.muxError);
        state.onMux?.();
    },
    deleteUploadAsset: async (upload) => { state.mux.push(upload); },
} });

const { handler } = await import('../netlify/functions/module-delete.ts');
const request = (moduleIds, httpMethod = 'POST') => handler({ httpMethod, body: JSON.stringify({ moduleIds }), headers: {} });
const reset = (modules = [], lessons = [], pictures = [], history = []) => {
    state = { modules, lessons, lesson_pictures: pictures, module_versions: history, audit: [], mux: [], storage: [] };
};

test('requires an author and valid selected module IDs', async () => {
    reset();
    state.authError = { statusCode: 403, body: '{}' };
    assert.equal((await request([id(1)])).statusCode, 403);
    state.authError = null;
    assert.equal((await request([])).statusCode, 400);
    assert.equal((await request(['invalid'])).statusCode, 400);
    assert.equal((await request([id(1)], 'GET')).statusCode, 405);
});

test('deletes selected drafts with their Mux assets, uploads and pictures', async () => {
    reset([module(1), module(2), module(3)], [
        lesson(11, id(1), { mux_asset_id: 'asset' }),
        lesson(12, id(2), { mux_upload_id: 'upload' }),
    ], [picture(21, id(11)), picture(22, id(11))]);
    const response = await request([id(1), id(2), id(1)]);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { deletedIds: [id(1), id(2)] });
    assert.deepEqual(state.modules, [module(3)]);
    assert.deepEqual(state.mux, ['asset', 'upload']);
    assert.deepEqual(state.storage, [{ bucket: 'content', paths: [picture(21, id(11)).storage_path, picture(22, id(11)).storage_path] }]);
    assert.deepEqual(state.audit.map((entry) => entry.entity_id), [id(1), id(2)]);
});

test('refuses published, retired or previously published drafts before touching any media', async () => {
    for (const protectedModule of [module(2, 'published'), module(2, 'retired'), module(2, 'draft', { version: 1 }), module(2, 'draft', { published_at: '2026-01-01' })]) {
        reset([module(1), protectedModule], [lesson(11, id(1), { mux_asset_id: 'asset' })]);
        assert.equal((await request([id(1), id(2)])).statusCode, 409);
        assert.equal(state.modules.length, 2);
        assert.deepEqual(state.mux, []);
    }
    reset([module(1), module(2)], [lesson(11, id(1), { mux_asset_id: 'asset' })], [], [{ module_id: id(2) }]);
    assert.equal((await request([id(1), id(2)])).statusCode, 409);
    assert.deepEqual(state.mux, []);
});

test('surfaces media errors and leaves the draft available for retry', async () => {
    reset([module(1)], [lesson(11, id(1), { mux_asset_id: 'asset' })], [picture(21, id(11))]);
    state.storageError = 'Storage failed';
    const response = await request([id(1)]);
    assert.equal(response.statusCode, 502);
    assert.match(JSON.parse(response.body).detail, /Storage failed/);
    assert.equal(state.modules.length, 1);
    state.storageError = null;
    assert.equal((await request([id(1)])).statusCode, 200);
    assert.deepEqual(state.modules, []);
});

test('explains missing Mux configuration without deleting the draft or its video', async () => {
    reset([module(1)], [lesson(11, id(1), { mux_asset_id: 'asset' })], [picture(21, id(11))]);
    state.muxConfigured = false;
    const response = await request([id(1)]);
    assert.equal(response.statusCode, 502);
    assert.match(JSON.parse(response.body).detail, /Mux is not configured.*administrator/);
    assert.deepEqual(state.modules, [module(1)]);
    assert.deepEqual(state.mux, []);
    assert.deepEqual(state.storage, []);
    reset([module(1)], [lesson(11, id(1))]);
    state.muxConfigured = false;
    assert.equal((await request([id(1)])).statusCode, 200);
});

test('a concurrently changed module is not deleted, and missing modules are safe to retry', async () => {
    reset([module(1)], [lesson(11, id(1), { mux_asset_id: 'asset' })]);
    state.onMux = () => { state.modules[0].status = 'published'; };
    assert.equal((await request([id(1)])).statusCode, 409);
    assert.equal(state.modules[0].status, 'published');
    reset();
    const response = await request([id(1)]);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { deletedIds: [] });
});
