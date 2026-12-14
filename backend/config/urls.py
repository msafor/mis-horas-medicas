"""Rutas principales del proyecto Django."""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve


def serve_frontend(request, path='index.html'):
    """Sirve los archivos de la app web (www/) tanto en local como en producción."""
    target = path or 'index.html'
    return serve(request, target, document_root=settings.FRONTEND_DIR)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('appointments.urls')),
    path('', serve_frontend, {'path': 'index.html'}),
    re_path(r'^(?P<path>(?:index\.html|styles\.css|app\.js))$', serve_frontend),
]
