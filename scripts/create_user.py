"""Print an APP_USERS entry for a login.

Usage:  python scripts/create_user.py <username>
The password is typed at a hidden prompt and never stored. Add the printed
``name=hash`` to APP_USERS in the server's .env (separate several with ';').
"""
import getpass
import sys

from werkzeug.security import generate_password_hash


def main() -> int:
    if len(sys.argv) != 2 or not sys.argv[1].strip() or any(c in sys.argv[1] for c in ";="):
        print("Usage: python scripts/create_user.py <username>   (no ';' or '=' in the name)")
        return 2
    password = getpass.getpass("Password: ")
    if len(password) < 10:
        print("Use at least 10 characters.")
        return 2
    if getpass.getpass("Repeat: ") != password:
        print("Passwords differ.")
        return 2
    print(f'APP_USERS="{sys.argv[1].strip()}={generate_password_hash(password)}"')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
