/**
 * Saved grid layout, kept in localStorage under a versioned key such as
 * 'Modules:1'. Bump the number when columns are added, removed or renamed,
 * otherwise users' saved layouts hide the change (same rule as VMP_Vue's
 * useDxGridState).
 */
export function useDxGridState(key: string) {
    const storageKey = `vd-learning.grid.${key}`;
    return {
        enabled: true,
        type: 'custom' as const,
        customLoad: () => {
            try {
                return JSON.parse(localStorage.getItem(storageKey) ?? 'null') ?? {};
            } catch {
                return {};
            }
        },
        customSave: (state: unknown) => {
            try {
                // Selection and search text are per-visit, not part of the layout.
                const { selectedRowKeys: _s, searchText: _t, ...layout } = (state ?? {}) as Record<string, unknown>;
                localStorage.setItem(storageKey, JSON.stringify(layout));
            } catch {
                /* storage unavailable: layout just isn't remembered */
            }
        },
    };
}
