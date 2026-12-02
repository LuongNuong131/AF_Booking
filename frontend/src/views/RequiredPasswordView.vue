<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '../stores/auth'
import { useRequest } from '../composables/useRequest'
import { api } from '../api/client'
import { timeouts } from '../config/timeouts'
import RequestStatus from '../components/RequestStatus.vue'
import LanguageSelect from '../components/LanguageSelect.vue'
import BrandMark from '../components/BrandMark.vue'
import BaseIcon from '../components/BaseIcon.vue'
const { t } = useI18n(),
  auth = useAuthStore(),
  router = useRouter()
const oldPassword = ref(''),
  newPassword = ref(''),
  confirm = ref(''),
  validation = ref('')
const request = useRequest(
  async ({ signal, timeoutMs }) =>
    (
      await api.post(
        '/auth/change-password',
        { old_password: oldPassword.value, new_password: newPassword.value },
        { signal, timeout: timeoutMs },
      )
    ).data,
  { timeoutMs: timeouts.profile },
)
async function save() {
  validation.value = ''
  if (newPassword.value !== confirm.value) {
    validation.value = t('adminUi.passwordMismatch')
    return
  }
  if (
    newPassword.value.trim().toLocaleLowerCase() ===
    auth.user?.username.trim().toLocaleLowerCase()
  ) {
    validation.value = t('securityUi.passwordRule')
    return
  }
  if (request.pending.value) return
  const result = await request.run()
  if (result) {
    oldPassword.value = ''
    newPassword.value = ''
    confirm.value = ''
    auth.expire()
    await router.replace({ name: 'login' })
  }
}
onScopeDispose(() => {
  oldPassword.value = ''
  newPassword.value = ''
  confirm.value = ''
})
async function signOut() {
  await auth.logout()
  await router.replace({ name: 'login' })
}
</script>
<template>
  <main class="required-password-page">
    <div class="required-password-shell">
      <section class="required-password-story" aria-labelledby="required-password-title">
        <div class="required-password-brand">
          <BrandMark />
          <span>AF Booking</span>
        </div>
        <div class="required-password-story-copy">
          <p class="required-password-kicker">
            <BaseIcon name="shield" />
            {{ t('securityUi.changePassword') }}
          </p>
          <h1 id="required-password-title">{{ t('securityUi.firstLogin') }}</h1>
          <p class="required-password-story-text">{{ t('securityUi.passwordRule') }}</p>
        </div>
        <div class="required-password-security-note">
          <span class="required-password-security-icon"><BaseIcon name="check" /></span>
          <span>{{ t('securityUi.changePassword') }}</span>
        </div>
      </section>

      <section class="required-password-content">
        <div class="required-password-language"><LanguageSelect /></div>
        <form class="admin-panel required-password-form" @submit.prevent="save">
          <div class="required-password-form-heading">
            <span class="required-password-step">01 / 01</span>
            <h2>{{ t('securityUi.changePassword') }}</h2>
            <p>{{ t('securityUi.firstLogin') }}</p>
          </div>
          <div class="required-password-rule">
            <span class="required-password-rule-icon"><BaseIcon name="shield" /></span>
            <div>
              <strong>{{ t('securityUi.newPassword') }}</strong>
              <p>{{ t('securityUi.passwordRule') }}</p>
            </div>
          </div>
          <div class="required-password-fields">
            <label class="field-label"
              >{{ t('securityUi.currentPassword')
              }}<input
                v-model="oldPassword"
                type="password"
                required
                maxlength="1024"
                autocomplete="current-password"
            /></label>
            <label class="field-label"
              >{{ t('securityUi.newPassword')
              }}<input
                v-model="newPassword"
                type="password"
                required
                minlength="10"
                maxlength="128"
                autocomplete="new-password"
            /></label>
            <label class="field-label"
              >{{ t('securityUi.confirmPassword')
              }}<input
                v-model="confirm"
                type="password"
                required
                minlength="10"
                maxlength="128"
                autocomplete="new-password"
            /></label>
          </div>
          <p v-if="validation" role="alert" class="field-error">{{ validation }}</p>
          <RequestStatus :state="request.state.value" :error="request.error.value" />
          <div class="admin-form-actions">
            <button type="submit" class="button primary" :disabled="request.pending.value">
              {{ t('securityUi.savePassword') }}</button
            ><button type="button" class="button" @click="signOut">
              {{ t('securityUi.signOut') }}
            </button>
          </div>
        </form>
        <p class="required-password-footer">AF Booking · Secure workspace access</p>
      </section>
    </div>
  </main>
</template>
