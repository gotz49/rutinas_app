# Setup del Bot de Telegram

El bot corre en tu PC. Lo prendés cuando vas a reenviar los mensajes del entrenador
(una vez por semana), y lo apagás cuando terminás.

## 1. Crear el bot

1. En Telegram, hablá con **@BotFather**.
2. `/newbot` → elegí nombre y username.
3. Te da un **token**. Guardalo.

Si tu token alguna vez se filtró, regenerá uno nuevo con `/revoke` en BotFather.

## 2. Instalar dependencias

```bash
cd rutina_app
pip install -r requirements-bot.txt
```

## 3. Levantar el bot

El backend tiene que estar corriendo (local con uvicorn, o ya deployado en Render).

PowerShell, apuntando al backend local:

```powershell
$env:BOT_TOKEN="tu_token"
python bot.py
```

PowerShell, apuntando al backend de Render:

```powershell
$env:BOT_TOKEN="tu_token"
$env:BACKEND_URL="https://tu-app.onrender.com"
python bot.py
```

Cuando esté corriendo verás:

```
Bot corriendo. Backend: https://tu-app.onrender.com
```

## 4. Restringir el bot a tu usuario

Por defecto cualquiera que le escriba puede cargar rutinas. Para restringirlo:

1. Con el bot corriendo, mandale `/start` o `/id`. Te responde con tu chat ID.
2. Pará el bot (Ctrl+C) y volvé a levantarlo con `ALLOWED_CHAT_ID`:

```powershell
$env:BOT_TOKEN="tu_token"
$env:BACKEND_URL="https://tu-app.onrender.com"
$env:ALLOWED_CHAT_ID="123456789"
python bot.py
```

## Comandos del bot

| Comando | Acción |
|---|---|
| `/start` | Saludo + tu chat ID |
| `/id` | Tu chat ID |
| `/ping` | Verifica conexión con el backend |

## Uso normal

Solo reenviá los mensajes del entrenador. El bot:

1. Recibe el mensaje.
2. Lo manda al backend (`/api/ingest`).
3. El backend parsea y guarda en buffer.
4. Te responde `✅ DIA N (LUNES) cargado · 5 ejercicios. Buffer: 1 pendiente(s)`.
5. La próxima vez que abrás la PWA, integra el día y aparece.

## Notas

- Cuando reenviás, Telegram a veces transforma los `__DIA 1__` en texto subrayado.
  El parser tolera ambos casos. Si igual algún mensaje no se reconoce, copialo y pegalo.
- El bot **no necesita estar siempre prendido**. Lo prendés solo para reenviar.
- Si el backend de Render está dormido, el primer mensaje al bot puede tardar
  ~30s mientras el server despierta. Los siguientes van rápido.
