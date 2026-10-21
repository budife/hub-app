# Storage Design

## Overview

Replace Supabase Storage with local disk storage on maple. Images will be stored on the server's filesystem and served directly via Nginx or the API.

## Current Implementation (To Be Replaced)

```javascript
// Current - Supabase Storage
const { error } = await supabaseClient
  .storage
  .from('moments')
  .upload(name, processedFile);

const { data } = supabaseClient
  .storage
  .from('moments')
  .getPublicUrl(name);
```

## Target Implementation

### Directory Structure

```
/storage/buca/
├── uploads/
│   ├── 2026/
│   │   ├── 01/
│   │   │   ├── 20260101-120000_000-abc123.jpg
│   │   │   └── 20260115-143022_001-def456.png
│   │   ├── 02/
│   │   └── ...
│   └── ...
├── timeline/
│   └── ...
├── avatars/
│   └── ...
└── temp/
    └── ...
```

### File Naming Convention

```
{YYYYMMDD}-{HHMMSS}_{SSS}-{random8}.{ext}

Example: 20260612-143022_001-a1b2c3d4.jpg
```

- `YYYYMMDD` - Date of upload
- `HHMMSS` - Time of upload
- `SSS` - Milliseconds (for uniqueness)
- `random8` - 8-character random alphanumeric
- `ext` - Original file extension (lowercase)

### Allowed File Types

| Type | Extensions | Max Size |
|------|-----------|----------|
| Images | jpg, jpeg, png, gif, webp, svg | 10 MB |
| Videos | mp4, webm (future) | 50 MB |

### Upload Flow

```
Client
  │
  ├── 1. Select file(s)
  ├── 2. Compress image (client-side, target ~500KB)
  ├── 3. POST /api/upload (multipart/form-data)
  │
  ▼
API Server
  │
  ├── 4. Validate file type & size
  ├── 5. Generate filename
  ├── 6. Save to /storage/buca/uploads/{year}/{month}/
  ├── 7. Insert record into moment_images table
  ├── 8. Return { url, id, filename }
  │
  ▼
Client
  ├── 9. Insert <img> tag with returned URL
  └── 10. Store image_id in moment content
```

### API Endpoints

#### POST /api/upload

Upload one or more images.

```
Request:
Headers: { Authorization: "Bearer <accessToken>" }
Body: multipart/form-data
  - files: File[] (max 10 files)
  - entityType: "moment" | "place_visit" | "timeline" | "avatar"
  - entityId: UUID (optional, for linking)

Response (200):
{
  "files": [
    {
      "id": "uuid",
      "url": "https://api.buca.budd.my.id/uploads/2026/06/20260612-143022_001-a1b2c3d4.jpg",
      "filename": "photo.jpg",
      "size": 524288,
      "mimeType": "image/jpeg"
    }
  ]
}
```

#### DELETE /api/upload

Delete one or more images.

```
Request:
Headers: { Authorization: "Bearer <accessToken>" }
Body:
{
  "ids": ["uuid1", "uuid2"]
}

Response (200):
{
  "deleted": 2
}
```

### Nginx Configuration for Static Files

```nginx
# Serve uploaded files directly via Nginx (bypass Node.js)
location /uploads/ {
    alias /storage/buca/uploads/;
    expires 30d;
    add_header Cache-Control "public, immutable";
    add_header X-Content-Type-Options "nosniff";
    
    # Prevent directory listing
    autoindex off;
}
```

### Client-Side Upload Function (Replacement)

```javascript
async function uploadImages(files, entityType = 'moment') {
  const formData = new FormData();
  
  for (const file of files) {
    // Compress image first (keep existing compression logic)
    const processedFile = await compressImage(file);
    formData.append('files', processedFile);
  }
  
  formData.append('entityType', entityType);
  
  try {
    const response = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
      },
      body: formData
    });
    
    if (!response.ok) throw new Error('Upload failed');
    
    const data = await response.json();
    return data.files;
    
  } catch (error) {
    console.error('Upload error:', error);
    throw error;
  }
}

async function deleteImage(imageId) {
  try {
    const response = await fetch(`${API_BASE}/upload`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
      },
      body: JSON.stringify({ ids: [imageId] })
    });
    
    if (!response.ok) throw new Error('Delete failed');
    return true;
    
  } catch (error) {
    console.error('Delete error:', error);
    throw error;
  }
}
```

### Image Compression (Keep Existing)

The current client-side compression logic should be preserved:

```javascript
async function compressImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = function(e) {
      const img = new Image();
      img.src = e.target.result;
      img.onload = function() {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        
        // Max dimensions
        const MAX_WIDTH = 1920;
        const MAX_HEIGHT = 1920;
        
        if (width > MAX_WIDTH) {
          height *= MAX_WIDTH / width;
          width = MAX_WIDTH;
        }
        if (height > MAX_HEIGHT) {
          width *= MAX_HEIGHT / height;
          height = MAX_HEIGHT;
        }
        
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        // Compress to JPEG with quality 0.7
        canvas.toBlob((blob) => {
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
            type: 'image/jpeg'
          }));
        }, 'image/jpeg', 0.7);
      };
    };
  });
}
```

## Migration from Supabase Storage

### Step 1: Download All Files

```bash
# Use Supabase CLI or API to list and download all files from 'moments' bucket
# Example using curl:
curl -X GET "https://ttixkcfshplrkmomiwvg.supabase.co/storage/v1/object/moments" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_KEY"
```

### Step 2: Upload to Local Storage

```bash
# Copy files to the server
scp -r ./downloaded_images/ maple:/storage/buca/uploads/

# Or use rsync
rsync -avz ./downloaded_images/ maple:/storage/buca/uploads/
```

### Step 3: Update Database References

```sql
-- Update moment_images table with new paths
UPDATE moment_images 
SET storage_path = REPLACE(storage_path, 
  'https://ttixkcfshplrkmomiwvg.supabase.co/storage/v1/object/public/moments/',
  'https://api.buca.budd.my.id/uploads/'
);
```

### Step 4: Update Post Content

The HTML content in `moments.content` contains `<img>` tags with Supabase URLs. These need to be updated:

```sql
-- Update image URLs in moment content
UPDATE moments 
SET content = REPLACE(content,
  'https://ttixkcfshplrkmomiwvg.supabase.co/storage/v1/object/public/moments/',
  'https://api.buca.budd.my.id/uploads/'
);
```

## Storage Cleanup

### Expired Trash Cleanup

When trash items expire (30 days), their associated images should also be deleted:

```javascript
// Server-side cron job
async function cleanupExpiredTrash() {
  const expiredItems = await db.query(`
    SELECT t.id, mi.storage_path
    FROM trash t
    LEFT JOIN moment_images mi ON mi.moment_id = t.original_id
    WHERE t.expires_at < NOW()
  `);
  
  for (const item of expiredItems) {
    // Delete file from disk
    if (item.storage_path) {
      const filePath = path.join(STORAGE_ROOT, item.storage_path);
      await fs.unlink(filePath).catch(() => {});
    }
    
    // Delete database record
    await db.query('DELETE FROM trash WHERE id = $1', [item.id]);
  }
}
```

## Backup Strategy

```bash
#!/bin/bash
# Daily backup script
BACKUP_DIR="/backups/buca"
DATE=$(date +%Y%m%d)

# Backup uploads
tar -czf "$BACKUP_DIR/uploads_$DATE.tar.gz" /storage/buca/uploads/

# Keep last 30 days
find "$BACKUP_DIR" -name "uploads_*.tar.gz" -mtime +30 -delete
```
