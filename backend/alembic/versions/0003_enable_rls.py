"""Enable row-level security on application tables.

Revision ID: 0003_enable_rls
Revises: 0002_authentication
"""

from alembic import op

revision = "0003_enable_rls"
down_revision = "0002_authentication"
branch_labels = None
depends_on = None


_TABLES = (
    "runs",
    "site_results",
    "users",
    "one_time_tokens",
    "audit_log",
    "alembic_version",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for table in _TABLES:
        # No client policies are created: Supabase Data API roles therefore get
        # no row access. The API connects server-side using the database URL.
        op.execute(f'ALTER TABLE public."{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for table in reversed(_TABLES):
        op.execute(f'ALTER TABLE public."{table}" DISABLE ROW LEVEL SECURITY')
