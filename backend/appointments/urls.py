"""Rutas de la API de horas médicas."""

from django.urls import path
from . import views

urlpatterns = [
    path('health/', views.health_check, name='api-health'),
    path('appointments/', views.appointment_list_create, name='appointment-list-create'),
    path('appointments/<uuid:pk>/', views.appointment_detail, name='appointment-detail'),
]
