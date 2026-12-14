"""Configuración del panel de administración de Django para Horas Médicas."""

from django.contrib import admin
from .models import Appointment


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ('date', 'time', 'patient', 'specialty', 'location')
    list_filter = ('patient', 'specialty', 'date')
    search_fields = ('patient', 'specialty', 'location', 'notes')
    ordering = ('date', 'time')
