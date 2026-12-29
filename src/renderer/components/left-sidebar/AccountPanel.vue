<template>
  <div class="account-panel" @click="authStore.toggleSettings()">
    <div class="account-row">
      <div class="account-item">
        <img v-if="authStore.authState.bilibiliFace" :src="authStore.authState.bilibiliFace" class="avatar" />
        <span v-else class="avatar-placeholder">B</span>
        <span class="status-dot" :class="authStore.authState.bilibili ? 'online' : 'offline'"></span>
        <span class="account-id">{{ authStore.authState.bilibili ? authStore.authState.bilibiliUname : 'B站未登录' }}</span>
      </div>
      <div class="account-item">
        <img v-if="authStore.authState.neteaseFace" :src="authStore.authState.neteaseFace" class="avatar" />
        <span v-else class="avatar-placeholder">N</span>
        <span class="status-dot" :class="authStore.authState.netease ? 'online' : 'offline'"></span>
        <span class="account-id">{{ authStore.authState.netease ? authStore.authState.neteaseUname : '网易云未登录' }}</span>
      </div>
      <div class="account-item account-item-qq" @click.stop="onQqClick" :title="qq.loggedIn ? 'QQ 音乐已登录，点击打开设置' : '点击登录 QQ 音乐'">
        <img v-if="qq.loggedIn && qqAvatarOk" :src="qqAvatar" class="avatar" @error="qqAvatarOk = false" />
        <span v-else class="avatar-placeholder">Q</span>
        <span class="status-dot" :class="qq.loggedIn ? 'online' : 'offline'"></span>
        <span class="account-id">{{ qq.loggedIn ? ('QQ ' + qq.uin) : 'QQ音乐未登录' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useAuthStore } from '../../stores/auth.store'

const authStore = useAuthStore()
const qq = ref<{ loggedIn: boolean; uin: string }>({ loggedIn: false, uin: '' })
const qqAvatarOk = ref(true)
const qqAvatar = computed(() => qq.value.uin ? `https://q1.qlogo.cn/g?b=qq&nk=${qq.value.uin}&s=100` : '')
watch(() => qq.value.uin, () => { qqAvatarOk.value = true })

async function refreshQq() {
  try {
    qq.value = await window.electronAPI.qqStatus()
  } catch {}
}

async function onQqClick() {
  if (qq.value.loggedIn) {
    authStore.toggleSettings()
    return
  }
  try {
    await window.electronAPI.qqLogin()
    await refreshQq()
  } catch {}
}

let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  refreshQq()
  timer = setInterval(refreshQq, 4000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.account-panel {
  padding: 6px 10px; border-top: 1px solid var(--border); cursor: pointer;
  background: var(--sidebar-bg);
}
.account-panel:hover { background: var(--bg-tertiary); }
.account-row {
  display: flex; gap: 0; flex-wrap: wrap;
}
.account-item {
  flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 5px;
  padding: 3px 4px; font-size: 11px; color: var(--text-secondary);
}
.account-item-qq { flex: 0 0 100%; border-top: 1px solid var(--border); margin-top: 3px; padding-top: 4px; }
.account-item-qq:hover { color: var(--text-primary); }
.avatar { width: 16px; height: 16px; border-radius: 50%; }
.avatar-placeholder {
  width: 16px; height: 16px; border-radius: 50%; background: var(--bg-tertiary);
  display: flex; align-items: center; justify-content: center; font-size: 10px; color: var(--text-muted);
  flex-shrink: 0;
}
.status-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
.status-dot.online { background: #4ec9b0; }
.status-dot.offline { background: var(--text-muted); }
.account-id { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
