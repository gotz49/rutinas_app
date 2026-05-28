"""
Bot de Telegram para cargar rutinas.

Reenviá los mensajes del entrenador al bot y los manda al backend, que los parsea
y los deja en un buffer. La próxima vez que abrís la PWA, los integra en localStorage.

VARIABLES DE ENTORNO:
  BOT_TOKEN        Token del bot (de BotFather). OBLIGATORIO.
  BACKEND_URL      URL del backend. Default: http://127.0.0.1:8000
  ALLOWED_CHAT_ID  (opcional) Tu chat ID. Si se setea, el bot ignora a todos los demás.

USO:
  # PowerShell:
  $env:BOT_TOKEN="tu_token"
  python bot.py

  # Linux/Mac:
  BOT_TOKEN="tu_token" python bot.py
"""
import os
import logging
import httpx
from telegram import Update
from telegram.ext import (
    Application, CommandHandler, MessageHandler, filters, ContextTypes
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)s  %(message)s"
)
log = logging.getLogger("rutina-bot")

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip()
BACKEND_URL = os.environ.get("BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")
ALLOWED_CHAT_ID = os.environ.get("ALLOWED_CHAT_ID", "").strip()

if not BOT_TOKEN:
    raise SystemExit(
        "Falta BOT_TOKEN.\n"
        "  PowerShell:  $env:BOT_TOKEN=\"tu_token\"\n"
        "  Linux/Mac:   export BOT_TOKEN=\"tu_token\""
    )


def _authorized(update: Update) -> bool:
    if not ALLOWED_CHAT_ID:
        return True
    return str(update.effective_chat.id) == ALLOWED_CHAT_ID


async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    chat_id = update.effective_chat.id
    restringido = "Sí (solo vos)" if ALLOWED_CHAT_ID else "No (cualquiera puede escribirme)"
    await update.message.reply_text(
        "💪 Bot de rutina listo.\n\n"
        f"Tu chat ID es: {chat_id}\n"
        f"Acceso restringido: {restringido}\n\n"
        "Reenviame los mensajes del entrenador (uno por día) y los cargo en la app.\n"
        "Después abrí la PWA para verlos.\n\n"
        "Comandos:\n"
        "/id — ver tu chat ID\n"
        "/ping — verificar conexión con el backend"
    )


async def cmd_id(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(f"Tu chat ID: {update.effective_chat.id}")


async def cmd_ping(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not _authorized(update):
        return
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(f"{BACKEND_URL}/api/health")
            r.raise_for_status()
            data = r.json()
        await update.message.reply_text(
            f"✅ Backend OK\n"
            f"URL: {BACKEND_URL}\n"
            f"Buffer: {data.get('buffer_size', '?')} día(s) pendientes"
        )
    except Exception as e:
        await update.message.reply_text(f"❌ No llego al backend: {e}")


async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not _authorized(update):
        await update.message.reply_text("⛔ No estás autorizado para usar este bot.")
        log.warning("Mensaje rechazado de chat_id=%s", update.effective_chat.id)
        return

    text = (update.message.text or update.message.caption or "").strip()
    if not text:
        return

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(f"{BACKEND_URL}/api/ingest", json={"text": text})

        if r.status_code == 200:
            data = r.json()
            await update.message.reply_text(
                f"✅ DIA {data['dia']} ({data['nombre_dia']}) cargado · "
                f"{data['ejercicios']} ejercicios\n"
                f"Buffer: {data['buffer_size']} pendiente(s). Abrí la PWA para verlos."
            )
        elif r.status_code == 400:
            await update.message.reply_text(
                "⚠️ No reconocí este mensaje como un día de entrenamiento.\n"
                "Tiene que empezar con 📌 DIA N."
            )
        else:
            await update.message.reply_text(f"❌ Error del servidor ({r.status_code}).")

    except httpx.ConnectError:
        await update.message.reply_text(
            "❌ No me puedo conectar al backend.\n"
            "¿Está corriendo el server?"
        )
    except Exception as e:
        await update.message.reply_text(f"❌ Error inesperado: {e}")
        log.exception("Error procesando mensaje")


def main():
    app = Application.builder().token(BOT_TOKEN).build()
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("id", cmd_id))
    app.add_handler(CommandHandler("ping", cmd_ping))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_message))

    log.info("Bot corriendo. Backend: %s", BACKEND_URL)
    log.info("Restricción de chat: %s", ALLOWED_CHAT_ID or "ninguna")
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
