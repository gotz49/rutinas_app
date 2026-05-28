"""Test smoke del backend stateless."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

from fastapi.testclient import TestClient
from main import app

DIA_1 = """📌 __DIA 1__   /  __LUNES__
➡️ Ejercicio: POWER SNATCH (% de Snatch)
50%  ->  2  reps  x  1  series
✏️ Notas:
━━━━━━━━━━━━━━━"""

DIA_2 = """📌 DIA 2 / MARTES
➡️ Ejercicio: SNATCH (% de Snatch)
80%  ->  1  reps  x  1  series
✏️ Notas:
━━━━━━━━━━━━━━━"""

def main():
    with TestClient(app) as client:
        # Buffer arranca vacío
        r = client.get("/api/health")
        assert r.json()["buffer_size"] == 0
        print("✓ Health OK, buffer vacío")

        # Ingest dos días
        r = client.post("/api/ingest", json={"text": DIA_1})
        assert r.status_code == 200, r.json()
        assert r.json()["buffer_size"] == 1
        print("✓ Ingest DIA 1:", r.json())

        r = client.post("/api/ingest", json={"text": DIA_2})
        assert r.json()["buffer_size"] == 2
        print("✓ Ingest DIA 2 (formato sin __):", r.json())

        # Pull
        r = client.get("/api/pull")
        data = r.json()
        assert len(data["days"]) == 2
        assert data["days"][0]["dia"] == 1
        assert data["days"][1]["dia"] == 2
        print(f"✓ Pull devuelve {len(data['days'])} días ordenados")

        # Buffer queda vacío después del pull
        r = client.get("/api/pull")
        assert r.json()["days"] == []
        print("✓ Buffer queda vacío después del pull")

        # Parse-only (no toca buffer)
        r = client.post("/api/parse", json={"text": DIA_1})
        assert r.status_code == 200
        assert r.json()["dia"] == 1
        r = client.get("/api/health")
        assert r.json()["buffer_size"] == 0
        print("✓ /api/parse no toca el buffer")

        # Re-ingest del mismo día reemplaza
        client.post("/api/ingest", json={"text": DIA_1})
        DIA_1_FIX = DIA_1.replace("POWER SNATCH", "POWER SNATCH X")
        client.post("/api/ingest", json={"text": DIA_1_FIX})
        r = client.get("/api/pull")
        days = r.json()["days"]
        assert len(days) == 1
        assert days[0]["ejercicios"][0]["nombre"] == "POWER SNATCH X"
        print("✓ Re-ingest del mismo día reemplaza en el buffer")

        # Mensaje inválido
        r = client.post("/api/ingest", json={"text": "basura"})
        assert r.status_code == 400
        print("✓ Mensaje inválido → 400")

        # Static files se sirven
        for path in ['/', '/sw.js', '/manifest.json', '/static/app.js', '/static/styles.css']:
            r = client.get(path)
            assert r.status_code == 200, f"{path} → {r.status_code}"
        print("✓ Todos los estáticos sirven 200")

        print("\n✅ Todos los tests pasaron")

if __name__ == "__main__":
    main()
