"""
Parser para mensajes de entrenamiento de Telegram.
Recibe el texto de UN mensaje (= un día) y devuelve un dict estructurado.
"""
import re
from typing import Optional

RE_HEADER = re.compile(r'📌\s*_*\s*DIA\s*(\d+)\s*_*\s*/\s*_*\s*([^\s_]+)\s*_*')
RE_SEPARATOR = re.compile(r'━+')
RE_EXERCISE_HEADER = re.compile(
    r'➡️\s*Ejercicio:\s*(.+?)(?:\s*\(%\s*de\s*(.+?)\))?\s*$'
)
RE_SET_LINE = re.compile(
    r'(\d+(?:\.\d+)?)\s*%\s*->\s*(\S+)\s*reps?\s*x\s*(\d+)\s*series',
    re.IGNORECASE
)
RE_NOTES = re.compile(r'✏️\s*Notas:\s*(.*)', re.DOTALL)


def parse_message(text: str) -> dict:
    """Parsea un mensaje (un día completo) y devuelve dict estructurado."""
    header = RE_HEADER.search(text)
    if not header:
        raise ValueError("No se encontró el header del día (📌 __DIA N__)")

    blocks = RE_SEPARATOR.split(text)
    ejercicios = []
    for block in blocks:
        if '➡️ Ejercicio:' not in block:
            continue
        ej = _parse_block(block)
        if ej:
            ejercicios.append(ej)

    return {
        'dia': int(header.group(1)),
        'nombre_dia': header.group(2),
        'ejercicios': ejercicios,
    }


def _parse_block(block: str) -> Optional[dict]:
    lines = [ln for ln in block.split('\n') if ln.strip()]
    header_line = next((ln for ln in lines if '➡️ Ejercicio:' in ln), None)
    if not header_line:
        return None

    m = RE_EXERCISE_HEADER.search(header_line)
    if not m:
        return None

    nombre = m.group(1).strip()
    referencia = m.group(2).strip() if m.group(2) else None

    sets = []
    for sm in RE_SET_LINE.finditer(block):
        sets.append({
            'pct': float(sm.group(1)),
            'reps': sm.group(2),
            'series': int(sm.group(3)),
        })

    notas = ""
    nm = RE_NOTES.search(block)
    if nm:
        notas = nm.group(1).strip()

    texto_libre = None
    if not sets:
        content = []
        seen_header = False
        for ln in block.split('\n'):
            if not seen_header:
                if '➡️ Ejercicio:' in ln:
                    seen_header = True
                continue
            if '✏️ Notas:' in ln:
                break
            if ln.strip():
                content.append(ln.strip())
        texto_libre = '\n'.join(content) if content else None

    result = {
        'nombre': nombre,
        'referencia_1rm': referencia,
        'sets': sets,
        'notas': notas,
    }
    if texto_libre:
        result['texto_libre'] = texto_libre
    return result
