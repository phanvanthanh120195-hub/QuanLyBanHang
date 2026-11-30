<!-- Trang không có menu (vd: không có quyền): mái hiên + logo + nội dung giữa màn hình -->
<template>
  <div class="flex min-h-dvh flex-col bg-paper">
    <BrandAwning class="drop-shadow-sm" />
    <div class="flex flex-1 flex-col items-center justify-center gap-8 p-4">
      <BrandLogo />
      <slot />
    </div>
  </div>
</template>
