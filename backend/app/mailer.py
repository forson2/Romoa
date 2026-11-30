"""Sending email. Without an SMTP server configured, messages are printed in the server terminal."""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from .config import get_settings

log = logging.getLogger("romoa.mail")


def send_code(to: str, name: str, code: str) -> None:
    s = get_settings()
    first = name.split()[0] if name.strip() else "there"
    if not s.smtp_host:
        # Local testing: read the code from the terminal running the backend.
        print(f"\n[romoa] Verification code for {to}: {code}\n", flush=True)
        return
    msg = EmailMessage()
    msg["Subject"] = f"{code} is your Romoa code"
    msg["From"] = s.mail_from
    msg["To"] = to
    msg.set_content(
        f"Hi {first},\n\nYour Romoa verification code is {code}.\n"
        "It expires in 15 minutes. If you didn't sign up for Romoa, you can ignore this email.\n"
    )
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password or "")
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException):
        # The account still exists; the user can tap "Resend". Never log the code itself.
        log.exception("Could not send the verification email to %s", to)
