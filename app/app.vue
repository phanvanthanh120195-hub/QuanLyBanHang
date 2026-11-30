<template>
  <!-- UApp: bắt buộc cho toast, tooltip, modal của Nuxt UI -->
  <UApp :toaster="{ position: 'top-center' }">
    <NuxtPwaManifest />
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <CommonPwaUpdate />
  </UApp>
</template>
