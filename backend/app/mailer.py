"""Sending email. Without an SMTP server configured, messages are printed in the server terminal."""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from .config import get_settings

log = logging.getLogger("romoa.mail")


def _first(name: str) -> str:
    return name.split()[0] if name.strip() else "there"


def send_mail(to: str, subject: str, body: str, *, print_line: str | None = None) -> None:
    """Send one plain-text email. Failures are logged, never raised: the caller's action still counts."""
    s = get_settings()
    if not s.smtp_host:
        # Local testing: read it from the terminal running the backend.
        print(f"\n[romoa] {print_line or subject} ({to})\n", flush=True)
        return
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = s.mail_from
    msg["To"] = to
    msg.set_content(body)
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password or "")
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException):
        # Never log the message body: it may hold a code.
        log.exception("Could not send email to %s", to)


def send_code(to: str, name: str, code: str) -> None:
    send_mail(
        to,
        f"{code} is your Romoa code",
        f"Hi {_first(name)},\n\nYour Romoa verification code is {code}.\n"
        "It expires in 15 minutes. If you didn't sign up for Romoa, you can ignore this email.\n",
        print_line=f"Verification code: {code}",
    )


def send_admin_code(to: str, name: str, code: str) -> None:
    send_mail(
        to,
        f"{code} is your Romoa admin sign-in code",
        f"Hi {_first(name)},\n\nSomeone just signed in to Romoa admin with your password.\n"
        f"If it was you, your code is {code}. It expires in 10 minutes.\n\n"
        "If it wasn't you, don't share this code with anyone, and ask the Romoa owner to reset your password today.\n",
        print_line=f"Admin sign-in code: {code}",
    )


def send_notice(to: str, name: str, subject: str, text: str) -> None:
    send_mail(to, subject, f"Hi {_first(name)},\n\n{text}\n\nThe Romoa team\n")


def send_reset_code(to: str, name: str, code: str) -> None:
    send_mail(
        to,
        f"{code} is your Romoa password reset code",
        f"Hi {_first(name)},\n\nSomeone asked to reset the password for your Romoa account. Your code is {code}.\n"
        "It expires in 15 minutes. If it wasn't you, ignore this email: your password stays the same.\n",
        print_line=f"Password reset code: {code}",
    )
