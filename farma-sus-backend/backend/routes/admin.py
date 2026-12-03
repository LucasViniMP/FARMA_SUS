"""API da área administrativa (/api/admin/*), integrada ao Cloud Firestore.

Níveis de acesso, do menor para o maior privilégio:
    paciente   -> padrão; todo cadastro novo nasce assim
    farmacêutico  -> concedido SOMENTE por esta API, elevando um paciente existente
    admin      -> criado fora da tela (python create_user.py ... admin)

O papel (role) nunca vem do navegador: só este módulo o altera.

Coleções usadas (Coloque aqui as informações do BD do FarmaSUS):
"""

from datetime import datetime, timedelta, timezone
import re
import unicodedata

from flask import Blueprint, current_app, jsonify, request
from firebase_admin import firestore
from google.api_core.exceptions import AlreadyExists, FailedPrecondition, NotFound
from google.cloud.firestore_v1.base_query import FieldFilter

from ..exam_status import exam_status_code
from ..firebase import auth_client, db_client
from ..security import ROLE_ALIASES, current_identity, require_firebase_config, require_roles


admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")

# Mesmo formato aceito pela tela: "CRF-PA 1234", "CRF/PA 1234", "CRFPA1234"
CRF_RE = re.compile(r"^CRF[-/\s]?[A-Za-z]{2}[\s-]?\d{2,8}$", re.IGNORECASE)

# Estado do laudo no banco -> o que a tela do admin mostra
EXAM_STATUS = {
    "pending": "under_review",
    "under_review": "under_review",
    "approved": "approved",
    "linked": "approved",
    "released": "approved",
    "rejected": "denied",
    "denied": "denied",
}


class DomainError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@admin_bp.errorhandler(DomainError)
def _handle_domain_error(error):
    return jsonify(error=error.message), error.status_code


@admin_bp.before_request
def _check_firebase_config():
    # Roda antes de qualquer rota do blueprint; devolve 503 se faltar configuração.
    return require_firebase_config()


def _role_of(data):
    raw = (data or {}).get("role")
    return ROLE_ALIASES.get(raw, raw)


def _text(value, label, max_length=120):
    text = str(value or "").strip()
    if not text:
        raise DomainError(f"Informe {label}.", 422)
    if len(text) > max_length:
        raise DomainError(f"{label.capitalize()} deve ter no máximo {max_length} caracteres.", 422)
    return text


def _normalized(value):
    """Texto estável para comparar e gerar identificadores de unidades."""
    return "".join(
        char for char in unicodedata.normalize("NFD", str(value or "").lower())
        if unicodedata.category(char) != "Mn"
    ).strip()


def _crf(value):
    crf = _text(value, "o CRF", 30)
    if not CRF_RE.match(crf):
        raise DomainError('Informe o CRF no formato "CRF-PA 0000".', 422)
    return crf


def _unit(db, unit_id):
    unit_id = _text(unit_id, "a unidade", 80)
    snapshot = db.collection("units").document(unit_id).get()
    if not snapshot.exists:
        raise DomainError("Unidade não encontrada.", 422)
    return unit_id, (snapshot.to_dict() or {}).get("name") or unit_id


def _resolve_pharmacist_unit(db, unit_id, unit_name):
    """Resolve a unidade e prepara uma referência de criação quando necessário."""
    if unit_id:
        unit_id, name = _unit(db, unit_id)
        return unit_id, name, None
    name = _text(unit_name, "a unidade", 120)
    normalized_name = _normalized(name)
    for snapshot in db.collection("units").stream():
        data = snapshot.to_dict() or {}
        if _normalized(data.get("name") or snapshot.id) == normalized_name:
            return snapshot.id, data.get("name") or name, None
    base_id = re.sub(r"[^a-z0-9]+", "-", normalized_name).strip("-")[:70] or "unidade"
    unit_id = base_id
    suffix = 2
    while db.collection("units").document(unit_id).get().exists:
        unit_id = f"{base_id[:65]}-{suffix}"
        suffix += 1
    return unit_id, name, db.collection("units").document(unit_id)


