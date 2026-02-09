"""
Notification Skill
Sends trade alerts and status updates via Slack, email, and webhooks.
"""

import os
import json
import logging
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime

import requests

logger = logging.getLogger("tradeclaw.notifications")


def send_alert(
    title: str,
    message: str,
    level: str = "info",
    channels: list[str] = None,
    data: dict = None,
) -> dict:
    """
    Send an alert notification through configured channels.

    Args:
        title: Alert title
        message: Alert message body
        level: Alert level (info, warning, error, trade)
        channels: List of channels to send to (default: all configured)
        data: Optional structured data to include

    Returns:
        dict with delivery status for each channel
    """
    if channels is None:
        channels = []
        if os.getenv("SLACK_WEBHOOK_URL"):
            channels.append("slack")
        if os.getenv("NOTIFICATION_EMAIL") and os.getenv("SMTP_HOST"):
            channels.append("email")
        if os.getenv("DASHBOARD_API_URL"):
            channels.append("webhook")

    if not channels:
        logger.info(f"No notification channels configured. Alert: {title}")
        return {"sent": False, "reason": "No channels configured"}

    results = {}

    for channel in channels:
        try:
            if channel == "slack":
                results["slack"] = _send_slack(title, message, level, data)
            elif channel == "email":
                results["email"] = _send_email(title, message, level, data)
            elif channel == "webhook":
                results["webhook"] = _send_webhook(title, message, level, data)
            else:
                results[channel] = {"sent": False, "error": f"Unknown channel: {channel}"}
        except Exception as e:
            logger.error(f"Error sending {channel} notification: {e}")
            results[channel] = {"sent": False, "error": str(e)}

    return {
        "title": title,
        "level": level,
        "channels": results,
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }


def _send_slack(title: str, message: str, level: str, data: dict = None) -> dict:
    """Send notification to Slack via webhook."""
    webhook_url = os.getenv("SLACK_WEBHOOK_URL", "")
    if not webhook_url:
        return {"sent": False, "error": "SLACK_WEBHOOK_URL not configured"}

    # Color based on level
    colors = {
        "info": "#2196F3",
        "warning": "#FF9800",
        "error": "#F44336",
        "trade": "#4CAF50",
    }
    color = colors.get(level, "#9E9E9E")

    emoji = {
        "info": "ℹ️",
        "warning": "⚠️",
        "error": "🚨",
        "trade": "🦀",
    }

    blocks = [
        {
            "type": "section",
            "text": {
                "type": "mrkdwn",
                "text": f"{emoji.get(level, '📢')} *{title}*\n{message}",
            },
        },
    ]

    if data:
        fields = []
        for key, value in data.items():
            fields.append({
                "type": "mrkdwn",
                "text": f"*{key}:* {value}",
            })
        blocks.append({
            "type": "section",
            "fields": fields[:10],  # Slack max 10 fields
        })

    payload = {
        "attachments": [{
            "color": color,
            "blocks": blocks,
        }],
    }

    response = requests.post(webhook_url, json=payload, timeout=10)
    return {
        "sent": response.status_code == 200,
        "status_code": response.status_code,
    }


def _send_email(title: str, message: str, level: str, data: dict = None) -> dict:
    """Send notification via email."""
    smtp_host = os.getenv("SMTP_HOST", "")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")
    to_email = os.getenv("NOTIFICATION_EMAIL", "")

    if not all([smtp_host, smtp_user, smtp_pass, to_email]):
        return {"sent": False, "error": "Email not fully configured"}

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[TradeClaw {level.upper()}] {title}"
    msg["From"] = smtp_user
    msg["To"] = to_email

    # Build HTML body
    data_html = ""
    if data:
        data_rows = "".join(
            f"<tr><td><strong>{k}</strong></td><td>{v}</td></tr>"
            for k, v in data.items()
        )
        data_html = f"<table border='1' cellpadding='5'>{data_rows}</table>"

    html = f"""
    <html>
    <body style="font-family: Arial, sans-serif;">
        <h2>🦀 TradeClaw Alert: {title}</h2>
        <p><strong>Level:</strong> {level}</p>
        <p>{message}</p>
        {data_html}
        <hr>
        <small>Sent by TradeClaw at {datetime.utcnow().isoformat()}Z</small>
    </body>
    </html>
    """

    msg.attach(MIMEText(message, "plain"))
    msg.attach(MIMEText(html, "html"))

    try:
        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, to_email, msg.as_string())
        return {"sent": True}
    except Exception as e:
        return {"sent": False, "error": str(e)}


def _send_webhook(title: str, message: str, level: str, data: dict = None) -> dict:
    """Send notification to dashboard webhook."""
    api_url = os.getenv("DASHBOARD_API_URL", "http://localhost:4000/api")
    webhook_url = f"{api_url}/webhook/notification"

    payload = {
        "title": title,
        "message": message,
        "level": level,
        "data": data or {},
        "timestamp": datetime.utcnow().isoformat() + "Z",
        "source": "openclaw_agent",
    }

    try:
        response = requests.post(webhook_url, json=payload, timeout=10)
        return {
            "sent": response.status_code in (200, 201),
            "status_code": response.status_code,
        }
    except Exception as e:
        return {"sent": False, "error": str(e)}


def send_trade_alert(trade_result: dict) -> dict:
    """
    Convenience function: send a formatted trade notification.

    Args:
        trade_result: Result dict from a swap execution

    Returns:
        Notification delivery result
    """
    success = trade_result.get("success", False)
    mode = trade_result.get("mode", "unknown")
    input_token = trade_result.get("input_token", "?")
    output_token = trade_result.get("output_token", "?")
    amount = trade_result.get("input_amount", 0)

    title = f"{'✅' if success else '❌'} Trade {'Executed' if success else 'Failed'}"
    message = (
        f"{'Swapped' if success else 'Failed to swap'} "
        f"{amount} {input_token} → {output_token} "
        f"({mode} mode)"
    )

    alert_data = {
        "Mode": mode,
        "Input": f"{amount} {input_token}",
        "Output": output_token,
        "Status": "Success" if success else "Failed",
    }

    if trade_result.get("transaction_signature"):
        alert_data["TX"] = trade_result["transaction_signature"][:16] + "..."
    if trade_result.get("transaction_hash"):
        alert_data["TX"] = trade_result["transaction_hash"][:16] + "..."
    if trade_result.get("explorer_url"):
        alert_data["Explorer"] = trade_result["explorer_url"]
    if trade_result.get("error"):
        alert_data["Error"] = trade_result["error"]

    return send_alert(
        title=title,
        message=message,
        level="trade" if success else "error",
        data=alert_data,
    )
