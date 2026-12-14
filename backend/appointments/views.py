"""Vistas API REST JSON para administrar las horas médicas."""

import json
import uuid
from datetime import date, time

from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import Appointment, generate_notification_base_id


def _read_json_body(request):
    """Decodifica el cuerpo JSON de la petición o devuelve None si es inválido."""
    try:
        raw = request.body.decode('utf-8') if request.body else '{}'
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


def _validate_appointment_payload(data, partial=False):
    """Valida campos de entrada y retorna (cleaned_data, errors)."""
    cleaned = {}
    errors = {}

    text_fields = [
        ('patient', 'Paciente', 120),
        ('specialty', 'Especialidad', 150),
        ('location', 'Centro médico / Dirección', 255),
    ]

    for field, label, max_len in text_fields:
        if field in data:
            value = str(data[field] or '').strip()
            if not value:
                errors[field] = f'El campo {label} es obligatorio.'
            elif len(value) > max_len:
                errors[field] = f'El campo {label} supera los {max_len} caracteres.'
            else:
                cleaned[field] = value
        elif not partial:
            errors[field] = f'El campo {label} es obligatorio.'

    if 'date' in data:
        raw_date = str(data['date'] or '').strip()
        try:
            cleaned['date'] = date.fromisoformat(raw_date)
        except ValueError:
            errors['date'] = 'La fecha debe tener formato válido YYYY-MM-DD.'
    elif not partial:
        errors['date'] = 'La fecha es obligatoria.'

    if 'time' in data:
        raw_time = str(data['time'] or '').strip()
        try:
            cleaned['time'] = time.fromisoformat(raw_time)
        except ValueError:
            errors['time'] = 'La hora debe tener formato válido HH:MM.'
    elif not partial:
        errors['time'] = 'La hora es obligatoria.'

    if 'notes' in data:
        cleaned['notes'] = str(data['notes'] or '').strip()
    elif not partial:
        cleaned['notes'] = ''

    if 'notificationBaseId' in data and data['notificationBaseId'] is not None:
        try:
            base_id = int(data['notificationBaseId'])
            if 1 <= base_id <= 999_999_999:
                cleaned['notification_base_id'] = base_id
        except (TypeError, ValueError):
            errors['notificationBaseId'] = 'notificationBaseId debe ser un entero válido.'

    return cleaned, errors


@require_http_methods(['GET'])
def health_check(request):
    """Endpoint simple para verificar disponibilidad del servidor."""
    return JsonResponse({'status': 'ok'})


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def appointment_list_create(request):
    """Lista todas las horas médicas o crea una nueva."""
    if request.method == 'GET':
        appointments = Appointment.objects.all()
        return JsonResponse({
            'appointments': [apt.to_dict() for apt in appointments]
        })

    data = _read_json_body(request)
    if data is None:
        return JsonResponse({'error': 'El cuerpo debe ser JSON válido.'}, status=400)

    cleaned, errors = _validate_appointment_payload(data, partial=False)
    if errors:
        return JsonResponse({'errors': errors}, status=400)

    # Si el cliente envía un UUID válido (por ejemplo al sincronizar offline), se respeta.
    requested_id = None
    if data.get('id'):
        try:
            requested_id = uuid.UUID(str(data['id']))
        except ValueError:
            return JsonResponse({'errors': {'id': 'UUID inválido.'}}, status=400)

    if 'notification_base_id' not in cleaned:
        cleaned['notification_base_id'] = generate_notification_base_id()

    if requested_id is not None:
        existing = Appointment.objects.filter(id=requested_id).first()
        if existing:
            for key, value in cleaned.items():
                setattr(existing, key, value)
            existing.save()
            return JsonResponse({'appointment': existing.to_dict()}, status=200)
        appointment = Appointment.objects.create(id=requested_id, **cleaned)
    else:
        appointment = Appointment.objects.create(**cleaned)

    return JsonResponse({'appointment': appointment.to_dict()}, status=201)


@csrf_exempt
@require_http_methods(['GET', 'PUT', 'PATCH', 'DELETE'])
def appointment_detail(request, pk):
    """Obtiene, actualiza o elimina una hora médica por UUID."""
    appointment = get_object_or_404(Appointment, pk=pk)

    if request.method == 'GET':
        return JsonResponse({'appointment': appointment.to_dict()})

    if request.method == 'DELETE':
        deleted_id = str(appointment.id)
        appointment.delete()
        return JsonResponse({'deleted': True, 'id': deleted_id})

    data = _read_json_body(request)
    if data is None:
        return JsonResponse({'error': 'El cuerpo debe ser JSON válido.'}, status=400)

    is_partial = request.method == 'PATCH'
    cleaned, errors = _validate_appointment_payload(data, partial=is_partial)
    if errors:
        return JsonResponse({'errors': errors}, status=400)

    for key, value in cleaned.items():
        setattr(appointment, key, value)
    appointment.save()

    return JsonResponse({'appointment': appointment.to_dict()})