def _non_negative_int(value, label):
    # bool é subclasse de int em Python: True não pode passar como 1.
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise DomainError(f"{label} deve ser um número inteiro igual ou maior que zero.", 422)
    return value


def _pharmacist_payload(user_id, data):
    return {
        "id": user_id,
        "name": data.get("name") or "",
        "cpf": data.get("cpf") or "",
        "email": data.get("email") or "",
        "crf": data.get("crf") or "",
        "unitId": data.get("unitId") or "",
        "unitName": data.get("unitName") or "",
        "active": data.get("active") is True,
    }


def _profiles_with_role(db, role):
    roles = [role, *(alias for alias, canonical in ROLE_ALIASES.items() if canonical == role)]
    return db.collection("users").where(filter=FieldFilter("role", "in", roles)).stream()


def _can_grant_pharmacist(data):
    role = _role_of(data)
    if role == "patient":
        return data.get("active") is not False
    # Cadastros desativados antes da mudança ainda têm o papel de farmacêutico.
    return role == "pharmacist" and data.get("active") is not True


def _update_profile(db, ref, snapshot, changes, new_unit=None):
    option = db.write_option(last_update_time=snapshot.update_time)
    try:
        if new_unit is None:
            ref.update(changes, option=option)
        else:
            batch = db.batch()
            batch.create(new_unit, {
                "name": changes["unitName"],
                "createdAt": firestore.SERVER_TIMESTAMP,
            })
            batch.update(ref, changes, option=option)
            batch.commit()
    except (AlreadyExists, FailedPrecondition, NotFound) as error:
        raise DomainError("O perfil foi alterado. Atualize a página e tente novamente.", 409) from error


# ---------------------------------------------------------------- unidades

@admin_bp.get("/units")
@require_roles("admin")
def list_units():
    units = db_client().collection("units").stream()
    return jsonify(units=[
        {"id": unit.id, "name": (unit.to_dict() or {}).get("name") or unit.id}
        for unit in units
    ])


# ----------------------------------------------------------- farmacêuticos

@admin_bp.get("/pharmacists")
@require_roles("admin")
def list_pharmacists():
    snapshots = _profiles_with_role(db_client(), "pharmacist")
    return jsonify(pharmacists=[
        _pharmacist_payload(snapshot.id, data)
        for snapshot in snapshots
        if (data := snapshot.to_dict() or {}).get("active") is True
    ])


@admin_bp.get("/pharmacist-candidates")
@require_roles("admin")
def list_pharmacist_candidates():
    db = db_client()
    candidates = []
    for role in ("patient", "pharmacist"):
        for snapshot in _profiles_with_role(db, role):
            data = snapshot.to_dict() or {}
            if not _can_grant_pharmacist(data):
                continue
            candidates.append({
                "id": snapshot.id,
                "name": data.get("name") or "",
                "email": data.get("email") or "",
                "cpf": data.get("cpf") or "",
            })
    return jsonify(users=candidates)


@admin_bp.post("/pharmacists")
@require_roles("admin")
def grant_pharmacist():
    """Concede acesso profissional a uma conta existente."""
    body = request.get_json(silent=True) or {}
    user_id = _text(body.get("userId"), "o usuário", 128)
    if "/" in user_id:
        raise DomainError("Usuário não encontrado.", 404)
    crf = _crf(body.get("crf"))
    db = db_client()
    ref = db.collection("users").document(user_id)
    snapshot = ref.get()
    if not snapshot.exists:
        raise DomainError("Usuário não encontrado.", 404)
    data = snapshot.to_dict() or {}
    if not _can_grant_pharmacist(data):
        raise DomainError("Esta conta não está disponível para promoção.", 409)

    unit_id, unit_name, new_unit = _resolve_pharmacist_unit(db, body.get("unitId"), body.get("unitName"))
    patient_unit = (
        {key: data[key] for key in ("unitId", "unitName") if key in data}
        if _role_of(data) == "patient" else (data.get("patientUnitBeforeGrant") or {})
    )
    changes = {
        "role": "pharmacist",
        "active": True,
        "crf": crf,
        "unitId": unit_id,
        "unitName": unit_name,
        "patientUnitBeforeGrant": patient_unit,
        "grantedBy": current_identity()["uid"],
        "grantedAt": firestore.SERVER_TIMESTAMP,
    }
    _update_profile(db, ref, snapshot, changes, new_unit)
    return jsonify(pharmacist=_pharmacist_payload(user_id, data | changes)), 201


