<script lang="ts">
  import { posts } from '../lib/api';
  let items = $state<any[]>([]);
  let loading = $state(true);

  $effect(() => {
    posts.list().then((r: any) => { items = r.data || []; loading = false; }).catch(() => { loading = false; });
  });
</script>

<h1>Hub Calendar</h1>
{#if loading}<p>Loading...</p>{:else}
  <ul>
    {#each items as p}<li>{p.title}</li>{/each}
  </ul>
{/if}
<p><a href="/login">Login</a> | <a href="/register">Register</a></p>

