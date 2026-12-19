import { ref, type Directive } from 'vue';
import type HoverTooltip from '@/components/common/HoverTooltip.vue';

/**
 * Composable that provides a shared HoverTooltip ref, mouse helpers, and a `v-tooltip` directive.
 *
 * Usage:
 * ```vue
 * <template>
 *   <i class="bi bi-info" v-tooltip="'Some <strong>HTML</strong> text'" />
 *   <HoverTooltip ref="gridTooltipRef" />
 * </template>
 *
 * <script setup>
 * import { useGridTooltip } from '@/composables/useGridTooltip';
 * const { gridTooltipRef, vTooltip } = useGridTooltip();
 * </script>
 * ```
 *
 * For dynamic / computed tooltip content you can still use the manual helpers:
 * ```vue
 * <span @mouseenter="showGridTooltip($event, `Total: <strong>${total}</strong>`)"
 *       @mouseleave="hideGridTooltip">…</span>
 * ```
 */
export function useVTooltip() {
    const gridTooltipRef = ref<InstanceType<typeof HoverTooltip>>();

    const showGridTooltip = (event: MouseEvent, html: string) => gridTooltipRef.value?.show(event, html);
    const hideGridTooltip = () => gridTooltipRef.value?.hide();

    /**
     * Custom directive – attach with `v-tooltip="'html string'"`. In a menu use `v-tooltip.left`,
     * so the tooltip opens beside the item rather than over the items above it.
     */
    const vTooltip: Directive<HTMLElement, string> = {
        mounted(el, binding) {
            (el as any).__tooltipHtml = binding.value;
            const prefer = binding.modifiers.left ? 'left' : 'top';
            el.addEventListener('mouseenter', (e: MouseEvent) => {
                const html = (el as any).__tooltipHtml;
                if (html) gridTooltipRef.value?.show(e, html, prefer);
            });
            el.addEventListener('mouseleave', () => {
                gridTooltipRef.value?.hide();
            });
        },
        updated(el, binding) {
            (el as any).__tooltipHtml = binding.value;
        },
    };

    return { gridTooltipRef, showGridTooltip, hideGridTooltip, vTooltip };
}
