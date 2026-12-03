import unicodedata


_ALIASES = {
    "pendente": "pending",
    "em_analise": "under_review",
    "aprovado": "approved",
    "vinculado": "linked",
    "liberado": "released",
    "reprovado": "rejected",
    "recusado": "rejected",
}


def exam_status_code(value):
    text = unicodedata.normalize("NFD", str(value or ""))
    normalized = "".join(char for char in text if unicodedata.category(char) != "Mn")
    raw = normalized.lower().strip().replace(" ", "_").replace("-", "_")
    return _ALIASES.get(raw, raw or "pending")
