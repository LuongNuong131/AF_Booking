<script setup lang="ts">
import { computed } from 'vue'
import { ElTag } from 'element-plus'
import 'element-plus/es/components/tag/style/css'
import type { StatusSummary } from '../types/api.generated'
import { statusLabel } from '../utils/statusLabel'
import { statusColor } from '../utils/statusColor'
const props = defineProps<{ status?: StatusSummary | null }>()
const color = computed(() => statusColor(props.status?.code))
</script>
<template>
  <ElTag :type="color === 'danger' ? 'danger' : 'info'" :class="`booking-status-tag booking-status-tag--${color}`" effect="light" size="small">
    {{ statusLabel(status) }}
  </ElTag>
</template>