@admin_bp.patch("/pharmacists/<pharmacist_id>")
@require_roles("admin")
def update_pharmacist(pharmacist_id):
    body = request.get_json(silent=True) or {}
    db = db_client()
    ref = db.collection("users").document(pharmacist_id)
    snapshot = ref.get()
    if not snapshot.exists:
        raise DomainError("Farmacêutico não encontrado.", 404)
    data = snapshot.to_dict() or {}
    if _role_of(data) != "pharmacist" or data.get("active") is not True:
        raise DomainError("Este usuário não é um farmacêutico ativo.", 409)

    if "active" in body:
        if body["active"] is not False:
            raise DomainError("Para conceder acesso, use a promoção de usuário.", 422)
        patient_unit = data.get("patientUnitBeforeGrant") or {}
        _update_profile(db, ref, snapshot, {
            "role": "patient",
            "active": True,
            "unitId": patient_unit.get("unitId", firestore.DELETE_FIELD),
            "unitName": patient_unit.get("unitName", firestore.DELETE_FIELD),
            "crf": firestore.DELETE_FIELD,
            "patientUnitBeforeGrant": firestore.DELETE_FIELD,
            "grantedBy": firestore.DELETE_FIELD,
            "grantedAt": firestore.DELETE_FIELD,
        })
        try:
            auth_client().revoke_refresh_tokens(pharmacist_id)
        except Exception:
            # As rotas profissionais já verificam o novo papel no Firestore.
            current_app.logger.warning("Não foi possível revogar a sessão do perfil desativado.")
        return "", 204

    changes = {}
    new_unit = None
    if "crf" in body:
        changes["crf"] = _crf(body["crf"])
    if "unitId" in body or "unitName" in body:
        changes["unitId"], changes["unitName"], new_unit = _resolve_pharmacist_unit(
            db, body.get("unitId"), body.get("unitName")
        )
    if not changes:
        raise DomainError("Nenhuma alteração válida foi enviada.", 422)

    _update_profile(db, ref, snapshot, changes, new_unit)
    return jsonify(pharmacist=_pharmacist_payload(pharmacist_id, data | changes))


# ---------------------------------------------------------------- pacientes

def _med_status(exam_status, available):
    if exam_status == "released":
        return "withdrawn"
    if exam_status in ("approved", "linked"):
        return "available" if available else "out"
    return None


def _patient_rows(db, exams=None):
    """Um registro por paciente, com o laudo mais recente e a situação do medicamento."""
    available_ids = set()
    available_names = set()
    for medicine in db.collection("medicines").stream():
        data = medicine.to_dict() or {}
        quantity = int(data.get("quantity", data.get("quantidade", 0)) or 0)
        if quantity > 0 and data.get("available", data.get("disponivel", True)) is not False:
            available_ids.add((medicine.id, data.get("unitId")))
            name = _normalized(data.get("name") or data.get("nome"))
            if name:
                available_names.add((name, data.get("unitId")))

    if exams is None:
        exams = (exam.to_dict() or {} for exam in db.collection("exams").stream())
    latest = {}
    for data in exams:
        patient_id = data.get("patientId")
        sent = _report_date(data.get("submittedAt") or data.get("envio"))
        if patient_id and (patient_id not in latest or _newer(sent, latest[patient_id][0])):
            latest[patient_id] = (sent, data)

    rows = []
    for patient in db.collection("users").where("role", "==", "patient").stream():
        data = patient.to_dict() or {}
        _sent, exam = latest.get(patient.id, (None, {}))
        raw_status = exam_status_code(exam.get("status")) if exam else None
        link = exam.get("link") or exam.get("vinculo") or {}
        medicine_id = link.get("medicamentoId")
        medicine = link.get("nome") or exam.get("medicineName") or exam.get("medicamento") or ""
        unit_id = exam.get("unitId")
        available = (
            (medicine_id, unit_id) in available_ids if medicine_id
            else (_normalized(medicine), unit_id) in available_names
        )
        rows.append({
            "id": patient.id,
            "name": data.get("name") or "",
            "cpf": data.get("cpf") or "",
            "email": data.get("email") or "",
            "unitName": data.get("unitName") or "",
            "examStatus": EXAM_STATUS.get(raw_status),
            "medStatus": _med_status(raw_status, available),
            "medicine": medicine,
        })
    return rows


