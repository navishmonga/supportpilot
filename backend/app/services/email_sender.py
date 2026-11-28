from abc import ABC, abstractmethod
from typing import Optional
from app.core.logging import logger


class EmailSender(ABC):
    @abstractmethod
    def send(self, to_email: str, to_name: str, subject: str, body: str, reply_to: Optional[str] = None) -> bool:
        pass


class ConsoleEmailSender(EmailSender):
    def send(self, to_email: str, to_name: str, subject: str, body: str, reply_to: Optional[str] = None) -> bool:
        logger.info(
            f"[OUTBOUND EMAIL SIMULATED]\n"
            f"To: {to_name} <{to_email}>\n"
            f"Subject: {subject}\n"
            f"Reply-To: {reply_to or 'support@brightly.demo'}\n"
            f"Body:\n{body}\n"
            f"----------------------------------------"
        )
        return True


default_email_sender = ConsoleEmailSender()
