#!/bin/bash
# Mini Projects Deploy Helper
# Single source: /srv/projects/dashboard/hub-app/mini-projects/
# Copies to frontend/static/mini-projects/ (for Docker build + assets)
# Creates Svelte route that RENDERS static HTML inside main app layout

set -e

SOURCE_ROOT="/srv/projects/hub-app/mini-projects"
STATIC_DEST="/srv/projects/hub-app/frontend/static/mini-projects"
ROUTES_DEST="/srv/projects/hub-app/frontend/src/routes/mini-projects"

PROJECT_NAME="${1:-}"

if [[ -z "$PROJECT_NAME" ]]; then
  echo "Usage: $0 <project-folder-name>"
  echo "Available projects in $SOURCE_ROOT:"
  ls -1 "$SOURCE_ROOT" 2>/dev/null || echo "  (none)"
  exit 1
fi

SRC="$SOURCE_ROOT/$PROJECT_NAME"
if [[ ! -d "$SRC" ]]; then
  echo "Project not found: $SRC"
  exit 1
fi

INDEX_HTML="$SRC/index.html"
if [[ ! -f "$INDEX_HTML" ]]; then
  echo "index.html not found in $SRC"
  exit 1
fi

echo "Deploying $PROJECT_NAME..."

# 1. Copy to static (for Docker build context + asset serving)
mkdir -p "$STATIC_DEST/$PROJECT_NAME"
cp -r "$SRC"/* "$STATIC_DEST/$PROJECT_NAME/"
echo "  ✓ Static: $STATIC_DEST/$PROJECT_NAME/"

# 2. Update index.html in BOTH source and static (add card)
for INDEX in "$SOURCE_ROOT/index.html" "$STATIC_DEST/index.html"; do
  if [[ -f "$INDEX" ]]; then
    if ! grep -q "href=\"$PROJECT_NAME/\"" "$INDEX"; then
      sed -i "/<a href=\"https:\/\/hub.budd.my.id\" class=\"back-link\">/i \\
    <a href=\"$PROJECT_NAME/\" class=\"card\" target=\"_blank\" rel=\"noopener\">\\
      <div class=\"card-icon\"><i class=\"fa-solid fa-folder\"></i></div>\\
      <div class=\"card-content\">\\
        <div class=\"card-title\">$(echo $PROJECT_NAME | sed 's/-/ /g' | sed 's/\b\w/\u&/g')</div>\\
        <div class=\"card-desc\">Mini project</div>\\
      </div>\\
      <i class=\"fa-solid fa-arrow-up-right-from-square card-arrow\"></i>\\
    </a>" "$INDEX"
      echo "  ✓ Index updated: $INDEX"
    else
      echo "  ⊙ Card already exists: $INDEX"
    fi
  fi
done

# 3. Extract head and body from static HTML
HEAD_CONTENT=$(sed -n '/<head>/,/<\/head>/p' "$INDEX_HTML" | sed '1d;$d' | sed 's/^[[:space:]]*//')
BODY_CONTENT=$(sed -n '/<body[^>]*>/,/<\/body>/p' "$INDEX_HTML" | sed '1d;$d')

# 4. Write extracted content to files in route folder (for Vite ?raw import)
ROUTE_DIR="$ROUTES_DEST/$PROJECT_NAME"
mkdir -p "$ROUTE_DIR"

HEAD_FILE="$ROUTE_DIR/head.html"
BODY_FILE="$ROUTE_DIR/body.html"
printf '%s' "$HEAD_CONTENT" > "$HEAD_FILE"
printf '%s' "$BODY_CONTENT" > "$BODY_FILE"

# 5. Create Svelte route that imports static content via ?raw
cat > "$ROUTE_DIR/+page.svelte" << 'SVELTE'
<script>
  import headContent from './head.html?raw';
  import bodyContent from './body.html?raw';
</script>

<svelte:head>
  {@html headContent}
</svelte:head>

<div class="mini-project-content">
  {@html bodyContent}
</div>
SVELTE

echo "  ✓ Route: $ROUTE_DIR/+page.svelte (imports static content via ?raw)"
echo "  ✓ Assets: $ROUTE_DIR/head.html, $ROUTE_DIR/body.html"

echo "Done. Rebuild web container to activate:"
echo "  docker compose -f /srv/projects/dashboard/hub-app/docker-compose.yml build web && docker compose up -d web"