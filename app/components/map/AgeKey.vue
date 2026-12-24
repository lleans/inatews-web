<script setup lang="ts">
/* A strong dot is a new quake, a faint one an old quake. */
import { AGES } from '~/lib/age'
</script>

<template>
  <div class="flex items-center">
    <span class="mr-1 font-medium text-foreground">Age</span>
    <span v-for="{ name, strength } in AGES" :key="name" class="flex items-center gap-1 whitespace-nowrap px-1.5"><i class="size-2 rounded-full bg-foreground" :style="{ opacity: strength }" />{{ name }}</span>
  </div>
</template>
