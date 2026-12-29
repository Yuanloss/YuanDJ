<script setup lang="ts">
import { computed } from 'vue'
import { getWhatsNew } from '@shared/constants/whats-new'

const emit = defineEmits<{ (e: 'close'): void }>()

const version = __APP_VERSION__
const entry = computed(() => getWhatsNew(version))
const items = computed(() => entry.value.items || [])
</script>

<template>
  <div class="wn-overlay" @click.self="emit('close')">
    <div class="wn-modal" role="dialog" aria-modal="true">
      <div class="wn-head">
        <div class="wn-title">
          <span class="wn-emoji">🎉</span>
          更新完成 · 这次更新了什么
        </div>
        <button class="wn-x" title="关闭" @click="emit('close')">✕</button>
      </div>

      <div class="wn-body">
        <div v-for="(it, i) in items" :key="i" class="wn-item">
          <div class="wn-dot"></div>
          <div class="wn-text">
            <div class="wn-item-title">{{ it.title }}</div>
            <div v-if="it.desc" class="wn-item-desc">{{ it.desc }}</div>
          </div>
        </div>
      </div>

      <div class="wn-foot">
        <span class="wn-ver">v{{ entry.version }}</span>
        <button class="wn-ok" @click="emit('close')">知道了</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wn-overlay {
  position: fixed; inset: 0; z-index: 100000;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  -webkit-app-region: no-drag;
}
.wn-modal {
  width: min(520px, 92vw); max-height: 86vh;
  display: flex; flex-direction: column;
  background: var(--bg-primary, #1b1d21);
  color: var(--text-primary, #e9ecf1);
  border: 1px solid var(--accent, #00b5e5);
  border-radius: 10px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  animation: wn-pop 0.2s ease;
}
@keyframes wn-pop { from { transform: scale(0.96); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.wn-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px 10px; border-bottom: 1px solid var(--border, #333);
}
.wn-title { font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
.wn-emoji { font-size: 18px; }
.wn-x {
  border: none; background: transparent; color: var(--text-secondary, #98a2b3);
  font-size: 15px; cursor: pointer; padding: 4px 6px; border-radius: 4px;
}
.wn-x:hover { background: var(--bg-tertiary, #2a2d33); color: var(--text-primary); }
.wn-body { padding: 10px 18px 6px; overflow-y: auto; flex: 1; }
.wn-item { display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px dashed rgba(255, 255, 255, 0.07); }
.wn-item:last-child { border-bottom: none; }
.wn-dot {
  width: 7px; height: 7px; border-radius: 50%;
  background: var(--accent, #00b5e5); margin-top: 6px; flex-shrink: 0;
}
.wn-text { min-width: 0; }
.wn-item-title { font-size: 13px; font-weight: 600; }
.wn-item-desc { font-size: 12px; line-height: 1.55; margin-top: 2px; color: var(--text-secondary, #98a2b3); }
.wn-foot {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 16px 14px; border-top: 1px solid var(--border, #333);
}
.wn-ver { font-size: 11px; color: var(--text-muted, #7c8494); }
.wn-ok {
  border: none; border-radius: 5px; padding: 6px 18px; cursor: pointer;
  background: var(--accent, #00b5e5); color: #fff; font-size: 13px; font-weight: 600;
}
.wn-ok:hover { opacity: 0.88; }
</style>
