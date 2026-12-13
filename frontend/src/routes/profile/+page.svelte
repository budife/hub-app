<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { auth } from '../../lib/api';

  onMount(async () => {
    try {
      const res = await auth.me();
      if (res?.data) {
        goto(`/${res.data.username}`, { replace: true });
      } else {
        goto('/login?redirect=%2Fprofile', { replace: true });
      }
    } catch {
      goto('/login?redirect=%2Fprofile', { replace: true });
    }
  });
</script>

<p class="muted center" style="margin-top: 4rem">Mengalihkan…</p>