<template>
  <!-- UApp: bắt buộc cho toast, tooltip, modal của Nuxt UI -->
  <UApp :toaster="{ position: 'top-center' }">
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
