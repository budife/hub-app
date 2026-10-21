-- Local-only admin seed. Never run this against Maple production.
-- Username: budd
-- Password: 12345678
INSERT INTO users (username, display_name, role, password_hash, is_active)
VALUES (
    'budd',
    'Budd',
    'admin',
    '$2b$12$A22Lhtk25SqZbMnNK6GoN.korPrtu0WUkvPhVpX.bFl.8rZdQ1ou2',
    true
)
ON CONFLICT (username) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    role = EXCLUDED.role,
    password_hash = EXCLUDED.password_hash,
    is_active = true,
    updated_at = NOW();