@admin_bp.get("/users")
@require_roles("admin")
def list_patients():
    return jsonify(users=_patient_rows(db_client()))


def _newer(candidate, current):
    if candidate is None:
        return False
    if current is None:
        return True
    return candidate > current


def _report_date(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if not isinstance(value, datetime):
        return None
    return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


# ------------------------------------------------------------------ estoque

@admin_bp.get("/stock")
@require_roles("admin")
def list_stock():
    db = db_client()
    unit_names = {
        unit.id: (unit.to_dict() or {}).get("name") or unit.id
        for unit in db.collection("units").stream()
    }
    items = []
    for medicine in db.collection("medicines").stream():
        data = medicine.to_dict() or {}
        items.append({
            "id": medicine.id,
            "medicine": data.get("name") or "Medicamento",
            "unitName": unit_names.get(data.get("unitId"), data.get("unitName") or ""),
            "quantity": int(data.get("quantity") or 0),
            "minimum": int(data.get("minimum") or 0),
        })
    return jsonify(stock=items)


@admin_bp.patch("/stock/<medicine_id>")
@require_roles("admin")
def update_stock(medicine_id):
    body = request.get_json(silent=True) or {}
    quantity = _non_negative_int(body.get("quantity"), "A quantidade")
    minimum = _non_negative_int(body.get("minimum"), "O estoque mínimo")

    ref = db_client().collection("medicines").document(medicine_id)
    if not ref.get().exists:
        raise DomainError("Medicamento não encontrado.", 404)
    ref.update({"quantity": quantity, "minimum": minimum})
    return jsonify(id=medicine_id, quantity=quantity, minimum=minimum)


# ------------------------------------------------------------------ resumo

def _week_buckets(now, weeks=7):
    start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return [start - timedelta(weeks=weeks - 1 - index) for index in range(weeks)]


@admin_bp.get("/summary")
@require_roles("admin")
def summary():
    db = db_client()
    exam_records = [snapshot.to_dict() or {} for snapshot in db.collection("exams").stream()]
    rows = _patient_rows(db, exam_records)
    pharmacists = _profiles_with_role(db, "pharmacist")
    active_pharmacists = sum(1 for p in pharmacists if (p.to_dict() or {}).get("active") is True)

    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    buckets = _week_buckets(now)
    weeks = [0] * len(buckets)
    exams = {"approved": 0, "under_review": 0, "denied": 0}
    reports_month = 0

    for data in exam_records:
        mapped = EXAM_STATUS.get(exam_status_code(data.get("status")))
        if mapped:
            exams[mapped] += 1
        sent = _report_date(data.get("submittedAt") or data.get("envio"))
        if sent and month_start <= sent <= now:
            reports_month += 1
        reviewed = _report_date(
            data.get("reviewedAt") or data.get("approvedAt") or data.get("rejectedAt")
        )
        if reviewed and reviewed <= now:
            for index in range(len(buckets) - 1, -1, -1):
                if reviewed >= buckets[index]:
                    weeks[index] += 1
                    break

    def count(field, value):
        return sum(1 for row in rows if row[field] == value)

    return jsonify(
        patients=len(rows),
        reportsMonth=reports_month,
        notifications=0,  # ainda não existe coleção de notificações
        activePharmacists=active_pharmacists,
        awaitingMedicine=sum(
            1 for row in rows
            if row["examStatus"] == "approved" and row["medStatus"] != "withdrawn"
        ),
        exams=exams,
        medicines={
            "withdrawn": count("medStatus", "withdrawn"),
            "available": count("medStatus", "available"),
            "out": count("medStatus", "out"),
        },
        weeks=weeks,
    )
