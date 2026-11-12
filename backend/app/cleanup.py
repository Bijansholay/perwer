"""Command-line entry point for deleting expired saved scoring runs."""

from app.db import cleanup_old_runs


def main() -> None:
    deleted = cleanup_old_runs()
    print(f"Deleted {deleted} expired run(s).")


if __name__ == "__main__":
    main()
