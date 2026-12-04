"""SMTP email delivery for authentication workflows."""

from email.message import EmailMessage
import smtplib
import ssl

from backend.app.core.config import settings


def password_reset_email_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_FROM and (not settings.SMTP_USERNAME or settings.SMTP_PASSWORD))


def send_password_reset_email(recipient: str, reset_url: str) -> None:
    message = EmailMessage()
    message["Subject"] = "Reset your WasteLens password"
    message["From"] = settings.SMTP_FROM
    message["To"] = recipient
    message.set_content(
        "We received a request to reset your WasteLens password.\n\n"
        f"Use this one-time link within 30 minutes:\n{reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        if settings.SMTP_USERNAME:
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        smtp.send_message(message)
