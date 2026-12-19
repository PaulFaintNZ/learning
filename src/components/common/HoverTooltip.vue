<template>
    <Teleport to="body">
        <div v-if="tooltip.visible" ref="tooltipEl" class="hover-tooltip" :class="[placementClass, { 'hover-tooltip--show': tooltip.show }]"
            :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }">
            <div class="hover-tooltip__arrow" :style="arrowStyle"></div>
            <div class="hover-tooltip__content" v-html="tooltip.content"></div>
        </div>
    </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue';

type Placement = 'top' | 'bottom' | 'left' | 'right';

const tooltip = ref<{ visible: boolean; show: boolean; content: string; x: number; y: number; arrowX: number; arrowY: number; placement: Placement }>({
    visible: false, show: false, content: '', x: 0, y: 0, arrowX: 0, arrowY: 0, placement: 'top',
});

const tooltipEl = ref<HTMLElement | null>(null);
const placementClass = computed(() => `hover-tooltip--${tooltip.value.placement}`);
const arrowStyle = computed(() => (tooltip.value.placement === 'left' || tooltip.value.placement === 'right'
    ? { top: tooltip.value.arrowY + 'px' }
    : { left: tooltip.value.arrowX + 'px' }));

const OFFSET = 8; // gap between tooltip and target

/** `prefer` is 'left' for a target in a menu, where a tooltip above would cover the other items. */
const show = async (event: MouseEvent, html: string, prefer: Placement = 'top') => {
    const target = event.currentTarget as HTMLElement;
    if (!target) return;

    // Make visible (opacity 0) so we can measure
    tooltip.value = { visible: true, show: false, content: html, x: -9999, y: -9999, arrowX: 0, arrowY: 0, placement: 'top' };

    await nextTick();

    const el = tooltipEl.value;
    if (!el) return;

    // A picture sizes the tooltip, so wait for it before measuring.
    await Promise.all([...el.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined)));

    const rect = target.getBoundingClientRect();
    const tipRect = el.getBoundingClientRect();

    /** Beside the target, centred on it but kept inside the window. */
    const placeBeside = (side: 'left' | 'right') => {
        const y = Math.max(4, Math.min(rect.top + rect.height / 2 - tipRect.height / 2, window.innerHeight - tipRect.height - 4));
        const arrowInset = Math.min(10, tipRect.height / 2);
        tooltip.value.x = side === 'left' ? rect.left - tipRect.width - OFFSET : rect.right + OFFSET;
        tooltip.value.y = y;
        tooltip.value.arrowY = Math.max(arrowInset, Math.min(rect.top + rect.height / 2 - y, tipRect.height - arrowInset));
        tooltip.value.placement = side;
        requestAnimationFrame(() => { tooltip.value.show = true; });
    };
    const fitsLeft = rect.left - tipRect.width - OFFSET >= 4;
    const fitsRight = rect.right + tipRect.width + OFFSET <= window.innerWidth - 4;

    // Beside the target when asked for and there is room; otherwise above or below as usual
    if (prefer === 'left' && fitsLeft) {
        placeBeside('left');
        return;
    }

    // A tall tooltip (a report's picture) fits neither above nor below a row; it goes to the side instead of off the window.
    const fitsAbove = rect.top - tipRect.height - OFFSET >= 4;
    const fitsBelow = rect.bottom + tipRect.height + OFFSET <= window.innerHeight - 4;
    if (!fitsAbove && !fitsBelow && (fitsRight || fitsLeft)) {
        placeBeside(fitsRight ? 'right' : 'left');
        return;
    }

    // Try top first, flip to bottom if not enough room
    let placement: Placement = 'top';
    let y = rect.top - tipRect.height - OFFSET;
    if (y < 4) {
        placement = 'bottom';
        y = rect.bottom + OFFSET;
    }

    // Centre horizontally on the target, clamp to viewport
    let x = rect.left + rect.width / 2 - tipRect.width / 2;
    x = Math.max(4, Math.min(x, window.innerWidth - tipRect.width - 4));

    tooltip.value.x = x;
    tooltip.value.y = y;
    const arrowInset = Math.min(10, tipRect.width / 2);
    tooltip.value.arrowX = Math.max(arrowInset, Math.min(
        rect.left + rect.width / 2 - x,
        tipRect.width - arrowInset,
    ));
    tooltip.value.placement = placement;

    // Trigger fade-in on next frame
    requestAnimationFrame(() => { tooltip.value.show = true; });
};

const hide = () => {
    tooltip.value.visible = false;
    tooltip.value.show = false;
};

defineExpose({ show, hide });
</script>

<style>
/* A report preview is a page, so its tooltip is wider than a line of help text. Unscoped: the image arrives as v-html.
   The extra class keeps it stronger than the scoped max-width below, which it otherwise ties with. */
.hover-tooltip .hover-tooltip__content:has(.hover-tooltip__image) {
    max-width: none;
}

.hover-tooltip__image {
    display: block;
    max-width: 420px;
    /* Leaves room for the tooltip's padding and caption, so the whole tooltip fits in the window. */
    max-height: calc(100vh - 100px);
    border: 1px solid var(--bs-border-color);
}
</style>

<style scoped>
.hover-tooltip {
    --tooltip-background: #f8f9fa;
    position: fixed;
    z-index: 99999;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s ease;
}

.hover-tooltip--show {
    opacity: 1;
}

.hover-tooltip__content {
    background: var(--tooltip-background);
    color: #212529;
    border: 1px solid var(--cui-info-border-subtle, #9eeaf9);
    padding: 6px 10px;
    border-radius: 4px;
    font-size: 0.8rem;
    max-width: 280px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
    line-height: 1.4;
}

.hover-tooltip__arrow {
    position: absolute;
    width: 0;
    height: 0;
    border-style: solid;
    transform: translateX(-50%);
}

/* Arrow when tooltip is above target — arrow points down */
.hover-tooltip--top .hover-tooltip__arrow {
    bottom: -6px;
    border-width: 6px 6px 0 6px;
    border-color: var(--tooltip-background) transparent transparent transparent;
}

/* Arrow when tooltip is below target — arrow points up */
.hover-tooltip--bottom .hover-tooltip__arrow {
    top: -6px;
    border-width: 0 6px 6px 6px;
    border-color: transparent transparent var(--tooltip-background) transparent;
}

/* Arrow when tooltip is to the left of the target — arrow points right */
.hover-tooltip--left .hover-tooltip__arrow {
    right: -6px;
    border-width: 6px 0 6px 6px;
    border-color: transparent transparent transparent var(--tooltip-background);
    transform: translateY(-50%);
}

/* Arrow when tooltip is to the right of the target — arrow points left */
.hover-tooltip--right .hover-tooltip__arrow {
    left: -6px;
    border-width: 6px 6px 6px 0;
    border-color: transparent var(--tooltip-background) transparent transparent;
    transform: translateY(-50%);
}
</style>
