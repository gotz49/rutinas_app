# Rutina · MVP (arquitectura local-first)

PWA de entrenamiento. **Todos los datos viven en el celular** (localStorage).
El backend es solo un buffer temporal que recibe los mensajes parseados del bot
y los entrega a la PWA cuando se abre.

## Arquitectura

```
   ┌─────────────┐  reenvías  ┌──────────┐  POST /ingest  ┌───────────────┐
   │ Entrenador  ├────────────► Telegram ├────────────────►   Bot (PC)    │
   └─────────────┘            └──────────┘                 └───────┬───────┘
                                                                   │ POST /ingest
                                                                   ▼
                                                          ┌────────────────┐
                                                          │ Backend Render │
                                                          │   buffer = {}  │
                                                          └────────┬───────┘
                                                              GET /pull
                                                                   ▲
                                                                   │  drena buffer
                                                          ┌────────┴───────┐
                                                          │ PWA + localSt. │
                                                          │ (iPhone)       │
                                                          └────────────────┘
```

- **PWA** = fuente de verdad. Tiene la rutina actual, la anterior, los 1RMs y los comentarios.
- **Backend** = transitorio. Recibe mensajes del bot, los guarda en RAM hasta que la PWA los retira.
- **Bot** = corre en tu PC cuando reenviás los mensajes (una vez por semana).

Si el backend se reinicia entre el momento en que reenviaste un mensaje y la próxima
apertura de la PWA, ese mensaje se pierde y lo reenviás de vuelta. Todo lo demás
(comentarios, 1RMs, rutina anterior) está intacto en el celular.

## Estructura

```
rutina_app/
├── main.py              FastAPI: /api/ingest, /api/pull, /api/parse, /api/health
├── parser.py            Parser de mensajes del entrenador
├── bot.py               Bot de Telegram
├── requirements.txt     Deps del backend
├── requirements-bot.txt Deps del bot
├── render.yaml          Config de deploy
├── static/
│   ├── index.html
│   ├── styles.css
│   ├── app.js           Toda la lógica (rendering, merge, timer, export)
│   ├── sw.js            Service worker (offline shell)
│   └── manifest.json
├── test_backend.py
├── README.md
└── BOT_SETUP.md         Instrucciones del bot
```

## Setup local

Python 3.10+.

```bash
cd rutina_app
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

Abrir `http://127.0.0.1:8000` (PC) o `http://<IP-local>:8000` (iPhone misma WiFi).

Para cargar el bot en otra terminal, ver `BOT_SETUP.md`.

## Endpoints

| Método | Path | Descripción |
|---|---|---|
| GET | `/` | Sirve la PWA |
| POST | `/api/ingest` | Bot envía mensaje. Se parsea y entra al buffer en RAM. |
| GET | `/api/pull` | PWA retira y limpia el buffer. |
| POST | `/api/parse` | Parsea sin tocar el buffer (PWA "Pegar mensaje"). |
| GET | `/api/health` | Estado del buffer. |

## Flujo semanal típico

1. El entrenador te manda los 5 mensajes (uno por día).
2. **Prendés el bot** en tu PC: `$env:BOT_TOKEN="..."; python bot.py`.
3. **Reenviás los 5 mensajes** al bot desde Telegram. El bot responde "✅ DIA N cargado".
4. **Apagás el bot** (Ctrl+C). Ya no lo necesitás hasta la semana próxima.
5. **Abrís la PWA** en el celular. Hace `pull` automático, integra los días, los ves.
6. Durante la semana entrenás, agregás comentarios, los pesos se calculan según tus 1RMs.
7. **Próxima semana antes de reenviar**: PWA → menú ⋯ → "Nueva semana" (la actual pasa a anterior).
8. Reenviás los mensajes de la nueva semana y se repite el ciclo.

## Testing

```bash
python test_backend.py
```

Cubre ingest, pull, parse, re-ingest, health, estáticos.

## Próximo paso: deploy a Render

Ver instrucciones de deploy más abajo cuando estés listo.
