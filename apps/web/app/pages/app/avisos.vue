<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));
const items = ref<any[]>([]);
const title = ref('');
const body = ref('');

async function load() {
  const res = await api.request<{ data: any[] }>('/announcements', {
    query: { '$sort[created_at]': -1 },
  });
  items.value = res.data ?? [];
}

async function publish() {
  if (!title.value.trim() || !body.value.trim()) return;
  await api.request('/announcements', {
    method: 'POST',
    body: { title: title.value, body: body.value, published_at: new Date().toISOString() },
  });
  title.value = '';
  body.value = '';
  await load();
}

onMounted(load);
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-display text-2xl font-bold">Avisos y Comunicados</h1>
      <p class="text-sm text-on-surface-variant">Publica novedades para los propietarios y residentes.</p>
    </div>

    <form
      v-if="isAdmin"
      class="rounded-xl bg-surface-lowest border border-outline-variant p-4 space-y-3"
      @submit.prevent="publish"
    >
      <input v-model="title" placeholder="Título del aviso" required class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
      <textarea v-model="body" rows="3" placeholder="Contenido del comunicado…" required class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
      <UiAppButton type="submit">Publicar aviso</UiAppButton>
    </form>

    <div class="space-y-3">
      <article
        v-for="a in items"
        :key="a.id"
        class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5"
      >
        <h2 class="font-semibold text-base">{{ a.title }}</h2>
        <p class="mt-1 text-sm text-on-surface-variant whitespace-pre-line">{{ a.body }}</p>
      </article>
    </div>
  </div>
</template>
