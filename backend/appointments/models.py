"""Modelos de base de datos para guardar las horas médicas familiares."""

import random
import uuid
from django.db import models


def generate_notification_base_id():
    """Genera un entero seguro de 32 bits para programar notificaciones en Android."""
    return random.randint(10_000_000, 900_000_000)


class Appointment(models.Model):
    """Representa una cita médica familiar."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    notification_base_id = models.PositiveIntegerField(
        'ID base de notificación',
        default=generate_notification_base_id,
    )
    patient = models.CharField('Paciente', max_length=120)
    specialty = models.CharField('Especialidad', max_length=150)
    location = models.CharField('Centro médico / Dirección', max_length=255)
    date = models.DateField('Fecha de la cita')
    time = models.TimeField('Hora de la cita')
    notes = models.TextField('Preparación / Notas importantes', blank=True, default='')
    created_at = models.DateTimeField('Fecha de creación', auto_now_add=True)
    updated_at = models.DateTimeField('Última actualización', auto_now=True)

    class Meta:
        ordering = ['date', 'time']
        verbose_name = 'Hora médica'
        verbose_name_plural = 'Horas médicas'

    def __str__(self):
        return f'{self.date} {self.time.strftime("%H:%M")} - {self.specialty} ({self.patient})'

    def to_dict(self):
        """Serializa la cita al formato JSON esperado por la app Capacitor."""
        return {
            'id': str(self.id),
            'notificationBaseId': self.notification_base_id,
            'patient': self.patient,
            'specialty': self.specialty,
            'location': self.location,
            'date': self.date.isoformat(),
            'time': self.time.strftime('%H:%M'),
            'notes': self.notes,
            'createdAt': self.created_at.isoformat(),
            'updatedAt': self.updated_at.isoformat(),
        }
