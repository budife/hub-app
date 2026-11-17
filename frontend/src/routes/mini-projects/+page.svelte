<script>
  import { onMount } from 'svelte';
  import { page } from '$app/state';

  let projects = [
    {
      slug: 'valentine-2026',
      title: 'Valentine 2026',
      description: 'Flipbook ucapan Valentine dengan musik',
      year: 2026,
      thumbnail: '/mini-projects/2026/valentine/image/cover.jpg',
    },
  ];

  let activeProject = null;

  onMount(() => {
    // Check if we're on a specific project route
    const match = page.url.pathname.match(/\/mini-projects\/(.+)/);
    if (match && match[1]) {
      activeProject = match[1];
    }
  });
</script>

<svelte:head>
  <title>Mini Projects - Hub App</title>
</svelte:head>

<div class="mini-projects-index">
  <header class="index-header">
    <h1>Mini Projects</h1>
    <p class="subtitle">Proyek-proyek kecil statis yang terintegrasi dengan Hub App</p>
  </header>

  <div class="projects-grid">
    {#each projects as project}
      <a
        href="/mini-projects/{project.slug}"
        class="project-card"
        class:active={activeProject === project.slug}
      >
        <div class="card-thumbnail">
          <img src={project.thumbnail} alt={project.title} on:error={(e) => (e.currentTarget.style.display = 'none')} />
        </div>
        <div class="card-info">
          <h3>{project.title}</h3>
          <p>{project.description}</p>
          <span class="year">{project.year}</span>
        </div>
      </a>
    {/each}
  </div>
</div>

<style>
  .mini-projects-index {
    max-width: 900px;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    box-sizing: border-box;
  }

  .index-header {
    text-align: center;
    margin-bottom: 2.5rem;
  }

  .index-header h1 {
    font-size: 2rem;
    font-weight: 700;
    margin: 0 0 0.5rem;
    background: linear-gradient(135deg, var(--accent), var(--accent-hover));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .subtitle {
    color: var(--text-muted);
    font-size: 1rem;
    margin: 0;
  }

  .projects-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 1.5rem;
  }

  .project-card {
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    text-decoration: none;
    color: inherit;
    transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
  }

  .project-card:hover,
  .project-card.active {
    transform: translateY(-4px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
    border-color: var(--accent);
  }

  .card-thumbnail {
    aspect-ratio: 4/3;
    background: var(--bg);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .card-thumbnail img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.3s ease;
  }

  .project-card:hover .card-thumbnail img {
    transform: scale(1.05);
  }

  .card-info {
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    flex: 1;
  }

  .card-info h3 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: var(--text);
  }

  .card-info p {
    margin: 0;
    font-size: 0.875rem;
    color: var(--text-muted);
    line-height: 1.5;
    flex: 1;
  }

  .year {
    font-size: 0.75rem;
    color: var(--accent);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  @media (max-width: 640px) {
    .mini-projects-index {
      padding: 1.5rem 1rem;
    }

    .index-header h1 {
      font-size: 1.5rem;
    }

    .projects-grid {
      grid-template-columns: 1fr;
    }
  }
</style>