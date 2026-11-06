"""Initial run and site result tables.

Revision ID: 0001_initial_runs
Revises:
Create Date: 2026-11-06
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial_runs"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "runs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=True),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("n_rows", sa.Integer(), nullable=False),
        sa.Column("n_sites", sa.Integer(), nullable=False),
        sa.Column("high_count", sa.Integer(), nullable=False),
        sa.Column("elevated_count", sa.Integer(), nullable=False),
        sa.Column("normal_count", sa.Integer(), nullable=False),
        sa.Column("unusual_count", sa.Integer(), nullable=False),
        sa.Column("as_of_min", sa.Date(), nullable=False),
        sa.Column("as_of_max", sa.Date(), nullable=False),
        sa.Column("horizon_days", sa.Integer(), nullable=False),
        sa.Column("model_demo", sa.Boolean(), nullable=False),
        sa.Column("model_trained_at", sa.String(length=64), nullable=True),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
        sa.Column("warnings", sa.JSON(), nullable=False),
    )
    op.create_index("ix_runs_created_at", "runs", ["created_at"])

    op.create_table(
        "site_results",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("run_id", sa.String(length=36), sa.ForeignKey("runs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("site_id", sa.String(length=255), nullable=False),
        sa.Column("as_of", sa.Date(), nullable=False),
        sa.Column("risk_level", sa.String(length=16), nullable=False),
        sa.Column("risk_score_pct", sa.Float(), nullable=False),
        sa.Column("percentile", sa.Float(), nullable=False),
        sa.Column("unusual", sa.String(length=32), nullable=False),
        sa.Column("main_area", sa.String(length=64), nullable=False),
        sa.Column("top_drivers", sa.JSON(), nullable=False),
        sa.Column("explanation", sa.JSON(), nullable=False),
        sa.UniqueConstraint("run_id", "site_id", name="uq_site_results_run_site"),
    )
    op.create_index("ix_site_results_run_id", "site_results", ["run_id"])
    op.create_index("ix_site_results_site_id", "site_results", ["site_id"])


def downgrade() -> None:
    op.drop_index("ix_site_results_site_id", table_name="site_results")
    op.drop_index("ix_site_results_run_id", table_name="site_results")
    op.drop_table("site_results")
    op.drop_index("ix_runs_created_at", table_name="runs")
    op.drop_table("runs")
